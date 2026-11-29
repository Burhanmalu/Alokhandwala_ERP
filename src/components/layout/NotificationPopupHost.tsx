'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, AlertTriangle, ExternalLink, Info, X } from 'lucide-react';
import { Notification } from '@/lib/schema';
import { useAuth } from '@/lib/auth/auth-context';
import { useNotifications } from '@/components/layout/NotificationContext';

const DISMISSED_STORAGE_KEY = 'alokhandwala_dismissed_notif_popups';

function getAutoHideMs(type?: Notification['type']): number {
  if (type === 'URGENT') return 10_000;
  if (type === 'WARNING') return 8_000;
  return 6_000;
}

function getPriorityRank(type?: Notification['type']): number {
  if (type === 'URGENT') return 0;
  if (type === 'WARNING') return 1;
  return 2;
}

function readDismissedSet(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(DISMISSED_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

function persistDismissedSet(set: Set<string>) {
  if (typeof window === 'undefined') return;
  try {
    const arr = Array.from(set).slice(-250);
    localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage quota errors
  }
}

export function NotificationPopupHost() {
  const router = useRouter();
  const { currentUser, isAuthenticated } = useAuth();
  const { notifications } = useNotifications();
  const [activeToasts, setActiveToasts] = useState<Notification[]>([]);
  const [queueCount, setQueueCount] = useState(0);
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  const queueRef = useRef<Notification[]>([]);
  const shownInSessionRef = useRef<Set<string>>(new Set());
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    const updateViewport = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  const maxVisible = isMobileViewport ? 1 : 2;

  const scheduleAutoHide = useCallback(
    (notif: Notification, onExpire: (id: string) => void) => {
      if (timersRef.current.has(notif.id)) return;
      const timer = setTimeout(() => {
        timersRef.current.delete(notif.id);
        onExpire(notif.id);
      }, getAutoHideMs(notif.type));
      timersRef.current.set(notif.id, timer);
    },
    []
  );

  const promoteFromQueue = useCallback(
    (prevActive: Notification[], limit: number): Notification[] => {
      const nextActive = [...prevActive];
      while (nextActive.length < limit && queueRef.current.length > 0) {
        const nextItem = queueRef.current.shift()!;
        if (!nextActive.some((t) => t.id === nextItem.id)) {
          nextActive.push(nextItem);
        }
      }
      setQueueCount(queueRef.current.length);
      return nextActive;
    },
    []
  );

  const removeToast = useCallback(
    (id: string, rememberPermanent = true) => {
      const existingTimer = timersRef.current.get(id);
      if (existingTimer) {
        clearTimeout(existingTimer);
        timersRef.current.delete(id);
      }
      if (rememberPermanent) {
        const dismissed = readDismissedSet();
        dismissed.add(id);
        persistDismissedSet(dismissed);
      }
      setActiveToasts((prev) => {
        const filtered = prev.filter((p) => p.id !== id);
        return promoteFromQueue(filtered, maxVisible);
      });
    },
    [maxVisible, promoteFromQueue]
  );

  // Schedule auto-hide for any active toast that doesn't have a timer yet
  useEffect(() => {
    activeToasts.forEach((toast) => {
      scheduleAutoHide(toast, (id) => removeToast(id, false));
    });
  }, [activeToasts, scheduleAutoHide, removeToast]);

  // Trim active toasts back to queue if viewport shrinks to mobile
  useEffect(() => {
    setActiveToasts((prev) => {
      if (prev.length <= maxVisible) {
        return promoteFromQueue(prev, maxVisible);
      }
      const kept = prev.slice(0, maxVisible);
      const overflow = prev.slice(maxVisible);
      overflow.forEach((item) => {
        const t = timersRef.current.get(item.id);
        if (t) {
          clearTimeout(t);
          timersRef.current.delete(item.id);
        }
      });
      queueRef.current = [...overflow, ...queueRef.current];
      setQueueCount(queueRef.current.length);
      return kept;
    });
  }, [maxVisible, promoteFromQueue]);

  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;
    if (currentUser.role !== 'ADMIN' && currentUser.role !== 'SUPERVISOR') return;
    if (!Array.isArray(notifications) || notifications.length === 0) return;

    const dismissed = readDismissedSet();
    const freshUnread: Notification[] = [];

    for (const n of notifications) {
      if (n.isRead) continue;
      if (dismissed.has(n.id)) continue;
      if (shownInSessionRef.current.has(n.id)) continue;
      if (queueRef.current.some((q) => q.id === n.id)) continue;
      freshUnread.push(n);
    }

    if (freshUnread.length > 0) {
      freshUnread.sort((a, b) => {
        const pDiff = getPriorityRank(a.type) - getPriorityRank(b.type);
        if (pDiff !== 0) return pDiff;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

      freshUnread.forEach((n) => shownInSessionRef.current.add(n.id));
      queueRef.current = [...queueRef.current, ...freshUnread];

      setActiveToasts((prev) => promoteFromQueue(prev, maxVisible));
    }
  }, [isAuthenticated, currentUser?.id, currentUser?.role, notifications, maxVisible, promoteFromQueue]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current.clear();
    };
  }, []);

  const handleViewNotification = async (notif: Notification) => {
    removeToast(notif.id, true);
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notificationId: notif.id,
          isRead: true,
          role: currentUser?.role,
          userId: currentUser?.id,
        }),
      });
      window.dispatchEvent(new Event('notifications-updated'));
    } catch {
      // Non-blocking
    }

    if (notif.entityType === 'PROJECT' && notif.entityId) {
      router.push(`/projects/${notif.entityId}`);
    } else {
      router.push('/notifications');
    }
  };

  if (activeToasts.length === 0) return null;

  return (
    <div
      className="fixed top-16 left-3 right-3 md:top-20 md:right-5 md:left-auto md:w-[360px] md:max-w-sm z-40 flex flex-col gap-2 pointer-events-none"
      aria-live="polite"
    >
      {activeToasts.map((notif) => {
        const isUrgent = notif.type === 'URGENT';
        const isWarning = notif.type === 'WARNING';
        const priorityLabel = isUrgent ? 'Critical' : isWarning ? 'Warning' : 'Info';

        return (
          <div
            key={notif.id}
            onMouseEnter={() => {
              const t = timersRef.current.get(notif.id);
              if (t) {
                clearTimeout(t);
                timersRef.current.delete(notif.id);
              }
            }}
            onMouseLeave={() => scheduleAutoHide(notif, (id) => removeToast(id, false))}
            className={`pointer-events-auto bg-white rounded-lg border shadow-lg overflow-hidden animate-in slide-in-from-top-2 fade-in duration-200 ${
              isUrgent
                ? 'border-[#6b1d2f]/60'
                : isWarning
                ? 'border-[#c79e7c]'
                : 'border-[#d6c7b2]'
            }`}
          >
            {/* Compact Header */}
            <div
              className={`px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] ${
                isUrgent
                  ? 'bg-[#6b1d2f] text-white'
                  : isWarning
                  ? 'bg-[#24160c] text-[#f3c669]'
                  : 'bg-[#382315] text-[#fdf8f4]'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {isUrgent || isWarning ? (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Info className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="font-bold truncate">{notif.title}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider shrink-0 ${
                    isUrgent
                      ? 'bg-white/20 text-white'
                      : isWarning
                      ? 'bg-[#f3c669]/20 text-[#f3c669]'
                      : 'bg-white/15 text-[#f7f2eb]'
                  }`}
                >
                  {priorityLabel}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {queueCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-black/25 text-[9px] font-mono font-bold">
                    +{queueCount}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => removeToast(notif.id, true)}
                  aria-label="Dismiss notification"
                  className="p-1 -mr-1 rounded text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Compact Body */}
            <div className="px-3 py-2 bg-[#fbf9f5] space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                {notif.projectCode ? (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-white border border-[#e5dac8] font-mono font-bold text-[10px] text-[#4d301c]">
                    Project: {notif.projectCode}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#7d6553]">
                    <Bell className="w-3 h-3" />
                    System Alert
                  </span>
                )}
              </div>

              <p className="text-[11px] text-[#24160c] leading-snug line-clamp-2 break-words">
                {notif.message}
              </p>

              <div className="flex items-center justify-end gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => removeToast(notif.id, true)}
                  className="px-2.5 py-1 rounded border border-[#d6c7b2] bg-white hover:bg-[#f4ece1] text-[#4d301c] font-semibold text-[11px] transition cursor-pointer"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={() => handleViewNotification(notif)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#24160c] hover:bg-[#382315] text-[#f3c669] font-bold text-[11px] transition cursor-pointer"
                >
                  <span>{notif.entityType === 'PROJECT' && notif.entityId ? 'View Project' : 'Open'}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
