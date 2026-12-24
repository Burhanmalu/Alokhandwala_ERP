import { NextRequest, NextResponse } from 'next/server';
import { ProjectService } from '@/lib/services/project-service';
import { ProjectStatus } from '@/lib/schema';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { permission: 'PROJECT_REOPEN' });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const actorId = auth.user.id;
    const actorName = auth.user.fullName;

    if (!actorId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: actorId is required to reopen a project.' },
        { status: 403 }
      );
    }

    const updated = await ProjectService.reopenProject({
      projectId: id,
      reason: body.reason ? String(body.reason) : undefined,
      targetStatus: body.targetStatus as ProjectStatus | undefined,
      actorId,
      actorName,
    });

    return NextResponse.json({ success: true, data: updated }, { status: 200 });
  } catch (error: any) {
    const msg = error?.message || 'Failed to reopen project.';
    const status = msg.startsWith('Unauthorized') ? 403 : 400;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}

