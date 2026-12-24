import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { BillingService } from '@/lib/services/billing-service';
import { invoiceGenerationSchema } from '@/lib/validations';
import { matchesMultiFilter, parseMultiParam } from '@/lib/filter-utils';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireApiAuth(req, { permission: 'BILLING_VIEW' });
    if (!auth.ok) return auth.response;

    await dbStore.ensureSynced();
    const { searchParams } = new URL(req.url);
    const customerIds = parseMultiParam(searchParams, 'customerId');
    const projectIds = parseMultiParam(searchParams, 'projectId');
    const statuses = parseMultiParam(searchParams, 'status');

    let invoices = dbStore.getInvoices();

    if (customerIds.length > 0) invoices = invoices.filter(i => matchesMultiFilter(customerIds, i.customerId));
    if (projectIds.length > 0) invoices = invoices.filter(i => matchesMultiFilter(projectIds, i.projectId));
    if (statuses.length > 0) invoices = invoices.filter(i => matchesMultiFilter(statuses, i.status));

    return NextResponse.json({ success: true, count: invoices.length, data: invoices });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireApiAuth(req, { permission: 'BILLING_CREATE_INVOICE' });
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const validated = invoiceGenerationSchema.parse(body);

    const invoice = await BillingService.createInvoice({
      customerId: validated.customerId,
      projectId: validated.projectId,
      invoiceType: validated.invoiceType,
      invoiceDate: validated.invoiceDate,
      dueDate: validated.dueDate,
      notes: validated.notes,
      lines: validated.lines,
      actorId: body.actorId || 'system',
      actorName: body.actorName || 'Authorized User',
    });

    return NextResponse.json({ success: true, data: invoice }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
