'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Ruler,
  Camera,
  Boxes,
  Calendar,
  ReceiptIndianRupee,
  History,
  ArrowLeft,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Repeat,
  ArrowRightLeft,
  RotateCcw,
  ExternalLink,
  ShieldCheck,
  UserCheck,
  MapPin,
  Tag,
  Check,
  Layers,
  FileText,
  Plus,
  UploadCloud,
  Loader2,
  X,
  Maximize2,
  ImageIcon,
  Sparkles,
  FileDown,
  Ban,
  AlertOctagon,
  Info,
  Edit3,
  Trash2,
  FolderSearch,
  Copy,
  RefreshCw,
  LayoutDashboard,
  WifiOff,
  ShieldAlert
} from 'lucide-react';
import {
  formatINR,
  formatQuantity,
  formatDate,
  formatDateTime,
  getStatusBadgeConfig,
  classifyProjectColor,
  calculateScaffoldingArea,
  extractProjectDimensions,
  calculateRentalDurationBreakdown,
  computeProjectFinancialSummary,
  computeScaffoldingRowTotals,
  computeCommonScaffoldingAllocation,
  getRemainingDaysInfo,
  getFollowUpStatus,
  calculateExtendedRemovalDate,
  getEffectiveRemovalDate,
  getProjectInstallDateStr,
  toDateOnlyString,
  isDateNotApplicableStatus,
} from '@/lib/formatters';
import { scrollToFirstInvalidField } from '@/lib/form-validation';
import { useAuth } from '@/lib/auth/auth-context';
import { processAndUploadImage } from '@/lib/image-utils';
import { OFFICIAL_TERMS_AND_CONDITIONS } from '@/lib/constants/terms-and-conditions';
import { ProjectFormModal } from '@/components/projects/ProjectFormModal';
import DismantleReconciliationPanel from '@/components/projects/DismantleReconciliationPanel';
import ScaffoldingRentalActionModal from '@/components/projects/ScaffoldingRentalActionModal';
import ScaffoldingDismantleModal from '@/components/projects/ScaffoldingDismantleModal';
import ProjectAuditTimeline from '@/components/projects/ProjectAuditTimeline';

function getQuotationReferenceLabel(status?: string): string {
  switch (status) {
    case 'NOT_INSTALLED':
    case 'QUOTATION_DRAFT':
    case 'QUOTATION_SENT':
    case 'SITE_CREATED':
    case 'QUOTATION_REJECTED':
      return 'Pending Confirmation';
    case 'QUOTATION_ACCEPTED':
      return 'Accepted';
    case 'CONFIRMED_PROJECT':
    case 'SCHEDULED':
    case 'ACTIVE_RENTAL':
    case 'INSTALLED':
    case 'BUFFER_PERIOD':
    case 'EXTENDED':
    case 'EXTENSION_REQUESTED':
    case 'SHIFTING_REQUESTED':
    case 'SHIFTED':
    case 'REMOVAL_PENDING':
      return 'Confirmed';
    case 'CLOSED':
    case 'RETURNED_RECONCILIATION':
      return 'Closed';
    default:
      return 'Pending Confirmation';
  }
}

function formatLongDate(dateStr?: string | Date | null): string {
  if (!dateStr) return '—';
  const str = typeof dateStr === 'string' ? dateStr.slice(0, 10) : dateStr.toISOString().slice(0, 10);
  const parts = str.split('-');
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    if (m >= 0 && m < 12 && !isNaN(d) && !isNaN(y)) {
      return `${String(d).padStart(2, '0')} ${monthNames[m]} ${y}`;
    }
  }
  return formatDate(dateStr);
}

export default function ProjectWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { can, currentUser } = useAuth();

  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [loadErrorType, setLoadErrorType] = useState<
    'NONE' | 'NOT_FOUND' | 'SERVER_ERROR' | 'NETWORK_ERROR' | 'UNAUTHORIZED'
  >('NONE');
  const [copiedProjectId, setCopiedProjectId] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'measurements' | 'photos' | 'rental' | 'dismantle'>('overview');
  const [closing, setClosing] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<any | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<any | null>(null);
  const [deletingPhoto, setDeletingPhoto] = useState(false);
  const [photoActionError, setPhotoActionError] = useState<string | null>(null);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const photoInputRef = React.useRef<HTMLInputElement>(null);

  // Rental Action States (Buffer Period & Extend Rental Modal)
  const [configuredBufferDays, setConfiguredBufferDays] = useState<number>(3);
  const [activatingBuffer, setActivatingBuffer] = useState(false);
  const [rentalBanner, setRentalBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Buffer Period Modal States
  const [bufferModalOpen, setBufferModalOpen] = useState(false);
  const [bufferDaysInput, setBufferDaysInput] = useState<string>('3');
  const [bufferEndDateInput, setBufferEndDateInput] = useState<string>('');
  const [bufferPaymentStatus, setBufferPaymentStatus] = useState<'UNPAID' | 'PAID'>('UNPAID');
  const [bufferTotalAgreedInput, setBufferTotalAgreedInput] = useState<string>('0');
  const [bufferPaymentReceivedInput, setBufferPaymentReceivedInput] = useState<string>('0');
  const [bufferBalanceInput, setBufferBalanceInput] = useState<string>('0');
  const [bufferReason, setBufferReason] = useState<string>('');
  const [bufferStartDateInput, setBufferStartDateInput] = useState<string>('');
  const [bufferSelectedScaffoldingIds, setBufferSelectedScaffoldingIds] = useState<string[]>([]);
  const [bufferChargePerScaffoldingInput, setBufferChargePerScaffoldingInput] = useState<string>('0');
  const [bufferSubmitting, setBufferSubmitting] = useState(false);
  const [bufferError, setBufferError] = useState<string | null>(null);

  const [extendModalOpen, setExtendModalOpen] = useState(false);
  const [extendType, setExtendType] = useState<'DAYS' | 'MONTHS'>('MONTHS');
  const [extendValueInput, setExtendValueInput] = useState<string>('1');
  const [extendProjTotalInput, setExtendProjTotalInput] = useState<string>('0');
  const [extendProjReceivedInput, setExtendProjReceivedInput] = useState<string>('0');
  const [extendProjBalanceInput, setExtendProjBalanceInput] = useState<string>('0');
  const [extendStartDateInput, setExtendStartDateInput] = useState<string>('');
  const [extendSelectedScaffoldingIds, setExtendSelectedScaffoldingIds] = useState<string[]>([]);
  const [extendChargePerScaffoldingInput, setExtendChargePerScaffoldingInput] = useState<string>('0');
  const [extendReason, setExtendReason] = useState<string>('');
  const [extendSubmitting, setExtendSubmitting] = useState(false);
  const [extendError, setExtendError] = useState<string | null>(null);

  // Scaffolding Payment Modal States
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentScaffoldingId, setPaymentScaffoldingId] = useState<string>('');
  const [paymentDateInput, setPaymentDateInput] = useState<string>('');
  const [paymentAmountInput, setPaymentAmountInput] = useState<string>('');
  const [paymentModeInput, setPaymentModeInput] = useState<'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER'>('CASH');
  const [paymentReferenceInput, setPaymentReferenceInput] = useState<string>('');
  const [paymentRemarksInput, setPaymentRemarksInput] = useState<string>('');
  const [paymentReceivedByInput, setPaymentReceivedByInput] = useState<string>('');
  const [selectedPaymentDetail, setSelectedPaymentDetail] = useState<any | null>(null);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Money Given To / Outgoing Payment Modal States
  const [outgoingModalOpen, setOutgoingModalOpen] = useState(false);
  const [outgoingRecipientInput, setOutgoingRecipientInput] = useState('');
  const [outgoingAmountInput, setOutgoingAmountInput] = useState('');
  const [outgoingDateInput, setOutgoingDateInput] = useState('');
  const [outgoingModeInput, setOutgoingModeInput] = useState<'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER'>('CASH');
  const [outgoingRefInput, setOutgoingRefInput] = useState('');
  const [outgoingPurposeInput, setOutgoingPurposeInput] = useState('');
  const [outgoingGivenByInput, setOutgoingGivenByInput] = useState('');
  const [outgoingAttachmentUrl, setOutgoingAttachmentUrl] = useState('');
  const [outgoingAttachmentName, setOutgoingAttachmentName] = useState('');
  const [uploadingOutgoingFile, setUploadingOutgoingFile] = useState(false);
  const [outgoingError, setOutgoingError] = useState<string | null>(null);
  const [submittingOutgoing, setSubmittingOutgoing] = useState(false);
  const [voidingOutgoingId, setVoidingOutgoingId] = useState<string | null>(null);
  const [selectedOutgoingDetail, setSelectedOutgoingDetail] = useState<any | null>(null);
  const outgoingClientReqIdRef = React.useRef<string>('');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [reversingPaymentId, setReversingPaymentId] = useState<string | null>(null);
  const paymentClientReqIdRef = React.useRef<string>('');

  useEffect(() => {
    if (bufferError) {
      requestAnimationFrame(() => scrollToFirstInvalidField({ bufferError }, ['bufferError']));
    }
  }, [bufferError]);

  useEffect(() => {
    if (extendError) {
      requestAnimationFrame(() => scrollToFirstInvalidField({ extendError }, ['extendError']));
    }
  }, [extendError]);

  useEffect(() => {
    if (paymentError) {
      requestAnimationFrame(() => scrollToFirstInvalidField({ paymentError }, ['paymentError']));
    }
  }, [paymentError]);

  useEffect(() => {
    if (outgoingError) {
      requestAnimationFrame(() => scrollToFirstInvalidField({ outgoingError }, ['outgoingError']));
    }
  }, [outgoingError]);

  // Undo / Reopen Closed Project Modal States
  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [reopenReasonPreset, setReopenReasonPreset] = useState<string>('Incorrect dismantling completion');
  const [reopenReasonNotes, setReopenReasonNotes] = useState<string>('');
  const [reopenTargetStatus, setReopenTargetStatus] = useState<string>('');
  const [reopenNeedsStatusSelect, setReopenNeedsStatusSelect] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);

  const [dismantleModalState, setDismantleModalState] = useState<'NONE' | 'BLOCKED' | 'CONFIRM'>('NONE');
  const [scaffoldingDismantleModalOpen, setScaffoldingDismantleModalOpen] = useState(false);
  const [dismantleCheck, setDismantleCheck] = useState<any>(null);
  const [checkingDismantle, setCheckingDismantle] = useState(false);

  const handleDismantleClick = async () => {
    if (!project || checkingDismantle) return;
    setCheckingDismantle(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`);
      const json = await res.json();
      const latest = json.success && json.data ? json.data : project;
      if (json.success && json.data) {
        setProject((prev: any) => ({ ...prev, ...json.data }));
      }
      const check = latest.challanReconciliation;
      setDismantleCheck(check || { allowed: true, pendingMaterials: [] });
      if (check && !check.allowed) {
        setDismantleModalState('BLOCKED');
      } else if (Array.isArray(latest.scaffoldingItems) && latest.scaffoldingItems.length > 0) {
        setScaffoldingDismantleModalOpen(true);
      } else {
        setDismantleModalState('CONFIRM');
      }
    } catch {
      const check = project.challanReconciliation;
      setDismantleCheck(check || { allowed: true, pendingMaterials: [] });
      if (check && !check.allowed) {
        setDismantleModalState('BLOCKED');
      } else if (Array.isArray(project.scaffoldingItems) && project.scaffoldingItems.length > 0) {
        setScaffoldingDismantleModalOpen(true);
      } else {
        setDismantleModalState('CONFIRM');
      }
    } finally {
      setCheckingDismantle(false);
    }
  };

  const isInstalled = Boolean(
    project && (
      ['INSTALLED', 'ACTIVE_RENTAL', 'BUFFER_PERIOD', 'EXTENSION_REQUESTED', 'EXTENDED', 'SHIFTING_PENDING', 'SHIFTING_IN_PROGRESS', 'REMOVAL_PENDING', 'RETURNED_RECONCILIATION', 'CLOSED'].includes(project.status) ||
      project.actualInstallationDate ||
      (project.materials && project.materials.some((m: any) => (m.installedQuantity || 0) > 0))
    )
  );

  const isPreInstallation = Boolean(
    project &&
    !isInstalled &&
    ['SITE_CREATED', 'NOT_INSTALLED', 'QUOTATION_DRAFT', 'QUOTATION_SENT', 'QUOTATION_ACCEPTED', 'QUOTATION_REJECTED', 'CONFIRMED_PROJECT', 'SCHEDULED'].includes(project.status) &&
    project.status !== 'CANCELLED'
  );

  const isDismantleCompleted = Boolean(
    project &&
    (
      project.dismantleStatus === 'COMPLETED' ||
      project.status === 'CLOSED' ||
      project.status === 'RETURNED_RECONCILIATION' ||
      Boolean(project.actualDismantlingDate) ||
      (Array.isArray(project.removalRequests) &&
        project.removalRequests.some((r: any) => r.status === 'RECONCILED' || r.status === 'COMPLETED'))
    )
  );

  // Cancellation Modal State
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelConfirmed, setCancelConfirmed] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const handleExecuteCancel = async () => {
    if (!project) return;
    if (!cancelReason || !cancelReason.trim()) {
      setCancelError('Please enter a mandatory cancellation reason.');
      return;
    }
    if (!cancelConfirmed) {
      setCancelError('Please verify and check the confirmation box.');
      return;
    }

    setCancelling(true);
    setCancelError(null);

    try {
      const res = await fetch(`/api/projects/${project.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: cancelReason.trim(),
          actorId: currentUser?.id || 'usr-admin-01',
          actorName: currentUser?.fullName || 'Ali/Abdeali(Admin)',
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to cancel project');
      }

      setProject(json.data.project);
      setCancelModalOpen(false);
      fetchProjectDetails(); // refresh full workspace details
    } catch (err: any) {
      setCancelError(err.message || 'An error occurred during project cancellation');
    } finally {
      setCancelling(false);
    }
  };

  const handleOpenBufferModal = () => {
    if (!project) return;
    const defaultDays = Number(project?.configuredBufferDays || configuredBufferDays || 3);
    const safeDays = defaultDays > 0 ? defaultDays : 3;
    const baseRemovalStr =
      toDateOnlyString(getEffectiveRemovalDate(project)) || toDateOnlyString(new Date());
    const defaultEnd = calculateExtendedRemovalDate(baseRemovalStr, safeDays, 'DAYS');

    const curTotal = Number(project.totalAmount ?? project.agreedProjectPrice ?? project.quotationAmount ?? 0);
    const curReceived = Number(project.paymentReceived ?? project.advancePaidAmount ?? 0);
    const curBalance = Math.round((curTotal - curReceived) * 100) / 100;

    setBufferDaysInput(String(safeDays));
    setBufferStartDateInput(baseRemovalStr);
    setBufferEndDateInput(defaultEnd);
    setBufferPaymentStatus('UNPAID');
    setBufferTotalAgreedInput(String(curTotal));
    setBufferPaymentReceivedInput(String(curReceived));
    setBufferBalanceInput(String(curBalance));
    setBufferSelectedScaffoldingIds((project.scaffoldingItems || []).map((s: any) => s.id));
    setBufferChargePerScaffoldingInput('0');
    setBufferReason('');
    setBufferError(null);
    setBufferModalOpen(true);
  };

  const handleConfirmBufferPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || bufferSubmitting) return;

    const numDays = Number(bufferDaysInput);
    if (!bufferDaysInput.trim() || !Number.isInteger(numDays) || numDays < 1) {
      setBufferError('Please enter a valid positive number of additional days (minimum 1 day).');
      return;
    }

    if (!bufferEndDateInput) {
      setBufferError('Buffer Period End Date is required.');
      return;
    }

    const chargePerUnit = Math.max(0, Number(bufferChargePerScaffoldingInput) || 0);
    const hasScaffoldingSelection = (project.scaffoldingItems || []).length > 0;
    if (hasScaffoldingSelection && bufferSelectedScaffoldingIds.length === 0) {
      setBufferError('Please select at least one scaffolding unit for the buffer period.');
      return;
    }

    const payload: Record<string, any> = {
      requestedBufferDays: numDays,
      bufferEndDate: bufferEndDateInput,
      startDate: bufferStartDateInput || undefined,
      paymentStatus: bufferPaymentStatus,
      selectedScaffoldingIds: hasScaffoldingSelection ? bufferSelectedScaffoldingIds : undefined,
      chargePerScaffolding: hasScaffoldingSelection ? chargePerUnit : undefined,
      additionalCharges: hasScaffoldingSelection ? bufferSelectedScaffoldingIds.length * chargePerUnit : 0,
      reason:
        bufferReason.trim() ||
        `Configured ${numDays}-day rental buffer period (${bufferPaymentStatus === 'PAID' ? 'Paid' : 'Unpaid'}) activated`,
      actorId: currentUser?.id || 'usr-admin-01',
      actorName: currentUser?.fullName || 'Admin',
    };

    if (bufferPaymentStatus === 'PAID') {
      const nextTotal = Number(bufferTotalAgreedInput);
      const nextReceived = Number(bufferPaymentReceivedInput);
      if (isNaN(nextTotal) || nextTotal < 0) {
        setBufferError('Total Agreed Price cannot be negative.');
        return;
      }
      if (isNaN(nextReceived) || nextReceived < 0) {
        setBufferError('Payment Received cannot be negative.');
        return;
      }
      const nextBalance = Math.round((nextTotal - nextReceived) * 100) / 100;
      payload.totalAmount = nextTotal;
      payload.paymentReceived = nextReceived;
      payload.balanceAmount = nextBalance;
    }

    setBufferSubmitting(true);
    setBufferError(null);

    try {
      const res = await fetch(`/api/projects/${project.id}/buffer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to activate buffer period');
      }

      const updated = json.data?.project;
      const daysApplied = json.data?.bufferRequest?.requestedBufferDays || updated?.bufferDaysApplied || numDays;
      if (updated) {
        setProject((prev: any) => ({ ...prev, ...updated }));
      }
      await fetchProjectDetails();
      setBufferModalOpen(false);
      setRentalBanner({
        type: 'success',
        text: `Buffer Period Active (+${daysApplied} Days). Updated effective removal date: ${formatLongDate(updated?.bufferEndDate || updated?.removalDate)}.`,
      });
    } catch (err: any) {
      setBufferError(err.message || 'Unable to activate buffer period.');
    } finally {
      setBufferSubmitting(false);
    }
  };

  const handleOpenExtendModal = () => {
    const curTotal = Number(project?.totalAmount ?? project?.agreedProjectPrice ?? project?.quotationAmount ?? 0);
    const curReceived = Number(project?.paymentReceived ?? project?.advancePaidAmount ?? 0);
    const curBalance = Math.round((curTotal - curReceived) * 100) / 100;

    setExtendType('MONTHS');
    setExtendValueInput('1');
    setExtendStartDateInput(toDateOnlyString(getEffectiveRemovalDate(project)) || toDateOnlyString(new Date()));
    setExtendSelectedScaffoldingIds((project?.scaffoldingItems || []).map((s: any) => s.id));
    setExtendChargePerScaffoldingInput('0');
    setExtendProjTotalInput(String(curTotal));
    setExtendProjReceivedInput(String(curReceived));
    setExtendProjBalanceInput(String(curBalance));
    setExtendReason('');
    setExtendError(null);
    setExtendModalOpen(true);
  };

  const handleConfirmExtension = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || extendSubmitting) return;

    const numericDuration = Number(extendValueInput);
    if (!extendValueInput.trim() || !Number.isInteger(numericDuration) || numericDuration < 1) {
      setExtendError('Please enter a valid positive whole number (minimum 1) for extension duration.');
      return;
    }

    const nextProjTotal = Number(extendProjTotalInput);
    const nextProjReceived = Number(extendProjReceivedInput);
    const nextProjBalance = Number(extendProjBalanceInput);
    if (!extendProjTotalInput.trim() || isNaN(nextProjTotal) || nextProjTotal < 0) {
      setExtendError('Total Agreed Price must be a valid non-negative number.');
      return;
    }
    if (!extendProjReceivedInput.trim() || isNaN(nextProjReceived) || nextProjReceived < 0) {
      setExtendError('Total Payment Received must be a valid non-negative number.');
      return;
    }
    if (!extendProjBalanceInput.trim() || isNaN(nextProjBalance) || nextProjBalance < 0) {
      setExtendError('Balance Amount must be a valid non-negative number.');
      return;
    }
    if (Math.abs((nextProjTotal - nextProjReceived) - nextProjBalance) > 0.01) {
      setExtendError('Balance Amount must equal Total Agreed Price − Total Payment Received.');
      return;
    }

    const hasScaffoldingItems = (project?.scaffoldingItems || []).length > 0;
    const extChargePerUnit = Math.max(0, Number(extendChargePerScaffoldingInput) || 0);
    if (hasScaffoldingItems && extendSelectedScaffoldingIds.length === 0) {
      setExtendError('Please select at least one scaffolding unit to extend.');
      return;
    }

    setExtendSubmitting(true);
    setExtendError(null);

    try {
      const res = await fetch(`/api/projects/${project.id}/extend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          extensionType: extendType,
          extensionValue: numericDuration,
          startDate: extendStartDateInput || undefined,
          selectedScaffoldingIds: hasScaffoldingItems ? extendSelectedScaffoldingIds : undefined,
          chargePerScaffolding: hasScaffoldingItems ? extChargePerUnit : undefined,
          additionalCharges: hasScaffoldingItems ? extendSelectedScaffoldingIds.length * extChargePerUnit : undefined,
          projectTotalAmount: hasScaffoldingItems ? undefined : nextProjTotal,
          projectPaymentReceived: hasScaffoldingItems ? undefined : nextProjReceived,
          projectBalanceAmount: hasScaffoldingItems ? undefined : nextProjBalance,
          extensionReason: extendReason.trim() || undefined,
          monthlyRentalRate: project.monthlyRentalRate || 0,
          actorId: currentUser?.id || 'usr-admin-01',
          actorName: paymentReceivedByInput.trim() || currentUser?.fullName || 'Admin',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to extend rental period');
      }

      const updated = json.data?.project;
      if (updated) {
        setProject((prev: any) => ({ ...prev, ...updated }));
      }
      await fetchProjectDetails();
      setExtendModalOpen(false);
      setRentalBanner({
        type: 'success',
        text: `Rental extended by ${numericDuration} ${extendType === 'DAYS' ? (numericDuration === 1 ? 'Day' : 'Days') : (numericDuration === 1 ? 'Month' : 'Months')}. New effective removal date: ${formatDate(updated?.removalDate || updated?.rentalEndDate)}.`,
      });
    } catch (err: any) {
      setExtendError(err.message || 'An error occurred while extending rental period.');
    } finally {
      setExtendSubmitting(false);
    }
  };

  const handleOpenPaymentModal = (defaultScaffoldingId?: string) => {
    const items = project?.scaffoldingItems || [];
    const firstWithDue =
      items.find((s: any) => s.id === defaultScaffoldingId) ||
      items.find((s: any) => Math.max(0, (Number(s.amount) || 0) - (Number(s.receivedAmount) || 0)) > 0) ||
      items[0];
    setPaymentScaffoldingId(
      defaultScaffoldingId || firstWithDue?.id || (items.length > 0 ? 'ALL_SCAFFOLDING' : 'PROJECT_GENERAL')
    );
    setPaymentDateInput(toDateOnlyString(new Date()));
    setPaymentAmountInput('');
    setPaymentModeInput('CASH');
    setPaymentReferenceInput('');
    setPaymentRemarksInput('');
    setPaymentReceivedByInput(currentUser?.fullName || 'Admin');
    setPaymentError(null);
    paymentClientReqIdRef.current = `pay-req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setPaymentModalOpen(true);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || submittingPayment) return;
    setPaymentError(null);

    const amt = Number(paymentAmountInput);
    if (!paymentScaffoldingId) {
      setPaymentError('Please select a Scaffolding unit.');
      return;
    }
    if (!paymentDateInput) {
      setPaymentError('Please select a Payment Date.');
      return;
    }
    if (isNaN(amt) || amt <= 0) {
      setPaymentError('Please enter a valid payment amount greater than ₹0.');
      return;
    }

    setSubmittingPayment(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scaffoldingId: paymentScaffoldingId,
          paymentDate: paymentDateInput,
          amount: amt,
          paymentMode: paymentModeInput,
          transactionReference: paymentReferenceInput.trim() || undefined,
          remarks: paymentRemarksInput.trim() || undefined,
          clientRequestId:
            paymentClientReqIdRef.current ||
            `pay-req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          actorId: currentUser?.id || 'usr-admin-01',
          actorName: paymentReceivedByInput.trim() || currentUser?.fullName || 'Admin',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to record payment.');
      }
      setProject((prev: any) => ({ ...prev, ...json.data }));
      setPaymentModalOpen(false);
      setRentalBanner({
        type: 'success',
        text: `Payment of ${formatINR(amt, amt % 1 !== 0)} recorded successfully.`,
      });
    } catch (err: any) {
      setPaymentError(err?.message || 'Failed to record payment.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleReversePayment = async (paymentId: string) => {
    if (!project || reversingPaymentId) return;
    const reason = window.prompt('Enter reason for reversing this payment entry:', 'Incorrect entry');
    if (!reason || !reason.trim()) return;

    setReversingPaymentId(paymentId);
    try {
      const res = await fetch(`/api/projects/${project.id}/payments`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentId,
          reversalReason: reason.trim(),
          actorId: currentUser?.id || 'usr-admin-01',
          actorName: paymentReceivedByInput.trim() || currentUser?.fullName || 'Admin',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to reverse payment.');
      }
      setProject((prev: any) => ({ ...prev, ...json.data }));
      setRentalBanner({
        type: 'success',
        text: 'Payment entry reversed and balances recalculated.',
      });
    } catch (err: any) {
      alert(err?.message || 'Failed to reverse payment.');
    } finally {
      setReversingPaymentId(null);
    }
  };

  const handleOpenOutgoingModal = () => {
    setOutgoingRecipientInput('');
    setOutgoingAmountInput('');
    setOutgoingDateInput(toDateOnlyString(new Date()));
    setOutgoingModeInput('CASH');
    setOutgoingRefInput('');
    setOutgoingPurposeInput('');
    setOutgoingGivenByInput(currentUser?.fullName || 'Admin');
    setOutgoingAttachmentUrl('');
    setOutgoingAttachmentName('');
    setOutgoingError(null);
    outgoingClientReqIdRef.current = `out-req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setOutgoingModalOpen(true);
  };

  const handleOutgoingAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingOutgoingFile(true);
    setOutgoingError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to upload attachment.');
      }
      setOutgoingAttachmentUrl(json.url);
      setOutgoingAttachmentName(json.fileName || file.name);
    } catch (err: any) {
      setOutgoingError(err?.message || 'Failed to upload attachment.');
    } finally {
      setUploadingOutgoingFile(false);
      e.target.value = '';
    }
  };

  const handleSubmitOutgoing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || submittingOutgoing) return;
    setOutgoingError(null);

    const recipient = outgoingRecipientInput.trim();
    const amt = Number(outgoingAmountInput);
    const purpose = outgoingPurposeInput.trim();

    if (!recipient) {
      setOutgoingError('Given To / Recipient Name is required.');
      return;
    }
    if (isNaN(amt) || amt <= 0) {
      setOutgoingError('Amount must be greater than ₹0.');
      return;
    }
    if (!outgoingDateInput) {
      setOutgoingError('Payment Date is required.');
      return;
    }
    if (!purpose) {
      setOutgoingError('Purpose / Remarks is required.');
      return;
    }

    setSubmittingOutgoing(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/outgoing-payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientName: recipient,
          amount: amt,
          paymentDate: outgoingDateInput,
          paymentMode: outgoingModeInput,
          transactionReference: outgoingRefInput.trim() || undefined,
          purpose,
          attachmentUrl: outgoingAttachmentUrl || undefined,
          attachmentName: outgoingAttachmentName || undefined,
          givenById: currentUser?.id || 'usr-admin-01',
          givenByName: outgoingGivenByInput.trim() || currentUser?.fullName || 'Admin',
          clientRequestId:
            outgoingClientReqIdRef.current ||
            `out-req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to record outgoing payment.');
      }
      setProject((prev: any) => ({ ...prev, ...json.data }));
      setOutgoingModalOpen(false);
      setRentalBanner({
        type: 'success',
        text: `Outgoing payment of ${formatINR(amt, amt % 1 !== 0)} to ${recipient} recorded.`,
      });
    } catch (err: any) {
      setOutgoingError(err?.message || 'Failed to record outgoing payment.');
    } finally {
      setSubmittingOutgoing(false);
    }
  };

  const handleVoidOutgoing = async (outgoingPaymentId: string) => {
    if (!project || voidingOutgoingId) return;
    const reason = window.prompt('Enter reason for voiding this outgoing payment:', 'Incorrect entry');
    if (!reason || !reason.trim()) return;

    setVoidingOutgoingId(outgoingPaymentId);
    try {
      const res = await fetch(`/api/projects/${project.id}/outgoing-payments`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outgoingPaymentId,
          voidReason: reason.trim(),
          actorId: currentUser?.id || 'usr-admin-01',
          actorName: currentUser?.fullName || 'Admin',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to void outgoing payment.');
      }
      setProject((prev: any) => ({ ...prev, ...json.data }));
    } catch (err: any) {
      setRentalBanner({ type: 'error', text: err?.message || 'Unable to void outgoing payment.' });
    } finally {
      setVoidingOutgoingId(null);
    }
  };

  const handleOpenReopenModal = () => {
    setReopenReasonPreset('Incorrect dismantling completion');
    setReopenReasonNotes('');
    setReopenTargetStatus('');
    setReopenNeedsStatusSelect(false);
    setReopenError(null);
    setReopenModalOpen(true);
  };

  const handleConfirmReopenProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || reopening) return;
    setReopening(true);
    setReopenError(null);

    const combinedReason = [
      reopenReasonPreset === 'Other' ? '' : reopenReasonPreset,
      reopenReasonNotes.trim(),
    ]
      .filter(Boolean)
      .join(' — ');

    try {
      const res = await fetch(`/api/projects/${project.id}/reopen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: combinedReason || undefined,
          targetStatus: reopenTargetStatus || undefined,
          actorId: currentUser?.id || 'usr-admin-01',
          actorName: paymentReceivedByInput.trim() || currentUser?.fullName || 'Admin',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = json.error || 'Failed to reopen project.';
        if (msg.toLowerCase().includes('select the appropriate status')) {
          setReopenNeedsStatusSelect(true);
        }
        throw new Error(msg);
      }

      await fetchProjectDetails();
      setReopenModalOpen(false);
      setRentalBanner({
        type: 'success',
        text: `Project ${project.projectCode} reopened (${json.data?.status}). Associated Challans can now be edited.`,
      });
    } catch (err: any) {
      setReopenError(err?.message || 'Unable to reopen project.');
    } finally {
      setReopening(false);
    }
  };

  useEffect(() => {
    fetchProjectDetails();
    fetch('/api/settings')
      .then(r => r.json())
      .then(json => {
        if (json.success && json.data?.bufferDaysDefault) {
          setConfiguredBufferDays(Number(json.data.bufferDaysDefault));
        }
      })
      .catch(() => { });
  }, [id]);

  const fetchProjectDetails = async (isRetry = false) => {
    if (isRetry) {
      setRetrying(true);
    }
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (res.status === 404) {
        setProject(null);
        setLoadErrorType('NOT_FOUND');
        return;
      }
      if (res.status === 401 || res.status === 403) {
        setProject(null);
        setLoadErrorType('UNAUTHORIZED');
        return;
      }
      if (!res.ok || !json.success) {
        setProject(null);
        setLoadErrorType('SERVER_ERROR');
        return;
      }
      setProject(json.data);
      setLoadErrorType('NONE');
      if (json.data?.configuredBufferDays) {
        setConfiguredBufferDays(Number(json.data.configuredBufferDays));
      }
    } catch (e) {
      console.error(e);
      setProject(null);
      setLoadErrorType('NETWORK_ERROR');
    } finally {
      setLoading(false);
      setRetrying(false);
    }
  };

  const handleUploadProjectPhotos = async (files: FileList | File[]) => {
    const valid = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (valid.length === 0) return;

    setUploadingPhotos(true);
    try {
      const urls = await Promise.all(valid.map(f => processAndUploadImage(f)));
      const validUrls = urls.filter(Boolean);
      if (validUrls.length === 0) return;

      const res = await fetch(`/api/projects/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addPhotos: validUrls,
          stageLabel: project?.status === 'INSTALLED' || project?.status === 'ACTIVE_RENTAL' ? 'AFTER_INSTALLATION' : 'SITE_INSPECTION',
          actorId: currentUser.id,
          actorName: currentUser.fullName,
        }),
      });

      const json = await res.json();
      if (json.success) {
        fetchProjectDetails();
      } else {
        alert(json.error || 'Failed to attach photos');
      }
    } catch (err: any) {
      console.error(err);
      alert('Error uploading photos: ' + err.message);
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleConfirmDeletePhoto = async () => {
    if (!photoToDelete || deletingPhoto) return;
    setDeletingPhoto(true);
    setPhotoActionError(null);
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deletePhotoId: photoToDelete.id || photoToDelete.fileUrl,
          actorId: currentUser?.id || 'usr-admin-01',
          actorName: paymentReceivedByInput.trim() || currentUser?.fullName || 'Admin',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to delete photograph.');
      }

      setProject((prev: any) =>
        prev
          ? {
              ...prev,
              photos: json.data?.photos ?? (prev.photos || []).filter((p: any) => p.id !== photoToDelete.id),
            }
          : prev
      );
      if (previewPhoto?.id === photoToDelete.id) {
        setPreviewPhoto(null);
      }
      setPhotoToDelete(null);
    } catch (err: any) {
      setPhotoActionError(err?.message || 'Failed to delete photograph.');
    } finally {
      setDeletingPhoto(false);
    }
  };

  const handleCloseProject = async () => {
    if (!confirm('Close this project and seal historical records? All materials must be reconciled.')) return;
    setClosing(true);
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetStatus: 'CLOSED',
          reason: 'All material returns and billing reconciliation finalized',
          actorId: currentUser.id,
          actorName: currentUser.fullName,
        }),
      });
      const json = await res.json();
      if (json.success) {
        fetchProjectDetails();
      } else {
        alert(json.error || 'Failed to close project');
      }
    } catch (e: any) {
      alert(e.message);
    } finally {
      setClosing(false);
    }
  };

  const [releasingReservation, setReleasingReservation] = useState(false);
  const handleReleaseReservation = async () => {
    if (!confirm('Are you sure you want to release the reserved materials back to the warehouse? The project status will revert to NOT_INSTALLED.')) {
      return;
    }
    setReleasingReservation(true);
    try {
      const res = await fetch(`/api/projects/${id}/release-reservation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorId: currentUser.id,
          actorName: currentUser.fullName,
          reason: 'Reservation released from project details view',
        }),
      });
      const json = await res.json();
      if (json.success) {
        fetchProjectDetails();
      } else {
        alert(json.error || 'Failed to release reservation');
      }
    } catch (e: any) {
      alert(e.message);
    } finally {
      setReleasingReservation(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-6 bg-slate-200 rounded w-1/4"></div>
        <div className="h-40 bg-slate-200 rounded-2xl"></div>
        <div className="h-96 bg-slate-200 rounded-2xl"></div>
      </div>
    );
  }

  if (!project) {
    const isNetwork = loadErrorType === 'NETWORK_ERROR';
    const isServer = loadErrorType === 'SERVER_ERROR';
    const isUnauth = loadErrorType === 'UNAUTHORIZED';

    const title = isNetwork
      ? 'Connection Failed'
      : isServer
      ? 'Unable to Load Project'
      : isUnauth
      ? 'Access Restricted'
      : 'Project Not Found';

    const description = isNetwork
      ? 'Unable to connect to the server. Check your internet connection and try again.'
      : isServer
      ? 'Unable to load project details. Please try again.'
      : isUnauth
      ? 'You do not have permission to view this project.'
      : "We couldn't find this project. It may have been deleted, moved, or the project link may be incorrect.";

    const handleCopyId = () => {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(String(id)).then(() => {
          setCopiedProjectId(true);
          setTimeout(() => setCopiedProjectId(false), 2000);
        }).catch(() => {});
      }
    };

    return (
      <div className="min-h-[60vh] flex items-center justify-center px-3 py-8 sm:py-12">
        <div className="w-full max-w-lg bg-white rounded-xl border border-[#d6c7b2] shadow-md overflow-hidden">
          <div className="h-1.5 bg-[#24160c]" />
          <div className="p-6 sm:p-8 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-xl bg-[#faf6ee] border border-[#e5dac8] flex items-center justify-center text-[#6b1d2f]">
              {isNetwork ? (
                <WifiOff className="w-7 h-7" />
              ) : isServer ? (
                <AlertTriangle className="w-7 h-7 text-amber-700" />
              ) : isUnauth ? (
                <ShieldAlert className="w-7 h-7" />
              ) : (
                <FolderSearch className="w-7 h-7 text-[#4d301c]" />
              )}
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-bold text-[#24160c] tracking-tight">{title}</h1>
              <p className="text-xs sm:text-sm text-[#59371d] leading-relaxed max-w-md mx-auto">
                {description}
              </p>
            </div>

            {!isUnauth && (
              <div className="p-3.5 bg-[#fbf9f5] border border-[#e5dac8] rounded-lg flex flex-wrap items-center justify-between gap-2 text-left">
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#7d6553] block">
                    Project ID
                  </span>
                  <code className="font-mono text-xs font-bold text-[#24160c] break-all">
                    {id}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={handleCopyId}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white border border-[#d6c7b2] hover:bg-[#faf6ee] text-[11px] font-semibold text-[#4d301c] transition cursor-pointer shrink-0"
                >
                  {copiedProjectId ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span className="text-emerald-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
              <Link
                href="/projects"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#24160c] hover:bg-[#382315] text-[#f3c669] border border-[#19100a] rounded-lg text-xs font-bold transition shadow-2xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Projects</span>
              </Link>

              <button
                type="button"
                disabled={retrying}
                onClick={() => fetchProjectDetails(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#faf6ee] hover:bg-[#f2e8d7] text-[#24160c] border border-[#d6c7b2] rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
                <span>{retrying ? 'Retrying...' : 'Try Again'}</span>
              </button>

              <Link
                href="/"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-white hover:bg-[#fbf9f5] text-[#59371d] border border-[#e5dac8] rounded-lg text-xs font-semibold transition"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Go to Dashboard</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // WORKER restriction: can only see the site he has worked on
  if (currentUser?.role === 'WORKER') {
    const hasWorked = (
      project.assignedWorkerIds?.includes(currentUser.id) ||
      project.installationWorkers?.some((w: any) =>
        w.id === currentUser.id ||
        (w.name && currentUser.fullName && (
          w.name.toLowerCase().trim() === currentUser.fullName.toLowerCase().trim() ||
          currentUser.fullName.toLowerCase().includes(w.name.toLowerCase().trim()) ||
          w.name.toLowerCase().includes(currentUser.fullName.toLowerCase().trim())
        ))
      )
    );

    if (!hasWorked) {
      return (
        <div className="text-center py-20 space-y-4 max-w-md mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
            <Building2 className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-800">Site Access Restricted</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            As a site worker, you are only authorized to view projects and sites where you have been registered in the installation crew.
          </p>
          <div className="pt-2">
            <Link
              href="/projects"
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#8c5e39] hover:bg-[#724a2c] text-white rounded-xl text-xs font-semibold shadow-xs transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to My Worked Sites</span>
            </Link>
          </div>
        </div>
      );
    }
  }

  const badge = getStatusBadgeConfig(project.status);
  const colorInfo = classifyProjectColor(project);
  const isDismantleFrozen =
    project.dismantleStatus === 'COMPLETED' ||
    project.status === 'CLOSED' ||
    project.status === 'RETURNED_RECONCILIATION' ||
    Boolean(project.actualDismantlingDate);
  const installDate = getProjectInstallDateStr(project);
  const effectiveRemovalDate = getEffectiveRemovalDate(project);
  const effectiveDuration = calculateRentalDurationBreakdown(installDate, effectiveRemovalDate);
  const remainingDaysInfo = getRemainingDaysInfo(effectiveRemovalDate, project.status);
  const followUpStatus = getFollowUpStatus(project.followUpDate, effectiveRemovalDate, project.status);
  const effectiveBufferDays = Number(project.bufferDaysApplied || project.configuredBufferDays || configuredBufferDays || 3);

  return (
    <div className="space-y-6">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs text-stone-500">
        <Link href="/projects" className="hover:text-[#24160c] flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Projects Directory</span>
        </Link>
        <span>/</span>
        <span className="font-mono font-semibold text-stone-800">{project.projectCode}</span>
        <span>/</span>
        <span className="text-stone-600 truncate max-w-xs">{project.customerName}</span>
      </div>

      {/* Rental Action Feedback Banner */}
      {rentalBanner && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center justify-between gap-2 shadow-2xs ${rentalBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
        >
          <div className="flex items-center gap-2">
            {rentalBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
            )}
            <span className="font-semibold">{rentalBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setRentalBanner(null)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Project Cancelled Banner */}
      {project.status === 'CANCELLED' && (
        <div className="p-4 bg-rose-50 border border-rose-300 rounded-lg text-rose-950 space-y-2 shadow-2xs">
          <div className="flex items-center gap-2 font-bold text-sm text-rose-950">
            <AlertOctagon className="w-5 h-5 text-rose-700 shrink-0" />
            <span>This Project Was Cancelled During Pre-installation</span>
          </div>
          <p className="text-xs text-rose-900 leading-relaxed pl-7">
            <strong className="text-rose-950">Cancellation Reason:</strong> {project.cancellationReason || 'Pre-installation cancellation'}
          </p>
          <div className="text-[11px] text-rose-800 flex flex-wrap gap-x-6 pl-7 pt-0.5">
            {project.cancelledAt && <span><strong>Cancelled Date:</strong> {formatDateTime(project.cancelledAt)}</span>}
            {project.cancelledByName && <span><strong>Cancelled By:</strong> {project.cancelledByName}</span>}
          </div>
          <div className="text-[11px] text-rose-700 italic pl-7 pt-1 border-t border-rose-200">
            All active scaffolding reservations for this project were automatically released back to available warehouse stock. Complete records, quotations, site forms, and logs remain securely preserved in read-only mode for audit compliance.
          </div>
        </div>
      )}

      {/* Project Master Hero Card */}
      <div className="bg-white rounded-lg border border-[#e8decb] p-5 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-start justify-between gap-5 sm:gap-6">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-xl sm:text-2xl font-bold font-mono text-[#24160c] tracking-tight">
              {project.projectCode}
            </h1>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold border ${badge.className}`}>
              <span className={`w-2 h-2 rounded-full ${badge.dotColor}`} />
              <span>{badge.label}</span>
            </span>
            {!colorInfo.isPreInstallation && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold border ${
                  colorInfo.color === 'GREEN'
                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                    : colorInfo.color === 'BLUE'
                    ? 'bg-sky-100 text-sky-900 border-sky-300'
                    : colorInfo.color === 'RED'
                    ? 'bg-rose-100 text-rose-900 border-rose-300'
                    : 'bg-white text-stone-700 border-stone-300'
                }`}
                title={colorInfo.reason}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    colorInfo.color === 'GREEN'
                      ? 'bg-emerald-500'
                      : colorInfo.color === 'BLUE'
                      ? 'bg-sky-500'
                      : colorInfo.color === 'RED'
                      ? 'bg-rose-600'
                      : 'bg-stone-400'
                  }`}
                />
                <span>{colorInfo.shortLabel}</span>
              </span>
            )}
            {project.isWheelScaffolding === true && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold bg-[#f7f2eb] text-[#4d301c] border border-[#d6c7b2]">
                Wheel Scaffolding
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs border ${remainingDaysInfo.severity === 'danger' || remainingDaysInfo.severity === 'overdue'
                  ? 'font-bold shadow-2xs'
                  : 'font-semibold'
                } ${remainingDaysInfo.badgeClass}`}
            >
              <span className={`w-2 h-2 rounded-full ${remainingDaysInfo.dotClass}`} />
              {remainingDaysInfo.label}
            </span>
            {project.status === 'BUFFER_PERIOD' && (
              <span className="px-2.5 py-1 rounded text-xs font-bold bg-[#fbf7f0] text-[#78350f] border border-[#d6b692]">
                Buffer Period Active (+{effectiveBufferDays}d · Expiry: {formatDate(effectiveRemovalDate)})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-stone-600">
            <div className="flex items-center gap-1.5 font-semibold text-stone-900">
              <Building2 className="w-4 h-4 text-[#8f6541] shrink-0" />
              <span>{project.customerName}</span>
              {(project.customer?.phone || project.customerPhone) && (
                <span className="font-mono text-stone-500 font-normal text-xs">
                  ({project.customer?.phone || project.customerPhone})
                </span>
              )}
            </div>
            <span className="text-stone-300">•</span>
            <div className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-stone-400 shrink-0" />
              <span>{project.siteName}</span>
            </div>
            <span className="text-stone-300">•</span>
            <div className="flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-stone-400 shrink-0" />
              <span>Supervisor: {project.supervisorName}</span>
              {project.supervisorPhone && (
                <span className="font-mono text-stone-500 text-xs">({project.supervisorPhone})</span>
              )}
            </div>
          </div>
        </div>

        {/* Dynamic Action Buttons & Customer PDF Downloads */}
        <div className="flex flex-col sm:items-end justify-center gap-2.5 w-full lg:w-auto shrink-0">
          {/* Row 1: Workflow Lifecycle Actions */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
            {/* Cancel Project Button (Pre-installation only) */}
            {isPreInstallation && can('PROJECT_CLOSE') && (
              <button
                type="button"
                onClick={() => {
                  setCancelReason('');
                  setCancelConfirmed(false);
                  setCancelError(null);
                  setCancelModalOpen(true);
                }}
                className="w-full sm:w-auto h-9 px-3.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 rounded-md text-xs font-semibold shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                title="Cancel Pre-installation Project"
              >
                <Ban className="w-3.5 h-3.5 text-rose-700" />
                <span>Cancel Project</span>
              </button>
            )}

            {/* Active Rental Operations: Buffer Period, Extend Rental, Dismantle */}
            {!isDismantleFrozen && ['INSTALLED', 'ACTIVE_RENTAL', 'BUFFER_PERIOD', 'EXTENDED', 'REMOVAL_PENDING'].includes(project.status) && (
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
                {can('PROJECT_BUFFER_REQUEST') && (
                  <button
                    type="button"
                    onClick={handleOpenBufferModal}
                    title="Open Buffer Period modal to configure or add buffer days"
                    className={`h-9 px-3 rounded-md text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs ${
                      project.status === 'BUFFER_PERIOD' || Boolean(project.bufferEndDate)
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold'
                        : 'bg-[#fbf7f0] hover:bg-[#f4ebe1] text-[#78350f] border border-[#ebdcc9] font-semibold'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5 text-[#8f6541]" />
                    <span>
                      {project.status === 'BUFFER_PERIOD' || Boolean(project.bufferEndDate)
                        ? `Buffer Period Active (+${effectiveBufferDays} Days)`
                        : 'Buffer Period Active'}
                    </span>
                  </button>
                )}

                {can('PROJECT_EXTEND') && (
                  <button
                    type="button"
                    onClick={handleOpenExtendModal}
                    className="h-9 px-3 bg-[#fbf7f0] hover:bg-[#f4ebe1] text-[#714f36] border border-[#ebdcc9] rounded-md text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Repeat className="w-3.5 h-3.5 text-[#8f6541]" />
                    <span>Extend Rental</span>
                  </button>
                )}

                {can('PROJECT_DISMANTLE_SUBMIT') && (
                  <button
                    type="button"
                    disabled={checkingDismantle}
                    onClick={handleDismantleClick}
                    title={
                      project.challanReconciliation && !project.challanReconciliation.allowed
                        ? 'Pending Challan materials must be reconciled before dismantling'
                        : 'Verify Challan reconciliation and proceed to Dismantle'
                    }
                    className={`h-9 px-3.5 rounded-md text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60 ${
                      project.challanReconciliation && !project.challanReconciliation.allowed
                        ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300'
                        : 'bg-rose-700 hover:bg-rose-800 text-white'
                    }`}
                  >
                    {checkingDismantle ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : project.challanReconciliation && !project.challanReconciliation.allowed ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-700" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    <span>Dismantle</span>
                  </button>
                )}
              </div>
            )}

            {/* Undo / Reopen Closed or Completed Project (Admin only) */}
            {(project.status === 'CLOSED' || project.dismantleStatus === 'COMPLETED') && can('PROJECT_REOPEN') && (
              <button
                type="button"
                onClick={handleOpenReopenModal}
                className="w-full sm:w-auto h-9 px-3.5 bg-[#fbf7f0] hover:bg-[#ebdcc9] text-[#5c1622] border border-[#c79e7c] rounded-md text-xs font-bold shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                title="Reopen this closed project to restore editing and Challan modifications"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#5c1622]" />
                <span>Undo / Reopen Project</span>
              </button>
            )}

            {/* Close Project */}
            {project.status === 'RETURNED_RECONCILIATION' && can('PROJECT_CLOSE') && (
              <button
                onClick={handleCloseProject}
                disabled={closing}
                className="w-full sm:w-auto h-9 px-4 bg-[#24160c] hover:bg-[#382315] text-white rounded-md text-xs font-semibold shadow-xs transition flex items-center justify-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4 text-[#c79e7c]" />
                <span>{closing ? 'Closing Project...' : 'Finalize Closure'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Navigation Tabs Bar */}
      <div className="flex items-center gap-1 sm:gap-2 border-b border-[#e8decb] text-xs font-medium overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-3 px-3 transition-all flex items-center gap-1.5 border-b-2 whitespace-nowrap ${activeTab === 'overview'
            ? 'border-[#8f6541] text-[#24160c] font-bold'
            : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
        >
          <Building2 className="w-3.5 h-3.5 text-[#8f6541]" />
          <span>Overview</span>
        </button>

        <button
          onClick={() => setActiveTab('measurements')}
          className={`pb-3 px-3 transition-all flex items-center gap-1.5 border-b-2 whitespace-nowrap ${activeTab === 'measurements'
            ? 'border-[#8f6541] text-[#24160c] font-bold'
            : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
        >
          <Ruler className="w-3.5 h-3.5 text-[#8f6541]" />
          <span>Site Dimensions</span>
        </button>

        <button
          onClick={() => setActiveTab('photos')}
          className={`pb-3 px-3 transition-all flex items-center gap-1.5 border-b-2 whitespace-nowrap ${activeTab === 'photos'
            ? 'border-[#8f6541] text-[#24160c] font-bold'
            : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
        >
          <Camera className="w-3.5 h-3.5 text-[#8f6541]" />
          <span>Photographs ({project.photos?.length || 0})</span>
        </button>

        <button
          onClick={() => setActiveTab('rental')}
          className={`pb-3 px-3 transition-all flex items-center gap-1.5 border-b-2 whitespace-nowrap ${activeTab === 'rental'
            ? 'border-[#8f6541] text-[#24160c] font-bold'
            : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
        >
          <Calendar className="w-3.5 h-3.5 text-[#8f6541]" />
          <span>Rental Schedule & Extensions</span>
        </button>

        {isDismantleCompleted && (
          <button
            onClick={() => setActiveTab('dismantle')}
            className={`pb-3 px-3 transition-all flex items-center gap-1.5 border-b-2 whitespace-nowrap ${activeTab === 'dismantle'
              ? 'border-[#8f6541] text-[#24160c] font-bold'
              : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#8f6541]" />
            <span>Dismantle</span>
          </button>
        )}
      </div>

      {/* TAB CONTENT 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {/* Key Quotation & Pricing Summary */}
          <div className="bg-white p-5 rounded-lg border border-[#e8decb] shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#f0e8db] pb-3">
              <h3 className="text-xs font-bold text-[#24160c] uppercase tracking-wider">
                Commercial Terms & Pricing
              </h3>
              <button
                type="button"
                onClick={() => setShowTermsModal(true)}
                className="text-[11px] font-semibold text-[#714f36] bg-[#fbf7f0] hover:bg-[#f4ebe1] border border-[#ebdcc9] px-2 py-0.5 rounded cursor-pointer transition"
              >
                11 Terms §
              </button>
            </div>
            <div className="space-y-3 text-xs">
              {(() => {
                const finSummary = computeProjectFinancialSummary(project);
                const actualTotal = finSummary.totalAgreedAmount;
                const actualReceived = finSummary.totalReceived;
                const actualBalance = finSummary.totalBalance;
                const dims = extractProjectDimensions(project);
                return (
                  <>
                    <div className="flex justify-between items-center py-1 border-b border-[#f0e8db]">
                      <span className="text-stone-500">Quotation Reference</span>
                      <span className="font-mono font-semibold text-stone-800">{getQuotationReferenceLabel(project.status)}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-[#f0e8db]">
                      <span className="text-stone-500">
                        Rental Cycle Rate
                        <span className="text-[10px] text-stone-400 block font-normal">Term 2: 28 Days / Month</span>
                      </span>
                      <span className="font-mono font-bold text-[#714f36] text-sm">
                        {project.monthlyRentalRate > 0 ? formatINR(project.monthlyRentalRate) : '-'}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-[#f0e8db]">
                      <span className="text-stone-500">Total Agreed Price</span>
                      <span className="font-mono font-bold text-stone-900">
                        {project.totalAmount !== undefined && project.totalAmount !== null ? formatINR(actualTotal, actualTotal % 1 !== 0) : 'Unavailable'}
                      </span>
                    </div>
                    {dims.elevationAreaSqFt > 0 && (
                      <div className="flex justify-between items-center py-1.5 border-b border-[#f0e8db] bg-[#fbf9f5] px-2 rounded">
                        <span className="text-stone-700 font-semibold">Billable Façade Area (Term 1)</span>
                        <span className="font-mono font-bold text-stone-900">
                          {dims.formattedArea} {project.ratePerSqFt ? `(@ ₹${project.ratePerSqFt}/sq. ft.)` : ''}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center py-1.5 border-b border-[#f0e8db] bg-[#fbf7f0] px-2 rounded">
                      <span className="text-[#714f36] font-semibold">Payment Received</span>
                      <span className="font-mono font-bold text-emerald-700">
                        {formatINR(actualReceived)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1.5 border-b border-[#f0e8db] px-2">
                      <span className="text-stone-600 font-semibold">Balance Amount</span>
                      <span className={`font-mono font-bold ${actualBalance > 0 ? 'text-amber-800' : 'text-emerald-700'}`}>
                        {formatINR(actualBalance)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1">
                      <span className="text-stone-500">Applicable GST Rate</span>
                      <span className="font-mono font-semibold text-stone-800">{project.gstPercentage || 18}% (Standard CGST+SGST)</span>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>

          {/* Rental Operational Dates */}
          <div className="bg-white p-5 rounded-lg border border-[#e8decb] shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#f0e8db] pb-3">
              <h3 className="text-xs font-bold text-[#24160c] uppercase tracking-wider">
                Operational Dates & Timelines
              </h3>
              {can('PROJECT_CREATE_INSPECTION') && (
                <button
                  type="button"
                  onClick={() => setEditModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#714f36] bg-[#faf6ee] hover:bg-[#ebdcc9] border border-[#d6c7b2] rounded transition cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Edit Details</span>
                </button>
              )}
            </div>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Planned Installation</span>
                <span className="font-mono text-stone-800">
                  {isDateNotApplicableStatus(project.status) || !(project.plannedInstallationDate || project.installationDate)
                    ? 'N/A'
                    : formatDate(project.plannedInstallationDate || project.installationDate)}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Actual Installation</span>
                <span className="font-mono text-stone-800">
                  {isDateNotApplicableStatus(project.status) || !(project.actualInstallationDate || project.installationDate)
                    ? 'N/A'
                    : formatDate(project.actualInstallationDate || project.installationDate)}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Rental Start Date</span>
                <span className="font-mono font-semibold text-[#714f36]">
                  {isDateNotApplicableStatus(project.status) || !(project.rentalStartDate || project.installationDate)
                    ? 'N/A'
                    : formatDate(project.rentalStartDate || project.installationDate)}
                </span>
              </div>
              {(project.originalRemovalDate || project.originalRentalEndDate) &&
                toDateOnlyString(project.originalRemovalDate || project.originalRentalEndDate) !== toDateOnlyString(effectiveRemovalDate) && (
                  <div className="flex justify-between items-center py-1 border-b border-[#f0e8db]">
                    <span className="text-stone-500">Original Removal Date</span>
                    <span className="font-mono text-stone-600">
                      {isDateNotApplicableStatus(project.status)
                        ? 'N/A'
                        : formatDate(project.originalRemovalDate || project.originalRentalEndDate)}
                    </span>
                  </div>
                )}
              <div className="flex justify-between items-center py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Removal / Expiry Date</span>
                <span className="font-mono font-semibold text-stone-900">
                  {isDateNotApplicableStatus(project.status) || !effectiveRemovalDate
                    ? 'N/A'
                    : formatDate(effectiveRemovalDate)}
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-[#f0e8db]">
                <span className="text-stone-500">Remaining Days</span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] border ${remainingDaysInfo.severity === 'danger' || remainingDaysInfo.severity === 'overdue'
                      ? 'font-bold'
                      : 'font-semibold'
                    } ${remainingDaysInfo.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${remainingDaysInfo.dotClass}`} />
                  <span>{remainingDaysInfo.label}</span>
                </span>
              </div>
              {effectiveDuration.display && (
                <div className="flex justify-between items-center py-1.5 border-b border-[#f0e8db] bg-[#fbf7f0] px-2 rounded">
                  <span className="text-[#714f36] font-semibold">Rental Duration</span>
                  <span className="font-mono font-bold text-[#24160c]">{effectiveDuration.display}</span>
                </div>
              )}
              {project.bufferEndDate && (
                <div className="flex justify-between items-center py-1.5 border-b border-[#f0e8db] bg-amber-50/70 px-2 rounded border border-amber-200/80">
                  <span className="text-amber-900 font-semibold">
                    Buffer Period Expiry (+{effectiveBufferDays}d)
                  </span>
                  <span className="font-mono font-bold text-amber-950">{formatDate(project.bufferEndDate)}</span>
                </div>
              )}
              <div className="flex justify-between items-start gap-2 py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500 shrink-0">Follow-up Date</span>
                <div className="text-right">
                  {project.followUpDate ? (
                    <>
                      <div className="inline-flex items-center gap-1.5 font-mono font-semibold">
                        <span className={followUpStatus.isOverdue || followUpStatus.isDueToday ? 'text-rose-700' : 'text-[#714f36]'}>
                          {formatDate(project.followUpDate)}
                        </span>
                        {followUpStatus.isOverdue && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 text-[9px] font-sans font-bold uppercase">
                            Overdue
                          </span>
                        )}
                        {followUpStatus.isDueToday && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-sans font-bold uppercase">
                            Today
                          </span>
                        )}
                      </div>
                      {project.followUpNotes && (
                        <div className="text-[11px] text-stone-500 mt-0.5">{project.followUpNotes}</div>
                      )}
                    </>
                  ) : (
                    <span className="font-mono text-stone-400">Not Scheduled</span>
                  )}
                </div>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-stone-500">Actual Dismantling Date</span>
                <span className="font-mono text-stone-800">{formatDate(project.actualDismantlingDate)}</span>
              </div>
            </div>
          </div>

          {/* Quick Health & Inspection Summary + Customer Document Handover */}
          <div className="bg-white p-5 rounded-lg border border-[#e8decb] shadow-2xs space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#f0e8db] pb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#24160c]">
                  Site Inspection & Details
                </h3>
                {can('PROJECT_CREATE_INSPECTION') && (
                  <button
                    type="button"
                    onClick={() => setEditModalOpen(true)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#714f36] bg-[#faf6ee] hover:bg-[#ebdcc9] border border-[#d6c7b2] rounded transition cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                )}
              </div>
              <div className="space-y-2 text-xs">
                <div className="p-3 bg-[#fbf9f5] rounded-md border border-[#ede3d4]">
                  <div className="font-semibold text-stone-800">Site Dimensions:</div>
                  <div className="font-mono text-[#714f36] font-bold mt-0.5">
                    {extractProjectDimensions(project).formattedDimensions}
                  </div>
                  <div className="text-[11px] text-[#8c5e39] font-mono font-semibold mt-0.5">
                    Elevation Area: {extractProjectDimensions(project).formattedArea}
                  </div>
                </div>

                {project.siteRemarks && (
                  <div className="p-2.5 bg-[#fbf9f5] rounded-md border border-[#ede3d4] text-[11px] text-stone-600">
                    <span className="font-semibold text-stone-800">Remarks: </span>
                    {project.siteRemarks}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Scaffolding-wise Financial Overview & Payment History */}
          {(() => {
            const fin = computeProjectFinancialSummary(project);
            const scaffoldingItems = project.scaffoldingItems || [];
            const payments = project.scaffoldingPayments || [];
            const outgoingPayments = project.outgoingPayments || [];
            const totalMoneyGiven = outgoingPayments
              .filter((op: any) => !op.isVoided)
              .reduce((sum: number, op: any) => sum + (Number(op.amount) || 0), 0);
            return (
              <div className="md:col-span-2 xl:col-span-3 space-y-5 mt-2">
                {scaffoldingItems.length > 0 && (
                  <div className="bg-white p-5 rounded-lg border border-[#e8decb] shadow-2xs space-y-3">
                    <div className="flex items-center justify-between border-b border-[#f0e8db] pb-2.5">
                      <div>
                        <h3 className="text-xs font-bold text-[#24160c] uppercase tracking-wider">
                          Scaffolding Details (Individual Dimensions)
                        </h3>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          Unit-wise dimensions for {scaffoldingItems.length} scaffolding unit(s)
                        </p>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-[#fbf9f5] text-[10px] font-bold uppercase tracking-wider text-stone-500 border-b border-[#e8decb]">
                          <tr>
                            <th className="px-3 py-2">Unit</th>
                            <th className="px-3 py-2 text-right">Width</th>
                            <th className="px-3 py-2 text-right">Depth</th>
                            <th className="px-3 py-2 text-right">Height</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f0e8db] font-mono">
                          {scaffoldingItems.map((it: any, idx: number) => {
                            const hasDims =
                              it.width !== undefined ||
                              it.depth !== undefined ||
                              it.height !== undefined;
                            const uSuffix = it.unit === 'METERS' ? 'm' : 'ft';
                            return (
                              <tr key={it.id || idx} className="hover:bg-[#fcfbf9]">
                                <td className="px-3 py-2 font-sans font-semibold text-[#24160c]">
                                  {it.label || `Scaffolding ${idx + 1}`}
                                </td>
                                <td className="px-3 py-2 text-right text-stone-700">
                                  {hasDims && it.width !== undefined ? `${it.width} ${uSuffix}` : <span className="text-stone-400 font-sans">Not Available</span>}
                                </td>
                                <td className="px-3 py-2 text-right text-stone-700">
                                  {hasDims && it.depth !== undefined ? `${it.depth} ${uSuffix}` : <span className="text-stone-400 font-sans">Not Available</span>}
                                </td>
                                <td className="px-3 py-2 text-right text-stone-700">
                                  {hasDims && it.height !== undefined ? `${it.height} ${uSuffix}` : <span className="text-stone-400 font-sans">Not Available</span>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {scaffoldingItems.length > 0 && (
                  <div className="bg-white p-5 rounded-lg border border-[#e8decb] shadow-2xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0e8db] pb-3">
                      <div>
                        <h3 className="text-xs font-bold text-[#24160c] uppercase tracking-wider">
                          Scaffolding-wise Financial Overview
                        </h3>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          {fin.scaffoldingCount} Scaffolding unit(s)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenPaymentModal()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#24160c] hover:bg-[#382315] text-[#c79e7c] rounded-md text-xs font-bold shadow-xs transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Payment</span>
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-[#fbf9f5] text-[10px] font-bold uppercase tracking-wider text-stone-500 border-b border-[#e8decb]">
                          <tr>
                            <th className="px-3 py-2.5"># / Scaffolding</th>
                            <th className="px-3 py-2.5">Original Removal</th>
                            <th className="px-3 py-2.5">Current Removal</th>
                            <th className="px-3 py-2.5 text-right">Base Amount</th>
                            <th className="px-3 py-2.5 text-right">Base Received</th>
                            <th className="px-3 py-2.5 text-right">Buffer (Days / Chg / Paid / Due)</th>
                            <th className="px-3 py-2.5 text-right">Extra Rental (Days / Chg / Paid / Due)</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">Total Received</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">Total Overdue</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f0e8db] font-mono">
                          {scaffoldingItems.map((item: any) => {
                            const amt = Number(item.amount) || 0;
                            const rec = Number(item.receivedAmount) || 0;
                            const bal = Math.max(0, Math.round((amt - rec) * 100) / 100);
                            const origRem = item.originalRemovalDate || project.originalRemovalDate;
                            const curRem = item.currentRemovalDate || project.removalDate || project.rentalEndDate;
                            const bufDays = Number(item.bufferDays) || 0;
                            const bufChg = Number(item.bufferCharges) || 0;
                            const bufPaid = Number(item.bufferPaidAmount) || 0;
                            const bufDue = Math.max(0, Math.round((bufChg - bufPaid) * 100) / 100);
                            const extDays = Number(item.extraRentalDays) || 0;
                            const extChg = Number(item.extraRentalCharges) || 0;
                            const extPaid = Number(item.rentalPaidAmount) || 0;
                            const extDue = Math.max(0, Math.round((extChg - extPaid) * 100) / 100);
                            const { totalReceived: scafTotalReceived, totalOverdue: scafTotalOverdue } =
                              computeScaffoldingRowTotals(item);

                            return (
                              <tr key={item.id} className={item.dismantleStatus === 'DISMANTLED' ? 'bg-stone-50/70' : 'hover:bg-[#fcfbf9]'}>
                                <td className="px-3 py-2.5 font-sans font-semibold text-[#24160c]">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-[10px] font-mono text-stone-400">#{item.scaffoldingNumber}</span>
                                    <span>{item.label}</span>
                                    {item.dismantleStatus === 'DISMANTLED' ? (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-stone-200 text-stone-700">
                                        Dismantled
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800">
                                        Active
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 text-stone-600 whitespace-nowrap">{formatDate(origRem)}</td>
                                <td className="px-3 py-2.5 font-bold text-[#24160c] whitespace-nowrap">{formatDate(curRem)}</td>
                                <td className="px-3 py-2.5 text-right text-[#24160c]">{formatINR(amt, amt % 1 !== 0)}</td>
                                <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold">{formatINR(rec, rec % 1 !== 0)}</td>
                                <td className="px-3 py-2.5 text-right text-[11px] whitespace-nowrap">
                                  <span className="text-stone-600">{bufDays}d</span> ·{' '}
                                  <span className="text-[#24160c]">{formatINR(bufChg, bufChg % 1 !== 0)}</span> /{' '}
                                  <span className="text-emerald-700">{formatINR(bufPaid, bufPaid % 1 !== 0)}</span> /{' '}
                                  <span className={bufDue > 0 ? 'text-amber-800 font-bold' : 'text-emerald-700'}>
                                    {formatINR(bufDue, bufDue % 1 !== 0)}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 text-right text-[11px] whitespace-nowrap">
                                  <span className="text-stone-600">{extDays}d</span> ·{' '}
                                  <span className="text-[#24160c]">{formatINR(extChg, extChg % 1 !== 0)}</span> /{' '}
                                  <span className="text-emerald-700">{formatINR(extPaid, extPaid % 1 !== 0)}</span> /{' '}
                                  <span className={extDue > 0 ? 'text-amber-800 font-bold' : 'text-emerald-700'}>
                                    {formatINR(extDue, extDue % 1 !== 0)}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold whitespace-nowrap">
                                  {formatINR(scafTotalReceived, scafTotalReceived % 1 !== 0)}
                                </td>
                                <td
                                  className={`px-3 py-2.5 text-right font-bold whitespace-nowrap ${
                                    scafTotalOverdue > 0 ? 'text-orange-700' : 'text-emerald-700'
                                  }`}
                                >
                                  {formatINR(scafTotalOverdue, scafTotalOverdue % 1 !== 0)}
                                </td>
                                <td className="px-3 py-2.5 text-right font-sans whitespace-nowrap">
                                  {bal > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenPaymentModal(item.id)}
                                      className="text-[11px] font-bold text-[#714f36] hover:underline cursor-pointer"
                                    >
                                      + Pay
                                    </button>
                                  ) : (
                                    <span className="text-[10px] font-semibold text-emerald-700">Settled</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
                      <div className="p-2.5 bg-[#fbf9f5] border border-[#e8decb] rounded-md">
                        <div className="text-[10px] text-stone-500">Scaffolding Total</div>
                        <div className="font-mono font-bold text-[#24160c] mt-0.5">{formatINR(fin.totalScaffoldingAmount, fin.totalScaffoldingAmount % 1 !== 0)}</div>
                      </div>
                      <div className="p-2.5 bg-[#faf6ee] border border-[#d6c7b2] rounded-md">
                        <div className="text-[10px] text-[#59371d] font-bold">Total Agreed</div>
                        <div className="font-mono font-bold text-[#24160c] mt-0.5">{formatINR(fin.totalAgreedAmount, fin.totalAgreedAmount % 1 !== 0)}</div>
                      </div>
                      <div className="p-2.5 bg-emerald-50/60 border border-emerald-200 rounded-md">
                        <div className="text-[10px] text-emerald-800 font-bold">Total Received</div>
                        <div className="font-mono font-bold text-emerald-800 mt-0.5">{formatINR(fin.totalReceived, fin.totalReceived % 1 !== 0)}</div>
                      </div>
                      <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-md">
                        <div className="text-[10px] text-amber-900 font-bold">Total Outstanding</div>
                        <div className="font-mono font-bold text-amber-900 mt-0.5">{formatINR(fin.totalBalance, fin.totalBalance % 1 !== 0)}</div>
                      </div>
                    </div>

                    {/* Buffer & Extra Rental Financial Totals */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                      <div className="p-2.5 bg-[#fbf9f5] border border-[#e8decb] rounded-md">
                        <div className="text-[10px] text-stone-500">Total Buffer Charges</div>
                        <div className="font-mono font-bold text-[#24160c] mt-0.5">{formatINR(fin.bufferChargesTotal, fin.bufferChargesTotal % 1 !== 0)}</div>
                      </div>
                      <div className="p-2.5 bg-emerald-50/40 border border-emerald-200 rounded-md">
                        <div className="text-[10px] text-emerald-800">Total Buffer Received</div>
                        <div className="font-mono font-bold text-emerald-700 mt-0.5">{formatINR(fin.bufferPaidTotal, fin.bufferPaidTotal % 1 !== 0)}</div>
                      </div>
                      <div className="p-2.5 bg-amber-50/40 border border-amber-200 rounded-md">
                        <div className="text-[10px] text-amber-900">Total Buffer Outstanding</div>
                        <div className="font-mono font-bold text-amber-800 mt-0.5">{formatINR(fin.bufferBalanceTotal, fin.bufferBalanceTotal % 1 !== 0)}</div>
                      </div>
                      <div className="p-2.5 bg-[#fbf9f5] border border-[#e8decb] rounded-md">
                        <div className="text-[10px] text-stone-500">Total Extra Rental Charges</div>
                        <div className="font-mono font-bold text-[#24160c] mt-0.5">{formatINR(fin.extensionChargesTotal, fin.extensionChargesTotal % 1 !== 0)}</div>
                      </div>
                      <div className="p-2.5 bg-emerald-50/40 border border-emerald-200 rounded-md">
                        <div className="text-[10px] text-emerald-800">Total Extra Rental Received</div>
                        <div className="font-mono font-bold text-emerald-700 mt-0.5">{formatINR(fin.extensionPaidTotal, fin.extensionPaidTotal % 1 !== 0)}</div>
                      </div>
                      <div className="p-2.5 bg-amber-50/40 border border-amber-200 rounded-md">
                        <div className="text-[10px] text-amber-900">Total Extra Rental Outstanding</div>
                        <div className="font-mono font-bold text-amber-800 mt-0.5">{formatINR(fin.extensionBalanceTotal, fin.extensionBalanceTotal % 1 !== 0)}</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* FINANCIAL TRANSACTIONS & PAYMENT HISTORY */}
                <div className="bg-white p-5 rounded-lg border border-[#e8decb] shadow-2xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0e8db] pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-bold text-[#24160c] uppercase tracking-wider">
                          Financial Transactions &amp; Payment History
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#fbf7f0] text-[#714f36] border border-[#e5dac8]">
                          {payments.length} {payments.length === 1 ? 'transaction' : 'transactions'}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        Every payment received is recorded separately and synced with Project Audit.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenPaymentModal()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#24160c] hover:bg-[#382315] text-[#c79e7c] rounded-md text-xs font-bold shadow-xs transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Payment</span>
                    </button>
                  </div>

                  {/* Financial Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-3 bg-[#fbf9f5] border border-[#e8decb] rounded-md">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">Total Agreed Price</div>
                      <div className="font-mono font-bold text-base text-[#24160c] mt-0.5">
                        {formatINR(fin.totalAgreedAmount, fin.totalAgreedAmount % 1 !== 0)}
                      </div>
                    </div>
                    <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-md">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">Total Payment Received</div>
                      <div className="font-mono font-bold text-base text-emerald-800 mt-0.5">
                        {formatINR(fin.totalReceived, fin.totalReceived % 1 !== 0)}
                      </div>
                    </div>
                    <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-900">Balance Amount</div>
                      <div className={`font-mono font-bold text-base mt-0.5 ${fin.totalBalance > 0 ? 'text-amber-900' : 'text-emerald-800'}`}>
                        {formatINR(fin.totalBalance, fin.totalBalance % 1 !== 0)}
                      </div>
                    </div>
                  </div>

                  {Number(project.openingPaymentReceived || 0) > 0 && (
                    <div className="px-3 py-2 bg-[#fbf7f0] border border-[#e5dac8] rounded-md text-[11px] text-[#59371d] flex items-center justify-between">
                      <span>Opening / Prior Received Balance (before transaction log)</span>
                      <span className="font-mono font-bold">
                        {formatINR(Number(project.openingPaymentReceived), Number(project.openingPaymentReceived) % 1 !== 0)}
                      </span>
                    </div>
                  )}

                  {payments.length === 0 ? (
                    <div className="py-6 text-center text-xs text-stone-500 bg-[#fbf9f5] rounded-md border border-dashed border-[#d6c7b2]">
                      No individual payment transactions recorded yet. Click <strong>+ Add Payment</strong> to record a payment.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards */}
                      <div className="sm:hidden space-y-2.5">
                        {[...payments]
                          .sort((a: any, b: any) =>
                            String(b.paymentDate || b.createdAt || '').localeCompare(String(a.paymentDate || a.createdAt || '')) ||
                            String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
                          )
                          .map((tx: any) => (
                            <div
                              key={tx.id}
                              className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                                tx.isReversed
                                  ? 'bg-rose-50/60 border-rose-200 opacity-75'
                                  : 'bg-[#fbf9f5] border-[#e5dac8]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-semibold text-[#24160c]">
                                  {tx.paymentDate ? formatDate(tx.paymentDate) : 'Legacy Record'}
                                </span>
                                <span className={`font-mono font-bold text-sm ${tx.isReversed ? 'line-through text-rose-700' : 'text-emerald-700'}`}>
                                  {formatINR(Number(tx.amount) || 0, (Number(tx.amount) || 0) % 1 !== 0)}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-600">
                                <span className="px-2 py-0.5 rounded bg-white border border-[#d6c7b2] font-semibold text-[#4d301c]">
                                  {tx.isLegacy || tx.paymentMode === 'LEGACY' ? 'Legacy / Historical Payment' : String(tx.paymentMode || 'CASH').replace(/_/g, ' ')}
                                </span>
                                {tx.transactionReference && (
                                  <span className="font-mono text-stone-500">Ref: {tx.transactionReference}</span>
                                )}
                                {tx.isReversed && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]">
                                    REVERSED
                                  </span>
                                )}
                              </div>
                              {tx.remarks && <div className="text-[11px] text-stone-600">{tx.remarks}</div>}
                              <div className="flex items-center justify-between pt-1 border-t border-[#ece2d2] text-[11px]">
                                <span className="text-stone-500">By: {tx.recordedByName || 'Admin'}</span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedPaymentDetail(tx)}
                                    className="font-semibold text-[#8f6541] hover:underline cursor-pointer"
                                  >
                                    Details
                                  </button>
                                  {!tx.isReversed && can('PROJECT_CLOSE') && (
                                    <button
                                      type="button"
                                      disabled={reversingPaymentId === tx.id}
                                      onClick={() => handleReversePayment(tx.id)}
                                      className="font-semibold text-rose-700 hover:underline cursor-pointer disabled:opacity-50"
                                    >
                                      Reverse
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                      </div>

                      {/* Desktop Table */}
                      <div className="hidden sm:block overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-[#fbf9f5] text-[10px] font-bold uppercase tracking-wider text-stone-500 border-b border-[#e8decb]">
                            <tr>
                              <th className="px-3 py-2.5">Payment Date</th>
                              <th className="px-3 py-2.5 text-right">Amount Received</th>
                              <th className="px-3 py-2.5">Payment Mode</th>
                              <th className="px-3 py-2.5">Transaction Reference</th>
                              <th className="px-3 py-2.5">Payment Note</th>
                              <th className="px-3 py-2.5">Received By</th>
                              <th className="px-3 py-2.5 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#f0e8db]">
                            {[...payments]
                              .sort((a: any, b: any) =>
                                String(b.paymentDate || b.createdAt || '').localeCompare(String(a.paymentDate || a.createdAt || '')) ||
                                String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
                              )
                              .map((tx: any) => (
                                <tr key={tx.id} className={tx.isReversed ? 'bg-rose-50/40 opacity-75' : tx.isLegacy ? 'bg-amber-50/35 hover:bg-amber-50/60' : 'hover:bg-[#fcfbf9]'}>
                                  <td className="px-3 py-2.5 font-mono whitespace-nowrap text-[#24160c]">
                                    {tx.paymentDate ? formatDate(tx.paymentDate) : (
                                      <span className="text-stone-500 italic">Legacy Record</span>
                                    )}
                                  </td>
                                  <td className={`px-3 py-2.5 text-right font-mono font-bold whitespace-nowrap ${tx.isReversed ? 'line-through text-rose-700' : 'text-emerald-700'}`}>
                                    {formatINR(Number(tx.amount) || 0, (Number(tx.amount) || 0) % 1 !== 0)}
                                  </td>
                                  <td className="px-3 py-2.5 whitespace-nowrap">
                                    <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${tx.isLegacy || tx.paymentMode === 'LEGACY' ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-[#fbf7f0] border-[#e5dac8] text-[#4d301c]'}`}>
                                      {tx.isLegacy || tx.paymentMode === 'LEGACY' ? 'Legacy / Historical Payment' : String(tx.paymentMode || 'CASH').replace(/_/g, ' ')}
                                    </span>
                                    {tx.isReversed && (
                                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                        REVERSED
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 font-mono text-stone-600 whitespace-nowrap">
                                    {tx.transactionReference || '—'}
                                  </td>
                                  <td className="px-3 py-2.5 text-stone-600 max-w-[220px] truncate" title={tx.remarks || ''}>
                                    {tx.remarks || '—'}
                                  </td>
                                  <td className="px-3 py-2.5 text-stone-700 whitespace-nowrap">
                                    {tx.recordedByName || 'Admin'}
                                  </td>
                                  <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-2">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedPaymentDetail(tx)}
                                      className="text-[#8f6541] hover:underline font-semibold cursor-pointer"
                                    >
                                      Details
                                    </button>
                                    {!tx.isReversed && can('PROJECT_CLOSE') && (
                                      <button
                                        type="button"
                                        disabled={reversingPaymentId === tx.id}
                                        onClick={() => handleReversePayment(tx.id)}
                                        className="text-rose-700 hover:underline font-semibold cursor-pointer disabled:opacity-50"
                                      >
                                        Reverse
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>

                {/* MONEY GIVEN TO / OUTGOING PAYMENTS */}
                <div className="bg-white p-5 rounded-lg border border-[#e8decb] shadow-2xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0e8db] pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-bold text-[#24160c] uppercase tracking-wider">
                          Money Given To / Outgoing Payments
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#fbf7f0] text-[#714f36] border border-[#e5dac8]">
                          {outgoingPayments.length} {outgoingPayments.length === 1 ? 'entry' : 'entries'}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        Separate from customer receipts — tracks money paid to staff, contractors, or suppliers.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenOutgoingModal}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#24160c] hover:bg-[#382315] text-[#c79e7c] rounded-md text-xs font-bold shadow-xs transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Money Given</span>
                    </button>
                  </div>

                  {/* Outgoing Summary Card */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-3 bg-[#fbf9f5] border border-[#e8decb] rounded-md">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">Total Agreed Amount</div>
                      <div className="font-mono font-bold text-sm text-[#24160c] mt-0.5">
                        {formatINR(fin.totalAgreedAmount, fin.totalAgreedAmount % 1 !== 0)}
                      </div>
                    </div>
                    <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-md">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">Customer Received</div>
                      <div className="font-mono font-bold text-sm text-emerald-800 mt-0.5">
                        {formatINR(fin.totalReceived, fin.totalReceived % 1 !== 0)}
                      </div>
                    </div>
                    <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-900">Customer Outstanding</div>
                      <div className="font-mono font-bold text-sm text-amber-900 mt-0.5">
                        {formatINR(fin.totalBalance, fin.totalBalance % 1 !== 0)}
                      </div>
                    </div>
                    <div className="p-3 bg-rose-50/60 border border-rose-200 rounded-md">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-rose-900">Total Money Given</div>
                      <div className="font-mono font-bold text-sm text-rose-900 mt-0.5">
                        {formatINR(totalMoneyGiven, totalMoneyGiven % 1 !== 0)}
                      </div>
                    </div>
                  </div>

                  {outgoingPayments.length === 0 ? (
                    <div className="py-5 text-center text-xs text-stone-500 bg-[#fbf9f5] rounded-md border border-dashed border-[#d6c7b2]">
                      No outgoing payments recorded yet. Click <strong>+ Add Money Given</strong> to record an expense or payout.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards */}
                      <div className="sm:hidden space-y-2.5">
                        {outgoingPayments.map((op: any) => (
                          <div
                            key={op.id}
                            className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                              op.isVoided ? 'bg-rose-50/60 border-rose-200 opacity-75' : 'bg-[#fbf9f5] border-[#e5dac8]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#24160c]">{op.recipientName}</span>
                              <span className={`font-mono font-bold ${op.isVoided ? 'line-through text-rose-700' : 'text-rose-800'}`}>
                                {formatINR(Number(op.amount) || 0, (Number(op.amount) || 0) % 1 !== 0)}
                              </span>
                            </div>
                            <div className="text-[11px] text-stone-600">{op.purpose}</div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                              <span className="font-mono">{formatDate(op.paymentDate)}</span>
                              <span className="px-2 py-0.5 rounded bg-white border border-[#d6c7b2] font-semibold text-[#4d301c]">
                                {String(op.paymentMode || 'CASH').replace(/_/g, ' ')}
                              </span>
                              {op.isVoided && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]">
                                  VOIDED
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between pt-1 border-t border-[#ece2d2] text-[11px]">
                              <span className="text-stone-500">By: {op.givenByName || 'Admin'}</span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedOutgoingDetail(op)}
                                  className="font-semibold text-[#8f6541] hover:underline cursor-pointer"
                                >
                                  Details
                                </button>
                                {!op.isVoided && can('PROJECT_CLOSE') && (
                                  <button
                                    type="button"
                                    disabled={voidingOutgoingId === op.id}
                                    onClick={() => handleVoidOutgoing(op.id)}
                                    className="font-semibold text-rose-700 hover:underline cursor-pointer disabled:opacity-50"
                                  >
                                    Void
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Table */}
                      <div className="hidden sm:block overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-[#fbf9f5] text-[10px] font-bold uppercase tracking-wider text-stone-500 border-b border-[#e8decb]">
                            <tr>
                              <th className="px-3 py-2.5">Date</th>
                              <th className="px-3 py-2.5">Given To</th>
                              <th className="px-3 py-2.5">Purpose</th>
                              <th className="px-3 py-2.5">Payment Mode</th>
                              <th className="px-3 py-2.5 text-right">Amount</th>
                              <th className="px-3 py-2.5">Given By</th>
                              <th className="px-3 py-2.5 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#f0e8db]">
                            {outgoingPayments.map((op: any) => (
                              <tr key={op.id} className={op.isVoided ? 'bg-rose-50/40 opacity-75' : 'hover:bg-[#fcfbf9]'}>
                                <td className="px-3 py-2.5 font-mono whitespace-nowrap text-[#24160c]">
                                  {formatDate(op.paymentDate)}
                                </td>
                                <td className="px-3 py-2.5 font-semibold text-[#24160c] whitespace-nowrap">
                                  {op.recipientName}
                                </td>
                                <td className="px-3 py-2.5 text-stone-600 max-w-[220px] truncate" title={op.purpose}>
                                  {op.purpose}
                                </td>
                                <td className="px-3 py-2.5 whitespace-nowrap">
                                  <span className="px-2 py-0.5 rounded bg-[#fbf7f0] border border-[#e5dac8] text-[11px] font-semibold text-[#4d301c]">
                                    {String(op.paymentMode || 'CASH').replace(/_/g, ' ')}
                                  </span>
                                  {op.isVoided && (
                                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                      VOIDED
                                    </span>
                                  )}
                                </td>
                                <td className={`px-3 py-2.5 text-right font-mono font-bold whitespace-nowrap ${op.isVoided ? 'line-through text-rose-700' : 'text-rose-800'}`}>
                                  {formatINR(Number(op.amount) || 0, (Number(op.amount) || 0) % 1 !== 0)}
                                </td>
                                <td className="px-3 py-2.5 text-stone-700 whitespace-nowrap">
                                  {op.givenByName || 'Admin'}
                                </td>
                                <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-2">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedOutgoingDetail(op)}
                                    className="text-[#8f6541] hover:underline font-semibold cursor-pointer"
                                  >
                                    Details
                                  </button>
                                  {!op.isVoided && can('PROJECT_CLOSE') && (
                                    <button
                                      type="button"
                                      disabled={voidingOutgoingId === op.id}
                                      onClick={() => handleVoidOutgoing(op.id)}
                                      className="text-rose-700 hover:underline font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                      Void
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>

                {/* PROJECT AUDIT */}
                <ProjectAuditTimeline
                  projectId={project.id}
                  refreshKey={`${project.updatedAt || ''}-${payments.length}-${(project.bufferHistory || []).length}-${(project.rentalExtensionHistory || []).length}`}
                />
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB CONTENT 2: SITE MEASUREMENTS */}
      {activeTab === 'measurements' && (
        <div className="bg-white p-6 rounded-lg border border-[#e8decb] shadow-2xs space-y-6">
          <div className="flex items-center justify-between border-b border-[#f0e8db] pb-3">
            <h2 className="text-sm font-bold text-[#24160c] flex items-center gap-2">
              <Ruler className="w-4 h-4 text-[#8f6541]" />
              <span>Inspection Engineering & Actual Installed Dimensions</span>
            </h2>
            {project.actualMeasurements && (
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded border ${project.actualMeasurements.isCorrect
                ? 'bg-[#fbf7f0] text-[#714f36] border-[#ebdcc9]'
                : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}>
                {project.actualMeasurements.isCorrect ? '✓ Actual Size Verified (100% Match)' : `⚠ Variance: ${project.actualMeasurements.variancePercentage || 0}%`}
              </span>
            )}
          </div>

          {/* Planned Dimensions */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">1. Planned Site Inspection Dimensions</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
              <div className="p-4 bg-[#fbf9f5] rounded-md border border-[#ede3d4]">
                <div className="text-xs text-stone-500 font-medium">Width</div>
                <div className="text-2xl font-bold font-mono text-[#24160c] mt-1">
                  {project.measurements?.width || project.measurements?.length || 0} <span className="text-xs text-stone-500 font-normal">{project.measurements?.unit === 'METERS' ? 'm' : 'ft'}</span>
                </div>
              </div>

              <div className="p-4 bg-[#fbf9f5] rounded-md border border-[#ede3d4]">
                <div className="text-xs text-stone-500 font-medium">Depth</div>
                <div className="text-2xl font-bold font-mono text-[#24160c] mt-1">
                  {project.measurements?.depth !== undefined ? project.measurements.depth : 3} <span className="text-xs text-stone-500 font-normal">{project.measurements?.unit === 'METERS' ? 'm' : 'ft'}</span>
                </div>
              </div>

              <div className="p-4 bg-[#fbf9f5] rounded-md border border-[#ede3d4]">
                <div className="text-xs text-stone-500 font-medium">Height</div>
                <div className="text-2xl font-bold font-mono text-[#24160c] mt-1">
                  {project.measurements?.height || 0} <span className="text-xs text-stone-500 font-normal">{project.measurements?.unit === 'METERS' ? 'm' : 'ft'}</span>
                </div>
              </div>

              <div className="p-4 bg-[#fbf9f5] rounded-md border border-[#ede3d4]">
                <div className="text-xs text-stone-500 font-medium">Calculated Elevation Area</div>
                <div className="text-2xl font-bold font-mono text-[#714f36] mt-1">
                  {extractProjectDimensions(project).formattedArea}
                </div>
              </div>
            </div>
          </div>

          {/* Actual Installed Dimensions (if recorded) */}
          {project.actualMeasurements && (
            <div className="pt-2 border-t border-[#f0e8db]">
              <div className="text-xs font-bold uppercase tracking-wider text-[#714f36] mb-2 flex items-center justify-between">
                <span>2. Actual Installed Dimensions Verified On Site</span>
                <span className="text-[10px] text-stone-500 font-normal">
                  Verified by: {project.actualMeasurements.verifiedBy || 'Supervisor'} on {formatDate(project.actualMeasurements.verifiedAt)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                <div className="p-4 bg-[#fbf7f0] rounded-md border border-[#ebdcc9]">
                  <div className="text-xs text-[#714f36] font-medium">Actual Length</div>
                  <div className="text-2xl font-bold font-mono text-[#24160c] mt-1">
                    {project.actualMeasurements.length} <span className="text-xs text-stone-500 font-normal">{project.actualMeasurements.unit || 'METERS'}</span>
                  </div>
                </div>

                <div className="p-4 bg-[#fbf7f0] rounded-md border border-[#ebdcc9]">
                  <div className="text-xs text-[#714f36] font-medium">Actual Width</div>
                  <div className="text-2xl font-bold font-mono text-[#24160c] mt-1">
                    {project.actualMeasurements.width} <span className="text-xs text-stone-500 font-normal">{project.actualMeasurements.unit || 'METERS'}</span>
                  </div>
                </div>

                <div className="p-4 bg-[#fbf7f0] rounded-md border border-[#ebdcc9]">
                  <div className="text-xs text-[#714f36] font-medium">Actual Height</div>
                  <div className="text-2xl font-bold font-mono text-[#24160c] mt-1">
                    {project.actualMeasurements.height} <span className="text-xs text-stone-500 font-normal">{project.actualMeasurements.unit || 'METERS'}</span>
                  </div>
                </div>

                <div className="p-4 bg-[#fbf7f0] rounded-md border border-[#ebdcc9]">
                  <div className="text-xs text-[#714f36] font-medium">Actual Surface Area</div>
                  <div className="text-2xl font-bold font-mono text-[#714f36] mt-1">
                    {(project.actualMeasurements.length * project.actualMeasurements.height).toFixed(1)} <span className="text-xs text-stone-500 font-normal">sq.m</span>
                  </div>
                </div>
              </div>

              {project.actualMeasurements.remarks && (
                <div className="mt-3 p-3 bg-[#fbf9f5] border border-[#ede3d4] rounded-md text-xs text-stone-700">
                  <span className="font-semibold text-stone-900">Dimension Notes / Field Variance: </span>
                  {project.actualMeasurements.remarks}
                </div>
              )}
            </div>
          )}

          {/* Supervisor in Charge & Workers Crew Information */}
          {(project.installationSupervisor || (project.installationWorkers && project.installationWorkers.length > 0)) && (
            <div className="pt-2 border-t border-[#f0e8db] space-y-4">
              <div className="text-xs font-bold uppercase tracking-wider text-stone-700">3. Installation Supervision & Erection Crew</div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {project.installationSupervisor && (
                  <div className="p-3.5 bg-[#fbf9f5] rounded-md border border-[#ede3d4] space-y-2">
                    <div className="font-bold text-stone-800 flex items-center justify-between">
                      <span>Supervisor in Charge Check</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold ${project.installationSupervisor.isSameSupervisor
                        ? 'bg-[#fbf7f0] text-[#714f36] border border-[#ebdcc9]'
                        : 'bg-amber-100 text-amber-800'
                        }`}>
                        {project.installationSupervisor.isSameSupervisor ? '✓ Assigned Supervisor' : '⚠ Delegated Substitute'}
                      </span>
                    </div>
                    <div className="text-stone-600">
                      <div>Assigned: <strong>{project.installationSupervisor.assignedSupervisorName}</strong></div>
                      <div>Executing: <strong>{project.installationSupervisor.executingSupervisorName}</strong></div>
                      {project.installationSupervisor.delegationRemarks && (
                        <div className="mt-1 text-[11px] text-stone-500 italic">
                          &ldquo;{project.installationSupervisor.delegationRemarks}&rdquo;
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {project.installationWorkers && project.installationWorkers.length > 0 && (
                  <div className="p-3.5 bg-[#fbf9f5] rounded-md border border-[#ede3d4] space-y-2">
                    <div className="font-bold text-stone-800 flex items-center justify-between">
                      <span>Erection Workers & Riggers</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-stone-200 text-stone-700 font-mono">
                        {project.installationWorkers.length} Riggers
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {project.installationWorkers.map((w: { id?: string; name: string; role: string }) => (
                        <span key={w.id || w.name} className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#d6c7b2] rounded text-stone-800 text-[11px]">
                          <strong>{w.name}</strong>
                          <span className="text-stone-400 font-medium">({w.role})</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="p-4 bg-[#fbf9f5] rounded-md border border-[#ede3d4] text-xs space-y-2">
            <div className="font-bold text-stone-800">Scaffolding Technical Classification:</div>
            <div className="text-stone-600">
              {project.measurements?.description || 'Standard heavy duty tubular façade staging with cup-lock nodes at 500mm spacing.'}
            </div>
            <div className="text-[11px] text-stone-400 font-mono pt-2 border-t border-[#ede3d4]">
              Initial inspection measured by: {project.measurements?.measuredBy || project.supervisorName} on {formatDate(project.measurements?.measuredAt)}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT 3: PHOTOGRAPHS */}
      {activeTab === 'photos' && (
        <div className="bg-white p-6 rounded-lg border border-[#e8decb] shadow-2xs space-y-4">
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleUploadProjectPhotos(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#f0e8db] pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#24160c] flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#8f6541]" />
                <span>Project Photographic Records</span>
                {(project.photos || []).length > 0 && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#fbf7f0] text-[#714f36] border border-[#ebdcc9]">
                    {project.photos.length} photos
                  </span>
                )}
              </h2>
              <p className="text-xs text-stone-500">Site inspection, installation quality, shifting, and dismantling condition proof</p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={uploadingPhotos}
                className="px-3.5 py-1.5 bg-[#24160c] hover:bg-[#382315] text-[#c79e7c] border border-[#19100a] rounded-md text-xs font-semibold shadow-xs transition flex items-center gap-1.5"
              >
                {uploadingPhotos ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c79e7c]" />
                    <span>Uploading...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-3.5 h-3.5 text-[#c79e7c]" />
                    <span>Upload Site Photos</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {(project.photos || []).length === 0 ? (
              <div
                onClick={() => photoInputRef.current?.click()}
                className="col-span-3 text-center py-12 px-4 border-2 border-dashed border-[#d6c7b2] hover:border-[#8f6541] rounded-lg cursor-pointer bg-[#fbf9f5] hover:bg-[#fbf7f0] transition group"
              >
                <UploadCloud className="w-8 h-8 text-stone-400 group-hover:text-[#8f6541] mx-auto mb-2 transition" />
                <div className="text-xs font-bold text-stone-700">No photographs uploaded yet</div>
                <div className="text-[11px] text-stone-400 mt-1">Click here to upload site inspection or installation photos</div>
              </div>
            ) : (
              project.photos.map((photo: any) => (
                <div
                  key={photo.id}
                  className="rounded-md overflow-hidden border border-[#e8decb] bg-stone-900 group shadow-2xs cursor-pointer hover:border-[#8f6541] transition"
                  onClick={() => setPreviewPhoto(photo)}
                >
                  <div className="aspect-video relative overflow-hidden bg-stone-900">
                    <img
                      src={photo.fileUrl}
                      alt={photo.fileName}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300 opacity-90 group-hover:opacity-100"
                    />
                    <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                      <span className="p-1.5 bg-black/60 rounded-full text-white shadow-sm">
                        <Maximize2 className="w-4 h-4" />
                      </span>
                    </div>
                    <div className="absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-bold bg-[#140b06]/80 text-[#dfcbab] backdrop-blur-xs font-mono border border-[#382315]">
                      {photo.stageLabel?.replace(/_/g, ' ') || photo.entityType}
                    </div>
                    <button
                      type="button"
                      title="Delete photograph"
                      aria-label={`Delete ${photo.fileName || 'photograph'}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setPhotoActionError(null);
                        setPhotoToDelete(photo);
                      }}
                      className="absolute top-2 left-2 p-1.5 rounded-md bg-[#140b06]/85 hover:bg-rose-700 text-rose-200 hover:text-white border border-[#523622] hover:border-rose-500 shadow-sm transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="p-2.5 text-xs bg-white">
                    <div className="font-medium text-stone-800 truncate flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      <span className="truncate">{photo.fileName}</span>
                    </div>
                    <div className="text-[10px] text-stone-400 mt-0.5 flex justify-between">
                      <span>By: {photo.uploaderName || 'Supervisor'}</span>
                      <span>{formatDate(photo.createdAt)}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Lightbox Modal */}
          {previewPhoto && (
            <div
              className="fixed inset-0 z-50 bg-[#140b06]/85 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setPreviewPhoto(null)}
            >
              <div
                className="relative max-w-4xl w-full bg-stone-950 rounded-lg overflow-hidden shadow-2xl border border-[#523622]"
                onClick={e => e.stopPropagation()}
              >
                <div className="p-3 bg-[#19100a] border-b border-[#382315] flex items-center justify-between text-white text-xs">
                  <div className="flex items-center gap-2">
                    <Camera className="w-4 h-4 text-[#c79e7c]" />
                    <span className="font-semibold text-stone-200">{previewPhoto.fileName}</span>
                    <span className="px-2 py-0.5 bg-[#24160c] border border-[#382315] rounded text-[10px] text-[#c79e7c]">
                      {previewPhoto.stageLabel?.replace(/_/g, ' ') || 'SITE PHOTO'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoActionError(null);
                        setPhotoToDelete(previewPhoto);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-rose-900/60 hover:bg-rose-700 text-rose-100 border border-rose-700/70 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewPhoto(null)}
                      className="p-1 rounded text-stone-400 hover:text-white hover:bg-[#24160c] transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="max-h-[75vh] overflow-hidden flex items-center justify-center bg-black">
                  <img src={previewPhoto.fileUrl} alt={previewPhoto.fileName} className="max-w-full max-h-[75vh] object-contain" />
                </div>
                <div className="p-3 bg-[#19100a] border-t border-[#382315] flex items-center justify-between text-xs text-stone-400">
                  <span>Uploaded by: <strong className="text-white">{previewPhoto.uploaderName || 'Supervisor'}</strong> on {formatDate(previewPhoto.createdAt)}</span>
                  <a
                    href={previewPhoto.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#c79e7c] hover:text-[#dfcbab] flex items-center gap-1 font-medium"
                  >
                    <span>Open original in new tab</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* Delete Photograph Confirmation Modal */}
          {photoToDelete && (
            <div
              className="fixed inset-0 z-50 bg-[#140b06]/75 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => !deletingPhoto && setPhotoToDelete(null)}
            >
              <div
                className="w-full max-w-md bg-white rounded-xl border border-[#d6c7b2] shadow-2xl overflow-hidden text-xs"
                onClick={e => e.stopPropagation()}
              >
                <div className="bg-[#24160c] px-5 py-3.5 text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Trash2 className="w-4 h-4 text-rose-400" />
                    <h3 className="text-sm font-bold">Delete Photograph</h3>
                  </div>
                  <button
                    type="button"
                    disabled={deletingPhoto}
                    onClick={() => setPhotoToDelete(null)}
                    className="p-1 text-stone-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-5 space-y-3">
                  <p className="text-stone-700 leading-relaxed">
                    Are you sure you want to permanently delete{' '}
                    <strong className="text-[#24160c]">{photoToDelete.fileName}</strong>? This action cannot be undone.
                  </p>
                  {photoToDelete.fileUrl && (
                    <div className="h-32 w-full rounded-md overflow-hidden border border-[#e8decb] bg-stone-900">
                      <img
                        src={photoToDelete.fileUrl}
                        alt={photoToDelete.fileName}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                  {photoActionError && (
                    <div className="p-2.5 bg-rose-50 border border-rose-300 rounded text-rose-800 font-semibold">
                      {photoActionError}
                    </div>
                  )}
                </div>
                <div className="px-5 py-3.5 bg-[#fbf9f5] border-t border-[#e8decb] flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={deletingPhoto}
                    onClick={() => setPhotoToDelete(null)}
                    className="px-4 py-1.5 bg-white border border-[#d6c7b2] rounded-md font-semibold text-stone-700 hover:bg-[#faf6ee] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deletingPhoto}
                    onClick={handleConfirmDeletePhoto}
                    className="px-4 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-md font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {deletingPhoto && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{deletingPhoto ? 'Deleting...' : 'Delete Photograph'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT 4: RENTAL & DATES */}
      {activeTab === 'rental' && (
        <div className="bg-white p-5 sm:p-6 rounded-lg border border-[#e8decb] shadow-2xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0e8db] pb-4">
            <div>
              <h2 className="text-sm font-bold text-[#24160c]">Rental Term, Buffer & Extension History</h2>
              <p className="text-xs text-stone-500">Synchronized effective removal dates, rental duration, buffer periods, and extension audit log</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {['INSTALLED', 'ACTIVE_RENTAL', 'EXTENDED'].includes(project.status) &&
                !project.bufferEndDate &&
                can('PROJECT_BUFFER_REQUEST') && (
                  <button
                    type="button"
                    onClick={handleOpenBufferModal}
                    className="px-3.5 py-1.5 bg-[#fbf7f0] hover:bg-[#f4ebe1] text-[#78350f] border border-[#ebdcc9] rounded-md text-xs font-semibold transition cursor-pointer"
                  >
                    Activate Buffer
                  </button>
                )}
              {['ACTIVE_RENTAL', 'INSTALLED', 'EXTENDED', 'BUFFER_PERIOD', 'REMOVAL_PENDING'].includes(project.status) &&
                can('PROJECT_EXTEND') && (
                  <button
                    type="button"
                    onClick={handleOpenExtendModal}
                    className="px-3.5 py-1.5 bg-[#24160c] hover:bg-[#382315] text-[#c79e7c] border border-[#19100a] rounded-md text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    + Extend Rental
                  </button>
                )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-4 bg-[#fbf9f5] rounded-md border border-[#ede3d4]">
              <div className="text-stone-500 font-medium">Installation / Start Date</div>
              <div className="text-base font-bold font-mono text-stone-900 mt-1">
                {isDateNotApplicableStatus(project.status) || !installDate ? 'N/A' : formatDate(installDate)}
              </div>
            </div>
            <div className="p-4 bg-[#fbf9f5] rounded-md border border-[#ede3d4]">
              <div className="text-stone-500 font-medium">Original Removal Date</div>
              <div className="text-base font-bold font-mono text-stone-700 mt-1">
                {isDateNotApplicableStatus(project.status)
                  ? 'N/A'
                  : (project.originalRemovalDate || project.originalRentalEndDate || effectiveRemovalDate)
                    ? formatDate(project.originalRemovalDate || project.originalRentalEndDate || effectiveRemovalDate)
                    : 'N/A'}
              </div>
            </div>
            <div className="p-4 bg-[#fbf9f5] rounded-md border border-[#ede3d4]">
              <div className="text-stone-500 font-medium">Effective Removal Date</div>
              <div className="text-base font-bold font-mono text-[#714f36] mt-1">
                {isDateNotApplicableStatus(project.status) || !effectiveRemovalDate ? 'N/A' : formatDate(effectiveRemovalDate)}
              </div>
              {project.status === 'BUFFER_PERIOD' && project.bufferEndDate && (
                <div className="text-[11px] font-semibold text-amber-800 mt-1">
                  Buffer Period Active (+{effectiveBufferDays} Days)
                </div>
              )}
            </div>
            <div className="p-4 bg-[#fbf9f5] rounded-md border border-[#ede3d4]">
              <div className="text-stone-500 font-medium">Rental Duration & Remaining</div>
              <div className="text-sm font-bold font-mono text-[#24160c] mt-1">
                {isDateNotApplicableStatus(project.status) ? 'N/A' : (effectiveDuration.display || '—')}
              </div>
              <div className="mt-1.5">
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold border ${remainingDaysInfo.badgeClass}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${remainingDaysInfo.dotClass}`} />
                  <span>{remainingDaysInfo.label}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Complete Rental History & Audit Tracking */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wider">Rental History & Audit Tracking</h3>
            {(project.rentalHistory || []).length === 0 && (project.extensions || []).length === 0 && (project.buffers || []).length === 0 ? (
              <div className="p-4 bg-[#fbf9f5] rounded-md border border-[#ede3d4] text-xs text-stone-400 text-center">
                No buffer periods or extensions recorded yet. Project is running on its original schedule.
              </div>
            ) : (
              <div className="space-y-2.5">
                {(project.rentalHistory || []).map((entry: any) => {
                  const unitText =
                    entry.addedUnit === 'DAYS'
                      ? `${entry.addedValue} ${entry.addedValue === 1 ? 'Day' : 'Days'}`
                      : `${entry.addedValue} ${entry.addedValue === 1 ? 'Month' : 'Months'}`;
                  const isBuffer = entry.actionType === 'BUFFER_PERIOD';
                  const isManual = entry.actionType === 'MANUAL_DATE_UPDATE';
                  return (
                    <div
                      key={entry.id}
                      className="p-3.5 bg-[#fbf9f5] rounded-md border border-[#ebdcc9] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${isBuffer
                                ? 'bg-amber-50 text-amber-900 border-amber-300'
                                : isManual
                                  ? 'bg-stone-100 text-stone-800 border-stone-300'
                                  : 'bg-[#f4ebe1] text-[#714f36] border-[#d6b692]'
                              }`}
                          >
                            {isBuffer ? 'Buffer Period' : isManual ? 'Manual Date Edit' : 'Extend Rental'}
                          </span>
                          {entry.addedValue > 0 && (
                            <span className="font-mono font-bold text-[#24160c]">
                              +{unitText}
                            </span>
                          )}
                          {isBuffer && entry.paymentStatus && (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                                entry.paymentStatus === 'PAID'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                  : 'bg-stone-100 text-stone-700 border-stone-300'
                              }`}
                            >
                              {entry.paymentStatus === 'PAID' ? 'Paid' : 'Unpaid'}
                            </span>
                          )}
                        </div>
                        <div className="text-stone-700 font-mono text-[11px]">
                          Previous: <span className="font-semibold">{formatDate(entry.previousRemovalDate)}</span>
                          {' → '}
                          New Effective Date: <span className="font-bold text-[#24160c]">{formatDate(entry.newRemovalDate)}</span>
                          <span className="text-stone-400 ml-2">(Original: {formatDate(entry.originalRemovalDate)})</span>
                        </div>
                        {isBuffer && entry.paymentStatus === 'PAID' && entry.totalAgreedPrice !== undefined && (
                          <div className="text-[11px] font-mono text-[#714f36] bg-[#faf6ee] px-2 py-1 rounded border border-[#ebdcc9] inline-flex flex-wrap gap-3">
                            <span>Total: <strong>{formatINR(entry.totalAgreedPrice)}</strong></span>
                            <span>Received: <strong className="text-emerald-700">{formatINR(entry.paymentReceived || 0)}</strong></span>
                            <span>Balance: <strong className="text-amber-800">{formatINR(entry.balanceAmount || 0)}</strong></span>
                          </div>
                        )}
                        {!isBuffer && !isManual && entry.extensionAmount !== undefined && (
                          <div className="text-[11px] font-mono text-[#714f36] bg-[#faf6ee] px-2 py-1 rounded border border-[#ebdcc9] inline-flex flex-wrap gap-3">
                            <span>Extension Charge: <strong>{formatINR(entry.extensionAmount)}</strong></span>
                            <span>Received: <strong className="text-emerald-700">{formatINR(entry.paymentReceived || 0)}</strong></span>
                            <span>Ext. Balance: <strong className="text-amber-800">{formatINR(entry.balanceAmount || 0)}</strong></span>
                          </div>
                        )}
                        {entry.reason && (
                          <div className="text-[11px] text-stone-500">Note: {entry.reason}</div>
                        )}
                      </div>
                      <div className="sm:text-right text-[11px] text-stone-500 shrink-0">
                        <div className="font-semibold text-stone-800">{entry.changedByName || 'Admin'}</div>
                        <div className="font-mono text-[10px] text-stone-400">{formatDateTime(entry.changedAt)}</div>
                      </div>
                    </div>
                  );
                })}

                {/* Legacy Extensions Fallback (if project had extensions prior to rentalHistory) */}
                {(project.rentalHistory || []).length === 0 &&
                  (project.extensions || []).map((ext: any) => (
                    <div key={ext.id} className="p-3 bg-[#fbf7f0] rounded-md border border-[#ebdcc9] text-xs flex justify-between items-center">
                      <div>
                        <div className="font-mono font-bold text-[#24160c]">{ext.extensionNumber}</div>
                        <div className="text-stone-600 mt-0.5">
                          Extended from {formatDate(ext.previousRentalEndDate)} to {formatDate(ext.newRentalEndDate)} (
                          {ext.extensionValue || ext.durationMonths} {ext.extensionUnit === 'DAYS' ? 'Day(s)' : 'Month(s)'})
                        </div>
                        <div className="text-[11px] text-stone-400 mt-0.5">Reason: {ext.extensionReason}</div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-[10px] text-stone-500 font-sans">By {ext.approverName || 'Admin'}</div>
                        <div className="text-[10px] text-stone-400">{formatDateTime(ext.createdAt)}</div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT 5: DISMANTLE (Visible only after dismantling is completed) */}
      {activeTab === 'dismantle' && isDismantleCompleted && (
        <DismantleReconciliationPanel
          project={project}
          currentUser={currentUser}
          onSaved={(updatedProject) => {
            if (updatedProject) {
              setProject((prev: any) => ({ ...prev, ...updatedProject }));
            }
            fetchProjectDetails();
          }}
        />
      )}

      {/* Official 11 Terms & Conditions Modal */}
      {showTermsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140b06]/70 backdrop-blur-xs"
          onClick={() => setShowTermsModal(false)}
        >
          <div
            className="bg-white rounded-lg max-w-2xl w-full p-6 shadow-xl space-y-4 max-h-[85vh] overflow-hidden flex flex-col border border-[#d6c7b2]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#f0e8db]">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded bg-[#fbf7f0] text-[#714f36] border border-[#ebdcc9] font-bold flex items-center justify-center text-sm">
                  §
                </span>
                <div>
                  <h3 className="text-sm font-serif font-bold text-[#24160c]">Official Business Terms & Conditions</h3>
                  <p className="text-[11px] text-stone-500">Contractual terms applicable to Project {project.projectCode}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="p-1 rounded text-stone-400 hover:text-stone-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-3.5 pr-2 divide-y divide-[#faf6ee] text-xs">
              {(project.termsSnapshot && project.termsSnapshot.length > 0
                ? project.termsSnapshot
                : OFFICIAL_TERMS_AND_CONDITIONS
              ).map((term: any) => (
                <div key={term.id} className="pt-3 first:pt-0">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#fbf7f0] text-[#714f36] border border-[#ebdcc9] font-bold text-[10px] flex items-center justify-center shrink-0">
                      {term.id}
                    </span>
                    <span className="font-bold text-stone-900">{term.title}</span>
                    <span className="text-[10px] text-stone-400 uppercase font-mono ml-auto">{term.category}</span>
                  </div>
                  <p className="text-stone-600 text-xs mt-1 leading-relaxed pl-7">{term.fullText || term.shortSummary || term.content}</p>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#f0e8db] flex justify-end">
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="px-4 py-2 bg-[#24160c] hover:bg-[#382315] text-white rounded-md text-xs font-semibold transition"
              >
                Close Terms
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CANCEL PROJECT CONFIRMATION MODAL */}
      {cancelModalOpen && project && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140b06]/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => !cancelling && setCancelModalOpen(false)} />
          <div className="relative z-10 w-full max-w-lg bg-white rounded-xl shadow-2xl border border-[#d6c7b2] p-6 text-stone-800 space-y-4 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-[#f0e8db] pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-800 flex items-center justify-center shrink-0 border border-rose-200">
                  <AlertOctagon className="w-5 h-5 text-rose-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#24160c]">
                    Cancel Project: {project.projectCode}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Pre-installation project cancellation and stock reservation release
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setCancelModalOpen(false)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Error Banner */}
            {cancelError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{cancelError}</span>
              </div>
            )}

            {/* Project Summary Card */}
            <div className="bg-[#fbf9f5] rounded-lg p-3.5 border border-[#ede3d4] text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Customer:</span>
                <span className="font-bold text-[#24160c]">{project.customerName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Site Location:</span>
                <span className="font-semibold text-stone-800 truncate max-w-[260px]">{project.siteName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Current Lifecycle Status:</span>
                <span className="font-mono font-semibold text-[#8f6541] bg-white px-2 py-0.5 rounded border border-[#ebdcc9]">
                  {project.status}
                </span>
              </div>

              {/* Reserved Stock Details */}
              {project.materials && project.materials.some((m: any) => (m.reservedQuantity || 0) > 0) && (
                <div className="pt-2 border-t border-[#ebdcc9] flex items-center justify-between text-[#8c5e39]">
                  <span className="font-semibold flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" />
                    <span>Active Reserved Scaffolding:</span>
                  </span>
                  <span className="font-mono font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-300">
                    {project.materials.reduce((sum: number, m: any) => sum + (m.reservedQuantity || 0), 0)} pieces will be released
                  </span>
                </div>
              )}
            </div>

            {/* Warning Message */}
            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md text-[11px] text-amber-900 leading-relaxed space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-amber-950">
                <Info className="w-3.5 h-3.5 text-amber-700" />
                <span>Important Cancellation Rules:</span>
              </div>
              <div>• Project will be transitioned to <strong className="text-rose-900">Cancelled</strong> status and moved out of active directory.</div>
              <div>• Any active material reservations will be automatically released back to warehouse usable stock.</div>
              <div>• All project records, site forms, quotations, dimensions, and photos remain permanently saved for audit compliance.</div>
            </div>

            {/* Mandatory Reason Input */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#24160c]">
                Mandatory Cancellation Reason <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                required
                disabled={cancelling}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Enter detailed reason (e.g. Client postponed construction start date, municipal height permit denied, commercial renegotiation)..."
                className="w-full p-2.5 text-xs bg-white border border-[#d6c7b2] rounded-md focus:border-rose-600 focus:ring-1 focus:ring-rose-500 focus:outline-none text-[#24160c]"
              />
            </div>

            {/* Final Confirmation Checkbox */}
            <div className="pt-1">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  disabled={cancelling}
                  checked={cancelConfirmed}
                  onChange={(e) => setCancelConfirmed(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-[#d6c7b2] text-rose-700 focus:ring-rose-600 accent-rose-700 cursor-pointer"
                />
                <span className="text-xs font-semibold text-stone-800 leading-snug">
                  I confirm final cancellation of this pre-installation project. I understand reserved materials will be restored to warehouse available stock.
                </span>
              </label>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#f0e8db]">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setCancelModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-stone-700 bg-white hover:bg-[#faf6ee] border border-[#d8c8b4] rounded-md transition cursor-pointer"
              >
                Keep Project (Back)
              </button>
              <button
                type="button"
                disabled={cancelling || !cancelReason.trim() || !cancelConfirmed}
                onClick={handleExecuteCancel}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 border border-rose-800 rounded-md shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>{cancelling ? 'Cancelling Project...' : 'Confirm Project Cancellation'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DISMANTLE CHALLAN VERIFICATION & CONFIRMATION MODAL */}
      {dismantleModalState !== 'NONE' && project && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140b06]/70 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={() => setDismantleModalState('NONE')} />
          <div className="relative z-10 w-full max-w-lg bg-white rounded-xl shadow-2xl border border-[#d6c7b2] overflow-hidden text-stone-800">
            <div className="bg-[#24160c] px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-[#382315] border border-[#523622] flex items-center justify-center text-[#c79e7c]">
                  {dismantleModalState === 'BLOCKED' ? (
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {dismantleModalState === 'BLOCKED' ? 'Cannot Dismantle Project' : 'Confirm Dismantling'}
                  </h3>
                  <p className="text-[11px] font-mono text-[#c79e7c]">
                    {project.projectCode} · {project.customerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDismantleModalState('NONE')}
                className="p-1 text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs bg-[#fbf9f5]/50">
              {dismantleModalState === 'BLOCKED' ? (
                <>
                  <p className="font-semibold text-rose-900">
                    The following materials are still pending at the site:
                  </p>
                  <ul className="space-y-1.5 bg-rose-50 border border-rose-200 rounded-lg p-3 font-mono text-rose-900">
                    {(dismantleCheck?.pendingMaterials || []).map((m: any) => (
                      <li key={m.materialId} className="font-semibold">
                        • {m.materialName}{m.itemCode ? ` (${m.itemCode})` : ''} – {m.remaining} {m.unit}
                      </li>
                    ))}
                  </ul>
                  <p className="text-stone-600">
                    Please complete material reconciliation in the Challan module before dismantling this project.
                  </p>
                </>
              ) : (
                <>
                  <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-2.5 text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">All issued materials have been reconciled.</div>
                      <div className="text-[11px] text-emerald-800 mt-0.5">
                        Project <strong>{project.projectCode}</strong> ({project.customerName}) is cleared for dismantling &amp; final financial settlement.
                      </div>
                    </div>
                  </div>
                  <p className="text-stone-600">
                    Are you sure you want to proceed to dismantle this project?
                  </p>
                </>
              )}
            </div>

            <div className="bg-white border-t border-[#e5dac8] px-5 py-3.5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDismantleModalState('NONE')}
                className="px-4 py-2 text-xs font-semibold text-stone-700 bg-white hover:bg-[#faf6ee] border border-[#d6c7b2] rounded-md transition cursor-pointer"
              >
                {dismantleModalState === 'BLOCKED' ? 'Close' : 'Cancel'}
              </button>
              {dismantleModalState === 'BLOCKED' ? (
                <Link
                  href={
                    dismantleCheck?.challanIds?.length === 1
                      ? `/challans/${dismantleCheck.challanIds[0]}`
                      : '/challans'
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#c79e7c] bg-[#24160c] hover:bg-[#382315] rounded-md transition"
                >
                  <span>Go to Challan Reconciliation</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDismantleModalState('NONE');
                    router.push(`/projects/${project.id}/dismantle`);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-md transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Confirm &amp; Proceed to Dismantle</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BUFFER PERIOD MODAL (Progressive Scaffolding-Wise UI) */}
      {project && (
        <ScaffoldingRentalActionModal
          mode="BUFFER"
          isOpen={bufferModalOpen}
          project={project}
          actorId={currentUser?.id || 'usr-admin-01'}
          actorName={currentUser?.fullName || 'Admin'}
          onClose={() => setBufferModalOpen(false)}
          onSuccess={async (updated, bannerText) => {
            if (updated) setProject((prev: any) => ({ ...prev, ...updated }));
            await fetchProjectDetails();
            setRentalBanner({ type: 'success', text: bannerText });
          }}
        />
      )}

      {/* EXTEND RENTAL MODAL (Progressive Scaffolding-Wise UI) */}
      {project && (
        <ScaffoldingRentalActionModal
          mode="EXTEND"
          isOpen={extendModalOpen}
          project={project}
          actorId={currentUser?.id || 'usr-admin-01'}
          actorName={currentUser?.fullName || 'Admin'}
          onClose={() => setExtendModalOpen(false)}
          onSuccess={async (updated, bannerText) => {
            if (updated) setProject((prev: any) => ({ ...prev, ...updated }));
            await fetchProjectDetails();
            setRentalBanner({ type: 'success', text: bannerText });
          }}
        />
      )}

      {/* SCAFFOLDING-WISE DISMANTLING MODAL (2-Step Selection + Settlement) */}
      {project && (
        <ScaffoldingDismantleModal
          isOpen={scaffoldingDismantleModalOpen}
          project={project}
          actorId={currentUser?.id || 'usr-admin-01'}
          actorName={currentUser?.fullName || 'Admin'}
          onClose={() => setScaffoldingDismantleModalOpen(false)}
          onSuccess={async (updated, bannerText) => {
            if (updated) setProject((prev: any) => ({ ...prev, ...updated }));
            await fetchProjectDetails();
            setRentalBanner({ type: 'success', text: bannerText });
          }}
        />
      )}

      {/* ADD SCAFFOLDING PAYMENT MODAL */}
      {paymentModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#140b06]/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="fixed inset-0" onClick={() => !submittingPayment && setPaymentModalOpen(false)} />
          <form
            onSubmit={handleSubmitPayment}
            className="relative z-10 w-full max-w-lg bg-white rounded-xl border border-[#d6c7b2] shadow-2xl overflow-hidden text-xs"
          >
            <div className="bg-[#24160c] px-5 py-3.5 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Record Scaffolding Payment</h3>
                <p className="text-[11px] font-mono text-[#c79e7c]">
                  {project.projectCode} · {project.customerName}
                </p>
              </div>
              <button
                type="button"
                disabled={submittingPayment}
                onClick={() => setPaymentModalOpen(false)}
                className="p-1 text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              {paymentError && (
                <div data-field="paymentError" role="alert" className="p-2.5 bg-rose-50 border border-rose-300 rounded text-rose-800 font-semibold">
                  {paymentError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#4d301c] mb-1">
                    Payment Against <span className="text-rose-600">*</span>
                  </label>
                  {(project.scaffoldingItems || []).length > 0 ? (
                    <select
                      value={paymentScaffoldingId}
                      onChange={(e) => {
                        setPaymentScaffoldingId(e.target.value);
                        setPaymentError(null);
                      }}
                      disabled={submittingPayment}
                      className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-semibold text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                    >
                      <option value="ALL_SCAFFOLDING">
                        Common Payment – All Scaffolding (Bal:{' '}
                        {formatINR(
                          (project.scaffoldingItems || []).reduce(
                            (s: number, it: any) =>
                              s + Math.max(0, Math.round(((Number(it.amount) || 0) - (Number(it.receivedAmount) || 0)) * 100) / 100),
                            0
                          ),
                          false
                        )}
                        )
                      </option>
                      {(project.scaffoldingItems || []).map((item: any) => {
                        const rem = Math.max(0, Math.round(((Number(item.amount) || 0) - (Number(item.receivedAmount) || 0)) * 100) / 100);
                        return (
                          <option key={item.id} value={item.id}>
                            {item.label} (Bal: {formatINR(rem, rem % 1 !== 0)})
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <input
                      type="text"
                      readOnly
                      value={`Project Payment (Bal: ${formatINR(
                        computeProjectFinancialSummary(project).totalBalance,
                        computeProjectFinancialSummary(project).totalBalance % 1 !== 0
                      )})`}
                      className="w-full px-3 py-2 bg-[#f3ece2] border border-[#d6c7b2] rounded-md font-semibold text-[#4d301c]"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-[#4d301c] mb-1">
                    Payment Date <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    disabled={submittingPayment}
                    value={paymentDateInput}
                    onChange={(e) => setPaymentDateInput(e.target.value)}
                    className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-mono text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#4d301c] mb-1">
                    Payment Amount (₹) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    disabled={submittingPayment}
                    value={paymentAmountInput}
                    onChange={(e) => setPaymentAmountInput(e.target.value)}
                    placeholder="e.g. 300"
                    className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-mono font-bold text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#4d301c] mb-1">
                    Payment Mode <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={paymentModeInput}
                    onChange={(e) => setPaymentModeInput(e.target.value as any)}
                    disabled={submittingPayment}
                    className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-semibold text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#4d301c] mb-1">
                  Transaction Reference (Optional)
                </label>
                <input
                  type="text"
                  disabled={submittingPayment}
                  value={paymentReferenceInput}
                  onChange={(e) => setPaymentReferenceInput(e.target.value)}
                  placeholder="UPI ID, UTR, or Cheque No."
                  className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#4d301c] mb-1">
                    Payment Remarks (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={submittingPayment}
                    value={paymentRemarksInput}
                    onChange={(e) => setPaymentRemarksInput(e.target.value)}
                    placeholder="e.g. First partial payment"
                    className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#4d301c] mb-1">
                    Received By <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    disabled={submittingPayment}
                    value={paymentReceivedByInput}
                    onChange={(e) => setPaymentReceivedByInput(e.target.value)}
                    placeholder="Receiver name"
                    className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                  />
                </div>
              </div>

              {/* Common Payment Allocation Preview */}
              {paymentScaffoldingId === 'ALL_SCAFFOLDING' && (() => {
                const enteredAmt = Math.max(0, Number(paymentAmountInput) || 0);
                const preview = computeCommonScaffoldingAllocation(
                  project.scaffoldingItems || [],
                  enteredAmt
                );
                return (
                  <div className="p-3 bg-[#fbf7f0] border border-[#d6c7b2] rounded-lg space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#24160c] text-[11px] uppercase tracking-wider">
                        Common Payment Allocation Preview
                      </span>
                      <span className="text-[11px] font-mono text-[#714f36]">
                        Max Collectible: <strong>{formatINR(preview.totalEligibleBalance, preview.totalEligibleBalance % 1 !== 0)}</strong>
                      </span>
                    </div>

                    {preview.exceedsMax && (
                      <div className="p-2 bg-rose-50 border border-rose-300 rounded text-rose-800 font-semibold text-[11px]">
                        Entered amount exceeds combined scaffolding outstanding ({formatINR(preview.totalEligibleBalance, preview.totalEligibleBalance % 1 !== 0)}).
                      </div>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] border border-[#e5dac8] rounded overflow-hidden">
                        <thead className="bg-[#f4ece1] text-[#4d301c]">
                          <tr>
                            <th className="px-2.5 py-1.5 text-left">Scaffolding</th>
                            <th className="px-2.5 py-1.5 text-right">Current Bal</th>
                            <th className="px-2.5 py-1.5 text-right">Allocation</th>
                            <th className="px-2.5 py-1.5 text-right">New Bal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ede3d4] bg-white font-mono">
                          {preview.allocations.map((row) => (
                            <tr key={row.scaffoldingId} className={row.currentBalance === 0 ? 'opacity-50' : ''}>
                              <td className="px-2.5 py-1 font-sans font-semibold text-[#24160c]">{row.scaffoldingLabel}</td>
                              <td className="px-2.5 py-1 text-right text-stone-600">{formatINR(row.currentBalance, row.currentBalance % 1 !== 0)}</td>
                              <td className="px-2.5 py-1 text-right font-bold text-emerald-700">{formatINR(row.allocatedAmount, row.allocatedAmount % 1 !== 0)}</td>
                              <td className="px-2.5 py-1 text-right font-bold text-[#24160c]">{formatINR(row.newBalance, row.newBalance % 1 !== 0)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono pt-1">
                      <span>Customer Paid: <strong>{formatINR(enteredAmt, enteredAmt % 1 !== 0)}</strong></span>
                      <span>Total Allocated: <strong className="text-emerald-700">{formatINR(preview.totalAllocated, preview.totalAllocated % 1 !== 0)}</strong></span>
                      <span>Remaining: <strong className="text-amber-800">{formatINR(preview.remainingOutstanding, preview.remainingOutstanding % 1 !== 0)}</strong></span>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="px-5 py-3.5 bg-[#fbf9f5] border-t border-[#e8decb] flex justify-end gap-2">
              <button
                type="button"
                disabled={submittingPayment}
                onClick={() => setPaymentModalOpen(false)}
                className="px-4 py-1.5 bg-white border border-[#d6c7b2] rounded-md font-semibold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingPayment}
                className="px-4 py-1.5 bg-[#24160c] hover:bg-[#382315] text-[#c79e7c] rounded-md font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submittingPayment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submittingPayment ? 'Saving...' : 'Save Payment'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PAYMENT TRANSACTION DETAILS MODAL */}
      {selectedPaymentDetail && (
        <div className="fixed inset-0 z-50 bg-[#140b06]/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="fixed inset-0" onClick={() => setSelectedPaymentDetail(null)} />
          <div className="relative z-10 w-full max-w-md bg-white rounded-xl border border-[#d6c7b2] shadow-2xl overflow-hidden text-xs">
            <div className="bg-[#24160c] px-5 py-3.5 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Payment Transaction Details</h3>
                <p className="text-[11px] font-mono text-[#c79e7c]">{selectedPaymentDetail.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPaymentDetail(null)}
                className="p-1 text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5">
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Payment Date</span>
                <span className="font-mono font-semibold text-[#24160c]">
                  {selectedPaymentDetail.paymentDate ? formatDate(selectedPaymentDetail.paymentDate) : 'Legacy Record (Date unavailable)'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Amount Received</span>
                <span className="font-mono font-bold text-emerald-700">
                  {formatINR(Number(selectedPaymentDetail.amount) || 0, (Number(selectedPaymentDetail.amount) || 0) % 1 !== 0)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Payment Mode</span>
                <span className="font-semibold text-[#24160c]">
                  {selectedPaymentDetail.isLegacy || selectedPaymentDetail.paymentMode === 'LEGACY'
                    ? 'Legacy / Historical Payment'
                    : String(selectedPaymentDetail.paymentMode || 'CASH').replace(/_/g, ' ')}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Transaction Reference</span>
                <span className="font-mono text-[#24160c]">
                  {selectedPaymentDetail.transactionReference || '—'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Received By</span>
                <span className="font-semibold text-[#24160c]">
                  {selectedPaymentDetail.recordedByName || 'Admin'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Recorded Timestamp</span>
                <span className="font-mono text-[11px] text-stone-600">
                  {selectedPaymentDetail.createdAt ? new Date(selectedPaymentDetail.createdAt).toLocaleString('en-IN') : '—'}
                </span>
              </div>
              {selectedPaymentDetail.remarks && (
                <div className="py-1">
                  <span className="text-stone-500 block mb-1">Payment Note</span>
                  <p className="p-2 bg-[#fbf9f5] border border-[#e8decb] rounded text-[#24160c]">
                    {selectedPaymentDetail.remarks}
                  </p>
                </div>
              )}
              {selectedPaymentDetail.isReversed && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded text-rose-800 space-y-0.5">
                  <div className="font-bold">Reversed by {selectedPaymentDetail.reversedBy || 'Admin'}</div>
                  <div>Reason: {selectedPaymentDetail.reversalReason || '—'}</div>
                </div>
              )}
            </div>
            <div className="px-5 py-3 bg-[#fbf9f5] border-t border-[#e8decb] flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedPaymentDetail(null)}
                className="px-4 py-1.5 bg-[#24160c] text-[#c79e7c] rounded-md font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD MONEY GIVEN / OUTGOING PAYMENT MODAL */}
      {outgoingModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#140b06]/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="fixed inset-0" onClick={() => !submittingOutgoing && setOutgoingModalOpen(false)} />
          <form
            noValidate
            onSubmit={handleSubmitOutgoing}
            className="relative z-10 w-full max-w-lg bg-white rounded-xl border border-[#d6c7b2] shadow-2xl overflow-hidden text-xs max-h-[90dvh] flex flex-col"
          >
            <div className="bg-[#24160c] px-5 py-3.5 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold">Add Money Given (Outgoing Payment)</h3>
                <p className="text-[11px] font-mono text-[#c79e7c]">
                  {project.projectCode} · {project.customerName}
                </p>
              </div>
              <button
                type="button"
                disabled={submittingOutgoing}
                onClick={() => setOutgoingModalOpen(false)}
                className="p-1 text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 overflow-y-auto flex-1">
              {outgoingError && (
                <div data-field="outgoingError" role="alert" className="p-2.5 bg-rose-50 border border-rose-300 rounded text-rose-800 font-semibold">
                  {outgoingError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-[#4d301c] mb-1">
                  Given To / Recipient Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  list="outgoing-recipient-suggestions"
                  disabled={submittingOutgoing}
                  value={outgoingRecipientInput}
                  onChange={(e) => {
                    setOutgoingRecipientInput(e.target.value);
                    setOutgoingError(null);
                  }}
                  placeholder="e.g. Ali, Rahim, Supplier A"
                  className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-semibold text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                />
                <datalist id="outgoing-recipient-suggestions">
                  {Array.from(
                    new Set(
                      [
                        project.supervisorName,
                        ...((project.outgoingPayments || []).map((op: any) => op.recipientName)),
                      ].filter(Boolean)
                    )
                  ).map((name) => (
                    <option key={String(name)} value={String(name)} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#4d301c] mb-1">
                    Amount (₹) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    disabled={submittingOutgoing}
                    value={outgoingAmountInput}
                    onChange={(e) => {
                      setOutgoingAmountInput(e.target.value);
                      setOutgoingError(null);
                    }}
                    placeholder="e.g. 5000"
                    className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-mono font-bold text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#4d301c] mb-1">
                    Payment Date <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    disabled={submittingOutgoing}
                    value={outgoingDateInput}
                    onChange={(e) => {
                      setOutgoingDateInput(e.target.value);
                      setOutgoingError(null);
                    }}
                    className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-mono text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#4d301c] mb-1">
                    Payment Mode <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={outgoingModeInput}
                    onChange={(e) => setOutgoingModeInput(e.target.value as any)}
                    disabled={submittingOutgoing}
                    className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-semibold text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#4d301c] mb-1">
                    Transaction Reference (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={submittingOutgoing}
                    value={outgoingRefInput}
                    onChange={(e) => setOutgoingRefInput(e.target.value)}
                    placeholder="UTR / UPI / Cheque No."
                    className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#4d301c] mb-1">
                  Purpose / Remarks <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={submittingOutgoing}
                  value={outgoingPurposeInput}
                  onChange={(e) => {
                    setOutgoingPurposeInput(e.target.value);
                    setOutgoingError(null);
                  }}
                  placeholder="e.g. Labour Payment, Transport, Material Purchase"
                  className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#4d301c] mb-1">
                  Given By <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={submittingOutgoing}
                  value={outgoingGivenByInput}
                  onChange={(e) => setOutgoingGivenByInput(e.target.value)}
                  className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#4d301c] mb-1">
                  Attachment / Proof (Optional)
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    disabled={submittingOutgoing || uploadingOutgoingFile}
                    onChange={handleOutgoingAttachmentUpload}
                    className="text-[11px] text-[#4d301c] file:mr-2 file:py-1 file:px-2.5 file:rounded file:border file:border-[#d6c7b2] file:text-[11px] file:font-semibold file:bg-[#fbf9f5] file:text-[#24160c] hover:file:bg-[#f2ece1] cursor-pointer"
                  />
                  {uploadingOutgoingFile && (
                    <span className="text-[11px] text-[#8c5e39] inline-flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" /> Uploading...
                    </span>
                  )}
                  {outgoingAttachmentUrl && !uploadingOutgoingFile && (
                    <span className="text-[11px] text-emerald-700 font-semibold">
                      Attached: {outgoingAttachmentName || 'Receipt'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#fbf9f5] border-t border-[#e8decb] flex justify-end gap-2 shrink-0">
              <button
                type="button"
                disabled={submittingOutgoing}
                onClick={() => setOutgoingModalOpen(false)}
                className="px-4 py-1.5 bg-white border border-[#d6c7b2] rounded-md font-semibold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingOutgoing}
                className="px-4 py-1.5 bg-[#24160c] hover:bg-[#382315] text-[#c79e7c] rounded-md font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submittingOutgoing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submittingOutgoing ? 'Saving...' : 'Save Payment'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OUTGOING PAYMENT DETAILS MODAL */}
      {selectedOutgoingDetail && (
        <div className="fixed inset-0 z-50 bg-[#140b06]/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="fixed inset-0" onClick={() => setSelectedOutgoingDetail(null)} />
          <div className="relative z-10 w-full max-w-md bg-white rounded-xl border border-[#d6c7b2] shadow-2xl overflow-hidden text-xs">
            <div className="bg-[#24160c] px-5 py-3.5 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Outgoing Payment Details</h3>
                <p className="text-[11px] font-mono text-[#c79e7c]">{selectedOutgoingDetail.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOutgoingDetail(null)}
                className="p-1 text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5">
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Given To</span>
                <span className="font-bold text-[#24160c]">{selectedOutgoingDetail.recipientName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Amount</span>
                <span className="font-mono font-bold text-rose-800">
                  {formatINR(Number(selectedOutgoingDetail.amount) || 0, (Number(selectedOutgoingDetail.amount) || 0) % 1 !== 0)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Payment Date</span>
                <span className="font-mono text-[#24160c]">{formatDate(selectedOutgoingDetail.paymentDate)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Payment Mode</span>
                <span className="font-semibold text-[#24160c]">
                  {String(selectedOutgoingDetail.paymentMode || 'CASH').replace(/_/g, ' ')}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Reference</span>
                <span className="font-mono text-[#24160c]">{selectedOutgoingDetail.transactionReference || '—'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                <span className="text-stone-500">Given By</span>
                <span className="font-semibold text-[#24160c]">{selectedOutgoingDetail.givenByName || 'Admin'}</span>
              </div>
              <div className="py-1">
                <span className="text-stone-500 block mb-1">Purpose / Remarks</span>
                <p className="p-2 bg-[#fbf9f5] border border-[#e8decb] rounded text-[#24160c]">
                  {selectedOutgoingDetail.purpose}
                </p>
              </div>
              {selectedOutgoingDetail.attachmentUrl && (
                <div className="flex justify-between py-1 border-b border-[#f0e8db]">
                  <span className="text-stone-500">Attachment</span>
                  <a
                    href={selectedOutgoingDetail.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#8c5e39] hover:underline"
                  >
                    {selectedOutgoingDetail.attachmentName || 'View Proof'}
                  </a>
                </div>
              )}
              {selectedOutgoingDetail.isVoided && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded text-rose-800 space-y-0.5">
                  <div className="font-bold">Voided by {selectedOutgoingDetail.voidedBy || 'Admin'}</div>
                  <div>Reason: {selectedOutgoingDetail.voidReason || '—'}</div>
                </div>
              )}
            </div>
            <div className="px-5 py-3 bg-[#fbf9f5] border-t border-[#e8decb] flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedOutgoingDetail(null)}
                className="px-4 py-1.5 bg-[#24160c] text-[#c79e7c] rounded-md font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UNDO / REOPEN CLOSED PROJECT MODAL */}
      {reopenModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#140b06]/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="fixed inset-0" onClick={() => !reopening && setReopenModalOpen(false)} />
          <form
            onSubmit={handleConfirmReopenProject}
            className="relative z-10 w-full max-w-lg bg-white rounded-xl border border-[#d6c7b2] shadow-2xl overflow-hidden text-xs"
          >
            <div className="bg-[#24160c] px-5 py-3.5 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-[#c79e7c]" />
                <div>
                  <h3 className="text-sm font-bold">Reopen Closed Project?</h3>
                  <p className="text-[11px] font-mono text-[#c79e7c]">
                    {project.projectCode} · {project.customerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={reopening}
                onClick={() => setReopenModalOpen(false)}
                className="p-1 text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="p-3 bg-[#fbf7f0] border border-[#e5dac8] rounded-md text-[#24160c] leading-relaxed">
                This project has already been marked as completed/closed. Reopening it will restore the project to an active state and allow authorized users to make further changes, including editing associated Challans.
              </div>

              {reopenError && (
                <div className="p-2.5 bg-rose-50 border border-rose-300 rounded text-rose-800 font-semibold">
                  {reopenError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-[#4d301c] mb-1">
                  Reason for Reopening (Optional)
                </label>
                <select
                  value={reopenReasonPreset}
                  onChange={(e) => setReopenReasonPreset(e.target.value)}
                  disabled={reopening}
                  className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md font-medium text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                >
                  <option value="Incorrect dismantling completion">Incorrect dismantling completion</option>
                  <option value="Challan correction required">Challan correction required</option>
                  <option value="Material entry correction">Material entry correction</option>
                  <option value="Financial correction">Financial correction</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#4d301c] mb-1">
                  Remarks (Optional)
                </label>
                <input
                  type="text"
                  disabled={reopening}
                  value={reopenReasonNotes}
                  onChange={(e) => setReopenReasonNotes(e.target.value)}
                  placeholder="Optional details for audit history..."
                  className="w-full px-3 py-2 bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none"
                />
              </div>

              {reopenNeedsStatusSelect && (
                <div>
                  <label className="block font-semibold text-rose-800 mb-1">
                    Select Target Active Status <span className="text-rose-600">*</span>
                  </label>
                  <select
                    required
                    value={reopenTargetStatus}
                    onChange={(e) => setReopenTargetStatus(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-rose-300 rounded-md font-semibold text-[#24160c]"
                  >
                    <option value="">-- Select Status to Restore --</option>
                    <option value="ACTIVE_RENTAL">Active Rental / Installed</option>
                    <option value="BUFFER_PERIOD">Buffer Period</option>
                    <option value="EXTENDED">Extended</option>
                    <option value="REMOVAL_PENDING">Removal Pending</option>
                    <option value="CONFIRMED_PROJECT">Confirmed (Reserved)</option>
                  </select>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#fbf9f5] border-t border-[#e8decb] flex justify-end gap-2">
              <button
                type="button"
                disabled={reopening}
                onClick={() => setReopenModalOpen(false)}
                className="px-4 py-1.5 bg-white border border-[#d6c7b2] rounded-md font-semibold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reopening}
                className="px-4 py-1.5 bg-[#24160c] hover:bg-[#382315] text-[#c79e7c] rounded-md font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {reopening && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{reopening ? 'Reopening...' : 'Confirm Reopen Project'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT PROJECT DETAILS MODAL */}
      <ProjectFormModal
        isOpen={editModalOpen}
        editingProject={project}
        currentUser={currentUser}
        onClose={() => setEditModalOpen(false)}
        onSaved={(updatedProject) => {
          setProject((prev: any) => ({ ...prev, ...updatedProject }));
          setEditModalOpen(false);
        }}
      />
    </div>
  );
}
