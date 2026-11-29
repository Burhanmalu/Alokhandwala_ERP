'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Repeat,
  X,
} from 'lucide-react';
import {
  Project,
  ScaffoldingFinancialItem,
  ScaffoldingPaymentMode,
} from '@/lib/schema';
import {
  calculateExtendedRemovalDate,
  computeSelectedUnitsFinancialSummary,
  formatINR,
  getEffectiveRemovalDate,
  getRemainingDaysInfo,
  splitAmountEquallyAcrossIds,
  toDateOnlyString,
} from '@/lib/formatters';
import { RENTAL_CONSTANTS } from '@/lib/constants/terms-and-conditions';

interface Props {
  mode: 'BUFFER' | 'EXTEND';
  isOpen: boolean;
  project: Project;
  actorId: string;
  actorName: string;
  onClose: () => void;
  onSuccess: (updatedProject: Project, bannerText: string) => Promise<void> | void;
}

const QUICK_DAYS = [2, 3, 5, 7, 10, 15];
const PAYMENT_MODES: { value: ScaffoldingPaymentMode; label: string }[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'OTHER', label: 'Other' },
];

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

function formatLongDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const clean = toDateOnlyString(dateStr);
  if (!clean) return '—';
  const d = new Date(clean + 'T00:00:00');
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function ScaffoldingRentalActionModal({
  mode,
  isOpen,
  project,
  actorId,
  actorName,
  onClose,
  onSuccess,
}: Props) {
  const isBuffer = mode === 'BUFFER';
  const projectBaseRemovalStr =
    toDateOnlyString(getEffectiveRemovalDate(project)) || toDateOnlyString(new Date());

  const units: Array<{
    id: string;
    label: string;
    baseDate: string;
    savedCharge: number;
    savedReceived: number;
    isDismantled: boolean;
  }> =
    (project.scaffoldingItems || []).length > 0
      ? (project.scaffoldingItems as ScaffoldingFinancialItem[]).map((item) => ({
          id: item.id,
          label: item.label || `Scaffolding ${item.scaffoldingNumber}`,
          baseDate: toDateOnlyString(item.currentRemovalDate) || projectBaseRemovalStr,
          savedCharge: round2(Number(isBuffer ? item.bufferCharges : item.extraRentalCharges) || 0),
          savedReceived: round2(Number(isBuffer ? item.bufferPaidAmount : item.rentalPaidAmount) || 0),
          isDismantled: item.dismantleStatus === 'DISMANTLED',
        }))
      : [
          {
            id: 'project-default',
            label: 'Project Rental',
            baseDate: projectBaseRemovalStr,
            savedCharge: round2(
              Number(isBuffer ? project.bufferChargesTotal : project.extensionChargesTotal) || 0
            ),
            savedReceived: 0,
            isDismantled: false,
          },
        ];

  const eligibleUnits = units.filter((u) => !u.isDismantled);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [paymentStatus, setPaymentStatus] = useState<'UNPAID' | 'PAID'>('UNPAID');
  const [durationUnit, setDurationUnit] = useState<'DAYS' | 'MONTHS'>('DAYS');
  const [durationInput, setDurationInput] = useState<string>(isBuffer ? '3' : '1');
  const [endDateInput, setEndDateInput] = useState<string>(() =>
    calculateExtendedRemovalDate(projectBaseRemovalStr, isBuffer ? 3 : 1, 'DAYS')
  );
  const [reason, setReason] = useState<string>('');

  const [newChargeInput, setNewChargeInput] = useState<string>('0');
  const [newReceivedInput, setNewReceivedInput] = useState<string>('0');
  const [paymentDate, setPaymentDate] = useState<string>(
    () => toDateOnlyString(new Date()) || new Date().toISOString().slice(0, 10)
  );
  const [paymentMode, setPaymentMode] = useState<ScaffoldingPaymentMode>('CASH');
  const [transactionReference, setTransactionReference] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');

  const [pendingDeselectId, setPendingDeselectId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clientRequestIdRef = useRef<string>('');

  useEffect(() => {
    if (!isOpen) return;
    const defDur = isBuffer ? 3 : 1;
    setSelectedIds([]);
    setPaymentStatus(isBuffer ? 'UNPAID' : 'PAID');
    setDurationUnit('DAYS');
    setDurationInput(String(defDur));
    setEndDateInput(calculateExtendedRemovalDate(projectBaseRemovalStr, defDur, 'DAYS'));
    setReason('');
    setNewChargeInput('0');
    setNewReceivedInput('0');
    setPaymentDate(toDateOnlyString(new Date()) || new Date().toISOString().slice(0, 10));
    setPaymentMode('CASH');
    setTransactionReference('');
    setRemarks('');
    setPendingDeselectId(null);
    setSubmitting(false);
    setError(null);
    clientRequestIdRef.current = `common-${mode.toLowerCase()}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;
  }, [isOpen, mode, project.id, isBuffer, projectBaseRemovalStr]);

  // Previous financial totals for ONLY the selected scaffolding units
  const selFin = computeSelectedUnitsFinancialSummary(project, selectedIds);
  const newChargeAmt =
    isBuffer && paymentStatus === 'UNPAID'
      ? 0
      : Math.max(0, round2(Number(newChargeInput) || 0));
  const newReceivedAmt =
    isBuffer && paymentStatus === 'UNPAID'
      ? 0
      : Math.max(0, round2(Number(newReceivedInput) || 0));
  const effectivePaymentStatus: 'UNPAID' | 'PAID' = isBuffer
    ? paymentStatus
    : newReceivedAmt > 0
      ? 'PAID'
      : 'UNPAID';
  const maxCollectible = round2(selFin.totalOutstanding + newChargeAmt);
  const finalOutstanding = Math.max(0, round2(maxCollectible - newReceivedAmt));
  const exceedsMax = newReceivedAmt > maxCollectible;
  const hasNegativeInput = Number(newChargeInput) < 0 || Number(newReceivedInput) < 0;
  const extendStatusLabel: 'Unpaid' | 'Partially Paid' | 'Paid' =
    newReceivedAmt <= 0
      ? 'Unpaid'
      : newReceivedAmt < maxCollectible
        ? 'Partially Paid'
        : 'Paid';

  const hasUnsavedInputs =
    (isBuffer && paymentStatus === 'PAID') ||
    Number(newChargeInput) > 0 ||
    Number(newReceivedInput) > 0 ||
    reason.trim().length > 0;

  const allEligibleSelected =
    eligibleUnits.length > 0 && eligibleUnits.every((u) => selectedIds.includes(u.id));

  const toggleUnit = (id: string) => {
    const target = units.find((u) => u.id === id);
    if (target?.isDismantled) return;
    setError(null);
    if (selectedIds.includes(id)) {
      if (selectedIds.length === 1 && hasUnsavedInputs) {
        setPendingDeselectId(id);
        return;
      }
      setSelectedIds((prev) => prev.filter((x) => x !== id));
    } else {
      setSelectedIds((prev) => [...prev, id]);
    }
  };

  const handleSelectAll = () => {
    if (eligibleUnits.length === 0) return;
    setError(null);
    if (allEligibleSelected) {
      if (hasUnsavedInputs) {
        setPendingDeselectId('__ALL__');
        return;
      }
      setSelectedIds([]);
    } else {
      setSelectedIds(eligibleUnits.map((u) => u.id));
    }
  };

  const activeBaseDateStr =
    (selectedIds.length > 0 && units.find((u) => u.id === selectedIds[0])?.baseDate) ||
    projectBaseRemovalStr;

  const handleDurationChange = (val: string, unitOverride?: 'DAYS' | 'MONTHS') => {
    const nextUnit = unitOverride || durationUnit;
    setDurationUnit(nextUnit);
    setDurationInput(val);
    setError(null);
    const n = Number(val);
    if (val.trim() !== '' && Number.isInteger(n) && n >= 1) {
      setEndDateInput(calculateExtendedRemovalDate(activeBaseDateStr, n, nextUnit));
    }
  };

  const handleEndDateChange = (dateStr: string) => {
    setDurationUnit('DAYS');
    setEndDateInput(dateStr);
    setError(null);
    if (dateStr) {
      const prevD = new Date(activeBaseDateStr + 'T00:00:00Z');
      const nextD = new Date(dateStr + 'T00:00:00Z');
      const diff = Math.round((nextD.getTime() - prevD.getTime()) / (1000 * 60 * 60 * 24));
      setDurationInput(!isNaN(diff) && diff >= 1 ? String(diff) : '0');
    }
  };

  // Sync endDateInput when selected units change so single-unit date picker reflects that unit's baseDate
  useEffect(() => {
    if (!isOpen) return;
    const n = Number(durationInput);
    if (durationInput.trim() !== '' && Number.isInteger(n) && n >= 1) {
      setEndDateInput(calculateExtendedRemovalDate(activeBaseDateStr, n, durationUnit));
    }
  }, [isOpen, activeBaseDateStr, durationInput, durationUnit]);

  if (!isOpen) return null;

  // Equal allocation across selected units (rounding difference handled in final selected unit)
  const chargeSplit = splitAmountEquallyAcrossIds(selectedIds, newChargeAmt);
  const receivedSplit = splitAmountEquallyAcrossIds(selectedIds, newReceivedAmt);

  // Live Total Buffer / Extra Rental Summary rows (actual saved + newly entered allocations)
  const summaryRows = selectedIds
    .map((id) => units.find((u) => u.id === id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u))
    .map((u) => {
      const allocCharge = chargeSplit[u.id] || 0;
      const allocReceived = receivedSplit[u.id] || 0;
      const totalUnitCharge = round2(u.savedCharge + allocCharge);
      const totalUnitReceived = round2(u.savedReceived + allocReceived);
      const totalUnitOutstanding = Math.max(0, round2(totalUnitCharge - totalUnitReceived));
      return {
        id: u.id,
        label: u.label,
        allocCharge,
        allocReceived,
        charge: totalUnitCharge,
        received: totalUnitReceived,
        outstanding: totalUnitOutstanding,
      };
    });

  const grandTotalCharge = round2(summaryRows.reduce((s, r) => s + r.charge, 0));
  const grandTotalReceived = round2(summaryRows.reduce((s, r) => s + r.received, 0));
  const grandTotalOutstanding = Math.max(0, round2(grandTotalCharge - grandTotalReceived));

  const durNum = Number(durationInput);
  const validDur = durationInput.trim() !== '' && Number.isInteger(durNum) && durNum >= 1;
  const selectedUnitPreviews = selectedIds
    .map((id) => units.find((u) => u.id === id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u))
    .map((u) => {
      const newDate = validDur
        ? calculateExtendedRemovalDate(u.baseDate, durNum, durationUnit)
        : u.baseDate;
      return {
        id: u.id,
        label: u.label,
        currentRemovalDate: u.baseDate,
        newRemovalDate: newDate,
      };
    });
  const calcEndDate =
    selectedUnitPreviews.length === 1
      ? selectedUnitPreviews[0].newRemovalDate
      : validDur
      ? endDateInput || calculateExtendedRemovalDate(activeBaseDateStr, durNum, durationUnit)
      : activeBaseDateStr;
  const remInfo = getRemainingDaysInfo(calcEndDate, isBuffer ? 'BUFFER_PERIOD' : 'EXTENDED');
  const durationDisplayLabel =
    durationUnit === 'MONTHS'
      ? `${durNum} ${durNum === 1 ? 'Month' : 'Months'} (${durNum * RENTAL_CONSTANTS.RENTAL_DAYS_PER_MONTH} Days)`
      : `${durNum} ${durNum === 1 ? 'Day' : 'Days'}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (selectedIds.length === 0) {
      setError(
        `Please select at least one scaffolding unit for ${isBuffer ? 'buffer period' : 'rental extension'}.`
      );
      return;
    }
    if (!validDur) {
      setError('Please enter a valid positive duration (minimum 1).');
      return;
    }
    if (!endDateInput) {
      setError('End date is required.');
      return;
    }
    if (hasNegativeInput) {
      setError('Charge and payment amounts cannot be negative.');
      return;
    }
    if (exceedsMax) {
      setError(
        `New Amount Received (${formatINR(newReceivedAmt)}) exceeds Maximum Collectible Amount (${formatINR(maxCollectible)} = Total Outstanding ${formatINR(selFin.totalOutstanding)} + New Charge ${formatINR(newChargeAmt)}).`
      );
      return;
    }
    if (newReceivedAmt > 0 && !paymentDate) {
      setError('Payment Date is required when New Amount Received is greater than ₹0.');
      return;
    }

    const configs = selectedIds.map((sid) => {
      const unit = units.find((u) => u.id === sid);
      const unitBaseDate = unit?.baseDate || projectBaseRemovalStr;
      const unitEndDate = calculateExtendedRemovalDate(unitBaseDate, durNum, durationUnit);
      if (isBuffer) {
        return {
          scaffoldingId: sid,
          scaffoldingLabel: unit?.label || sid,
          paymentStatus: effectivePaymentStatus,
          bufferDays: durNum,
          bufferEndDate: unitEndDate,
          chargeAmount: 0,
          reason: reason.trim() || undefined,
          payments: [],
        };
      }
      return {
        scaffoldingId: sid,
        scaffoldingLabel: unit?.label || sid,
        paymentStatus: effectivePaymentStatus,
        extensionType: durationUnit,
        extensionValue: durNum,
        endDate: unitEndDate,
        chargeAmount: 0,
        reason: reason.trim() || undefined,
        payments: [],
      };
    });

    const sharedAllocation = {
      enabled: true,
      paymentStatus: effectivePaymentStatus,
      newChargeAmount: newChargeAmt,
      newAmountReceived: newReceivedAmt,
      paymentDate,
      paymentMode,
      transactionReference: transactionReference.trim() || undefined,
      remarks: remarks.trim() || undefined,
      clientRequestId:
        clientRequestIdRef.current ||
        `common-${mode.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };

    setSubmitting(true);
    setError(null);

    try {
      const endpoint = isBuffer
        ? `/api/projects/${project.id}/buffer`
        : `/api/projects/${project.id}/extend`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scaffoldingConfigs: configs,
          sharedAllocation,
          actorId,
          actorName,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(
          json.error || `Failed to save ${isBuffer ? 'buffer period' : 'rental extension'}`
        );
      }
      const updated = json.data?.project;
      const bannerText = isBuffer
        ? `Buffer Period saved for ${configs.length} scaffolding unit(s). Effective removal date: ${formatLongDate(updated?.bufferEndDate || updated?.removalDate)}.`
        : `Rental Extension saved for ${configs.length} scaffolding unit(s). New removal date: ${formatLongDate(updated?.removalDate || updated?.rentalEndDate)}.`;
      await onSuccess(updated, bannerText);
      onClose();
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-[#140b06]/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="fixed inset-0" onClick={() => !submitting && onClose()} />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-2xl bg-white rounded-xl shadow-2xl border border-[#d6c7b2] overflow-hidden text-stone-800 max-h-[94dvh] sm:max-h-[90dvh] flex flex-col"
      >
        {/* Header */}
        <div className="bg-[#24160c] px-5 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#382315] border border-[#523622] flex items-center justify-center text-[#c79e7c]">
              {isBuffer ? <Clock className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {isBuffer ? 'Buffer Period Selection' : 'Extend Rental Period'}
              </h3>
              <p className="text-[11px] font-mono text-[#c79e7c]">
                {project.projectCode} · {project.customerName}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-1 text-stone-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 p-3 sm:p-4 space-y-3 overflow-y-auto overflow-x-hidden text-xs bg-[#fbf9f5]/50">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded-md text-rose-800 font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {pendingDeselectId && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-900 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Discard unsaved changes? Saved history will remain intact.</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeselectId(null)}
                  className="px-2.5 py-1 rounded border border-[#d6c7b2] bg-white text-stone-700 font-semibold cursor-pointer"
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pendingDeselectId === '__ALL__') {
                      setSelectedIds([]);
                    } else {
                      setSelectedIds((prev) => prev.filter((x) => x !== pendingDeselectId));
                    }
                    setPendingDeselectId(null);
                  }}
                  className="px-2.5 py-1 rounded bg-rose-700 text-white font-semibold cursor-pointer"
                >
                  Discard
                </button>
              </div>
            </div>
          )}

          {/* A. Current Removal Date (Scaffolding-wise when selected) */}
          <div className="p-3.5 bg-white rounded-lg border border-[#e5dac8] shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#8f6541]" />
                <span>{isBuffer ? 'A. Current Removal Date' : 'A. Current Removal / Expiry Date'}</span>
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#faf6ee] text-[#714f36] border border-[#ebdcc9]">
                {selectedUnitPreviews.length > 1
                  ? `${selectedUnitPreviews.length} Units Selected`
                  : selectedUnitPreviews.length === 1
                  ? selectedUnitPreviews[0].label
                  : 'Existing Project Date'}
              </span>
            </div>
            {selectedUnitPreviews.length > 1 ? (
              <div className="mt-2 overflow-x-auto rounded border border-[#e8decb]">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="bg-[#faf6ee] text-[10px] uppercase text-stone-500 border-b border-[#e8decb]">
                    <tr>
                      <th className="px-2.5 py-1.5 text-left">Scaffolding</th>
                      <th className="px-2.5 py-1.5 text-right">Current Removal Date</th>
                      <th className="px-2.5 py-1.5 text-right">New Removal Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0e8db] font-mono">
                    {selectedUnitPreviews.map((u) => (
                      <tr key={u.id}>
                        <td className="px-2.5 py-1.5 font-sans font-semibold text-[#24160c]">
                          {u.label}
                        </td>
                        <td className="px-2.5 py-1.5 text-right text-stone-600">
                          {formatLongDate(u.currentRemovalDate)}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-bold text-[#6b1d2f]">
                          {formatLongDate(u.newRemovalDate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="font-mono font-bold text-base text-[#24160c] mt-1.5">
                {formatLongDate(
                  selectedUnitPreviews.length === 1
                    ? selectedUnitPreviews[0].currentRemovalDate
                    : projectBaseRemovalStr
                )}
              </div>
            )}
            {project.originalRemovalDate &&
              toDateOnlyString(project.originalRemovalDate) !== projectBaseRemovalStr && (
                <div className="text-[11px] text-[#8c5e39] mt-1">
                  Original Contract Removal Date: {formatLongDate(project.originalRemovalDate)}
                </div>
              )}
          </div>

          {/* B. Select Scaffolding Units */}
          <div className="p-3.5 bg-white rounded-lg border border-[#e5dac8] shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-[#4d301c]">
                {isBuffer
                  ? `B. Select Scaffolding Units for Buffer Period (${selectedIds.length} / ${eligibleUnits.length})`
                  : `B. Select Scaffolding Units for Rental Extension (${selectedIds.length} / ${eligibleUnits.length})`}
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              {units.map((u) => {
                const checked = selectedIds.includes(u.id);
                if (u.isDismantled) {
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled
                      aria-disabled="true"
                      title="This scaffolding has already been dismantled. New Buffer Period and Extra Rental entries are not allowed."
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[11px] font-bold bg-stone-100 text-stone-400 border-stone-200 cursor-not-allowed opacity-75"
                    >
                      <span>{u.label}</span>
                      <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-bold uppercase tracking-wide">
                        Dismantled
                      </span>
                    </button>
                  );
                }
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => toggleUnit(u.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[11px] font-bold transition cursor-pointer ${
                      checked
                        ? 'bg-[#24160c] text-[#f3c669] border-[#24160c] shadow-2xs'
                        : 'bg-[#fbf9f5] text-[#4d301c] border-[#d6c7b2] hover:bg-[#f4ece1]'
                    }`}
                  >
                    <span>{u.label}</span>
                  </button>
                );
              })}
              {eligibleUnits.length > 1 && (
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[11px] font-bold transition cursor-pointer ${
                    allEligibleSelected
                      ? 'bg-[#6b1d2f] text-white border-[#6b1d2f] shadow-2xs'
                      : 'bg-[#faf6ee] text-[#6b1d2f] border-[#d6b692] hover:bg-[#f4ece1]'
                  }`}
                >
                  <span>{allEligibleSelected ? 'Deselect All' : 'Select All'}</span>
                </button>
              )}
            </div>
            {eligibleUnits.length === 0 ? (
              <p className="text-[11px] text-rose-700 font-medium">
                All scaffolding units in this project have been dismantled. New buffer periods and rental extensions are not allowed.
              </p>
            ) : selectedIds.length === 0 ? (
              <p className="text-[11px] text-stone-500">
                Select one or more active scaffolding units above to configure{' '}
                {isBuffer ? 'buffer period' : 'rental extension'} details.
              </p>
            ) : null}
          </div>

          {/* C. ONE Common Form for All Selected Units */}
          {selectedIds.length > 0 && (
            <div className="bg-white rounded-lg border border-[#d6c7b2] shadow-xs overflow-hidden">
              <div className="px-3.5 py-2.5 bg-[#faf6ee] border-b border-[#e5dac8] flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#24160c] text-xs">
                  {selectedIds.length === 1
                    ? `${units.find((u) => u.id === selectedIds[0])?.label || 'Scaffolding'} – ${
                        isBuffer ? 'Buffer Period Details' : 'Rental Extension Details'
                      }`
                    : `Common ${isBuffer ? 'Buffer Period' : 'Rental Extension'} Entry (${selectedIds.length} Units Selected)`}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                    isBuffer
                      ? paymentStatus === 'PAID'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-[#24160c] text-[#f3c669]'
                      : extendStatusLabel === 'Paid'
                        ? 'bg-emerald-700 text-white'
                        : extendStatusLabel === 'Partially Paid'
                          ? 'bg-amber-600 text-white'
                          : 'bg-[#24160c] text-[#f3c669]'
                  }`}
                >
                  {isBuffer ? (paymentStatus === 'PAID' ? 'Paid' : 'Unpaid') : extendStatusLabel}
                </span>
              </div>

              <div className="p-3 sm:p-3.5 space-y-3">
                {/* Payment Status (Buffer allows Unpaid/Paid; Extra Rental is always PAID) */}
                {isBuffer && (
                  <div className="space-y-1.5">
                    <label className="block font-semibold text-[#4d301c]">
                      Buffer Period Payment Status <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#f4ece1] border border-[#d6c7b2] rounded-md">
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentStatus('UNPAID');
                          setError(null);
                        }}
                        className={`py-2 px-3 rounded text-xs font-bold transition cursor-pointer ${
                          paymentStatus === 'UNPAID'
                            ? 'bg-[#24160c] text-white shadow-2xs'
                            : 'text-[#59371d] hover:bg-[#ebdcc9]'
                        }`}
                      >
                        Unpaid
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentStatus('PAID');
                          setError(null);
                        }}
                        className={`py-2 px-3 rounded text-xs font-bold transition cursor-pointer ${
                          paymentStatus === 'PAID'
                            ? 'bg-[#6b1d2f] text-white shadow-2xs'
                            : 'text-[#59371d] hover:bg-[#ebdcc9]'
                        }`}
                      >
                        Paid
                      </button>
                    </div>
                  </div>
                )}

                {/* Period Unit Selector (Extend Rental only) */}
                {!isBuffer && (
                  <div className="space-y-1.5">
                    <label className="block font-semibold text-[#4d301c]">
                      Rental Period Unit <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#f4ece1] border border-[#d6c7b2] rounded-md">
                      <button
                        type="button"
                        onClick={() => handleDurationChange(durationInput, 'DAYS')}
                        className={`min-h-[36px] py-1.5 px-3 rounded text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                          durationUnit === 'DAYS'
                            ? 'bg-[#24160c] text-[#f3c669] shadow-2xs'
                            : 'text-[#59371d] hover:bg-[#ebdcc9]'
                        }`}
                      >
                        Days
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDurationChange(durationInput, 'MONTHS')}
                        className={`min-h-[36px] py-1.5 px-3 rounded text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                          durationUnit === 'MONTHS'
                            ? 'bg-[#24160c] text-[#f3c669] shadow-2xs'
                            : 'text-[#59371d] hover:bg-[#ebdcc9]'
                        }`}
                      >
                        Months (28d)
                      </button>
                    </div>
                  </div>
                )}

                {/* Duration & End Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block font-semibold text-[#4d301c] mb-1">
                      {isBuffer ? 'Buffer Period (Days)' : 'Additional Rental Period'}{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={durationInput}
                      onChange={(e) => handleDurationChange(e.target.value)}
                      className="w-full min-h-[38px] px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-mono font-bold text-[#24160c]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#4d301c] mb-1">
                      {isBuffer ? 'Buffer Period End Date' : 'Rental Extension End Date'}{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="date"
                      value={endDateInput}
                      onChange={(e) => handleEndDateChange(e.target.value)}
                      className="w-full min-h-[38px] px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-mono font-bold text-[#24160c]"
                    />
                  </div>
                </div>

                {/* Quick Select (Buffer Period only; removed from Extend Rental) */}
                {isBuffer && (
                  <div>
                    <span className="text-[11px] font-semibold text-stone-500 block mb-1.5">
                      Quick Select
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_DAYS.map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => handleDurationChange(String(days), 'DAYS')}
                          className={`px-2.5 py-1 rounded border text-[11px] font-bold transition cursor-pointer ${
                            durationUnit === 'DAYS' && Number(durationInput) === days
                              ? 'bg-[#24160c] text-[#f3c669] border-[#24160c]'
                              : 'bg-[#fbf9f5] text-[#4d301c] border-[#d6c7b2] hover:bg-[#f4ece1]'
                          }`}
                        >
                          +{days} Days
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* New Removal Date Preview (Scaffolding-wise when multiple units selected) */}
                {selectedUnitPreviews.length > 1 ? (
                  <div className="p-3 bg-[#faf6ee] border border-[#e5dac8] rounded-md space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-stone-500">
                        Selected Scaffolding Date Summary (+{validDur ? durationDisplayLabel : '0 Days'})
                      </span>
                    </div>
                    <div className="space-y-1 font-mono text-[11px]">
                      {selectedUnitPreviews.map((u) => (
                        <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-[#e8decb]">
                          <span className="font-sans font-semibold text-[#24160c]">{u.label}</span>
                          <span>
                            {formatLongDate(u.currentRemovalDate)} →{' '}
                            <span className="font-bold text-[#6b1d2f]">{formatLongDate(u.newRemovalDate)}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-[#faf6ee] border border-[#e5dac8] rounded-md flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-stone-500 block">
                        New Removal / Expiry Date
                      </span>
                      <span className="font-mono font-bold text-xs text-[#24160c]">
                        {formatLongDate(activeBaseDateStr)} +{' '}
                        {validDur ? durationDisplayLabel : '0 Days'} ={' '}
                        <span className="text-[#6b1d2f]">{formatLongDate(calcEndDate)}</span>
                      </span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#24160c] text-[#f3c669]">
                      {remInfo.label}
                    </span>
                  </div>
                )}

                {/* Reason */}
                <div>
                  <label className="block font-semibold text-[#4d301c] mb-1">
                    {isBuffer
                      ? 'Buffer Reason / Activity Note (Optional)'
                      : 'Rental Reason / Activity Note (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Construction work delayed / Customer requested additional time"
                    className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c]"
                  />
                </div>

                {/* ONE Common Payment Section (shown for Buffer when Paid, and always for Extend Rental supporting Unpaid / Partial / Paid) */}
                {(!isBuffer || paymentStatus === 'PAID') && (
                  <div className="p-3 bg-[#fbf9f5] border border-[#d6c7b2] rounded-lg space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#24160c]">
                        {isBuffer ? 'Buffer Period Payment Details' : 'Extra Rental Payment Details'}
                      </span>
                      {!isBuffer && (
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wide ${
                            extendStatusLabel === 'Paid'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : extendStatusLabel === 'Partially Paid'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-stone-100 text-stone-700 border-stone-300'
                          }`}
                        >
                          {extendStatusLabel}
                        </span>
                      )}
                    </div>

                    {/* Previous Financial Summary (Read Only for Selected Units) */}
                    <div className="p-2.5 bg-[#f4ece1]/70 border border-[#d6c7b2] rounded-md space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#59371d] block">
                        Previous Financial Summary (Read Only · Selected {selectedIds.length}{' '}
                        {selectedIds.length === 1 ? 'Unit' : 'Units'})
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono">
                        <div>
                          <span className="text-[10px] text-stone-500 font-sans block">
                            Previous Total Agreed
                          </span>
                          <span className="font-bold text-[#24160c]">
                            {formatINR(selFin.totalAgreed, selFin.totalAgreed % 1 !== 0)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-stone-500 font-sans block">
                            Previous Total Received
                          </span>
                          <span className="font-bold text-emerald-700">
                            {formatINR(selFin.totalReceived, selFin.totalReceived % 1 !== 0)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-stone-500 font-sans block">
                            Previous Total Outstanding
                          </span>
                          <span className="font-bold text-amber-800">
                            {formatINR(selFin.totalOutstanding, selFin.totalOutstanding % 1 !== 0)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* New Amount & New Amount Received */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-semibold text-[#4d301c] mb-1">
                          {isBuffer
                            ? 'New Buffer Period Amount (₹)'
                            : 'New Extra Rental Charge (₹)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={newChargeInput}
                          onChange={(e) => setNewChargeInput(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#d6c7b2] rounded font-mono font-bold text-[#24160c]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-[#4d301c] mb-1">
                          {isBuffer ? 'New Amount Received (₹)' : 'Amount Received (₹)'}{' '}
                          <span className="text-stone-500 font-normal">
                            ({isBuffer ? 'Max' : 'Due'}: {formatINR(maxCollectible, maxCollectible % 1 !== 0)})
                          </span>
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={newReceivedInput}
                          onChange={(e) => setNewReceivedInput(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#d6c7b2] rounded font-mono font-bold text-emerald-800"
                        />
                      </div>
                    </div>

                    {/* Payment Date, Mode, Reference, Remarks */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[10px] text-stone-500 mb-0.5">
                          Payment Date
                        </label>
                        <input
                          type="date"
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                          className="w-full min-h-[36px] px-2 py-1 bg-white border border-[#d6c7b2] rounded font-mono text-[11px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-stone-500 mb-0.5">
                          Payment Mode
                        </label>
                        <select
                          value={paymentMode}
                          onChange={(e) => setPaymentMode(e.target.value as ScaffoldingPaymentMode)}
                          className="w-full min-h-[36px] px-2 py-1 bg-white border border-[#d6c7b2] rounded text-[11px]"
                        >
                          {PAYMENT_MODES.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-stone-500 mb-0.5">
                          Transaction Ref
                        </label>
                        <input
                          type="text"
                          value={transactionReference}
                          onChange={(e) => setTransactionReference(e.target.value)}
                          placeholder="UTR / Cheque"
                          className="w-full min-h-[36px] px-2 py-1 bg-white border border-[#d6c7b2] rounded text-[11px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-stone-500 mb-0.5">Remarks</label>
                        <input
                          type="text"
                          value={remarks}
                          onChange={(e) => setRemarks(e.target.value)}
                          placeholder="Optional note"
                          className="w-full min-h-[36px] px-2 py-1 bg-white border border-[#d6c7b2] rounded text-[11px]"
                        />
                      </div>
                    </div>

                    {/* Live Calculation Breakdown */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-mono">
                      <div className="p-2 bg-white border border-[#e5dac8] rounded">
                        <span className="text-[10px] font-sans text-stone-500 block">
                          {isBuffer ? 'Maximum Collectible' : 'Total Amount Due'}
                        </span>
                        <span className="font-bold text-[#24160c]">
                          {formatINR(maxCollectible, maxCollectible % 1 !== 0)}
                        </span>
                      </div>
                      <div className="p-2 bg-emerald-50/70 border border-emerald-200 rounded">
                        <span className="text-[10px] font-sans text-emerald-800 block">
                          {isBuffer ? 'New Received' : 'Amount Received'}
                        </span>
                        <span className="font-bold text-emerald-800">
                          {formatINR(newReceivedAmt, newReceivedAmt % 1 !== 0)}
                        </span>
                      </div>
                      <div className="p-2 bg-amber-50/70 border border-amber-200 rounded">
                        <span className="text-[10px] font-sans text-amber-900 block">
                          Final Outstanding
                        </span>
                        <span className="font-bold text-amber-900">
                          {formatINR(finalOutstanding, finalOutstanding % 1 !== 0)}
                        </span>
                      </div>
                    </div>

                    {exceedsMax && (
                      <div className="p-2 bg-rose-50 border border-rose-300 rounded text-rose-800 font-semibold text-[11px]">
                        Amount Received ({formatINR(newReceivedAmt)}) exceeds Maximum Collectible (
                        {formatINR(maxCollectible)} = Total Outstanding{' '}
                        {formatINR(selFin.totalOutstanding)} + New Charge {formatINR(newChargeAmt)}).
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* D. Total Buffer / Extra Rental Amount Summary */}
          {selectedIds.length > 0 && (
            <div className="bg-white rounded-lg border border-[#d6c7b2] overflow-hidden shadow-2xs">
              <div className="px-4 py-2.5 bg-[#24160c] text-[#f3c669] text-xs font-bold uppercase tracking-wider">
                {isBuffer ? 'Total Buffer Amount Summary' : 'Total Extra Rental Amount Summary'}
              </div>
              <table className="w-full text-xs border-collapse">
                <tbody className="divide-y divide-[#f0e8db] font-mono">
                  {summaryRows.map((r) => (
                    <React.Fragment key={r.id}>
                      <tr>
                        <td className="px-4 py-1.5 font-sans text-stone-700">
                          {r.label} {isBuffer ? 'Buffer Charge' : 'Extra Rental Charge'}
                          {r.allocCharge > 0 && (
                            <span className="ml-1.5 text-[10px] text-stone-400">
                              (+{formatINR(r.allocCharge, r.allocCharge % 1 !== 0)})
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-1.5 text-right font-semibold text-[#24160c]">
                          {formatINR(r.charge, r.charge % 1 !== 0)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-1.5 font-sans text-stone-600">
                          {r.label} Received
                          {r.allocReceived > 0 && (
                            <span className="ml-1.5 text-[10px] text-emerald-600">
                              (+{formatINR(r.allocReceived, r.allocReceived % 1 !== 0)})
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-1.5 text-right text-emerald-700 font-semibold">
                          {formatINR(r.received, r.received % 1 !== 0)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-1.5 font-sans text-stone-600">
                          {r.label} Outstanding
                        </td>
                        <td className="px-4 py-1.5 text-right text-amber-800 font-semibold">
                          {formatINR(r.outstanding, r.outstanding % 1 !== 0)}
                        </td>
                      </tr>
                    </React.Fragment>
                  ))}
                  <tr className="bg-[#faf6ee] font-bold">
                    <td className="px-4 py-2 font-sans text-[#24160c]">
                      {isBuffer ? 'Total Buffer Charges' : 'Total Extra Rental Charges'}
                    </td>
                    <td className="px-4 py-2 text-right text-[#24160c]">
                      {formatINR(grandTotalCharge, grandTotalCharge % 1 !== 0)}
                    </td>
                  </tr>
                  <tr className="bg-emerald-50/50 font-bold">
                    <td className="px-4 py-2 font-sans text-emerald-900">
                      {isBuffer ? 'Total Buffer Received' : 'Total Extra Rental Received'}
                    </td>
                    <td className="px-4 py-2 text-right text-emerald-800">
                      {formatINR(grandTotalReceived, grandTotalReceived % 1 !== 0)}
                    </td>
                  </tr>
                  <tr className="bg-amber-50/60 font-bold">
                    <td className="px-4 py-2 font-sans text-amber-900">
                      {isBuffer ? 'Total Buffer Outstanding' : 'Total Extra Rental Outstanding'}
                    </td>
                    <td className="px-4 py-2 text-right text-amber-900">
                      {formatINR(grandTotalOutstanding, grandTotalOutstanding % 1 !== 0)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#faf6ee] border-t border-[#e5dac8] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-md border border-[#d6c7b2] bg-white text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              submitting ||
              selectedIds.length === 0 ||
              !validDur ||
              !endDateInput ||
              hasNegativeInput ||
              exceedsMax ||
              (newReceivedAmt > 0 && !paymentDate)
            }
            className="min-h-[38px] px-4 py-2 rounded-md bg-[#24160c] hover:bg-[#382315] disabled:opacity-50 disabled:cursor-not-allowed text-[#f3c669] text-xs font-bold shadow-xs cursor-pointer"
          >
            {submitting
              ? 'Saving...'
              : isBuffer
              ? 'Confirm Buffer Period'
              : 'Confirm Rental Extension'}
          </button>
        </div>
      </form>
    </div>
  );
}
