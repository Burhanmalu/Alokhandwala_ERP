'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Notification } from '@/lib/schema';
import { useAuth } from '@/lib/auth/auth-context';

interface NotificationContextValue {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue>({
  notifications: [],
  unreadCount: 0,
  loading: false,
  refreshNotifications: async () => {},
});

const POLL_INTERVAL_MS = 30_000;
const FOCUS_THROTTLE_MS = 5_000;

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { currentUser, isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const lastFetchedAtRef = useRef<number>(0);

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated || !currentUser?.id) return;

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (currentUser.role) params.set('role', currentUser.role);
      if (currentUser.id) params.set('userId', currentUser.id);

      const res = await fetch(`/api/notifications?${params.toString()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) return;
      const json = await res.json();
      if (!json.success || !Array.isArray(json.data)) return;

      lastFetchedAtRef.current = Date.now();
      setNotifications(json.data);
      setUnreadCount(
        typeof json.unreadCount === 'number'
          ? json.unreadCount
          : json.data.filter((n: Notification) => !n.isRead).length
      );
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        // Ignore transient network errors
      }
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, [isAuthenticated, currentUser?.id, currentUser?.role]);

  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    void refreshNotifications();

    const timer = setInterval(() => {
      void refreshNotifications();
    }, POLL_INTERVAL_MS);

    const onFocus = () => {
      if (Date.now() - lastFetchedAtRef.current >= FOCUS_THROTTLE_MS) {
        void refreshNotifications();
      }
    };
    const onUpdated = () => {
      void refreshNotifications();
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener('notifications-updated', onUpdated);

    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('notifications-updated', onUpdated);
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [isAuthenticated, currentUser?.id, refreshNotifications]);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        refreshNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}

