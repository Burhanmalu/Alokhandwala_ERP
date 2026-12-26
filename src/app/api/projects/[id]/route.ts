import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { dbStore, DatabaseState } from '@/lib/db/store';
import { classifyDbError } from '@/lib/db/postgres';
import { ProjectService } from '@/lib/services/project-service';
import { ReminderService } from '@/lib/services/reminder-service';
import { requireApiAuth } from '@/lib/auth/api-auth';
import { resolveCanonicalCustomerPhone } from '@/lib/phone';
import {
  calculateScaffoldingArea,
  calculateRentalDurationBreakdown,
  computeCustomerStatsFromProjects,
  classifyProjectColor,
  computeProjectFinancialSummary,
  getEffectiveRemovalDate,
  toDateOnlyString,
  verifyProjectChallanReconciliation,
} from '@/lib/formatters';

export const dynamic = 'force-dynamic';

const PROJECT_DETAIL_SLICES: (keyof DatabaseState)[] = [
  'projects',
  'activityEvents',
  'invoices',
  'shiftingRequests',
  'removalRequests',
  'rentalExtensions',
  'bufferRequests',
  'customers',
  'sites',
  'companySettings',
  'challans',
];

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = Date.now();
  try {
    const auth = await requireApiAuth(req, { roles: ['ADMIN', 'ACCOUNTANT', 'SUPERVISOR'] });
    if (!auth.ok) return auth.response;

    await dbStore.ensureSynced(false, PROJECT_DETAIL_SLICES);
    const { id } = await params;
    let project = dbStore.getProjects().find(p => p.id === id || p.projectCode === id);

    // If not found in cached state, force-sync project slices from Neon once before returning 404
    if (!project) {
      await dbStore.ensureSynced(true, PROJECT_DETAIL_SLICES);
      project = dbStore.getProjects().find(p => p.id === id || p.projectCode === id);
    }

    if (!project) {
      return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
    }

    const activity = dbStore.getActivityEvents(project.id);
    const relatedInvoices = dbStore.getInvoices().filter(i => i.projectId === project.id);
    const relatedShiftings = dbStore.getShiftingRequests().filter(s => s.projectId === project.id);
    const relatedRemovals = dbStore.getRemovalRequests().filter(r => r.projectId === project.id);
    const relatedExtensions = dbStore.getRentalExtensions().filter(e => e.projectId === project.id);
    const relatedBuffers = dbStore.getBufferRequests().filter(b => b.projectId === project.id);

    const customer = dbStore.getCustomers().find(c => c.id === project.customerId);
    const site = dbStore.getSites().find(s => s.id === project.siteId);
    const companySettings = dbStore.getCompanySettings();
    const challanReconciliation = verifyProjectChallanReconciliation(project, dbStore.getChallans());

    const customerMap = new Map(customer ? [[customer.id, customer]] : []);
    return NextResponse.json({
      success: true,
      data: {
        ...project,
        customerPhone: resolveCanonicalCustomerPhone(project, customerMap),
        configuredBufferDays: companySettings?.bufferDaysDefault || 3,
        customer,
        site,
        activity,
        invoices: relatedInvoices,
        shiftings: relatedShiftings,
        removals: relatedRemovals,
        extensions: relatedExtensions,
        buffers: relatedBuffers,
        challanReconciliation,
      },
    });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/projects/[id]] GET error (${Date.now() - startedAt}ms) [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message },
      { status: classified.isDbError ? classified.status : 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { roles: ['ADMIN', 'ACCOUNTANT', 'SUPERVISOR'] });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await req.json();

    // Financial price/payment edits are restricted to ADMIN and ACCOUNTANT
    const isFinancialEdit =
      body.totalAmount !== undefined ||
      body.agreedProjectPrice !== undefined ||
      body.paymentReceived !== undefined ||
      body.balanceAmount !== undefined ||
      body.scaffoldingItems !== undefined;
    if (isFinancialEdit && !['ADMIN', 'ACCOUNTANT'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Only Admin or Accountant can modify financial records.' },
        { status: 403 }
      );
    }

    if (body.targetStatus) {
      const updated = await ProjectService.transitionStatus(
        id,
        body.targetStatus,
        body.reason || 'Status update',
        body.actorId || 'usr-admin-01',
        body.actorName || 'Burhan Malu'
      );
      return NextResponse.json({ success: true, data: updated });
    }

    if (body.addPhotos && Array.isArray(body.addPhotos)) {
      const updated = await dbStore.transaction((state) => {
        const proj = state.projects.find(p => p.id === id || p.projectCode === id);
        if (!proj) throw new Error('Project not found');
        if (!proj.photos) proj.photos = [];

        const stageLabel = body.stageLabel || 'SITE_INSPECTION';
        const newAttachments = body.addPhotos.map((url: string, idx: number) => ({
          id: `pht-${Date.now()}-${idx}`,
          entityType: 'SITE_INSPECTION',
          entityId: proj.id,
          fileName: `site_photo_${Date.now()}_${idx + 1}.jpg`,
          fileUrl: url,
          fileSizeBytes: 2048000,
          mimeType: 'image/jpeg',
          stageLabel: stageLabel,
          uploadedBy: body.actorId || 'usr-admin-01',
          uploaderName: body.actorName || 'Supervisor',
          createdAt: new Date().toISOString(),
        }));

        proj.photos.push(...newAttachments);
        proj.updatedAt = new Date().toISOString();
        ReminderService.syncProjectReminderInState(state, proj);
        ReminderService.syncProjectRentalExpiryInState(state, proj);
        return proj;
      });

      return NextResponse.json({ success: true, data: updated });
    }

    if (body.deletePhotoId) {
      let deletedFileUrl: string | undefined;
      let shouldDeleteFile = false;

      const updated = await dbStore.transaction((state) => {
        const proj = state.projects.find(p => p.id === id || p.projectCode === id);
        if (!proj) throw new Error('Project not found');
        if (!proj.photos || proj.photos.length === 0) {
          throw new Error('Photograph not found');
        }

        const photoIdx = proj.photos.findIndex(
          (ph: any) => ph.id === body.deletePhotoId || ph.fileUrl === body.deletePhotoId
        );
        if (photoIdx === -1) {
          throw new Error('Photograph not found');
        }

        const [removed] = proj.photos.splice(photoIdx, 1);
        deletedFileUrl = removed?.fileUrl;
        const now = new Date().toISOString();
        proj.updatedAt = now;

        if (deletedFileUrl && deletedFileUrl.startsWith('/uploads/')) {
          const stillReferencedInProjects = state.projects.some((p) =>
            (p.photos || []).some((ph: any) => ph.fileUrl === deletedFileUrl)
          );
          const stillReferencedInChallans = (state.challans || []).some((c) =>
            (c.images || []).some((img: any) => img.url === deletedFileUrl)
          );
          shouldDeleteFile = !stillReferencedInProjects && !stillReferencedInChallans;
        }

        state.activityEvents.unshift({
          id: `act-${Date.now()}`,
          projectId: proj.id,
          eventType: 'PHOTO_DELETED',
          eventTitle: 'Photograph Deleted',
          eventDescription: `Deleted photograph ${removed?.fileName || body.deletePhotoId} from project ${proj.projectCode}.`,
          actorId: body.actorId || 'usr-admin-01',
          actorName: body.actorName || 'Admin',
          createdAt: now,
        });

        state.auditLogs.unshift({
          id: `aud-${Date.now()}`,
          actorId: body.actorId || 'usr-admin-01',
          actorEmail: body.actorName || 'Admin',
          action: 'PROJECT_PHOTO_DELETED',
          entityTable: 'projects',
          entityId: proj.id,
          oldState: { photoId: removed?.id, fileName: removed?.fileName, fileUrl: deletedFileUrl },
          newState: { remainingPhotosCount: proj.photos.length },
          createdAt: now,
        });

        return proj;
      });

      if (shouldDeleteFile && deletedFileUrl) {
        try {
          const uploadsRoot = path.resolve(process.cwd(), 'public', 'uploads');
          const fileName = path.basename(deletedFileUrl);
          const targetPath = path.resolve(uploadsRoot, fileName);
          if (targetPath.startsWith(uploadsRoot + path.sep) && fs.existsSync(targetPath)) {
            await fs.promises.unlink(targetPath);
          }
        } catch (storageErr: any) {
          console.warn('[ProjectPhotoDelete] Non-fatal storage cleanup error:', storageErr?.message || storageErr);
        }
      }

      return NextResponse.json({ success: true, data: updated });
    }

    if (body.updateSiteForm) {
      const updated = await dbStore.transaction((state) => {
        const proj = state.projects.find(p => p.id === id || p.projectCode === id);
        if (!proj) throw new Error('Project not found');

        if (body.customerName) proj.customerName = body.customerName.trim();
        if (body.referralName !== undefined) proj.referralName = body.referralName ? body.referralName.trim() : undefined;
        if (body.supervisorName) proj.supervisorName = body.supervisorName.trim();
        if (body.assignedSupervisorId) proj.assignedSupervisorId = body.assignedSupervisorId;
        if (body.siteAddress) proj.siteAddress = body.siteAddress.trim();
        if (body.latitude !== undefined) proj.latitude = body.latitude;
        if (body.longitude !== undefined) proj.longitude = body.longitude;
        if (body.locationType !== undefined) proj.locationType = body.locationType;
        if (body.locationAccuracyMeters !== undefined) proj.locationAccuracyMeters = body.locationAccuracyMeters;
        if (body.houseNumber !== undefined) proj.houseNumber = body.houseNumber;
        if (body.street !== undefined) proj.street = body.street;
        if (body.locality !== undefined) proj.locality = body.locality;
        if (body.pincode !== undefined) proj.pincode = body.pincode;
        if (body.isLocationConfirmed !== undefined) proj.isLocationConfirmed = body.isLocationConfirmed;
        if (body.siteRemarks !== undefined) proj.siteRemarks = body.siteRemarks;

        if (body.hasClientGst !== undefined) {
          proj.hasClientGst = Boolean(body.hasClientGst);
        }
        if (body.clientGstNumber !== undefined) {
          proj.clientGstNumber = proj.hasClientGst
            ? (body.clientGstNumber && body.clientGstNumber !== 'N/A' ? body.clientGstNumber.trim().toUpperCase() : 'N/A')
            : 'N/A';
        }
        if (body.hasCompanyGst !== undefined) {
          proj.hasCompanyGst = Boolean(body.hasCompanyGst);
        }
        if (body.companyGstNumber !== undefined) {
          proj.companyGstNumber = proj.hasCompanyGst
            ? (body.companyGstNumber && body.companyGstNumber !== 'N/A' ? body.companyGstNumber.trim().toUpperCase() : undefined)
            : undefined;
        }

        if ((body.width !== undefined || body.length !== undefined) && body.height !== undefined) {
          const numW = Number(body.width !== undefined ? body.width : body.length);
          const numD = Number(body.depth !== undefined ? body.depth : 3);
          const numH = Number(body.height);
          const numL = Number(body.length !== undefined ? body.length : numW);
          const unit = body.unit || 'FEET';
          const area = calculateScaffoldingArea(numW, numD, numH, unit);

          if (!proj.measurements) {
            proj.measurements = {
              id: `meas-${Date.now()}`,
              siteId: proj.siteId,
              projectId: proj.id,
              width: numW,
              depth: numD,
              height: numH,
              length: numL,
              unit: unit,
              elevationAreaSqFt: area,
              measurementType: 'FAÇADE_SCAFFOLD',
              description: body.siteRemarks || `${numW} x ${numD} x ${numH} ${unit}`,
              measuredBy: proj.supervisorName,
              measuredAt: new Date().toISOString(),
            };
          } else {
            proj.measurements.width = numW;
            proj.measurements.depth = numD;
            proj.measurements.height = numH;
            proj.measurements.length = numL;
            proj.measurements.unit = unit;
            proj.measurements.elevationAreaSqFt = area;
          }
          proj.totalAreaSqFt = area;
          proj.elevationAreaSqFt = area;

          // Sync quotation dimensions if quotation exists
          const qtn = state.quotations.find(q => q.projectId === proj.id || (proj.quotationId && q.id === proj.quotationId));
          if (qtn && qtn.dimensions) {
            qtn.dimensions.width = numW;
            qtn.dimensions.depth = numD;
            qtn.dimensions.height = numH;
            qtn.dimensions.length = numL;
            qtn.dimensions.unit = unit;
            qtn.dimensions.totalAreaSqFt = area;
            qtn.dimensions.description = `${numW} (W) × ${numD} (D) × ${numH} (H) ${unit}`;
            qtn.totalAreaSqFt = area;
          }
        }

        if (body.photoUrls && Array.isArray(body.photoUrls)) {
          proj.photos = body.photoUrls.map((url: string, idx: number) => ({
            id: `pht-${Date.now()}-${idx}`,
            entityType: 'SITE_INSPECTION',
            entityId: proj.id,
            fileName: `site_inspection_${idx + 1}.jpg`,
            fileUrl: url,
            fileSizeBytes: 2048000,
            mimeType: 'image/jpeg',
            stageLabel: 'BEFORE_INSTALLATION',
            uploadedBy: proj.assignedSupervisorId,
            uploaderName: proj.supervisorName,
            createdAt: new Date().toISOString(),
          }));
        }

        const site = state.sites.find(s => s.id === proj.siteId);
        if (site) {
          if (body.siteAddress) site.siteAddress = body.siteAddress.trim();
          if (body.landmark !== undefined) site.landmark = body.landmark ? body.landmark.trim() : undefined;
          if (body.latitude !== undefined) site.latitude = body.latitude;
          if (body.longitude !== undefined) site.longitude = body.longitude;
          if (body.locationType !== undefined) site.locationType = body.locationType;
          if (body.locationAccuracyMeters !== undefined) site.locationAccuracyMeters = body.locationAccuracyMeters;
          if (body.houseNumber !== undefined) site.houseNumber = body.houseNumber;
          if (body.street !== undefined) site.street = body.street;
          if (body.locality !== undefined) site.locality = body.locality;
          if (body.pincode !== undefined) site.pincode = body.pincode;
          if (body.isLocationConfirmed !== undefined) site.isLocationConfirmed = body.isLocationConfirmed;
          if (body.phone) site.contactPhone = body.phone.trim();
          if (body.referralName !== undefined) site.referralName = body.referralName;
          if (proj.hasClientGst !== undefined) site.hasClientGst = proj.hasClientGst;
          if (proj.clientGstNumber !== undefined) {
            site.clientGstNumber = proj.clientGstNumber;
            site.gstin = proj.clientGstNumber;
          }
        }

        const customer = state.customers.find(c => c.id === proj.customerId);
        if (customer && proj.hasClientGst && proj.clientGstNumber && proj.clientGstNumber !== 'N/A') {
          customer.gstin = proj.clientGstNumber;
        }

        proj.updatedAt = new Date().toISOString();
        ReminderService.syncProjectReminderInState(state, proj);
        ReminderService.syncProjectRentalExpiryInState(state, proj);
        return proj;
      });

      return NextResponse.json({ success: true, data: updated });
    }

    if (body.updateProjectDetails) {
      const totalAmount = Number(body.totalAmount ?? 0);
      const paymentReceived = Number(body.paymentReceived ?? 0);
      if (totalAmount < 0 || paymentReceived < 0) {
        return NextResponse.json({ success: false, error: 'Financial amounts cannot be negative.' }, { status: 400 });
      }
      if (paymentReceived > totalAmount) {
        return NextResponse.json({ success: false, error: 'Payment Received cannot exceed Total Amount.' }, { status: 400 });
      }
      const balanceAmount = Math.round((totalAmount - paymentReceived) * 100) / 100;
      const rentalDuration = calculateRentalDurationBreakdown(body.installationDate, body.removalDate);
      if (rentalDuration.isInvalid) {
        return NextResponse.json(
          { success: false, error: 'Date of Removal cannot be earlier than Date of Installation.' },
          { status: 400 }
        );
      }

      const updated = await dbStore.transaction((state) => {
        const proj = state.projects.find(p => p.id === id || p.projectCode === id);
        if (!proj) throw new Error('Project not found');

        const oldStatus = proj.status;
        const prevPaymentReceived = Number(proj.paymentReceived ?? proj.advancePaidAmount ?? 0);
        if (body.customerId) proj.customerId = body.customerId;
        if (body.customerName) proj.customerName = body.customerName.trim();
        if (body.customerPhone !== undefined) proj.customerPhone = body.customerPhone ? body.customerPhone.trim() : undefined;
        if (body.customerEmail !== undefined) proj.customerEmail = body.customerEmail ? body.customerEmail.trim() : undefined;

        if (body.siteId) proj.siteId = body.siteId;
        if (body.siteName) proj.siteName = body.siteName.trim();
        if (body.siteAddress) proj.siteAddress = body.siteAddress.trim();

        if (body.assignedSupervisorId) {
          proj.assignedSupervisorId = body.assignedSupervisorId;
          const sup = state.users.find(u => u.id === body.assignedSupervisorId);
          proj.supervisorName = body.supervisorName?.trim() || sup?.fullName || proj.supervisorName;
        } else if (body.supervisorName) {
          proj.supervisorName = body.supervisorName.trim();
        }

        if (Array.isArray(body.staffIds)) {
          proj.staffIds = body.staffIds;
          proj.assignedWorkerIds = body.staffIds;
          const resolvedStaff = body.staffIds.map((sid: string, idx: number) => {
            const u = state.users.find(user => user.id === sid);
            return {
              id: sid,
              name: u?.fullName || body.staffNames?.[idx] || sid,
              role: u?.role || 'Staff',
            };
          });
          proj.staffNames = resolvedStaff.map((s: any) => s.name);
          proj.installationWorkers = resolvedStaff.length > 0 ? resolvedStaff : undefined;
        }

        if (body.status) {
          if (body.status === 'CLOSED' && proj.status !== 'CLOSED' && proj.status !== 'RETURNED_RECONCILIATION') {
            proj.previousActiveStatus = proj.status;
          }
          proj.status = body.status;
        }
        if (body.rentalMode === 'BY_MONTH' || body.rentalMode === 'BY_DATE') {
          proj.rentalMode = body.rentalMode;
        }

        proj.installationDate = body.installationDate || undefined;
        proj.plannedInstallationDate = body.installationDate || proj.plannedInstallationDate;
        proj.rentalStartDate = body.installationDate || proj.rentalStartDate;
        if (['INSTALLED', 'ACTIVE_RENTAL', 'EXTENDED', 'BUFFER_PERIOD', 'REMOVAL_PENDING', 'CLOSED'].includes(proj.status) && body.installationDate) {
          proj.actualInstallationDate = body.installationDate;
        }

        const previousEffectiveRemoval = toDateOnlyString(getEffectiveRemovalDate(proj));
        const nextRemovalStr = toDateOnlyString(body.removalDate);
        if (nextRemovalStr && nextRemovalStr !== previousEffectiveRemoval) {
          if (!proj.originalRemovalDate && previousEffectiveRemoval) {
            proj.originalRemovalDate = proj.originalRentalEndDate || previousEffectiveRemoval;
          }
          if (!proj.originalRentalEndDate && proj.originalRemovalDate) {
            proj.originalRentalEndDate = proj.originalRemovalDate;
          }
          // Manual removal date edit supersedes any prior buffer expiry
          if (proj.bufferEndDate && nextRemovalStr !== toDateOnlyString(proj.bufferEndDate)) {
            proj.bufferEndDate = undefined;
            proj.bufferDaysApplied = undefined;
            proj.bufferActivatedAt = undefined;
          }
          if (!proj.rentalHistory) proj.rentalHistory = [];
          proj.rentalHistory.unshift({
            id: `rh-man-${Date.now()}`,
            projectId: proj.id,
            projectCode: proj.projectCode,
            actionType: 'MANUAL_DATE_UPDATE',
            originalRemovalDate: proj.originalRemovalDate || previousEffectiveRemoval || nextRemovalStr,
            previousRemovalDate: previousEffectiveRemoval || nextRemovalStr,
            newRemovalDate: nextRemovalStr,
            addedValue: 0,
            addedUnit: 'DAYS',
            reason: 'Removal date updated via Project Details Edit Form',
            changedAt: new Date().toISOString(),
            changedById: body.actorId || 'usr-admin-01',
            changedByName: body.actorName || 'Admin',
          });
        } else if (!nextRemovalStr) {
          proj.bufferEndDate = undefined;
        }

        proj.removalDate = body.removalDate || undefined;
        proj.rentalEndDate = body.removalDate || undefined;
        proj.durationMonths = body.installationDate ? Math.max(1, rentalDuration.months || 0) : proj.durationMonths;
        proj.rentalDurationMonths = body.installationDate ? rentalDuration.months : undefined;
        proj.rentalDurationDays = body.installationDate ? rentalDuration.days : undefined;
        proj.rentalDurationDisplay = rentalDuration.display || undefined;

        // Update Site Dimensions if provided
        if (body.width !== undefined || body.depth !== undefined || body.height !== undefined || body.unit !== undefined) {
          const dimW = Math.max(0, Number(body.width ?? proj.measurements?.width ?? 0));
          const dimD = Math.max(0, Number(body.depth ?? proj.measurements?.depth ?? 0));
          const dimH = Math.max(0, Number(body.height ?? proj.measurements?.height ?? 0));
          const dimUnit: 'FEET' | 'METERS' = (body.unit || proj.measurements?.unit) === 'METERS' ? 'METERS' : 'FEET';
          const area = (dimW > 0 && dimH > 0 && dimD > 0)
            ? calculateScaffoldingArea(dimW, dimD, dimH, dimUnit)
            : 0;

          if (!proj.measurements) {
            proj.measurements = {
              id: `meas-${Date.now()}`,
              siteId: proj.siteId,
              projectId: proj.id,
              width: dimW,
              depth: dimD || 3,
              height: dimH,
              length: dimW,
              unit: dimUnit,
              elevationAreaSqFt: area,
              measurementType: 'FAÇADE_SCAFFOLD',
              description: `${dimW} (W) × ${dimD} (D) × ${dimH} (H) ${dimUnit}`,
              measuredBy: proj.supervisorName,
              measuredAt: new Date().toISOString(),
            };
          } else {
            proj.measurements.width = dimW;
            proj.measurements.depth = dimD;
            proj.measurements.height = dimH;
            proj.measurements.length = dimW;
            proj.measurements.unit = dimUnit;
            proj.measurements.elevationAreaSqFt = area;
            proj.measurements.description = `${dimW} (W) × ${dimD} (D) × ${dimH} (H) ${dimUnit}`;
          }
          proj.totalAreaSqFt = area;
          proj.elevationAreaSqFt = area;
          proj.siteDimensions = {
            length: dimW,
            width: dimW,
            height: dimH,
            unit: dimUnit,
            configurationType: proj.siteDimensions?.configurationType || 'PERIMETER_FACADE',
          };
        }

        if (Array.isArray(body.scaffoldingItems)) {
          const nowIso = new Date().toISOString();
          const existingPayments = (proj.scaffoldingPayments || []).filter((p: any) => !p.isReversed);
          const incomingIds = new Set(body.scaffoldingItems.map((it: any) => it.id));
          for (const prevItem of proj.scaffoldingItems || []) {
            if (!incomingIds.has(prevItem.id)) {
              const hasTx = existingPayments.some((p: any) => p.scaffoldingId === prevItem.id);
              if (hasTx) {
                throw new Error(`Cannot delete ${prevItem.label} because it has recorded payment history.`);
              }
            }
          }
          const existingById = new Map((proj.scaffoldingItems || []).map((s: any) => [s.id, s]));
          proj.scaffoldingItems = body.scaffoldingItems.map((it: any, idx: number) => {
            const existingItem = existingById.get(it.id) || {};
            const amt = Math.max(0, Math.round((Number(it.amount) || 0) * 100) / 100);
            const txSum = existingPayments
              .filter((p: any) => p.scaffoldingId === it.id)
              .reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0);
            const rec = txSum > 0
              ? Math.round(txSum * 100) / 100
              : Math.max(0, Math.round((Number(it.receivedAmount) || 0) * 100) / 100);
            if (rec > amt) {
              throw new Error(`${it.label || `Scaffolding ${idx + 1}`}: Received Amount cannot exceed Scaffolding Amount.`);
            }
            const w = it.width !== undefined && it.width !== null ? Math.max(0, Number(it.width) || 0) : existingItem.width;
            const d = it.depth !== undefined && it.depth !== null ? Math.max(0, Number(it.depth) || 0) : existingItem.depth;
            const h = it.height !== undefined && it.height !== null ? Math.max(0, Number(it.height) || 0) : existingItem.height;
            const u = it.unit === 'METERS' ? 'METERS' : it.unit === 'FEET' ? 'FEET' : (existingItem.unit || 'FEET');
            return {
              ...existingItem,
              id: it.id || `scf-${Date.now()}-${idx + 1}`,
              scaffoldingNumber: it.scaffoldingNumber || existingItem.scaffoldingNumber || idx + 1,
              label: it.label || existingItem.label || `Scaffolding ${idx + 1}`,
              width: w,
              depth: d,
              height: h,
              unit: u,
              amount: amt,
              receivedAmount: rec,
              balanceAmount: Math.round((amt - rec) * 100) / 100,
              createdAt: existingItem.createdAt || it.createdAt || nowIso,
              updatedAt: nowIso,
            };
          });
          proj.scaffoldingCount = (proj.scaffoldingItems || []).length;
        }
        if (body.isWheelScaffolding !== undefined) {
          proj.isWheelScaffolding = Boolean(body.isWheelScaffolding);
        }

        const summary = proj.scaffoldingItems && proj.scaffoldingItems.length > 0
          ? computeProjectFinancialSummary(proj)
          : null;

        const finalTotal = summary ? summary.totalAgreedAmount : totalAmount;
        const finalReceived = summary ? summary.totalReceived : paymentReceived;
        const finalBalance = summary ? summary.totalBalance : balanceAmount;

        proj.totalAmount = finalTotal;
        proj.agreedProjectPrice = finalTotal;
        proj.paymentReceived = finalReceived;
        proj.advancePaidAmount = finalReceived;
        proj.balanceAmount = finalBalance;
        proj.completionDueAmount = finalBalance;

        // Keep scaffoldingPayments in sync when Edit Project modifies paymentReceived on a project without scaffoldingItems
        const paymentDelta = Math.round((finalReceived - prevPaymentReceived) * 100) / 100;
        if (!summary && paymentDelta !== 0) {
          if (!Array.isArray(proj.scaffoldingPayments)) proj.scaffoldingPayments = [];
          const hasTx = proj.scaffoldingPayments.length > 0;
          if (hasTx || paymentDelta > 0) {
            const adjNow = new Date().toISOString();
            if (paymentDelta > 0) {
              proj.scaffoldingPayments.unshift({
                id: `pay-adj-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                projectId: proj.id,
                scaffoldingId: 'PROJECT_GENERAL',
                scaffoldingNumber: 0,
                scaffoldingLabel: 'Project Payment (Edited)',
                chargeCategory: 'SCAFFOLDING',
                paymentDate: adjNow.slice(0, 10),
                amount: paymentDelta,
                paymentMode: 'OTHER',
                remarks: 'Payment adjusted via Edit Project',
                recordedById: body.actorId || 'usr-admin-01',
                recordedByName: body.actorName || 'Admin',
                createdAt: adjNow,
              });
            } else {
              // paymentDelta < 0: keep sum(scaffoldingPayments) consistent by adjusting openingPaymentReceived or recording negative adjustment
              const activeSum = proj.scaffoldingPayments
                .filter((tx: any) => !tx.isReversed)
                .reduce((s: number, tx: any) => s + (Number(tx.amount) || 0), 0);
              (proj as any).openingPaymentReceived = Math.round((finalReceived - activeSum) * 100) / 100;
            }
          }
        }

        proj.remark = body.remark !== undefined ? (body.remark ? body.remark.trim() : undefined) : proj.remark;
        proj.siteRemarks = proj.remark;
        proj.followUpDate = body.followUpDate || undefined;
        proj.followUpNotes = body.followUpNotes !== undefined ? (body.followUpNotes ? body.followUpNotes.trim() : undefined) : proj.followUpNotes;

        // Sync linked customer & site details
        const customer = state.customers.find(c => c.id === proj.customerId);
        if (customer) {
          if (body.customerName) customer.companyName = body.customerName.trim();
          if (body.customerPhone) customer.phone = body.customerPhone.trim();
          if (body.customerEmail !== undefined) customer.email = body.customerEmail.trim();
          const stats = computeCustomerStatsFromProjects(customer.id, state.projects);
          customer.sitesCount = stats.sitesCount;
          customer.projectsCount = stats.projectsCount;
          customer.activeRentalsCount = stats.activeRentalsCount;
          customer.outstandingBalance = stats.outstandingBalance;
          customer.updatedAt = new Date().toISOString();
        }
        const site = state.sites.find(s => s.id === proj.siteId);
        if (site) {
          if (body.siteName) site.siteName = body.siteName.trim();
          if (body.siteAddress) site.siteAddress = body.siteAddress.trim();
          if (proj.assignedSupervisorId) site.assignedSupervisorId = proj.assignedSupervisorId;
          if (proj.supervisorName) site.supervisorName = proj.supervisorName;
        }

        proj.updatedAt = new Date().toISOString();
        proj.projectColor = classifyProjectColor(proj).color;
        if (paymentDelta > 0) {
          if (!state.notifications) state.notifications = [];
          state.notifications.unshift({
            id: `notif-pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            roleTarget: 'ADMIN',
            title: finalBalance === 0 ? 'Project Fully Paid' : 'Payment Received',
            message:
              finalBalance === 0
                ? `Final payment of ₹${paymentDelta.toLocaleString('en-IN')} received for Project ${proj.projectCode} – ${proj.customerName}. Balance is now ₹0.`
                : `Payment of ₹${paymentDelta.toLocaleString('en-IN')} received for Project ${proj.projectCode} – ${proj.customerName}. Remaining balance: ₹${finalBalance.toLocaleString('en-IN')}.`,
            type: 'SUCCESS',
            entityType: 'PROJECT',
            entityId: proj.id,
            projectCode: proj.projectCode,
            customerName: proj.customerName,
            siteAddress: proj.siteAddress || proj.siteName,
            isRead: false,
            createdAt: proj.updatedAt,
          });
        }
        ReminderService.syncProjectReminderInState(state, proj);
        ReminderService.syncProjectRentalExpiryInState(state, proj);

        state.auditLogs.unshift({
          id: `aud-${Date.now()}`,
          actorId: body.actorId || 'usr-admin-01',
          actorEmail: body.actorName || 'Admin',
          action: 'PROJECT_UPDATED',
          entityTable: 'projects',
          entityId: proj.id,
          oldState: { status: oldStatus },
          newState: {
            status: proj.status,
            totalAmount: finalTotal,
            paymentReceived: finalReceived,
            balanceAmount: finalBalance,
          },
          createdAt: proj.updatedAt,
        });

        return proj;
      });

      return NextResponse.json({ success: true, data: updated });
    }

    return NextResponse.json({ success: false, error: 'No valid action specified' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { roles: ['ADMIN'] });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const actorId = auth.user.id;
    const actorName = auth.user.fullName;
    try {
      await req.json();
    } catch {
      // Optional DELETE body
    }

    const result = await ProjectService.deleteProject(id, actorId, actorName);
    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    const status = error.message === 'Project not found' ? 404 : 400;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}
