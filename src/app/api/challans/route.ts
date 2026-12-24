import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { ChallanService } from '@/lib/services/challan-service';
import { challanUpsertSchema } from '@/lib/validations';
import { matchesMultiFilter, parseMultiParam } from '@/lib/filter-utils';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireApiAuth(req, { permission: 'CHALLAN_VIEW' });
    if (!auth.ok) return auth.response;

    await dbStore.ensureSynced();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get('search')?.toLowerCase().trim();
    const customerIds = parseMultiParam(searchParams, 'customerId');
    const siteIds = parseMultiParam(searchParams, 'siteId');
    const statuses = parseMultiParam(searchParams, 'status');
    const date = searchParams.get('date');

    let challans = dbStore.getChallans();

    if (customerIds.length > 0) {
      challans = challans.filter(c => matchesMultiFilter(customerIds, c.customerId));
    }
    if (siteIds.length > 0) {
      challans = challans.filter(c => siteIds.includes(c.siteId) || siteIds.includes(c.siteName));
    }
    if (statuses.length > 0) {
      challans = challans.filter(c => matchesMultiFilter(statuses, c.status));
    }
    if (date) {
      challans = challans.filter(c => c.issueDate === date);
    }
    if (search) {
      challans = challans.filter(
        c =>
          c.challanNumber.toLowerCase().includes(search) ||
          (c.projectCode && c.projectCode.toLowerCase().includes(search)) ||
          c.customerName.toLowerCase().includes(search) ||
          c.siteName.toLowerCase().includes(search) ||
          (c.size && c.size.toLowerCase().includes(search))
      );
    }

    return NextResponse.json({
      success: true,
      count: challans.length,
      data: challans,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireApiAuth(req, { permission: 'CHALLAN_CREATE' });
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const validated = challanUpsertSchema.parse(body);

    const created = await ChallanService.createChallan({
      customerId: validated.customerId,
      siteId: validated.siteId,
      siteName: validated.siteName,
      projectId: validated.projectId,
      size: validated.size,
      issueDate: validated.issueDate,
      outputEntries: validated.outputEntries,
      inputEntries: validated.inputEntries,
      lostEntries: validated.lostEntries,
      status: validated.status,
      lossApproved: validated.lossApproved,
      notes: validated.notes,
      images: validated.images,
      clientRequestId: validated.clientRequestId,
      actorId: body.actorId || 'usr-admin-01',
      actorName: body.actorName || 'Ali/Abdeali(Admin)',
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create challan' },
      { status: 400 }
    );
  }
}

