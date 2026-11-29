import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { classifyDbError } from '@/lib/db/postgres';
import { ReminderService } from '@/lib/services/reminder-service';
import { Notification } from '@/lib/schema';

export const dynamic = 'force-dynamic';

function filterNotificationsForViewer(
  notifications: Notification[],
  role?: string | null,
  userId?: string | null
): Notification[] {
  return notifications.filter((n) => {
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
    // Read-only fast path: sync only the notifications slice (avoids downloading large unrelated slices)
    await dbStore.ensureSynced(false, ['notifications']);

    // In serverless environments (where instrumentation interval is disabled),
    // trigger a non-blocking background reminder sync at most once every 5 minutes.
    if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
      ReminderService.triggerBackgroundSyncIfStale(5 * 60_000);
    }

    const { searchParams } = new URL(req.url);
    const role = searchParams.get('role');
    const userId = searchParams.get('userId');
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
    const body = await req.json();
    const { notificationId, markAllRead, role, userId } = body;

    if (!markAllRead && !notificationId) {
      return NextResponse.json(
        { success: false, code: 'BAD_REQUEST', error: 'notificationId or markAllRead is required.' },
        { status: 400 }
      );
    }

    await dbStore.transaction(
      (state) => {
        if (markAllRead) {
          const visibleIds = new Set(
            filterNotificationsForViewer(state.notifications, role, userId).map((n) => n.id)
          );
          state.notifications.forEach((n) => {
            if (visibleIds.has(n.id)) {
              n.isRead = true;
            }
          });
        } else if (notificationId) {
          const notif = state.notifications.find((n) => n.id === notificationId);
          if (notif) {
            notif.isRead = typeof body.isRead === 'boolean' ? body.isRead : true;
          }
        }
      },
      ['notifications']
    );

    const visible = filterNotificationsForViewer(dbStore.getNotifications(), role, userId);
    const unreadCount = visible.filter((n) => !n.isRead).length;
    return NextResponse.json({ success: true, unreadCount, message: 'Notifications updated' });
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
    const role = body.role || searchParams.get('role');
    const userId = body.userId || searchParams.get('userId');

    if (!notificationId) {
      return NextResponse.json({ success: false, error: 'notificationId is required' }, { status: 400 });
    }

    await dbStore.transaction(
      (state) => {
        state.notifications = state.notifications.filter((n) => n.id !== notificationId);
      },
      ['notifications']
    );

    const visible = filterNotificationsForViewer(dbStore.getNotifications(), role, userId);
    const unreadCount = visible.filter((n) => !n.isRead).length;
    return NextResponse.json({ success: true, unreadCount, message: 'Notification deleted' });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/notifications] DELETE error (${Date.now() - startedAt}ms) [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message },
      { status: classified.status }
    );
  }
}
