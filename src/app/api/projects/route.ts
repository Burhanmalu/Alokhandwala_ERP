import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { classifyDbError } from '@/lib/db/postgres';
import { ProjectService } from '@/lib/services/project-service';
import { siteInspectionSchema, addProjectSchema } from '@/lib/validations';
import {
  classifyProjectColor,
  computeProjectFinancialSummary,
  isEligibleActiveProjectStatus,
} from '@/lib/formatters';
import { matchesMultiFilter, parseMultiParam } from '@/lib/filter-utils';
import { requireApiAuth } from '@/lib/auth/api-auth';
import { resolveCanonicalCustomerPhone } from '@/lib/phone';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const auth = await requireApiAuth(req, { roles: ['ADMIN', 'ACCOUNTANT', 'SUPERVISOR'] });
    if (!auth.ok) return auth.response;

    await dbStore.ensureSynced(false, ['projects', 'customers']);
    const { searchParams } = new URL(req.url);
    const statuses = parseMultiParam(searchParams, 'status');
    const colours = [
      ...parseMultiParam(searchParams, 'colour'),
      ...parseMultiParam(searchParams, 'color'),
    ].map((c) => c.toUpperCase());
    const balanceParam = (searchParams.get('balance') || '').toUpperCase();
    const customerIds = parseMultiParam(searchParams, 'customerId');
    const supervisorIds = parseMultiParam(searchParams, 'supervisorId');
    const eligibleForChallan = searchParams.get('eligibleForChallan') === 'true';
    const search = searchParams.get('search')?.toLowerCase();

    const customerMap = new Map(dbStore.getCustomers().map(c => [c.id, c]));
    let projects = dbStore.getProjects().map(p => ({
      ...p,
      customerPhone: resolveCanonicalCustomerPhone(p, customerMap),
    }));

    if (eligibleForChallan) {
      projects = projects.filter(p => p.status !== 'CANCELLED' && isEligibleActiveProjectStatus(p.status));
    }

    if (statuses.length > 0) {
      projects = projects.filter(p => {
        if (statuses.includes('OVERDUE_AMOUNT')) {
          if (p.status !== 'CANCELLED') {
            const total = Number(p.totalAmount ?? p.agreedProjectPrice ?? p.quotationAmount ?? 0);
            const received = Number(p.paymentReceived ?? p.advancePaidAmount ?? 0);
            if (Math.round((total - received) * 100) / 100 > 0) return true;
          }
        }
        return statuses.includes(p.status);
      });
    }
    if (customerIds.length > 0) {
      projects = projects.filter(p => matchesMultiFilter(customerIds, p.customerId));
    }
    if (colours.length > 0) {
      projects = projects.filter((p) => {
        if (p.status === 'CANCELLED') return false;
        const cls = classifyProjectColor(p);
        return !cls.isPreInstallation && colours.includes(cls.color);
      });
    }
    if (balanceParam === 'OUTSTANDING') {
      projects = projects.filter((p) => computeProjectFinancialSummary(p).totalBalance > 0);
    } else if (balanceParam === 'ZERO') {
      projects = projects.filter((p) => computeProjectFinancialSummary(p).totalBalance <= 0);
    }
    if (supervisorIds.length > 0) {
      projects = projects.filter(p => matchesMultiFilter(supervisorIds, p.assignedSupervisorId));
    }
    if (search) {
      projects = projects.filter(p => 
        (p.projectCode || '').toLowerCase().includes(search) ||
        (p.customerName || '').toLowerCase().includes(search) ||
        (p.customerPhone || '').toLowerCase().includes(search) ||
        (p.siteName || '').toLowerCase().includes(search) ||
        (p.supervisorName || '').toLowerCase().includes(search)
      );
    }

    return NextResponse.json({ success: true, count: projects.length, data: projects });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/projects] GET error (${Date.now() - startedAt}ms) [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message },
      { status: classified.isDbError ? classified.status : 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const auth = await requireApiAuth(req, { permission: 'PROJECT_CREATE_INSPECTION' });
    if (!auth.ok) return auth.response;

    const body = await req.json();

    // Handle direct project creation from Project Directory (+ Add Project form)
    if (body.mode === 'DIRECT_PROJECT') {
      const validated = addProjectSchema.parse(body);
      const project = await ProjectService.createDirectProject({
        customerId: validated.customerId,
        customerName: validated.customerName,
        customerPhone: validated.customerPhone,
        customerEmail: validated.customerEmail,
        siteId: validated.siteId,
        siteName: validated.siteName,
        siteAddress: validated.siteAddress,
        assignedSupervisorId: validated.assignedSupervisorId,
        supervisorName: validated.supervisorName,
        staffIds: validated.staffIds,
        staffNames: validated.staffNames,
        width: validated.width,
        depth: validated.depth,
        height: validated.height,
        unit: validated.unit,
        status: validated.status,
        rentalMode: validated.rentalMode,
        installationDate: validated.installationDate,
        removalDate: validated.removalDate,
        totalAmount: validated.totalAmount,
        paymentReceived: validated.paymentReceived,
        scaffoldingCount: validated.scaffoldingCount,
        scaffoldingItems: validated.scaffoldingItems,
        isWheelScaffolding: validated.isWheelScaffolding,
        remark: validated.remark,
        followUpDate: validated.followUpDate,
        followUpNotes: validated.followUpNotes,
        hasCompanyGst: validated.hasCompanyGst,
        companyGstNumber: validated.companyGstNumber,
        hasClientGst: validated.hasClientGst,
        clientGstNumber: validated.clientGstNumber,
        clientRequestId: validated.clientRequestId,
        actorId: body.actorId || 'usr-admin-01',
        actorName: body.actorName || 'Ali/Abdeali(Admin)',
      });
      console.info(
        `[POST /api/projects] DIRECT_PROJECT saved ${project.projectCode} (${project.id}) in ${Date.now() - startedAt}ms`
      );
      return NextResponse.json({ success: true, data: project }, { status: 201 });
    }

    const validated = siteInspectionSchema.parse(body);

    const siteAddress = validated.siteAddress || validated.address || 'Site Location';
    const customerName = validated.customerName || (body.customerName as string | undefined);
    const siteName = validated.siteName || `${customerName || 'Commercial'} Site`;
    const contactPhone = validated.contactPhone || validated.phone;
    const referralName = validated.referralName || validated.referenceName;
    const siteRemarks = validated.siteRemarks || validated.remark;

    const project = await ProjectService.createProjectFromInspection({
      customerId: validated.customerId,
      customerName: customerName,
      referralName: referralName,
      siteName: siteName,
      siteAddress: siteAddress,
      latitude: validated.latitude,
      longitude: validated.longitude,
      locationType: validated.locationType,
      locationAccuracyMeters: validated.locationAccuracyMeters,
      houseNumber: validated.houseNumber || (body.houseNumber as string | undefined),
      street: validated.street || (body.street as string | undefined),
      locality: validated.locality || (body.locality as string | undefined),
      pincode: validated.pincode || (body.pincode as string | undefined),
      isLocationConfirmed: validated.isLocationConfirmed !== undefined ? validated.isLocationConfirmed : body.isLocationConfirmed,
      landmark: validated.landmark,
      city: validated.city,
      state: validated.state,
      contactPerson: validated.contactPerson || customerName,
      contactPhone: contactPhone,
      hasClientGst: validated.hasClientGst,
      clientGstNumber: validated.clientGstNumber || validated.gstin,
      hasCompanyGst: body.hasCompanyGst !== undefined ? Boolean(body.hasCompanyGst) : undefined,
      companyGstNumber: body.companyGstNumber as string | undefined,
      assignedSupervisorId: validated.assignedSupervisorId,
      supervisorName: validated.supervisorName,
      measurements: {
        width: validated.width,
        depth: validated.depth !== undefined ? validated.depth : 3,
        height: validated.height,
        length: validated.length !== undefined ? validated.length : validated.width,
        unit: validated.unit,
        measurementType: validated.measurementType,
        description: siteRemarks || validated.size,
      },
      siteRemarks: siteRemarks,
      photoUrls: validated.photoUrls,
      actorId: body.actorId || 'usr-sup-01',
      actorName: body.actorName || 'Mustafa Alokhandwala',
    });

    return NextResponse.json({ success: true, data: project }, { status: 201 });
  } catch (error: any) {
    console.error(`[POST /api/projects] Failed after ${Date.now() - startedAt}ms:`, error?.message || error);
    const statusCode = error?.name === 'ZodError' ? 400 : 400;
    return NextResponse.json({ success: false, error: error?.message || 'Failed to save project.' }, { status: statusCode });
  }
}
