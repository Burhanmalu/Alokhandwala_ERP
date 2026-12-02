import { NextRequest, NextResponse } from 'next/server';
import { dbStore, DatabaseState } from '@/lib/db/store';
import { classifyDbError } from '@/lib/db/postgres';
import { ProjectAuditCategory, ProjectAuditService } from '@/lib/services/project-audit-service';
import { parseMultiParam } from '@/lib/filter-utils';

export const dynamic = 'force-dynamic';

const AUDIT_SLICES: (keyof DatabaseState)[] = [
  'projects',
  'activityEvents',
  'auditLogs',
];

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = Date.now();
  try {
    await dbStore.ensureSynced(false, AUDIT_SLICES);
    const { id } = await params;
    const state = dbStore.getState();

    const project = state.projects.find((p) => p.id === id || p.projectCode === id);
    if (!project) {
      return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const categories = parseMultiParam(searchParams, 'category').map((c) => c.toUpperCase());
    const sort = searchParams.get('sort') === 'oldest' ? 'oldest' : 'newest';
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const fromDate = searchParams.get('from') || '';
    const toDate = searchParams.get('to') || '';
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(5, Number(searchParams.get('limit') || 20)));

    let timeline = ProjectAuditService.buildProjectTimeline(state, project.id);

    if (categories.length > 0) {
      timeline = timeline.filter((e) => categories.includes(e.category));
    }
    if (fromDate) {
      timeline = timeline.filter((e) => e.eventDate >= fromDate);
    }
    if (toDate) {
      timeline = timeline.filter((e) => e.eventDate <= toDate);
    }
    if (q) {
      timeline = timeline.filter((e) => {
        const hay = [
          e.title,
          e.description,
          e.actorName,
          e.scaffoldingLabel,
          e.reference,
          e.eventType,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
    }

    timeline.sort((a, b) =>
      sort === 'oldest'
        ? a.eventAt.localeCompare(b.eventAt)
        : b.eventAt.localeCompare(a.eventAt)
    );

    const total = timeline.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * limit;
    const items = timeline.slice(startIdx, startIdx + limit);

    return NextResponse.json({
      success: true,
      total,
      page: safePage,
      limit,
      totalPages,
      data: items,
    });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(
      `[API /api/projects/[id]/audit] GET error (${Date.now() - startedAt}ms) [${classified.code}]:`,
      classified.message
    );
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message },
      { status: classified.isDbError ? classified.status : 500 }
    );
  }
}
