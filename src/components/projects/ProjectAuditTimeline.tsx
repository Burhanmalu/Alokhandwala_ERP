'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { formatDate, formatDateTime, formatINR } from '@/lib/formatters';
import type { ProjectAuditCategory, ProjectAuditEventItem } from '@/lib/services/project-audit-service';
import MultiSelectFilter from '@/components/ui/MultiSelectFilter';
import { useAuth } from '@/lib/auth/auth-context';

interface Props {
  projectId: string;
  refreshKey?: string | number;
  onUndoSuccess?: () => void;
}

const CATEGORIES: Array<{ value: 'ALL' | ProjectAuditCategory; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'PROJECT', label: 'Project' },
  { value: 'PAYMENT', label: 'Payment' },
  { value: 'BUFFER_PERIOD', label: 'Buffer Period' },
  { value: 'EXTRA_RENTAL', label: 'Extra Rental' },
  { value: 'INSTALLATION', label: 'Installation' },
  { value: 'DISMANTLING', label: 'Dismantling' },
  { value: 'STATUS_UPDATE', label: 'Status Update' },
  { value: 'GENERAL', label: 'General' },
];

const CATEGORY_BADGE: Record<ProjectAuditCategory, { label: string; cls: string }> = {
  PROJECT: { label: 'Project', cls: 'bg-[#24160c] text-[#f3c669]' },
  QUOTATION: { label: 'Quotation', cls: 'bg-indigo-100 text-indigo-800 border border-indigo-200' },
  PAYMENT: { label: 'Payment', cls: 'bg-emerald-100 text-emerald-800 border border-emerald-200' },
  BUFFER_PERIOD: { label: 'Buffer Period', cls: 'bg-amber-100 text-amber-900 border border-amber-200' },
  EXTRA_RENTAL: { label: 'Extra Rental', cls: 'bg-[#6b1d2f]/10 text-[#6b1d2f] border border-[#6b1d2f]/25' },
  INSTALLATION: { label: 'Installation', cls: 'bg-sky-100 text-sky-800 border border-sky-200' },
  CHALLAN: { label: 'Challan', cls: 'bg-purple-100 text-purple-800 border border-purple-200' },
  DISMANTLING: { label: 'Dismantling', cls: 'bg-orange-100 text-orange-800 border border-orange-200' },
  STATUS_UPDATE: { label: 'Status Update', cls: 'bg-stone-200 text-stone-800 border border-stone-300' },
  GENERAL: { label: 'General', cls: 'bg-[#faf6ee] text-[#714f36] border border-[#e5dac8]' },
};

export default function ProjectAuditTimeline({ projectId, refreshKey, onUndoSuccess }: Props) {
  const { can } = useAuth();
  const [events, setEvents] = useState<ProjectAuditEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [undoTarget, setUndoTarget] = useState<ProjectAuditEventItem | null>(null);
  const [undoReason, setUndoReason] = useState('');
  const [undoError, setUndoError] = useState<string | null>(null);
  const [submittingUndo, setSubmittingUndo] = useState(false);

  const handleConfirmUndo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!undoTarget || !undoTarget.undoTargetType || !undoTarget.undoTargetId || submittingUndo) return;
    if (!undoReason.trim()) {
      setUndoError('Please enter a reason for undoing this action.');
      return;
    }
    setSubmittingUndo(true);
    setUndoError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/audit/undo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: undoTarget.id,
          undoTargetType: undoTarget.undoTargetType,
          undoTargetId: undoTarget.undoTargetId,
          reason: undoReason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to undo audit event.');
      }
      setUndoTarget(null);
      setUndoReason('');
      await fetchAudit();
      onUndoSuccess?.();
    } catch (err: any) {
      setUndoError(err?.message || 'Unable to undo this event.');
    } finally {
      setSubmittingUndo(false);
    }
  };

  const fetchAudit = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        category: categories.length > 0 ? categories.join(',') : 'ALL',
        sort,
        page: String(page),
        limit: '20',
      });
      if (searchQuery) params.set('q', searchQuery);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);

      const res = await fetch(`/api/projects/${projectId}/audit?${params.toString()}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to load Project Audit');
      }
      setEvents(Array.isArray(json.data) ? json.data : []);
      setTotal(Number(json.total) || 0);
      setTotalPages(Math.max(1, Number(json.totalPages) || 1));
    } catch (err: any) {
      setError(err.message || 'Unable to load Project Audit.');
    } finally {
      setLoading(false);
    }
  }, [projectId, categories, sort, page, searchQuery, fromDate, toDate]);

  useEffect(() => {
    void fetchAudit();
  }, [fetchAudit, refreshKey]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Group events by eventDate preserving order without duplicate date headers
  const groupedByDateMap = new Map<string, ProjectAuditEventItem[]>();
  for (const ev of events) {
    const existing = groupedByDateMap.get(ev.eventDate);
    if (existing) {
      existing.push(ev);
    } else {
      groupedByDateMap.set(ev.eventDate, [ev]);
    }
  }
  const groupedByDate = Array.from(groupedByDateMap.entries()).map(([date, items]) => ({
    date,
    items,
  }));

  return (
    <div className="bg-white p-5 rounded-lg border border-[#e8decb] shadow-2xs space-y-4">
      {/* Header (No Add Payment button) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0e8db] pb-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-[#24160c] text-[#f3c669] flex items-center justify-center">
            <History className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#24160c] uppercase tracking-wider">
              PROJECT AUDIT
            </h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Complete chronological timeline of project creation, payments, buffer periods, extra rentals, installation, dismantling &amp; status updates ({total} events)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setSort((s) => (s === 'newest' ? 'oldest' : 'newest'));
            setPage(1);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#d6c7b2] bg-[#faf6ee] hover:bg-[#f4ece1] text-[#24160c] text-xs font-bold cursor-pointer"
        >
          <ArrowDownUp className="w-3.5 h-3.5 text-[#8c5e39]" />
          <span>{sort === 'newest' ? 'Newest First' : 'Oldest First'}</span>
        </button>
      </div>

      {/* Filters: Search & Date Range */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearchQuery(searchInput.trim());
            setPage(1);
          }}
          className="md:col-span-2 relative flex gap-1.5"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search event, ref, scaffolding, challan, user..."
              className="w-full pl-8 pr-3 py-1.5 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-xs text-[#24160c] focus:bg-white focus:outline-none focus:border-[#8c5e39]"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 rounded-md bg-[#24160c] text-[#f3c669] font-bold text-xs cursor-pointer"
          >
            Search
          </button>
        </form>

        <div className="flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-stone-400 shrink-0" />
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            aria-label="From date"
            className="w-full px-2 py-1.5 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-mono text-[11px]"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-stone-400 shrink-0">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            aria-label="To date"
            className="w-full px-2 py-1.5 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-mono text-[11px]"
          />
        </div>
      </div>

      {/* Category Multi-Select Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9c826e]">Categories:</span>
        <div className="w-60">
          <MultiSelectFilter
            placeholder="All Categories"
            options={CATEGORIES.filter((c) => c.value !== 'ALL').map((c) => ({
              value: c.value,
              label: c.label,
            }))}
            selectedValues={categories}
            onChange={(next) => {
              setCategories(next);
              setPage(1);
            }}
            searchableThreshold={99}
          />
        </div>
      </div>

      {/* Error State (never shows fake empty timeline) */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-300 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchAudit()}
            className="inline-flex items-center gap-1 px-3 py-1 rounded bg-rose-700 text-white font-bold cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Timeline */}
      {loading ? (
        <div className="py-8 text-center text-xs text-stone-500">
          Loading Project Audit timeline...
        </div>
      ) : !error && events.length === 0 ? (
        <div className="py-8 text-center text-xs text-stone-400">
          No audit events match the selected filters.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map((group, groupIdx) => (
            <div key={`${group.date}-${groupIdx}`} className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#faf6ee] border border-[#e5dac8] text-[11px] font-mono font-bold text-[#4d301c]">
                <Calendar className="w-3 h-3 text-[#8c5e39]" />
                <span>{formatDate(group.date)}</span>
              </div>

              <div className="border-l-2 border-[#e5dac8] ml-2.5 pl-4 space-y-2.5">
                {group.items.map((ev) => {
                  const badge = CATEGORY_BADGE[ev.category] || CATEGORY_BADGE.GENERAL;
                  const hasExpandable =
                    (ev.details && ev.details.length > 0) ||
                    ev.previousValue !== undefined ||
                    ev.newValue !== undefined;
                  const isOpen = Boolean(expandedIds[ev.id]);

                  return (
                    <div
                      key={ev.id}
                      className="p-3 bg-[#fbf9f5]/70 hover:bg-[#faf6ee] border border-[#e8decb] rounded-lg transition text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <span className="font-bold text-[#24160c]">{ev.title}</span>
                            {ev.isReversed && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                Reversed
                              </span>
                            )}
                            {ev.isReconstructed && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-stone-100 text-stone-500 border border-stone-200">
                                Historical Record
                              </span>
                            )}
                          </div>
                          <p className="text-stone-600 leading-relaxed">{ev.description}</p>
                          {ev.isReversed && (
                            <p className="text-[10px] text-rose-700 font-medium">
                              Reversed by {ev.reversedByName || 'Authorized User'}
                              {ev.reversalReason ? ` · Reason: ${ev.reversalReason}` : ''}
                            </p>
                          )}
                          {!ev.isReversed && ev.undoBlockedReason && (
                            <p className="text-[10px] text-stone-400 italic">{ev.undoBlockedReason}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-3 text-[10px] text-stone-500 font-mono">
                            <span>{formatDateTime(ev.eventAt)}</span>
                            {ev.actorName && <span>By: {ev.actorName}</span>}
                            {ev.reference && <span>Ref: {ev.reference}</span>}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {typeof ev.amount === 'number' && (
                            <span className="px-2.5 py-1 rounded bg-white border border-[#e5dac8] font-mono font-bold text-[#24160c]">
                              {formatINR(ev.amount, ev.amount % 1 !== 0)}
                            </span>
                          )}
                          {ev.canUndo && !ev.isReversed && can('PROJECT_CLOSE') && (
                            <button
                              type="button"
                              onClick={() => {
                                setUndoTarget(ev);
                                setUndoReason('');
                                setUndoError(null);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#d6c7b2] bg-white hover:bg-[#fbf7f0] text-[#6b1d2f] font-semibold text-[11px] cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Undo</span>
                            </button>
                          )}
                          {hasExpandable && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(ev.id)}
                              className="p-1.5 rounded border border-[#d6c7b2] bg-white text-[#4d301c] hover:bg-[#faf6ee] cursor-pointer"
                              aria-label={isOpen ? 'Collapse details' : 'Expand details'}
                            >
                              {isOpen ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {ev.allocations && ev.allocations.length > 0 && (
                        <div className="mt-2.5 overflow-x-auto rounded border border-[#e8decb] bg-white">
                          <table className="w-full text-[11px] border-collapse">
                            <thead className="bg-[#faf6ee] text-[10px] uppercase text-stone-500 border-b border-[#e8decb]">
                              <tr>
                                <th className="px-2.5 py-1.5 text-left">Scaffolding</th>
                                <th className="px-2.5 py-1.5 text-right">Previous Balance</th>
                                <th className="px-2.5 py-1.5 text-right">Allocated Payment</th>
                                <th className="px-2.5 py-1.5 text-right">New Balance</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#f0e8db] font-mono">
                              {ev.allocations.map((al) => (
                                <tr key={al.scaffoldingId}>
                                  <td className="px-2.5 py-1.5 font-sans font-semibold text-[#24160c]">
                                    {al.scaffoldingLabel}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-right text-stone-600">
                                    {formatINR(al.previousBalance, al.previousBalance % 1 !== 0)}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-right font-bold text-emerald-700">
                                    {formatINR(al.allocatedAmount, al.allocatedAmount % 1 !== 0)}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-right font-bold text-amber-900">
                                    {formatINR(al.newBalance, al.newBalance % 1 !== 0)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {isOpen && hasExpandable && (
                        <div className="mt-2.5 pt-2.5 border-t border-[#e8decb] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px]">
                          {ev.previousValue && (
                            <div className="p-2 bg-white rounded border border-[#ede3d4]">
                              <span className="text-[10px] text-stone-400 block">Previous Value</span>
                              <span className="font-mono font-semibold text-stone-700">
                                {ev.previousValue}
                              </span>
                            </div>
                          )}
                          {ev.newValue && (
                            <div className="p-2 bg-white rounded border border-[#ede3d4]">
                              <span className="text-[10px] text-stone-400 block">New Value</span>
                              <span className="font-mono font-semibold text-[#6b1d2f]">
                                {ev.newValue}
                              </span>
                            </div>
                          )}
                          {(ev.details || []).map((d, idx) => (
                            <div key={idx} className="p-2 bg-white rounded border border-[#ede3d4]">
                              <span className="text-[10px] text-stone-400 block">{d.label}</span>
                              <span className="font-mono font-semibold text-[#24160c] break-words">
                                {d.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="pt-2 border-t border-[#f0e8db] flex items-center justify-between text-xs">
          <span className="text-stone-500 font-mono">
            Page {page} of {totalPages} ({total} events)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#d6c7b2] bg-white disabled:opacity-40 font-semibold cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#d6c7b2] bg-white disabled:opacity-40 font-semibold cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Audit Undo Confirmation Modal */}
      {undoTarget && (
        <div className="fixed inset-0 z-50 bg-[#140b06]/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="fixed inset-0" onClick={() => !submittingUndo && setUndoTarget(null)} />
          <form
            onSubmit={handleConfirmUndo}
            className="relative z-10 w-full max-w-md bg-white rounded-xl border border-[#d6c7b2] shadow-2xl overflow-hidden text-xs"
          >
            <div className="bg-[#24160c] px-5 py-3.5 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Confirm Audit Undo</h3>
                <p className="text-[11px] text-[#c79e7c]">Original history will be preserved and marked Reversed</p>
              </div>
              <button
                type="button"
                disabled={submittingUndo}
                onClick={() => setUndoTarget(null)}
                className="p-1 text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {undoError && (
                <div className="p-2.5 bg-rose-50 border border-rose-300 rounded text-rose-800 font-semibold">
                  {undoError}
                </div>
              )}
              <div className="p-3 bg-[#fbf9f5] border border-[#e8decb] rounded-md space-y-1">
                <div className="font-bold text-[#24160c]">{undoTarget.title}</div>
                <div className="text-stone-600">{undoTarget.description}</div>
                {typeof undoTarget.amount === 'number' && (
                  <div className="font-mono font-bold text-[#6b1d2f]">
                    Amount: {formatINR(undoTarget.amount, undoTarget.amount % 1 !== 0)}
                  </div>
                )}
              </div>
              <div>
                <label className="block font-semibold text-[#4d301c] mb-1">
                  Reason for Undo <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  disabled={submittingUndo}
                  value={undoReason}
                  onChange={(e) => {
                    setUndoReason(e.target.value);
                    setUndoError(null);
                  }}
                  placeholder="e.g. Incorrect extension entered / Wrong amount recorded"
                  className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-[#fbf9f5] border-t border-[#e8decb] flex justify-end gap-2">
              <button
                type="button"
                disabled={submittingUndo}
                onClick={() => setUndoTarget(null)}
                className="px-4 py-1.5 bg-white border border-[#d6c7b2] rounded-md font-semibold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingUndo}
                className="px-4 py-1.5 bg-[#6b1d2f] hover:bg-[#531523] text-white rounded-md font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submittingUndo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submittingUndo ? 'Undoing...' : 'Confirm Undo'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
