'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { Project, ScaffoldingFinancialItem } from '@/lib/schema';
import {
  formatDate,
  formatINR,
  getScaffoldingFinancialBreakdown,
  toDateOnlyString,
} from '@/lib/formatters';

interface Props {
  isOpen: boolean;
  project: Project;
  actorId: string;
  actorName: string;
  onClose: () => void;
  onSuccess: (updatedProject: Project, bannerText: string) => Promise<void> | void;
}

interface UnitFormState {
  actualDismantlingDate: string;
  supervisorName: string;
  reconciliationNotes: string;
  paymentAmount: string;
  paymentDate: string;
  paymentMode: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE';
  transactionReference: string;
  paymentRemarks: string;
}

const PAYMENT_MODES: Array<{ value: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE'; label: string }> = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CHEQUE', label: 'Cheque' },
];

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export default function ScaffoldingDismantleModal({
  isOpen,
  project,
  actorId,
  actorName,
  onClose,
  onSuccess,
}: Props) {
  const units = useMemo(
    () => (project.scaffoldingItems || []) as ScaffoldingFinancialItem[],
    [project.scaffoldingItems]
  );
  const selectableUnits = useMemo(
    () => units.filter((u) => u.dismantleStatus !== 'DISMANTLED'),
    [units]
  );

  const [step, setStep] = useState<1 | 2>(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [formByUnit, setFormByUnit] = useState<Record<string, UnitFormState>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const todayStr = toDateOnlyString(new Date()) || new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setSelectedIds([]);
    setError(null);
    const initialForms: Record<string, UnitFormState> = {};
    for (const u of units) {
      initialForms[u.id] = {
        actualDismantlingDate: todayStr,
        supervisorName: project.supervisorName || actorName || '',
        reconciliationNotes: '',
        paymentAmount: '0',
        paymentDate: todayStr,
        paymentMode: 'CASH',
        transactionReference: '',
        paymentRemarks: '',
      };
    }
    setFormByUnit(initialForms);
  }, [isOpen, units, project.supervisorName, actorName, todayStr]);

  if (!isOpen) return null;

  const allActiveSelected =
    selectableUnits.length > 0 && selectableUnits.every((u) => selectedIds.includes(u.id));

  const toggleUnit = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (allActiveSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableUnits.map((u) => u.id));
    }
  };

  const updateUnitForm = (id: string, patch: Partial<UnitFormState>) => {
    setFormByUnit((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        ...patch,
      },
    }));
  };

  const selectedUnits = units.filter((u) => selectedIds.includes(u.id));

  const totalPaymentNow = round2(
    selectedUnits.reduce((sum, u) => {
      const val = Number(formByUnit[u.id]?.paymentAmount || 0);
      return sum + (Number.isFinite(val) && val > 0 ? val : 0);
    }, 0)
  );

  const handleConfirmDismantling = async () => {
    setError(null);

    if (selectedUnits.length === 0) {
      setError('Select at least one scaffolding unit to dismantle.');
      return;
    }

    const entries = [];
    for (const u of selectedUnits) {
      const f = formByUnit[u.id];
      const breakdown = getScaffoldingFinancialBreakdown(u);
      const label = u.label || `Scaffolding ${u.scaffoldingNumber}`;
      if (!f?.actualDismantlingDate) {
        setError(`Actual Dismantling Date is required for ${label}.`);
        return;
      }
      const payAmt = round2(Number(f.paymentAmount || 0));
      if (!Number.isFinite(payAmt) || payAmt < 0) {
        setError(`Invalid payment amount for ${label}.`);
        return;
      }
      if (payAmt > round2(breakdown.finalOutstanding + 0.01)) {
        setError(
          `Payment amount (₹${payAmt.toLocaleString('en-IN')}) cannot exceed Final Outstanding (₹${breakdown.finalOutstanding.toLocaleString('en-IN')}) for ${label}.`
        );
        return;
      }

      entries.push({
        scaffoldingId: u.id,
        actualDismantlingDate: f.actualDismantlingDate,
        supervisorName: f.supervisorName.trim() || undefined,
        reconciliationNotes: f.reconciliationNotes.trim() || undefined,
        paymentAmount: payAmt,
        paymentDate: payAmt > 0 ? f.paymentDate || f.actualDismantlingDate : undefined,
        paymentMode: f.paymentMode,
        transactionReference: f.transactionReference.trim() || undefined,
        paymentRemarks: f.paymentRemarks.trim() || undefined,
      });
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/dismantle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'SCAFFOLDING_WISE',
          scaffoldingEntries: entries,
          actorId,
          actorName,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to dismantle selected scaffolding units.');
      }

      const updatedProject: Project = json.data?.project || project;
      const summary = json.data?.dismantleSummary;
      const bannerText = summary?.allDismantled
        ? `All ${summary.totalUnits} scaffolding unit(s) dismantled. Project status: ${updatedProject.status}.`
        : `${entries.length} scaffolding unit(s) dismantled (${summary?.dismantledCount ?? entries.length}/${summary?.totalUnits ?? units.length} dismantled). Project remains active.`;

      await onSuccess(updatedProject, bannerText);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to dismantle selected scaffolding units.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4 overflow-y-auto">
      <div className="bg-[#FAF7F2] border border-[#d6c7b2] rounded-xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header — Dark Brown & Golden Yellow */}
        <div className="bg-[#2C1B12] px-5 py-4 flex items-center justify-between border-b border-[#4a3121]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#7F1D1D] text-[#F59E0B] flex items-center justify-center border border-[#F59E0B]/30">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#FAF7F2]">
                {step === 1 ? 'Dismantling Selection' : 'Dismantling Details & Financial Settlement'}
              </h2>
              <p className="text-[11px] text-[#d6c7b2]">
                {project.projectCode} · {project.customerName} · {project.siteName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="text-[#d6c7b2] hover:text-white p-1.5 rounded-lg transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="bg-rose-50 border border-rose-300 text-rose-800 px-3.5 py-2.5 rounded-lg text-xs font-medium flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {step === 1 ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#e5dac8] rounded-lg px-4 py-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#3E2723]">
                    Select Scaffolding Units for Dismantling ({selectedIds.length} / {selectableUnits.length})
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    {selectableUnits.length} active unit(s) available · {units.length - selectableUnits.length} already dismantled
                  </div>
                </div>
                {selectableUnits.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold border transition cursor-pointer ${
                      allActiveSelected
                        ? 'bg-[#3E2723] text-[#F59E0B] border-[#3E2723]'
                        : 'bg-[#FAF7F2] text-[#3E2723] border-[#d6c7b2] hover:bg-[#f2ebe0]'
                    }`}
                  >
                    {allActiveSelected ? 'Deselect All' : 'Select All'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {units.map((u) => {
                  const isDismantled = u.dismantleStatus === 'DISMANTLED';
                  const breakdown = getScaffoldingFinancialBreakdown(u);
                  const isSelected = selectedIds.includes(u.id);
                  const isPartiallySettled =
                    breakdown.finalOutstanding > 0 && breakdown.totalReceived > 0;

                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={isDismantled}
                      onClick={() => toggleUnit(u.id)}
                      className={`text-left rounded-xl border p-4 transition relative ${
                        isDismantled
                          ? 'bg-stone-100 border-stone-200 opacity-75 cursor-not-allowed'
                          : isSelected
                          ? 'bg-[#FFFBEB] border-[#D97706] ring-2 ring-[#F59E0B]/40 cursor-pointer'
                          : 'bg-white border-[#e5dac8] hover:border-[#b79b78] cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono font-bold text-stone-400">
                              #{u.scaffoldingNumber}
                            </span>
                            <span className="text-sm font-bold text-[#2C1B12]">
                              {u.label || `Scaffolding ${u.scaffoldingNumber}`}
                            </span>
                          </div>
                          <div className="text-[11px] text-stone-500 mt-1">
                            {isDismantled
                              ? `Dismantled on ${formatDate(u.dismantledAt)}`
                              : `Current Removal: ${formatDate(u.currentRemovalDate || project.removalDate)}`}
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1">
                          {isDismantled ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-200 text-stone-700">
                              Already Dismantled
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              Active
                            </span>
                          )}
                          {(isPartiallySettled || (isDismantled && breakdown.finalOutstanding > 0)) && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                              {breakdown.totalReceived > 0 ? 'Partially Settled' : 'Unpaid'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-[#efe7da] flex items-center justify-between text-[11px]">
                        <span className="text-stone-500">
                          Agreed: <strong className="text-[#2C1B12]">{formatINR(breakdown.totalAgreed)}</strong>
                        </span>
                        <span
                          className={
                            breakdown.finalOutstanding > 0
                              ? 'text-[#7F1D1D] font-bold'
                              : 'text-emerald-700 font-bold'
                          }
                        >
                          Due: {formatINR(breakdown.finalOutstanding)}
                        </span>
                      </div>

                      {!isDismantled && (
                        <div
                          className={`mt-2.5 flex items-center gap-1.5 text-[11px] font-bold ${
                            isSelected ? 'text-[#B45309]' : 'text-stone-400'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center ${
                              isSelected
                                ? 'bg-[#D97706] border-[#D97706] text-white'
                                : 'border-stone-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" />}
                          </span>
                          <span>{isSelected ? 'Selected for Dismantling' : 'Click to Select'}</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {selectedUnits.map((u) => {
                const f = formByUnit[u.id];
                const breakdown = getScaffoldingFinancialBreakdown(u);
                const payAmt = round2(Number(f?.paymentAmount || 0));
                const remainingAfterPay = Math.max(0, round2(breakdown.finalOutstanding - payAmt));
                const derivedStatus =
                  breakdown.finalOutstanding <= 0 || remainingAfterPay <= 0.01
                    ? 'Paid'
                    : payAmt > 0
                    ? 'Partially Paid'
                    : 'Unpaid';

                return (
                  <div
                    key={u.id}
                    className="bg-white border border-[#d6c7b2] rounded-xl overflow-hidden shadow-sm"
                  >
                    {/* Unit Header */}
                    <div className="bg-[#3E2723] text-[#FAF7F2] px-4 py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono text-[#F59E0B]">
                          #{u.scaffoldingNumber}
                        </span>
                        <span className="text-sm font-bold">
                          {u.label || `Scaffolding ${u.scaffoldingNumber}`}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#e5dac8]">
                        Current Removal: {formatDate(u.currentRemovalDate || project.removalDate)}
                      </span>
                    </div>

                    <div className="p-4 space-y-4">
                      {/* A. Dismantling Information */}
                      <div className="space-y-3">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#7F1D1D] flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>A. Dismantling Information</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                              Actual Dismantling Date <span className="text-rose-600">*</span>
                            </label>
                            <input
                              type="date"
                              value={f?.actualDismantlingDate || todayStr}
                              onChange={(e) =>
                                updateUnitForm(u.id, { actualDismantlingDate: e.target.value })
                              }
                              className="w-full px-3 py-1.5 text-xs border border-[#d6c7b2] rounded-md bg-[#FAF7F2] text-[#2C1B12]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                              Dismantling Supervisor
                            </label>
                            <div className="relative">
                              <UserCheck className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
                              <input
                                type="text"
                                value={f?.supervisorName || ''}
                                onChange={(e) =>
                                  updateUnitForm(u.id, { supervisorName: e.target.value })
                                }
                                placeholder="Supervisor name"
                                className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#d6c7b2] rounded-md bg-[#FAF7F2] text-[#2C1B12]"
                              />
                            </div>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                            Reconciliation Notes &amp; Discrepancies
                          </label>
                          <textarea
                            rows={2}
                            value={f?.reconciliationNotes || ''}
                            onChange={(e) =>
                              updateUnitForm(u.id, { reconciliationNotes: e.target.value })
                            }
                            placeholder="Optional notes, material condition, or discrepancies..."
                            className="w-full px-3 py-1.5 text-xs border border-[#d6c7b2] rounded-md bg-[#FAF7F2] text-[#2C1B12]"
                          />
                        </div>
                      </div>

                      {/* B. Scaffolding-Wise Financial Settlement (12 lines) */}
                      <div className="space-y-2.5 pt-2 border-t border-[#efe7da]">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#7F1D1D] flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>B. Scaffolding-Wise Financial Settlement</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-xs bg-[#FAF7F2] border border-[#e5dac8] rounded-lg p-3">
                          <div className="font-bold text-stone-500 text-[10px] uppercase">Category</div>
                          <div className="font-bold text-stone-500 text-[10px] uppercase text-right">Charges / Agreed</div>
                          <div className="font-bold text-stone-500 text-[10px] uppercase text-right">Received / Outstanding</div>

                          {/* Base */}
                          <div className="font-semibold text-[#2C1B12]">Base Scaffolding</div>
                          <div className="text-right font-mono text-[#2C1B12]">
                            {formatINR(breakdown.baseAmount)}
                          </div>
                          <div className="text-right font-mono">
                            <span className="text-emerald-700">{formatINR(breakdown.baseReceived)}</span>
                            {' / '}
                            <span className={breakdown.baseOutstanding > 0 ? 'text-rose-700 font-bold' : 'text-emerald-700'}>
                              {formatINR(breakdown.baseOutstanding)}
                            </span>
                          </div>

                          {/* Buffer */}
                          <div className="font-semibold text-[#2C1B12]">Buffer Period</div>
                          <div className="text-right font-mono text-[#2C1B12]">
                            {formatINR(breakdown.bufferCharges)}
                          </div>
                          <div className="text-right font-mono">
                            <span className="text-emerald-700">{formatINR(breakdown.bufferReceived)}</span>
                            {' / '}
                            <span className={breakdown.bufferOutstanding > 0 ? 'text-rose-700 font-bold' : 'text-emerald-700'}>
                              {formatINR(breakdown.bufferOutstanding)}
                            </span>
                          </div>

                          {/* Extra Rental */}
                          <div className="font-semibold text-[#2C1B12]">Extra Rental</div>
                          <div className="text-right font-mono text-[#2C1B12]">
                            {formatINR(breakdown.extraRentalCharges)}
                          </div>
                          <div className="text-right font-mono">
                            <span className="text-emerald-700">{formatINR(breakdown.extraRentalReceived)}</span>
                            {' / '}
                            <span className={breakdown.extraRentalOutstanding > 0 ? 'text-rose-700 font-bold' : 'text-emerald-700'}>
                              {formatINR(breakdown.extraRentalOutstanding)}
                            </span>
                          </div>

                          {/* Total Row */}
                          <div className="pt-2 border-t border-[#d6c7b2] font-bold text-[#2C1B12]">
                            Total Agreed / Received / Final Outstanding
                          </div>
                          <div className="pt-2 border-t border-[#d6c7b2] text-right font-mono font-bold text-[#2C1B12]">
                            {formatINR(breakdown.totalAgreed)}
                          </div>
                          <div className="pt-2 border-t border-[#d6c7b2] text-right font-mono font-bold">
                            <span className="text-emerald-700">{formatINR(breakdown.totalReceived)}</span>
                            {' / '}
                            <span className={breakdown.finalOutstanding > 0 ? 'text-[#7F1D1D]' : 'text-emerald-700'}>
                              {formatINR(breakdown.finalOutstanding)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* C. Remaining Balance Payment */}
                      <div className="space-y-3 pt-2 border-t border-[#efe7da]">
                        <div className="flex items-center justify-between">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#7F1D1D]">
                            C. Remaining Balance Payment
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              derivedStatus === 'Paid'
                                ? 'bg-emerald-100 text-emerald-800'
                                : derivedStatus === 'Partially Paid'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {derivedStatus}
                          </span>
                        </div>

                        {breakdown.finalOutstanding <= 0 ? (
                          <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>Paid — No outstanding balance remaining for this scaffolding unit.</span>
                          </div>
                        ) : (
                          <div className="space-y-3 bg-[#FFFBEB]/60 border border-[#e5dac8] rounded-lg p-3">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div>
                                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                                  Outstanding Amount
                                </label>
                                <input
                                  type="text"
                                  readOnly
                                  value={formatINR(breakdown.finalOutstanding)}
                                  className="w-full px-3 py-1.5 text-xs font-mono font-bold border border-[#d6c7b2] rounded-md bg-stone-100 text-[#7F1D1D]"
                                />
                              </div>
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="text-[11px] font-semibold text-stone-700">
                                    Amount Received Now (₹)
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateUnitForm(u.id, {
                                        paymentAmount: String(breakdown.finalOutstanding),
                                      })
                                    }
                                    className="text-[10px] font-bold text-[#B45309] hover:underline cursor-pointer"
                                  >
                                    Pay Full
                                  </button>
                                </div>
                                <input
                                  type="number"
                                  min={0}
                                  max={breakdown.finalOutstanding}
                                  step="0.01"
                                  value={f?.paymentAmount ?? '0'}
                                  onChange={(e) =>
                                    updateUnitForm(u.id, { paymentAmount: e.target.value })
                                  }
                                  className="w-full px-3 py-1.5 text-xs font-mono border border-[#d6c7b2] rounded-md bg-white text-[#2C1B12]"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                                  Remaining After Payment
                                </label>
                                <input
                                  type="text"
                                  readOnly
                                  value={formatINR(remainingAfterPay)}
                                  className="w-full px-3 py-1.5 text-xs font-mono font-bold border border-[#d6c7b2] rounded-md bg-stone-100 text-[#2C1B12]"
                                />
                              </div>
                            </div>

                            {payAmt > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 border-t border-[#e5dac8]">
                                <div>
                                  <label className="block text-[10px] font-semibold text-stone-600 mb-1">
                                    Payment Date
                                  </label>
                                  <input
                                    type="date"
                                    value={f?.paymentDate || todayStr}
                                    onChange={(e) =>
                                      updateUnitForm(u.id, { paymentDate: e.target.value })
                                    }
                                    className="w-full px-2.5 py-1 text-xs border border-[#d6c7b2] rounded-md bg-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-semibold text-stone-600 mb-1">
                                    Payment Mode
                                  </label>
                                  <select
                                    value={f?.paymentMode || 'CASH'}
                                    onChange={(e) =>
                                      updateUnitForm(u.id, {
                                        paymentMode: e.target.value as UnitFormState['paymentMode'],
                                      })
                                    }
                                    className="w-full px-2.5 py-1 text-xs border border-[#d6c7b2] rounded-md bg-white"
                                  >
                                    {PAYMENT_MODES.map((m) => (
                                      <option key={m.value} value={m.value}>
                                        {m.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-semibold text-stone-600 mb-1">
                                    Transaction Ref
                                  </label>
                                  <input
                                    type="text"
                                    value={f?.transactionReference || ''}
                                    onChange={(e) =>
                                      updateUnitForm(u.id, { transactionReference: e.target.value })
                                    }
                                    placeholder="UTR / Cheque #"
                                    className="w-full px-2.5 py-1 text-xs border border-[#d6c7b2] rounded-md bg-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-semibold text-stone-600 mb-1">
                                    Remarks
                                  </label>
                                  <input
                                    type="text"
                                    value={f?.paymentRemarks || ''}
                                    onChange={(e) =>
                                      updateUnitForm(u.id, { paymentRemarks: e.target.value })
                                    }
                                    placeholder="Optional note"
                                    className="w-full px-2.5 py-1 text-xs border border-[#d6c7b2] rounded-md bg-white"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-[#e5dac8] px-5 py-3.5 flex items-center justify-between gap-3">
          {step === 1 ? (
            <>
              <div className="text-xs text-stone-500">
                {selectedIds.length === 0
                  ? 'Select one or more active scaffolding units to continue.'
                  : `${selectedIds.length} unit(s) selected for dismantling.`}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-stone-700 bg-white hover:bg-[#faf6ee] border border-[#d6c7b2] rounded-md transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={() => {
                    setError(null);
                    setStep(2);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#2C1B12] bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition cursor-pointer"
                >
                  <span>Continue</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setError(null);
                  setStep(1);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-700 bg-white hover:bg-[#faf6ee] border border-[#d6c7b2] rounded-md transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Selection</span>
              </button>
              <div className="flex items-center gap-3">
                <div className="text-xs text-stone-600 hidden sm:block">
                  Dismantling <strong>{selectedUnits.length}</strong> unit(s) · Paying{' '}
                  <strong className="text-[#2C1B12]">{formatINR(totalPaymentNow)}</strong>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmDismantling}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#7F1D1D] hover:bg-[#661414] disabled:opacity-60 rounded-md transition cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>{submitting ? 'Dismantling...' : 'Confirm Dismantling'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
