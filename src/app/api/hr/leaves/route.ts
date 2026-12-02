import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { HRService } from '@/lib/services/hr-service';
import { matchesMultiFilter, parseMultiParam } from '@/lib/filter-utils';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await dbStore.ensureSynced();
    const { searchParams } = new URL(req.url);
    const employeeIds = parseMultiParam(searchParams, 'employeeId');
    const statuses = parseMultiParam(searchParams, 'status');

    let leaves = dbStore.getLeaveRequests();
    if (employeeIds.length > 0) leaves = leaves.filter(l => matchesMultiFilter(employeeIds, l.employeeId));
    if (statuses.length > 0) leaves = leaves.filter(l => matchesMultiFilter(statuses, l.status));

    return NextResponse.json({ success: true, count: leaves.length, data: leaves });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch leave requests';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const leave = await HRService.submitLeaveRequest({
      employeeId: body.employeeId,
      leaveType: body.leaveType || 'CASUAL',
      startDate: body.startDate,
      endDate: body.endDate,
      totalDays: Number(body.totalDays) || 1,
      reason: body.reason,
    });

    return NextResponse.json({ success: true, data: leave }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to submit leave request';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { leaveId, status, actorId, actorName, rejectionReason } = body;

    const updated = await HRService.updateLeaveStatus(
      leaveId,
      status,
      actorId || 'usr-admin-01',
      actorName || 'HR Manager',
      rejectionReason
    );

    return NextResponse.json({ success: true, data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update leave request status';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
