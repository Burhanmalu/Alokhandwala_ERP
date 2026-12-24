import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { classifyDbError } from '@/lib/db/postgres';
import { ReminderService } from '@/lib/services/reminder-service';
import { Notification } from '@/lib/schema';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

function filterNotificationsForViewer(
  notifications: Notification[],
  role?: string | null,
  userId?: string | null
): Notification[] {
  return notifications.filter((n) => {
    if (n.isDismissed) {
      return false;
    }
    if (n.userId && userId && n.userId !== userId) {
      return false;
    }
    if (role && role !== 'ADMIN' && n.roleTarget && n.roleTarget !== role) {
      return false;
    }
    return true;
  });
}

export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const auth = await requireApiAuth(req);
    if (!auth.ok) return auth.response;

    // Read-only fast path: sync only the notifications slice (avoids downloading large unrelated slices)
    await dbStore.ensureSynced(false, ['notifications']);

    // In serverless environments (where instrumentation interval is disabled),
    // trigger a non-blocking background reminder sync at most once every 5 minutes.
    if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
      ReminderService.triggerBackgroundSyncIfStale(5 * 60_000);
    }

    const { searchParams } = new URL(req.url);
    const role = auth.user.role === 'ADMIN' ? (searchParams.get('role') || auth.user.role) : auth.user.role;
    const userId = auth.user.role === 'ADMIN' ? (searchParams.get('userId') || auth.user.id) : auth.user.id;
    const limitParam = Number(searchParams.get('limit') || 150);
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(1, Math.trunc(limitParam)), 500) : 150;

    const allNotifications = dbStore.getNotifications();
    const filtered = filterNotificationsForViewer(allNotifications, role, userId);
    const unreadCount = filtered.filter((n) => !n.isRead).length;
    const notifications = filtered.slice(0, limit);

    const elapsed = Date.now() - startedAt;
    if (elapsed > 1000) {
      console.warn(`[API /api/notifications] Slow GET: ${elapsed}ms`);
    }

    return NextResponse.json({
      success: true,
      count: filtered.length,
      unreadCount,
      data: notifications,
    });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/notifications] GET error (${Date.now() - startedAt}ms) [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message || 'Failed to load notifications' },
      { status: classified.isDbError ? classified.status : 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const auth = await requireApiAuth(req);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const {
      notificationId,
      notificationIds,
      markAllRead,
      dismissAll,
      dismissSelected,
    } = body;
    const role = auth.user.role;
    const userId = auth.user.id;

    const idList: string[] = Array.isArray(notificationIds)
      ? notificationIds.map((x: any) => String(x)).filter(Boolean)
      : [];

    if (!markAllRead && !dismissAll && !dismissSelected && !notificationId && idList.length === 0) {
      return NextResponse.json(
        {
          success: false,
          code: 'BAD_REQUEST',
          error: 'notificationId, notificationIds, markAllRead, dismissSelected, or dismissAll is required.',
        },
        { status: 400 }
      );
    }

    if ((markAllRead || dismissAll || dismissSelected || idList.length > 0) && !role && !userId) {
      return NextResponse.json(
        {
          success: false,
          code: 'UNAUTHORIZED',
          error: 'Authorized user context is required for bulk notification actions.',
        },
        { status: 403 }
      );
    }

    let affectedCount = 0;
    await dbStore.transaction(
      (state) => {
        const now = new Date().toISOString();
        const visibleIds = new Set(
          filterNotificationsForViewer(state.notifications, role, userId).map((n) => n.id)
        );
        const selectedSet = new Set(idList);

        if (dismissAll) {
          state.notifications.forEach((n) => {
            if (visibleIds.has(n.id)) {
              n.isDismissed = true;
              n.isRead = true;
              n.dismissedAt = now;
              n.dismissedBy = userId || role || 'authorized-user';
              affectedCount += 1;
            }
          });
        } else if (dismissSelected && selectedSet.size > 0) {
          state.notifications.forEach((n) => {
            if (visibleIds.has(n.id) && selectedSet.has(n.id)) {
              n.isDismissed = true;
              n.isRead = true;
              n.dismissedAt = now;
              n.dismissedBy = userId || role || 'authorized-user';
              affectedCount += 1;
            }
          });
        } else if (markAllRead) {
          state.notifications.forEach((n) => {
            if (visibleIds.has(n.id) && !n.isRead) {
              n.isRead = true;
              affectedCount += 1;
            }
          });
        } else if (selectedSet.size > 0) {
          const nextRead = typeof body.isRead === 'boolean' ? body.isRead : true;
          state.notifications.forEach((n) => {
            if (visibleIds.has(n.id) && selectedSet.has(n.id)) {
              n.isRead = nextRead;
              affectedCount += 1;
            }
          });
        } else if (notificationId) {
          const notif = state.notifications.find((n) => n.id === notificationId && visibleIds.has(n.id));
          if (notif) {
            notif.isRead = typeof body.isRead === 'boolean' ? body.isRead : true;
            affectedCount = 1;
          }
        }
      },
      ['notifications']
    );

    const visible = filterNotificationsForViewer(dbStore.getNotifications(), role, userId);
    const unreadCount = visible.filter((n) => !n.isRead).length;
    return NextResponse.json({
      success: true,
      affectedCount,
      unreadCount,
      activeCount: visible.length,
      message: 'Notifications updated',
    });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/notifications] PATCH error (${Date.now() - startedAt}ms) [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message },
      { status: classified.status }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const notificationId = body.notificationId || searchParams.get('id');
    const notificationIds: string[] = Array.isArray(body.notificationIds)
      ? body.notificationIds.map((x: any) => String(x)).filter(Boolean)
      : [];
    const clearAll = Boolean(body.clearAll);
    const role = body.role || searchParams.get('role');
    const userId = body.userId || searchParams.get('userId');

    if (!notificationId && notificationIds.length === 0 && !clearAll) {
      return NextResponse.json(
        { success: false, error: 'notificationId, notificationIds, or clearAll is required' },
        { status: 400 }
      );
    }

    if ((clearAll || notificationIds.length > 0) && !role && !userId) {
      return NextResponse.json(
        { success: false, error: 'Authorized user context is required for bulk dismissal' },
        { status: 403 }
      );
    }

    let dismissedCount = 0;
    await dbStore.transaction(
      (state) => {
        const now = new Date().toISOString();
        const visibleIds = new Set(
          filterNotificationsForViewer(state.notifications, role, userId).map((n) => n.id)
        );
        const targetSet = new Set(
          notificationIds.length > 0
            ? notificationIds
            : notificationId
            ? [String(notificationId)]
            : []
        );

        state.notifications.forEach((n) => {
          if (!visibleIds.has(n.id)) return;
          if (clearAll || targetSet.has(n.id)) {
            n.isDismissed = true;
            n.isRead = true;
            n.dismissedAt = now;
            n.dismissedBy = userId || role || 'authorized-user';
            dismissedCount += 1;
          }
        });
      },
      ['notifications']
    );

    const visible = filterNotificationsForViewer(dbStore.getNotifications(), role, userId);
    const unreadCount = visible.filter((n) => !n.isRead).length;
    return NextResponse.json({
      success: true,
      dismissedCount,
      unreadCount,
      activeCount: visible.length,
      message: 'Notification(s) dismissed',
    });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/notifications] DELETE error (${Date.now() - startedAt}ms) [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message },
      { status: classified.status }
    );
  }
}
