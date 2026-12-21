'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  Info,
  Check,
  MapPin,
  Calendar,
  UserCheck,
  ArrowUpRight,
  Trash2,
  Search,
  MailOpen,
  Loader2,
  CheckSquare,
  Square,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/auth-context';
import { Notification } from '@/lib/schema';
import { formatDate, formatDateTime } from '@/lib/formatters';
import MultiSelectFilter from '@/components/ui/MultiSelectFilter';

type FilterTab = 'ALL' | 'UNREAD' | 'READ' | 'CRITICAL' | 'WARNINGS';

export default function NotificationsPage() {
  const router = useRouter();
  const { currentUser } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedFilters, setSelectedFilters] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  useEffect(() => {
    if (currentUser && currentUser.role !== 'ADMIN') {
      if (currentUser.role === 'SUPERVISOR') {
        router.replace('/sites/new');
      } else {
        router.replace('/projects');
      }
    }
  }, [currentUser, router]);

  useEffect(() => {
    if (!currentUser?.id) return;
    fetchNotifications();
  }, [currentUser?.id, currentUser?.role]);

  const fetchNotifications = async () => {
    setError(null);
    try {
      const params = new URLSearchParams();
      if (currentUser?.role) params.set('role', currentUser.role);
      if (currentUser?.id) params.set('userId', currentUser.id);
      const res = await fetch(`/api/notifications?${params.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to load notifications');
      }
      setNotifications(json.data || []);
    } catch (e: any) {
      setError(e.message || 'Unable to load notifications');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (bulkProcessing || unreadCount === 0) return;
    setError(null);
    setFeedbackBanner(null);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          markAllRead: true,
          role: currentUser?.role,
          userId: currentUser?.id,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to mark all notifications as read');
      }
      await fetchNotifications();
      window.dispatchEvent(new Event('notifications-updated'));
      setFeedbackBanner('All notifications marked as read.');
    } catch (e: any) {
      setError(e.message || 'Unable to mark notifications as read');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkMarkSelectedRead = async () => {
    if (bulkProcessing || selectedIds.length === 0) return;
    setError(null);
    setFeedbackBanner(null);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notificationIds: selectedIds,
          isRead: true,
          role: currentUser?.role,
          userId: currentUser?.id,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to mark selected notifications as read');
      }
      const count = selectedIds.length;
      setSelectedIds([]);
      await fetchNotifications();
      window.dispatchEvent(new Event('notifications-updated'));
      setFeedbackBanner(`${count} selected notification(s) marked as read.`);
    } catch (e: any) {
      setError(e.message || 'Unable to mark selected notifications as read');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkDismissSelected = async () => {
    if (bulkProcessing || selectedIds.length === 0) return;
    setError(null);
    setFeedbackBanner(null);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dismissSelected: true,
          notificationIds: selectedIds,
          role: currentUser?.role,
          userId: currentUser?.id,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to dismiss selected notifications');
      }
      const count = selectedIds.length;
      setSelectedIds([]);
      await fetchNotifications();
      window.dispatchEvent(new Event('notifications-updated'));
      setFeedbackBanner(`${count} selected notification(s) dismissed.`);
    } catch (e: any) {
      setError(e.message || 'Unable to dismiss selected notifications');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleClearAllNotifications = async () => {
    if (bulkProcessing || notifications.length === 0) return;
    setError(null);
    setFeedbackBanner(null);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dismissAll: true,
          role: currentUser?.role,
          userId: currentUser?.id,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to clear all notifications');
      }
      setSelectedIds([]);
      setClearConfirmOpen(false);
      await fetchNotifications();
      window.dispatchEvent(new Event('notifications-updated'));
      setFeedbackBanner('All active notifications have been cleared.');
    } catch (e: any) {
      setError(e.message || 'Unable to clear all notifications');
    } finally {
      setBulkProcessing(false);
    }
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleRead = async (n: Notification) => {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        notificationId: n.id,
        isRead: !n.isRead,
        role: currentUser?.role,
        userId: currentUser?.id,
      }),
    });
    await fetchNotifications();
    window.dispatchEvent(new Event('notifications-updated'));
  };

  const handleDeleteNotification = async (id: string) => {
    setError(null);
    try {
      const res = await fetch('/api/notifications', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notificationId: id,
          role: currentUser?.role,
          userId: currentUser?.id,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to dismiss notification');
      }
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      window.dispatchEvent(new Event('notifications-updated'));
    } catch (e: any) {
      setError(e.message || 'Unable to dismiss notification');
    }
  };

  const handleOpenNotification = async (n: Notification) => {
    if (!n.isRead) {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notificationId: n.id,
          isRead: true,
          role: currentUser?.role,
          userId: currentUser?.id,
        }),
      }).catch(() => {});
      window.dispatchEvent(new Event('notifications-updated'));
    }
    if (n.entityType === 'PROJECT' && n.entityId) {
      router.push(`/projects/${n.entityId}`);
    } else {
      fetchNotifications();
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const readCount = notifications.filter((n) => n.isRead).length;
  const criticalCount = notifications.filter((n) => n.type === 'URGENT').length;
  const warningCount = notifications.filter((n) => n.type === 'WARNING').length;

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((n) => {
      if (selectedFilters.length > 0) {
        const matchesAny = selectedFilters.some((f) => {
          if (f === 'UNREAD') return !n.isRead;
          if (f === 'READ') return Boolean(n.isRead);
          if (f === 'CRITICAL') return n.type === 'URGENT';
          if (f === 'WARNINGS') return n.type === 'WARNING';
          return false;
        });
        if (!matchesAny) return false;
      }

      if (!q) return true;
      const hay = [n.title, n.message, n.projectCode, n.supervisorName, n.siteAddress]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [notifications, selectedFilters, searchQuery]);

  const tabs: { key: FilterTab; label: string; count: number }[] = [
    { key: 'ALL', label: 'All Notifications', count: notifications.length },
    { key: 'UNREAD', label: 'Unread', count: unreadCount },
    { key: 'READ', label: 'Read', count: readCount },
    { key: 'CRITICAL', label: 'Critical', count: criticalCount },
    { key: 'WARNINGS', label: 'Warnings', count: warningCount },
  ];

  return (
    <div className="max-w-[1500px] w-full mx-auto min-w-0 space-y-4">
      {/* Header Banner */}
      <div className="bg-[#24160c] text-white px-4 sm:px-5 py-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[#3a2517]">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-widest text-[#c79e7c] font-semibold">
            Alerts &amp; Scheduled Reminders
          </p>
          <h1 className="text-lg sm:text-xl font-bold text-white flex flex-wrap items-center gap-2 mt-0.5">
            <Bell className="w-5 h-5 text-[#c79e7c] shrink-0" />
            <span>Notification Center</span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[#f3c669] text-[#24160c]">
                {unreadCount} Unread
              </span>
            )}
          </h1>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={bulkProcessing || unreadCount === 0}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#24160c] bg-[#fbf9f5] border border-[#d6c7b2] rounded-lg hover:bg-[#f3ebe1] transition w-full sm:w-auto min-h-[40px] shrink-0 cursor-pointer disabled:opacity-50"
          >
            {bulkProcessing ? <Loader2 className="w-4 h-4 animate-spin text-[#8f6541]" /> : <Check className="w-4 h-4 text-[#8f6541]" />}
            <span>Mark All as Read</span>
          </button>

          <button
            type="button"
            onClick={() => setClearConfirmOpen(true)}
            disabled={bulkProcessing || notifications.length === 0}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-100 bg-[#6b1d2f] hover:bg-[#82243a] border border-[#8f2d43] rounded-lg transition w-full sm:w-auto min-h-[40px] shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear All</span>
          </button>
        </div>
      </div>

      {/* Multi-Select Filter, Search & Selection Bar */}
      <div className="bg-white p-3 rounded-xl border border-[#e5dac8] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9c826e]">Filter:</span>
            <div className="w-full sm:w-60">
              <MultiSelectFilter
                placeholder={`All Notifications (${notifications.length})`}
                options={tabs.filter((t) => t.key !== 'ALL').map((t) => ({
                  value: t.key,
                  label: t.label,
                  count: t.count,
                }))}
                selectedValues={selectedFilters}
                onChange={setSelectedFilters}
                searchableThreshold={99}
              />
            </div>
          </div>

          {filteredNotifications.length > 0 && (
            <button
              type="button"
              disabled={bulkProcessing}
              onClick={() => {
                const visibleIds = filteredNotifications.map((n) => n.id);
                const allSelected = visibleIds.every((id) => selectedIds.includes(id));
                setSelectedIds(allSelected ? [] : visibleIds);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#4d301c] bg-[#fbf9f5] hover:bg-[#f3ebe1] border border-[#d6c7b2] rounded-lg transition cursor-pointer min-h-[40px] sm:min-h-0"
            >
              {filteredNotifications.every((n) => selectedIds.includes(n.id)) ? (
                <CheckSquare className="w-4 h-4 text-[#8f6541]" />
              ) : (
                <Square className="w-4 h-4 text-[#8f6541]" />
              )}
              <span>
                {filteredNotifications.every((n) => selectedIds.includes(n.id))
                  ? 'Deselect All'
                  : `Select All (${filteredNotifications.length})`}
              </span>
            </button>
          )}
        </div>

        {selectedIds.length > 0 && (
          <div className="p-2.5 bg-[#fbf7f0] border border-[#c79e7c] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#24160c]">
              {selectedIds.length} Selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={handleBulkMarkSelectedRead}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#24160c] hover:bg-[#382315] text-[#f3c669] rounded-md text-xs font-bold transition cursor-pointer min-h-[38px] disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Mark as Read</span>
              </button>
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={handleBulkDismissSelected}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 rounded-md text-xs font-bold transition cursor-pointer min-h-[38px] disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Dismiss Selected</span>
              </button>
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={() => setSelectedIds([])}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-white hover:bg-stone-50 text-stone-700 border border-[#d6c7b2] rounded-md text-xs font-semibold transition cursor-pointer min-h-[38px]"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        )}

        <div className="relative">
          <Search className="w-4 h-4 text-[#9c826e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, project ID, message, or supervisor..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#fbf9f5] border border-[#d6c7b2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8c5e39]/20 focus:border-[#8c5e39] text-[#24160c]"
          />
        </div>
      </div>

      {feedbackBanner && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold rounded-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-300 text-rose-800 text-xs font-semibold rounded-xl flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Notification List */}
      <div className="space-y-2.5">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#7d6553]">Loading notifications...</div>
        ) : filteredNotifications.length === 0 ? (
          <div className="p-8 sm:p-10 bg-white rounded-xl border border-[#e5dac8] text-center space-y-2">
            <div className="w-11 h-11 rounded-full bg-[#fbf7f0] border border-[#ebdcc9] flex items-center justify-center mx-auto">
              <Bell className="w-5 h-5 text-[#8f6541]" />
            </div>
            <h2 className="text-sm font-bold text-[#24160c]">No Matching Notifications</h2>
            <p className="text-xs text-[#7d6553] max-w-sm mx-auto">
              You&apos;re all caught up or no notifications match the selected filter.
            </p>
          </div>
        ) : (
          filteredNotifications.map((n) => {
            const isProjectLink = n.entityType === 'PROJECT' && Boolean(n.entityId);
            const isCritical = n.type === 'URGENT';
            const isWarning = n.type === 'WARNING';

            return (
              <div
                key={n.id}
                onClick={() => isProjectLink && handleOpenNotification(n)}
                className={`p-3.5 sm:p-4 rounded-xl border transition flex flex-col lg:flex-row lg:items-start justify-between gap-3 ${
                  isProjectLink ? 'cursor-pointer hover:border-[#8f6541]' : ''
                } ${
                  n.isRead
                    ? 'bg-white border-[#e5dac8] text-[#574830]'
                    : 'bg-[#fbf7f0] border-[#c79e7c] text-[#24160c] shadow-2xs'
                }`}
              >
                <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    aria-label={selectedIds.includes(n.id) ? 'Deselect notification' : 'Select notification'}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelectId(n.id);
                    }}
                    className="mt-0.5 p-1 -ml-1 rounded text-[#8f6541] hover:bg-[#f0e8db] shrink-0 cursor-pointer min-w-[32px] min-h-[32px] flex items-center justify-center"
                  >
                    {selectedIds.includes(n.id) ? (
                      <CheckSquare className="w-4 h-4 text-[#24160c]" />
                    ) : (
                      <Square className="w-4 h-4 text-[#9c826e]" />
                    )}
                  </button>
                  <div className="mt-0.5 shrink-0">
                    {isCritical ? (
                      <AlertTriangle className="w-5 h-5 text-[#6b1d2f]" />
                    ) : isWarning ? (
                      <AlertTriangle className="w-5 h-5 text-amber-600" />
                    ) : n.type === 'SUCCESS' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Info className="w-5 h-5 text-[#8f6541]" />
                    )}
                  </div>
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                      <h3 className="font-bold text-xs sm:text-sm text-[#24160c] break-words">{n.title}</h3>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                          isCritical
                            ? 'bg-[#6b1d2f] text-white'
                            : isWarning
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-stone-100 text-stone-700 border border-stone-200'
                        }`}
                      >
                        {isCritical ? 'Critical' : isWarning ? 'Warning' : 'Info'}
                      </span>
                      {!n.isRead && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#24160c] text-[#f3c669] text-[9px] font-bold uppercase tracking-wider">
                          Unread
                        </span>
                      )}
                      {n.projectCode && (
                        <span className="px-2 py-0.5 rounded bg-white border border-[#d6c7b2] font-mono text-[10px] font-bold text-[#24160c]">
                          {n.projectCode}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#4d301c] leading-relaxed break-words">{n.message}</p>

                    {(n.siteAddress || n.installationDate || n.removalDate || n.remainingDays !== undefined || n.supervisorName) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#7d6553] pt-0.5">
                        {n.installationDate && (
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#24160c]">
                            <Calendar className="w-3 h-3 text-[#8f6541]" />
                            Install: {formatDate(n.installationDate)}
                          </span>
                        )}
                        {n.removalDate && (
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#24160c]">
                            <Calendar className="w-3 h-3 text-[#8f6541]" />
                            Removal: {formatDate(n.removalDate)}
                          </span>
                        )}
                        {n.remainingDays !== undefined && (
                          <span
                            className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border ${
                              n.remainingDays < 0
                                ? 'bg-rose-50 text-rose-800 border-rose-300'
                                : n.remainingDays <= 1
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {n.remainingDays < 0
                              ? `${Math.abs(n.remainingDays)}d Overdue`
                              : n.remainingDays === 0
                              ? 'Expires Today'
                              : `${n.remainingDays}d Remaining`}
                          </span>
                        )}
                        {n.siteAddress && (
                          <span className="inline-flex items-center gap-1 break-words">
                            <MapPin className="w-3 h-3 text-[#8f6541] shrink-0" />
                            <span>{n.siteAddress}</span>
                          </span>
                        )}
                        {n.supervisorName && (
                          <span className="inline-flex items-center gap-1">
                            <UserCheck className="w-3 h-3 text-[#8f6541]" />
                            Supervisor: {n.supervisorName}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#9c826e] font-mono">
                      <span>{formatDateTime(n.createdAt)}</span>
                      {n.roleTarget && (
                        <span className="px-1.5 py-0.2 rounded bg-[#f7f2eb] text-[#714f36] border border-[#ebdcc9] uppercase">
                          Target: {n.roleTarget}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions: tap-friendly & wraps cleanly on mobile */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 pt-1 lg:pt-0">
                  {isProjectLink && (
                    <Link
                      href={`/projects/${n.entityId}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!n.isRead) {
                          handleToggleRead(n);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 text-[11px] font-bold text-[#f3c669] bg-[#24160c] hover:bg-[#382315] rounded-md transition min-h-[36px]"
                    >
                      <span>View Project</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleRead(n);
                    }}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 text-[11px] font-semibold text-[#574830] hover:text-[#24160c] bg-white border border-[#d6c7b2] rounded-md hover:bg-[#faf6ee] transition cursor-pointer min-h-[36px]"
                  >
                    <MailOpen className="w-3.5 h-3.5 text-[#8f6541]" />
                    <span>{n.isRead ? 'Mark Unread' : 'Mark Read'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteNotification(n.id);
                    }}
                    title="Dismiss notification"
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 text-[11px] font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-md transition cursor-pointer min-h-[36px]"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-700" />
                    <span>Dismiss</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
      {/* Clear All Confirmation Modal */}
      {clearConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-[#140b06]/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="fixed inset-0" onClick={() => !bulkProcessing && setClearConfirmOpen(false)} />
          <div className="relative z-10 w-full max-w-md bg-white rounded-xl border border-[#d6c7b2] shadow-2xl overflow-hidden text-xs">
            <div className="bg-[#24160c] px-5 py-3.5 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Clear All Notifications</h3>
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={() => setClearConfirmOpen(false)}
                className="p-1 text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2 text-[#24160c]">
              <p className="text-sm font-medium leading-relaxed">
                Are you sure you want to clear all notifications? They will be removed from your active notification list.
              </p>
              <p className="text-[11px] text-[#7d6553]">
                Historical records remain preserved in the database for audit purposes.
              </p>
            </div>
            <div className="px-5 py-3.5 bg-[#fbf9f5] border-t border-[#e8decb] flex justify-end gap-2">
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={() => setClearConfirmOpen(false)}
                className="px-4 py-2 bg-white border border-[#d6c7b2] rounded-md font-semibold text-stone-700 cursor-pointer min-h-[38px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={handleClearAllNotifications}
                className="px-4 py-2 bg-[#6b1d2f] hover:bg-[#82243a] text-white rounded-md font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-[38px] disabled:opacity-50"
              >
                {bulkProcessing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{bulkProcessing ? 'Clearing...' : 'Confirm Clear All'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
