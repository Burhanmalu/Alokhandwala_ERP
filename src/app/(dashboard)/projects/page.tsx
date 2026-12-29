'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  FolderKanban,
  Search,
  Filter,
  PlusCircle,
  Download,
  ChevronRight,
  ChevronDown,
  Check,
  Calendar,
  Building2,
  User,
  Eye,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldAlert,
  Lock,
  X,
  Briefcase,
  Ban,
  Archive,
  FileText,
  AlertOctagon,
  Info,
  Layers,
  ArrowRight,
  XCircle,
  Edit3,
  Loader2,
  Trash2,
  Bell,
  Plus,
  ChevronLeft,
  ArrowUpDown
} from 'lucide-react';
import { Project, ProjectColor, ProjectStatus } from '@/lib/schema';
import { formatINR, formatDate, getStatusBadgeConfig, getDaysDifference, extractProjectDimensions, calculateRentalDurationBreakdown, getRemainingDaysInfo, getFollowUpStatus, getEffectiveRemovalDate, getProjectInstallDateStr, isDateNotApplicableStatus, getProjectDismantleSummary, computeProjectFinancialSummary, classifyProjectColor } from '@/lib/formatters';
import { useAuth } from '@/lib/auth/auth-context';
import { ProjectFormModal } from '@/components/projects/ProjectFormModal';
import MultiSelectFilter from '@/components/ui/MultiSelectFilter';

function getPageNumbers(currentPage: number, totalPages: number): (number | string)[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, '...', totalPages];
  }
  if (currentPage >= totalPages - 3) {
    return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
}

const PROJECT_COLOR_META: Record<
  ProjectColor,
  {
    label: string;
    shortLabel: string;
    pillActive: string;
    pillInactive: string;
    dotClass: string;
    badgeClass: string;
    rowClass: string;
    mobileRowClass: string;
  }
> = {
  GREEN: {
    label: 'Green – Completed',
    shortLabel: 'Green',
    pillActive: 'bg-emerald-700 text-white border-emerald-800 shadow-xs',
    pillInactive: 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    rowClass: 'bg-emerald-50/85 hover:bg-emerald-100/80',
    mobileRowClass: 'bg-emerald-50/85',
  },
  BLUE: {
    label: 'Blue – Removal / Payment Pending',
    shortLabel: 'Blue',
    pillActive: 'bg-sky-700 text-white border-sky-800 shadow-xs',
    pillInactive: 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100',
    dotClass: 'bg-sky-500',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
    rowClass: 'bg-sky-50/85 hover:bg-sky-100/80',
    mobileRowClass: 'bg-sky-50/85',
  },
  RED: {
    label: 'Red – Attention Required',
    shortLabel: 'Red',
    pillActive: 'bg-rose-700 text-white border-rose-800 shadow-xs',
    pillInactive: 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100',
    dotClass: 'bg-rose-600',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
    rowClass: 'bg-rose-50/85 hover:bg-rose-100/80',
    mobileRowClass: 'bg-rose-50/85',
  },
  WHITE: {
    label: 'White – Currently Working',
    shortLabel: 'White',
    pillActive: 'bg-[#24160c] text-[#faf6ee] border-[#24160c] shadow-xs',
    pillInactive: 'bg-white text-stone-700 border-[#d6c7b2] hover:bg-[#fbf7f0]',
    dotClass: 'bg-stone-400',
    badgeClass: 'bg-white text-stone-700 border-stone-300',
    rowClass: 'hover:bg-[#fcfbf9]',
    mobileRowClass: '',
  },
};

function getEffectiveProjectColor(p: Project, _finBalance?: number, _isDismantleCompleted?: boolean): ProjectColor {
  return classifyProjectColor(p).color;
}

const STATUS_TABS: { key: string; label: string }[] = [
  { key: 'ALL', label: 'All Active Projects' },
  { key: 'NOT_INSTALLED', label: 'Not Installed' },
  { key: 'QUOTED', label: 'Quoted' },
  { key: 'CONFIRMED_PROJECT', label: 'Confirmed (Reserved)' },
  { key: 'SCHEDULED', label: 'Scheduled' },
  { key: 'ACTIVE_RENTAL', label: 'Active Rentals' },
  { key: 'BUFFER_PERIOD', label: 'Buffer Period' },
  { key: 'EXTENDED', label: 'Extended' },
  { key: 'OVERDUE_AMOUNT', label: 'Overdue Amount' },
  { key: 'REMOVAL_PENDING', label: 'Removal Pending' },
  { key: 'CLOSED', label: 'Closed' },
  { key: 'CANCELLED', label: 'Cancelled Projects' },
];

interface MenuPosition {
  top?: number;
  bottom?: number;
  left: number;
}

interface MenuAnchorState {
  project: Project;
  triggerEl: HTMLElement;
  position: MenuPosition;
}

const calculateMenuPosition = (rect: DOMRect): MenuPosition => {
  const dropdownHeight = 185;
  const dropdownWidth = 220;
  const padding = 12;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;

  const spaceBelow = viewportHeight - rect.bottom;
  const spaceAbove = rect.top;

  let top: number | undefined;
  let bottom: number | undefined;

  // Intelligently open upwards if not enough space below and more space above
  if (spaceBelow < dropdownHeight && spaceAbove > spaceBelow) {
    bottom = Math.max(padding, viewportHeight - rect.top + 6);
  } else {
    top = Math.max(padding, rect.bottom + 6);
  }

  // Keep aligned with button's left edge, capped to viewport bounds
  let left = rect.left;
  if (left + dropdownWidth > viewportWidth - padding) {
    left = Math.max(padding, viewportWidth - dropdownWidth - padding);
  }
  if (left < padding) {
    left = padding;
  }

  return { top, bottom, left };
};

export default function ProjectsListPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-center text-xs text-stone-400">Loading projects directory...</div>}>
      <ProjectsListContent />
    </React.Suspense>
  );
}

function ProjectsListContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get('status') || 'ALL';
  const initialSearch = searchParams.get('search') || '';
  const initialCustomerId = searchParams.get('customerId') || '';
  const initialColorParam = searchParams.get('colour') || searchParams.get('color') || '';
  const initialBalanceParam = searchParams.get('balance') || '';

  const parseColorsFromParam = (raw: string): ProjectColor[] => {
    if (!raw) return [];
    const valid = new Set<ProjectColor>(['GREEN', 'BLUE', 'RED', 'WHITE']);
    return raw
      .split(',')
      .map((c) => c.trim().toUpperCase() as ProjectColor)
      .filter((c) => valid.has(c));
  };

  const { can, currentUser } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentTab, setCurrentTab] = useState(initialStatus === 'CANCELLED' ? 'CANCELLED' : 'ALL');
  const [statusFilters, setStatusFilters] = useState<string[]>(() =>
    initialStatus && initialStatus !== 'ALL' && initialStatus !== 'CANCELLED' ? [initialStatus] : []
  );
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [customerFilters, setCustomerFilters] = useState<string[]>([]);
  const [siteFilters, setSiteFilters] = useState<string[]>([]);
  const [supervisorFilters, setSupervisorFilters] = useState<string[]>([]);
  const [colorFilters, setColorFilters] = useState<ProjectColor[]>(() =>
    parseColorsFromParam(initialColorParam)
  );
  const [balanceFilter, setBalanceFilter] = useState<'ALL' | 'OUTSTANDING' | 'ZERO'>(() =>
    initialBalanceParam.toUpperCase() === 'OUTSTANDING'
      ? 'OUTSTANDING'
      : initialBalanceParam.toUpperCase() === 'ZERO'
        ? 'ZERO'
        : 'ALL'
  );
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const theadRef = useRef<HTMLTableSectionElement | null>(null);
  const stickyHeaderScrollRef = useRef<HTMLDivElement | null>(null);
  const [isHeaderStuck, setIsHeaderStuck] = useState(false);
  const [stickyColWidths, setStickyColWidths] = useState<number[]>([]);
  const [stickyTableWidth, setStickyTableWidth] = useState<number>(0);
  const [highlightedColumnKey, setHighlightedColumnKey] = useState<string | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const handleScrollToColumn = (colKey: string, thEl: HTMLElement | null) => {
    const container = tableScrollRef.current;
    const realTh =
      (theadRef.current?.querySelector(`th[data-col="${colKey}"]`) as HTMLElement | null) || thEl;
    if (container && realTh) {
      const containerRect = container.getBoundingClientRect();
      const thRect = realTh.getBoundingClientRect();
      const targetLeft = thRect.left - containerRect.left + container.scrollLeft - 12;
      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: 'smooth',
      });
    }

    setHighlightedColumnKey(colKey);
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedColumnKey((prev) => (prev === colKey ? null : prev));
    }, 1200);
  };

  const getColumnHeaderProps = (colKey: string, label: string, baseClass: string, isStickyClone = false) => {
    const isHighlighted = highlightedColumnKey === colKey;
    return {
      'data-col': isStickyClone ? undefined : colKey,
      role: 'button' as const,
      tabIndex: isStickyClone ? -1 : 0,
      title: `Scroll to ${label}`,
      onClick: (e: React.MouseEvent<HTMLTableCellElement>) => {
        handleScrollToColumn(colKey, e.currentTarget);
      },
      onKeyDown: (e: React.KeyboardEvent<HTMLTableCellElement>) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleScrollToColumn(colKey, e.currentTarget);
        }
      },
      className: `${baseClass} cursor-pointer select-none transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8b5e34]/60 ${isHighlighted
          ? 'bg-[#eadbc4] text-[#24160c] shadow-[inset_0_-2px_0_0_#7c4a21]'
          : 'bg-[#fbf9f5] hover:bg-[#f3eadc] hover:text-[#24160c]'
        }`,
    };
  };

  // Sync URL query params (Dashboard card navigation, direct URLs, browser Back/Forward)
  useEffect(() => {
    const stParam = searchParams.get('status') || '';
    const colParam = searchParams.get('colour') || searchParams.get('color') || '';
    const balParam = (searchParams.get('balance') || '').toUpperCase();
    const qParam = searchParams.get('search') || '';

    const nextColors = parseColorsFromParam(colParam);
    setColorFilters(nextColors);

    if (stParam === 'CANCELLED') {
      setCurrentTab('CANCELLED');
      setStatusFilters([]);
    } else {
      setCurrentTab('ALL');
      // If a colour filter is explicitly specified in the URL, do not apply an unrelated status filter
      if (nextColors.length > 0 && !stParam) {
        setStatusFilters([]);
      } else if (stParam && stParam !== 'ALL') {
        setStatusFilters(stParam.split(',').map((s) => s.trim()).filter(Boolean));
      } else {
        setStatusFilters([]);
      }
    }

    if (balParam === 'OUTSTANDING' || balParam === 'ZERO') {
      setBalanceFilter(balParam);
    } else {
      setBalanceFilter('ALL');
    }

    if (qParam) {
      setSearchQuery(qParam);
    }
  }, [searchParams]);
  const [installDateFilter, setInstallDateFilter] = useState('');
  const [sortBy, setSortBy] = useState<string>('RECENT');
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false);
  const filterRef = React.useRef<HTMLDivElement>(null);

  // Pagination State (separate per Active Directory and Cancelled Folder)
  const PAGE_SIZE = 10;
  const [activeCurrentPage, setActiveCurrentPage] = useState(1);
  const [cancelledCurrentPage, setCancelledCurrentPage] = useState(1);

  // Add / Edit Project Form Modal State
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  // Delete Confirmation Modal State
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [restrictionModal, setRestrictionModal] = useState<{
    open: boolean;
    title: string;
    message: string;
  } | null>(null);

  // Cancellation Modal State
  const [projectToCancel, setProjectToCancel] = useState<Project | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelConfirmed, setCancelConfirmed] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Quotation Approval Interactive Status Menu State (Section 1)
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchorState | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const quotationMenuRef = useRef<HTMLDivElement>(null);

  const activeQuotationMenuId = menuAnchor?.project.id || null;
  const setActiveQuotationMenuId = (val: string | null) => {
    if (!val) setMenuAnchor(null);
  };

  const [acceptModalProject, setAcceptModalProject] = useState<Project | null>(null);
  const [rejectModalProject, setRejectModalProject] = useState<Project | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Filter dropdown click outside listener
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setFilterDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Quotation Approval Floating Menu event listeners: outside click, ESC key, scroll, resize
  useEffect(() => {
    if (!menuAnchor) return;

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (quotationMenuRef.current && quotationMenuRef.current.contains(target)) return;
      if (menuAnchor?.triggerEl && menuAnchor.triggerEl.contains(target)) return;
      setMenuAnchor(null);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuAnchor(null);
      }
    }

    function handleScrollResize() {
      if (!menuAnchor?.triggerEl) {
        setMenuAnchor(null);
        return;
      }
      const rect = menuAnchor.triggerEl.getBoundingClientRect();
      if (rect.bottom < -20 || rect.top > window.innerHeight + 20) {
        setMenuAnchor(null);
        return;
      }
      setMenuAnchor(prev => prev ? {
        ...prev,
        position: calculateMenuPosition(rect),
      } : null);
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollResize, true);
    window.addEventListener('resize', handleScrollResize);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollResize, true);
      window.removeEventListener('resize', handleScrollResize);
    };
  }, [menuAnchor]);

  const handleToggleQuotationMenu = (project: Project, e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (menuAnchor?.project.id === project.id) {
      setMenuAnchor(null);
      return;
    }
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const pos = calculateMenuPosition(rect);
    setMenuAnchor({
      project,
      triggerEl: el,
      position: pos,
    });
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    const statusFromUrl = searchParams.get('status');
    if (statusFromUrl) setCurrentTab(statusFromUrl);

    const searchFromUrl = searchParams.get('search');
    if (searchFromUrl !== null) {
      setSearchQuery(searchFromUrl);
      setActiveCurrentPage(1);
    }

    // Deep link redirect for Projects Lifecycle -> Project Confirmation & Material Reservation
    const section = searchParams.get('section') || searchParams.get('tab') || searchParams.get('action');
    const targetProjId = searchParams.get('projectId');
    const targetQtnId = searchParams.get('quotationId');
    if ((section === 'confirmation' || section === 'confirm') && targetProjId) {
      router.replace(`/confirmation?projectId=${encodeURIComponent(targetProjId)}${targetQtnId ? `&quotationId=${encodeURIComponent(targetQtnId)}` : ''}`);
      return;
    }

    const denied = searchParams.get('denied');
    if (denied && currentUser?.role === 'WORKER') {
      setRestrictionModal({
        open: true,
        title: 'Site Registration Restricted',
        message: 'As a Worker, your account permissions allow viewing sites and scaffolding installations you have worked on. Creating new sites requires Supervisor or Admin authorization.',
      });
    }
  }, [searchParams, currentUser, router]);

  const handleAddProjectClick = () => {
    if (currentUser?.role === 'WORKER' || currentUser?.role === 'CLIENT') {
      setRestrictionModal({
        open: true,
        title: 'Project Creation Restricted',
        message: `Your account permissions (${currentUser.role}) do not allow creating projects.\n\nOnly Supervisors and Administrators can add or modify projects.`,
      });
    } else {
      setEditingProject(null);
      setProjectFormOpen(true);
    }
  };

  const handleOpenEditModal = (project: Project) => {
    if (currentUser?.role === 'WORKER' || currentUser?.role === 'CLIENT') {
      setRestrictionModal({
        open: true,
        title: 'Edit Project Restricted',
        message: 'Only Supervisors and Administrators can edit project details.',
      });
      return;
    }
    setEditingProject(project);
    setProjectFormOpen(true);
  };

  const handleProjectSaved = (savedProject: Project, mode: 'create' | 'edit', addAnother: boolean) => {
    if (mode === 'create') {
      setProjects(prev => [savedProject, ...prev]);
      setActiveCurrentPage(1);
      setSuccessBanner(`✓ Project ${savedProject.projectCode} (${savedProject.customerName}) added successfully.`);
    } else {
      setProjects(prev => prev.map(p => (p.id === savedProject.id ? savedProject : p)));
      setSuccessBanner(`✓ Project ${savedProject.projectCode} updated successfully.`);
    }

    if (!addAnother) {
      setProjectFormOpen(false);
      setEditingProject(null);
    }

    setTimeout(() => setSuccessBanner(null), 8000);
  };

  const openDeleteModal = (p: Project) => {
    if (currentUser?.role === 'WORKER' || currentUser?.role === 'CLIENT') {
      setRestrictionModal({
        open: true,
        title: 'Delete Project Restricted',
        message: 'Only Administrators and Supervisors can delete project records.',
      });
      return;
    }
    setProjectToDelete(p);
    setDeleteError(null);
  };

  const handleExecuteDelete = async () => {
    if (!projectToDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/projects/${projectToDelete.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorId: currentUser?.id || 'usr-admin-01',
          actorName: currentUser?.fullName || 'Admin',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to delete project');
      }

      setProjects(prev => prev.filter(p => p.id !== projectToDelete.id));
      setSuccessBanner(`Project ${projectToDelete.projectCode} (${projectToDelete.customerName}) has been deleted.`);
      setProjectToDelete(null);
      setTimeout(() => setSuccessBanner(null), 8000);
    } catch (err: any) {
      setDeleteError(err.message || 'An error occurred while deleting the project.');
    } finally {
      setDeleting(false);
    }
  };

  const fetchProjects = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/projects', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to load projects.');
      }
      setProjects(json.data || []);
    } catch (e: any) {
      setLoadError(e?.message || 'Unable to load projects from database. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  // Helper: check if a project is in pre-installation stage (eligible for cancellation)
  const isPreInstallation = (status: ProjectStatus, actualInstallationDate?: string) => {
    const preStatuses: ProjectStatus[] = [
      'SITE_CREATED',
      'NOT_INSTALLED',
      'QUOTATION_DRAFT',
      'QUOTATION_SENT',
      'QUOTATION_ACCEPTED',
      'QUOTATION_REJECTED',
      'CONFIRMED_PROJECT',
      'SCHEDULED',
    ];
    return preStatuses.includes(status) && !actualInstallationDate;
  };

  // Open Cancel Modal
  const openCancelModal = (p: Project) => {
    setProjectToCancel(p);
    setCancelReason('');
    setCancelConfirmed(false);
    setCancelError(null);
  };

  // Handle Cancel Project Submission
  const handleExecuteCancel = async () => {
    if (!projectToCancel) return;
    if (!cancelReason || !cancelReason.trim()) {
      setCancelError('Please enter a mandatory cancellation reason.');
      return;
    }
    if (!cancelConfirmed) {
      setCancelError('Please check the confirmation box to verify project cancellation.');
      return;
    }

    setCancelling(true);
    setCancelError(null);

    try {
      const res = await fetch(`/api/projects/${projectToCancel.id}/cancel`, {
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

      const updatedProject: Project = json.data.project;
      const releasedCount = json.data.releasedMaterialsCount || 0;

      // Update local state
      setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));

      const successMsg = `Project ${updatedProject.projectCode} cancelled successfully.${releasedCount > 0 ? ` Released ${releasedCount} reserved items back to warehouse stock.` : ''
        } Moved to Cancelled Projects folder.`;

      setSuccessBanner(successMsg);
      setProjectToCancel(null);

      // Auto dismiss success banner after 8 seconds
      setTimeout(() => setSuccessBanner(null), 8000);
    } catch (err: any) {
      setCancelError(err.message || 'An error occurred during project cancellation');
    } finally {
      setCancelling(false);
    }
  };

  // Handle Quotation Accept Submission (Section 1)
  const handleConfirmAccept = async () => {
    if (!acceptModalProject) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const qId = acceptModalProject.quotationId || acceptModalProject.id;
      const res = await fetch(`/api/quotations/${qId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'ACCEPTED',
          actorId: currentUser?.id || 'usr-admin-01',
          actorName: currentUser?.fullName || 'Burhan Malu',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to accept quotation');
      }

      setProjects(prev => prev.map(p => {
        if (p.id === acceptModalProject.id) {
          return {
            ...p,
            status: 'QUOTATION_ACCEPTED',
            quotationStatus: 'ACCEPTED',
            approval_status: 'ACCEPTED',
            approved_at: new Date().toISOString(),
            approved_by: currentUser?.id || 'usr-admin-01',
            approvedByName: currentUser?.fullName || 'Burhan Malu',
          };
        }
        return p;
      }));

      setSuccessBanner(`✓ Commercial Quotation for ${acceptModalProject.projectCode} (${acceptModalProject.customerName}) accepted! Project is now eligible for Confirmation & Plan.`);
      setAcceptModalProject(null);
      setActiveQuotationMenuId(null);
      setTimeout(() => setSuccessBanner(null), 8000);
    } catch (e: any) {
      setActionError(e.message || 'Error accepting quotation');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Quotation Reject Submission (Section 1)
  const handleConfirmReject = async () => {
    if (!rejectModalProject) return;
    if (!rejectionReason.trim()) {
      setActionError('Rejection reason is mandatory.');
      return;
    }
    setActionLoading(true);
    setActionError(null);
    try {
      const qId = rejectModalProject.quotationId || rejectModalProject.id;
      const res = await fetch(`/api/quotations/${qId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'REJECTED',
          reason: rejectionReason.trim(),
          actorId: currentUser?.id || 'usr-admin-01',
          actorName: currentUser?.fullName || 'Burhan Malu',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to reject quotation');
      }

      setProjects(prev => prev.map(p => {
        if (p.id === rejectModalProject.id) {
          return {
            ...p,
            status: 'QUOTATION_REJECTED',
            quotationStatus: 'REJECTED',
            approval_status: 'REJECTED',
            rejected_at: new Date().toISOString(),
            rejected_by: currentUser?.id || 'usr-admin-01',
            rejectedByName: currentUser?.fullName || 'Burhan Malu',
            rejection_reason: rejectionReason.trim(),
          };
        }
        return p;
      }));

      setSuccessBanner(`Commercial Quotation for ${rejectModalProject.projectCode} was marked as Rejected. Project cannot proceed to confirmation.`);
      setRejectModalProject(null);
      setRejectionReason('');
      setActiveQuotationMenuId(null);
      setTimeout(() => setSuccessBanner(null), 8000);
    } catch (e: any) {
      setActionError(e.message || 'Error rejecting quotation');
    } finally {
      setActionLoading(false);
    }
  };

  // Edit Quotation (Section 1)
  const handleEditQuotation = (p: Project) => {
    setActiveQuotationMenuId(null);
    router.push(`/quotation?projectId=${p.id}`);
  };

  // Shared field extractors for consistent display across filters, table, mobile cards, and CSV
  const getProjectInstallDate = (p: Project) => getProjectInstallDateStr(p);

  const getProjectRemovalDate = (p: Project) => getEffectiveRemovalDate(p);

  const getProjectFinancials = (p: Project) => {
    const summary = computeProjectFinancialSummary(p);
    return {
      total: summary.totalAgreedAmount,
      received: summary.totalReceived,
      balance: summary.totalBalance,
    };
  };

  // Distinct dropdown filter lists
  const uniqueCustomers = useMemo(
    () => Array.from(new Set(projects.map(p => p.customerName).filter(Boolean))).sort(),
    [projects]
  );
  const uniqueSites = useMemo(
    () => Array.from(new Set(projects.map(p => p.siteName).filter(Boolean))).sort(),
    [projects]
  );
  const uniqueSupervisors = useMemo(
    () => Array.from(new Set(projects.map(p => p.supervisorName).filter(Boolean))).sort(),
    [projects]
  );

  const hasActiveFilters =
    currentTab !== 'ALL' ||
    statusFilters.length > 0 ||
    Boolean(searchQuery.trim()) ||
    customerFilters.length > 0 ||
    siteFilters.length > 0 ||
    supervisorFilters.length > 0 ||
    colorFilters.length > 0 ||
    balanceFilter !== 'ALL' ||
    Boolean(installDateFilter) ||
    sortBy !== 'RECENT';

  const clearAllFilters = () => {
    setCurrentTab('ALL');
    setStatusFilters([]);
    setSearchQuery('');
    setCustomerFilters([]);
    setSiteFilters([]);
    setSupervisorFilters([]);
    setColorFilters([]);
    setBalanceFilter('ALL');
    setInstallDateFilter('');
    setSortBy('RECENT');
    setActiveCurrentPage(1);
    setCancelledCurrentPage(1);
    router.replace('/projects', { scroll: false });
  };

  const advancedFilterCount =
    (customerFilters.length > 0 ? 1 : 0) +
    (siteFilters.length > 0 ? 1 : 0) +
    (supervisorFilters.length > 0 ? 1 : 0) +
    (balanceFilter !== 'ALL' ? 1 : 0) +
    (installDateFilter ? 1 : 0) +
    (sortBy !== 'RECENT' ? 1 : 0);

  const filteredProjects = useMemo(() => {
    const list = projects.filter(p => {
      if (currentUser?.role === 'WORKER') {
        const hasWorked = (
          p.assignedWorkerIds?.includes(currentUser.id) ||
          p.installationWorkers?.some(w =>
            w.id === currentUser.id ||
            (w.name && currentUser.fullName && (
              w.name.toLowerCase().trim() === currentUser.fullName.toLowerCase().trim() ||
              currentUser.fullName.toLowerCase().includes(w.name.toLowerCase().trim()) ||
              w.name.toLowerCase().includes(currentUser.fullName.toLowerCase().trim())
            ))
          )
        );
        if (!hasWorked) return false;
      }

      // Tab / Multi-Status Filter logic
      if (currentTab === 'CANCELLED') {
        if (p.status !== 'CANCELLED') return false;
      } else {
        // Exclude cancelled projects from the active All Projects directory
        if (p.status === 'CANCELLED') return false;

        if (statusFilters.length > 0) {
          const quotedStatuses: ProjectStatus[] = [
            'QUOTATION_DRAFT',
            'QUOTATION_SENT',
            'QUOTATION_ACCEPTED',
            'QUOTATION_REJECTED',
          ];
          const matchesAnyStatus = statusFilters.some((st) => {
            if (st === 'QUOTED') return quotedStatuses.includes(p.status);
            if (st === 'ACTIVE_RENTAL') {
              return p.status === 'ACTIVE_RENTAL' || p.status === 'INSTALLED' || p.status === 'EXTENDED';
            }
            if (st === 'OVERDUE_AMOUNT') return getProjectFinancials(p).balance > 0;
            return p.status === st;
          });
          if (!matchesAnyStatus) return false;
        }
      }

      if (initialCustomerId && p.customerId !== initialCustomerId) return false;
      if (customerFilters.length > 0 && !customerFilters.includes(p.customerName)) return false;
      if (siteFilters.length > 0 && !siteFilters.includes(p.siteName)) return false;
      if (supervisorFilters.length > 0 && !supervisorFilters.includes(p.supervisorName || '')) return false;

      const finForFilter = getProjectFinancials(p);
      const disForFilter = getProjectDismantleSummary(p);
      const dismantleDoneForFilter =
        disForFilter.totalUnits > 0
          ? disForFilter.allDismantled
          : p.dismantleStatus === 'COMPLETED' ||
          p.status === 'CLOSED' ||
          p.status === 'RETURNED_RECONCILIATION' ||
          Boolean(p.actualDismantlingDate);
      const effectiveColor = getEffectiveProjectColor(p, finForFilter.balance, dismantleDoneForFilter);

      if (colorFilters.length > 0 && !colorFilters.includes(effectiveColor)) return false;
      if (balanceFilter === 'OUTSTANDING' && finForFilter.balance <= 0) return false;
      if (balanceFilter === 'ZERO' && finForFilter.balance > 0) return false;

      if (installDateFilter) {
        const pInstall = getProjectInstallDate(p).slice(0, 10);
        if (pInstall !== installDateFilter) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCode = p.projectCode.toLowerCase().includes(q);
        const matchCust = p.customerName.toLowerCase().includes(q);
        const matchSite = p.siteName.toLowerCase().includes(q);
        const matchSup = (p.supervisorName || '').toLowerCase().includes(q);
        const matchPhone = (p.customerPhone || '').toLowerCase().includes(q);
        const matchContact = (p.contactNumber || '').toLowerCase().includes(q);
        const matchRef = (p.excelRefId || '').toLowerCase().includes(q);
        const matchReason = (p.cancellationReason || '').toLowerCase().includes(q);
        if (!matchCode && !matchCust && !matchSite && !matchSup && !matchPhone && !matchContact && !matchRef && !matchReason) return false;
      }

      return true;
    });

    // Apply Sorting before pagination
    return list.sort((a, b) => {
      switch (sortBy) {
        case 'CODE_ASC':
          return String(a.projectCode || '').localeCompare(String(b.projectCode || ''));
        case 'CODE_DESC':
          return String(b.projectCode || '').localeCompare(String(a.projectCode || ''));
        case 'NAME_ASC':
          return String(a.customerName || '').localeCompare(String(b.customerName || ''));
        case 'NAME_DESC':
          return String(b.customerName || '').localeCompare(String(a.customerName || ''));
        case 'TOTAL_DESC': {
          const aTotal = Number(a.totalAmount ?? a.agreedProjectPrice ?? 0);
          const bTotal = Number(b.totalAmount ?? b.agreedProjectPrice ?? 0);
          return bTotal - aTotal;
        }
        case 'BALANCE_DESC': {
          const aBal = Number(a.balanceAmount ?? 0);
          const bBal = Number(b.balanceAmount ?? 0);
          return bBal - aBal;
        }
        case 'RECENT':
        default: {
          const aDate = a.createdAt || a.installationDate || '';
          const bDate = b.createdAt || b.installationDate || '';
          return bDate.localeCompare(aDate);
        }
      }
    });
  }, [projects, currentTab, statusFilters, searchQuery, customerFilters, siteFilters, supervisorFilters, colorFilters, balanceFilter, installDateFilter, sortBy, currentUser, initialCustomerId]);

  const colorCounts = useMemo(() => {
    const active = projects.filter(p => p.status !== 'CANCELLED');
    const counts: Record<ProjectColor, number> = { GREEN: 0, BLUE: 0, RED: 0, WHITE: 0 };
    active.forEach(p => {
      const cls = classifyProjectColor(p);
      if (!cls.isPreInstallation) {
        counts[cls.color] += 1;
      }
    });
    return counts;
  }, [projects]);

  const statusCounts = useMemo(() => {
    const activeProjects = projects.filter(p => p.status !== 'CANCELLED');
    const counts: Record<string, number> = {
      ALL: activeProjects.length,
      QUOTED: projects.filter(p => ['QUOTATION_DRAFT', 'QUOTATION_SENT', 'QUOTATION_ACCEPTED', 'QUOTATION_REJECTED'].includes(p.status)).length,
      CANCELLED: projects.filter(p => p.status === 'CANCELLED').length,
    };
    STATUS_TABS.forEach(t => {
      if (t.key === 'ALL' || t.key === 'QUOTED' || t.key === 'CANCELLED') return;
      if (t.key === 'ACTIVE_RENTAL') {
        counts[t.key] = projects.filter(p => p.status === 'ACTIVE_RENTAL' || p.status === 'INSTALLED' || p.status === 'EXTENDED').length;
      } else if (t.key === 'OVERDUE_AMOUNT') {
        counts[t.key] = activeProjects.filter(p => getProjectFinancials(p).balance > 0).length;
      } else {
        counts[t.key] = projects.filter(p => p.status === t.key).length;
      }
    });
    return counts;
  }, [projects]);

  const activeTabObj = STATUS_TABS.find(t => t.key === currentTab) || STATUS_TABS[0];
  const isCancelledView = currentTab === 'CANCELLED';
  const currentPage = isCancelledView ? cancelledCurrentPage : activeCurrentPage;
  const setCurrentPage = isCancelledView ? setCancelledCurrentPage : setActiveCurrentPage;

  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / PAGE_SIZE));

  // Automatically move to previous available page if current page exceeds total pages (e.g. after deletion)
  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages, setCurrentPage]);

  // Reset to page 1 when search or filter values change
  const prevFiltersRef = useRef({ searchQuery, statusFilters, customerFilters, siteFilters, supervisorFilters, colorFilters, balanceFilter, installDateFilter, sortBy, currentTab });
  useEffect(() => {
    const prev = prevFiltersRef.current;
    const isFilterOrSearchChanged =
      prev.searchQuery !== searchQuery ||
      prev.statusFilters !== statusFilters ||
      prev.customerFilters !== customerFilters ||
      prev.siteFilters !== siteFilters ||
      prev.supervisorFilters !== supervisorFilters ||
      prev.colorFilters !== colorFilters ||
      prev.balanceFilter !== balanceFilter ||
      prev.installDateFilter !== installDateFilter ||
      prev.sortBy !== sortBy;

    if (isFilterOrSearchChanged) {
      if (isCancelledView) {
        setCancelledCurrentPage(1);
      } else {
        setActiveCurrentPage(1);
      }
    }
    prevFiltersRef.current = { searchQuery, statusFilters, customerFilters, siteFilters, supervisorFilters, colorFilters, balanceFilter, installDateFilter, sortBy, currentTab };
  }, [searchQuery, statusFilters, customerFilters, siteFilters, supervisorFilters, colorFilters, balanceFilter, installDateFilter, sortBy, currentTab, isCancelledView]);

  // Paginated slice for current page
  const paginatedProjects = useMemo(() => {
    const startIndex = (currentPage - 1) * PAGE_SIZE;
    return filteredProjects.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredProjects, currentPage]);

  useEffect(() => {
    const scrollContainer = tableScrollRef.current;
    const thead = theadRef.current;
    if (!scrollContainer || !thead) return;

    const mainEl = scrollContainer.closest('main');

    const measureWidths = () => {
      const ths = Array.from(thead.querySelectorAll('th'));
      if (ths.length === 0) return;
      const widths = ths.map((th) => th.getBoundingClientRect().width);
      const tableEl = thead.closest('table');
      const totalWidth = tableEl ? tableEl.getBoundingClientRect().width : widths.reduce((a, b) => a + b, 0);
      setStickyColWidths(widths);
      setStickyTableWidth(totalWidth);
    };

    const updateStickyState = () => {
      const parentTop = mainEl ? mainEl.getBoundingClientRect().top : 0;
      const tableRect = scrollContainer.getBoundingClientRect();
      const theadHeight = thead.getBoundingClientRect().height || 40;
      const stuck = tableRect.top < parentTop && tableRect.bottom > parentTop + theadHeight;
      setIsHeaderStuck((prev) => (prev === stuck ? prev : stuck));
    };

    measureWidths();
    updateStickyState();

    const resizeObserver = new ResizeObserver(() => {
      measureWidths();
      updateStickyState();
    });
    resizeObserver.observe(scrollContainer);
    resizeObserver.observe(thead);

    const scrollTarget: HTMLElement | Window = mainEl || window;
    scrollTarget.addEventListener('scroll', updateStickyState, { passive: true });
    window.addEventListener('resize', updateStickyState, { passive: true });

    return () => {
      resizeObserver.disconnect();
      scrollTarget.removeEventListener('scroll', updateStickyState);
      window.removeEventListener('resize', updateStickyState);
    };
  }, [isCancelledView, loading, filteredProjects.length, currentPage]);

  useEffect(() => {
    if (isHeaderStuck && stickyHeaderScrollRef.current && tableScrollRef.current) {
      stickyHeaderScrollRef.current.scrollLeft = tableScrollRef.current.scrollLeft;
    }
  }, [isHeaderStuck]);

  const exportToCSV = () => {
    const headers = isCancelledView
      ? ['Project Code', 'Customer', 'Site', 'Supervisor', 'Status', 'Cancellation Date', 'Cancellation Reason', 'Cancelled By']
      : ['Project ID', 'Customer Name', 'Site Name', 'Supervisor', 'Installation Date', 'Removal Date', 'Remaining Days', 'Status', 'Total Amount (INR)', 'Payment Received (INR)', 'Balance Amount (INR)', 'Follow-up Date'];

    const rows = filteredProjects.map(p => {
      if (isCancelledView) {
        return [
          p.projectCode,
          `"${p.customerName}"`,
          `"${p.siteName}"`,
          `"${p.supervisorName || ''}"`,
          p.status,
          p.cancelledAt || p.updatedAt || '',
          `"${(p.cancellationReason || '').replace(/"/g, '""')}"`,
          `"${p.cancelledByName || ''}"`,
        ];
      }
      const fin = getProjectFinancials(p);
      const disSummary = getProjectDismantleSummary(p);
      const removalDateStr = getProjectRemovalDate(p);
      const effectiveRemDate =
        p.scaffoldingItems && p.scaffoldingItems.length > 0
          ? removalDateStr
          : p.bufferEndDate || removalDateStr;
      const remInfo = disSummary.allDismantled
        ? { label: 'Dismantled' }
        : getRemainingDaysInfo(effectiveRemDate, p.status);
      return [
        p.projectCode,
        `"${p.customerName}"`,
        `"${p.siteName}"`,
        `"${p.supervisorName || ''}"`,
        isDateNotApplicableStatus(p.status) || !getProjectInstallDate(p) ? 'N/A' : getProjectInstallDate(p),
        isDateNotApplicableStatus(p.status) || !removalDateStr ? 'N/A' : removalDateStr,
        `"${remInfo.label}"`,
        p.status,
        fin.total,
        fin.received,
        fin.balance,
        p.followUpDate || '',
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `alokhandwala_projects_${currentTab.toLowerCase()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5">
      {/* Success Notification Banner */}
      {successBanner && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-lg text-xs text-emerald-900 flex items-center justify-between shadow-2xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{successBanner}</span>
          </div>
          <button
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-700 hover:text-emerald-950 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-[#24160c] border border-[#19100a] rounded-lg p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-mono tracking-widest text-[#c79e7c] uppercase">Commercial Operations</span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-[#c79e7c] shrink-0" />
            <span>
              {currentUser.role === 'WORKER'
                ? 'Assigned Sites'
                : currentUser.role === 'SUPERVISOR'
                  ? 'Assigned Projects'
                  : 'Projects Directory'}
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={exportToCSV}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-stone-200 bg-[#382315] hover:bg-[#4a301e] border border-[#523622] rounded-md transition shadow-xs cursor-pointer min-h-[40px] sm:min-h-0"
          >
            <Download className="w-3.5 h-3.5 text-[#c79e7c]" />
            <span>Export CSV</span>
          </button>

          {can('PROJECT_CREATE_INSPECTION') && (
            <button
              onClick={handleAddProjectClick}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-bold text-[#1c120c] bg-[#c79e7c] hover:bg-[#dfcbab] rounded-md shadow-xs transition cursor-pointer min-h-[40px] sm:min-h-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Top Folder Navigation: Active Directory vs Cancelled Archive */}
      <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:gap-2 border-b border-[#e5dac8] pb-1">
        <button
          type="button"
          onClick={() => setCurrentTab('ALL')}
          className={`flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2.5 text-xs font-bold border-b-2 transition -mb-[5px] cursor-pointer whitespace-nowrap min-h-[42px] ${!isCancelledView
            ? 'border-[#8f6541] text-[#24160c] bg-white rounded-t-lg'
            : 'border-transparent text-stone-600 hover:text-[#24160c] hover:bg-[#fbf9f5] rounded-t-lg'
            }`}
        >
          <FolderKanban className={`w-4 h-4 shrink-0 ${!isCancelledView ? 'text-[#8f6541]' : 'text-stone-400'}`} />
          <span className="sm:hidden truncate">Active</span>
          <span className="hidden sm:inline">Active Projects Directory</span>
          <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${!isCancelledView ? 'bg-[#24160c] text-white' : 'bg-[#ebdcc9] text-[#24160c]'
            }`}>
            {statusCounts.ALL || 0}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('CANCELLED')}
          className={`flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2.5 text-xs font-bold border-b-2 transition -mb-[5px] cursor-pointer whitespace-nowrap min-h-[42px] ${isCancelledView
            ? 'border-rose-600 text-rose-900 bg-white rounded-t-lg'
            : 'border-transparent text-stone-600 hover:text-rose-900 hover:bg-rose-50/50 rounded-t-lg'
            }`}
        >
          <Ban className={`w-4 h-4 shrink-0 ${isCancelledView ? 'text-rose-600' : 'text-stone-400'}`} />
          <span className="sm:hidden truncate">Cancelled</span>
          <span className="hidden sm:inline">Cancelled Projects Folder</span>
          <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${isCancelledView ? 'bg-rose-700 text-white' : 'bg-stone-200 text-stone-700'
            }`}>
            {statusCounts.CANCELLED || 0}
          </span>
        </button>
      </div>

      {/* Cancelled Projects Archive Banner (when in Cancelled Folder) */}
      {isCancelledView && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-900 flex items-start gap-3 shadow-2xs">
          <Archive className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold">Cancelled Projects Archive Folder</div>
            <p className="text-[11px] text-rose-800 leading-relaxed">
              All projects cancelled during pre-installation are safely archived here with their complete customer details, quotation history, site photos, and audit logs preserved. Scaffolding material reservations were automatically released and restored to available warehouse stock.
            </p>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-3 sm:p-3.5 rounded-lg border border-[#e8decb] space-y-3 shadow-2xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex flex-col sm:flex-row flex-1 items-stretch sm:items-center gap-2.5">
            {/* Search Box (Full Width on Mobile) */}
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder={isCancelledView ? "Search cancelled projects by code, customer, or reason..." : "Search projects by code, customer, mobile, site, or staff..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-9 py-2.5 sm:py-1.5 text-sm sm:text-xs bg-[#fbf9f5] border border-[#d6c7b2] rounded-md focus:bg-white focus:border-[#8f6541] focus:ring-1 focus:ring-[#8f6541] focus:outline-none text-stone-800 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 p-1.5"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Multi-Select Status Filter Dropdown (Full Width on Mobile) */}
            {!isCancelledView && (
              <div className="w-full sm:w-56 shrink-0">
                <MultiSelectFilter
                  placeholder="All Statuses"
                  options={STATUS_TABS.filter((t) => t.key !== 'ALL' && t.key !== 'CANCELLED').map((t) => ({
                    value: t.key,
                    label: t.label,
                    count: statusCounts[t.key] || 0,
                  }))}
                  selectedValues={statusFilters}
                  onChange={setStatusFilters}
                  searchableThreshold={99}
                />
              </div>
            )}
          </div>

          {/* Status Count and Clear All Pill */}
          <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-stone-500 font-medium whitespace-nowrap">
            <span>
              {isCancelledView ? 'Cancelled Projects:' : 'Projects Found:'}{' '}
              <span className="font-bold text-[#24160c]">{filteredProjects.length}</span>
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-1 bg-[#fbf7f0] text-[#714f36] hover:text-[#24160c] border border-[#ebdcc9] rounded-md text-xs sm:text-[11px] font-semibold cursor-pointer"
                title="Reset all filters"
              >
                <X className="w-3 h-3" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>

        {/* Project Colour Filter Chips (Horizontally Scrollable on Mobile, Wrapped on Desktop) */}
        {!isCancelledView && (
          <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap pt-2.5 pb-1 border-t border-[#f0e8db] -mx-0.5 px-0.5">
            <button
              type="button"
              onClick={() => {
                setColorFilters([]);
                const params = new URLSearchParams(searchParams.toString());
                params.delete('colour');
                params.delete('color');
                const qs = params.toString();
                router.replace(qs ? `/projects?${qs}` : '/projects', { scroll: false });
              }}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-full text-xs sm:text-[11px] font-semibold border transition cursor-pointer ${colorFilters.length === 0
                  ? 'bg-[#24160c] text-[#faf6ee] border-[#24160c]'
                  : 'bg-[#fbf9f5] text-stone-700 border-[#d6c7b2] hover:bg-[#f0e8db]'
                }`}
            >
              All Projects ({statusCounts.ALL || 0})
            </button>
            {(['GREEN', 'BLUE', 'RED', 'WHITE'] as ProjectColor[]).map((col) => {
              const meta = PROJECT_COLOR_META[col];
              const isSelected = colorFilters.includes(col);
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    const nextColors = colorFilters.includes(col)
                      ? colorFilters.filter((c) => c !== col)
                      : [...colorFilters, col];
                    setColorFilters(nextColors);
                    // Clear incompatible ACTIVE_RENTAL status filter when selecting GREEN or BLUE
                    const nextStatusFilters =
                      (col === 'GREEN' || col === 'BLUE') &&
                        statusFilters.includes('ACTIVE_RENTAL')
                        ? []
                        : statusFilters;
                    if (nextStatusFilters !== statusFilters) {
                      setStatusFilters([]);
                    }
                    const params = new URLSearchParams(searchParams.toString());
                    params.delete('color');
                    if (nextColors.length > 0) {
                      params.set('colour', nextColors.join(','));
                    } else {
                      params.delete('colour');
                    }
                    if (nextStatusFilters.length === 0) {
                      params.delete('status');
                    }
                    const qs = params.toString();
                    router.replace(qs ? `/projects?${qs}` : '/projects', { scroll: false });
                  }}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-full text-xs sm:text-[11px] font-semibold border transition cursor-pointer ${isSelected ? meta.pillActive : meta.pillInactive
                    }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? 'bg-white' : meta.dotClass}`} />
                  <span>{meta.label}</span>
                  <span className="font-mono opacity-80">({colorCounts[col] || 0})</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Mobile Collapsible Advanced Filters Toggle */}
        <div className="md:hidden pt-2 border-t border-[#f0e8db]">
          <button
            type="button"
            onClick={() => setAdvancedFiltersOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-md bg-[#fbf9f5] hover:bg-[#f4ede2] border border-[#e5dac8] text-xs font-bold text-[#24160c] transition cursor-pointer min-h-[40px]"
          >
            <span className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-[#8f6541]" />
              <span>Advanced Filters</span>
              {advancedFilterCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#24160c] text-[#faf6ee] text-[10px] font-mono">
                  {advancedFilterCount}
                </span>
              )}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[#8f6541] transition-transform duration-200 ${advancedFiltersOpen ? 'rotate-180' : ''
                }`}
            />
          </button>
        </div>

        {/* Dedicated Attribute Filters: Customer, Site, Supervisor, Balance, Installation Date, Sort By */}
        <div
          className={`${advancedFiltersOpen ? 'grid' : 'hidden md:grid'
            } grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-2.5 md:border-t border-[#f0e8db] text-xs`}
        >
          <MultiSelectFilter
            label="Customer"
            placeholder="All Customers"
            options={uniqueCustomers.map((c) => ({ value: c, label: c }))}
            selectedValues={customerFilters}
            onChange={setCustomerFilters}
          />

          <MultiSelectFilter
            label="Site"
            placeholder="All Sites"
            options={uniqueSites.map((s) => ({ value: s, label: s }))}
            selectedValues={siteFilters}
            onChange={setSiteFilters}
          />

          <MultiSelectFilter
            label="Supervisor"
            placeholder="All Supervisors"
            options={uniqueSupervisors.map((sup) => ({ value: sup, label: sup }))}
            selectedValues={supervisorFilters}
            onChange={setSupervisorFilters}
          />

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#9c826e] mb-1">
              Outstanding Balance
            </label>
            <select
              value={balanceFilter}
              onChange={(e) => setBalanceFilter(e.target.value as 'ALL' | 'OUTSTANDING' | 'ZERO')}
              className="w-full px-2.5 py-1.5 text-xs bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Balances</option>
              <option value="OUTSTANDING">Outstanding (&gt; ₹0)</option>
              <option value="ZERO">Settled (₹0)</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#9c826e] mb-1">
              Installation Date
            </label>
            <div className="relative">
              <input
                type="date"
                value={installDateFilter}
                onChange={(e) => setInstallDateFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c] font-mono focus:bg-white focus:border-[#8f6541] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#9c826e] mb-1">
              Sort By
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-[#fbf9f5] border border-[#d6c7b2] rounded-md text-[#24160c] focus:bg-white focus:border-[#8f6541] focus:outline-none cursor-pointer"
            >
              <option value="RECENT">Recently Updated</option>
              <option value="CODE_ASC">Project ID (Ascending)</option>
              <option value="CODE_DESC">Project ID (Descending)</option>
              <option value="NAME_ASC">Customer Name (A–Z)</option>
              <option value="NAME_DESC">Customer Name (Z–A)</option>
              <option value="TOTAL_DESC">Highest Agreed Price</option>
              <option value="BALANCE_DESC">Highest Outstanding Balance</option>
            </select>
          </div>
        </div>
      </div>

      {loadError && (
        <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={fetchProjects}
            className="px-3 py-1.5 bg-white border border-rose-300 rounded-md text-xs font-bold text-rose-800 hover:bg-rose-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Projects Directory Container */}
      <div className="md:bg-white md:rounded-lg md:border md:border-[#e8decb] md:shadow-2xs">
        {/* Mobile View (< 768px): Responsive Project Cards */}
        <div className="block md:hidden space-y-3">
          {loading ? (
            <div className="p-8 bg-white rounded-xl border border-[#e8decb] text-center text-sm text-stone-400">Loading project records...</div>
          ) : filteredProjects.length === 0 ? (
            <div className="p-8 bg-white rounded-xl border border-[#e8decb] text-center">
              <FolderKanban className="w-8 h-8 text-stone-300 mx-auto mb-2" />
              <p className="font-semibold text-stone-700 text-sm">
                {isCancelledView ? 'No cancelled projects' : 'No active project records found'}
              </p>
              <p className="text-xs text-stone-500 mb-3 mt-1">
                {isCancelledView
                  ? 'Projects cancelled during pre-installation will be archived here.'
                  : currentUser?.role === 'WORKER'
                    ? 'You have not been assigned to any scaffolding sites yet.'
                    : 'Click "+ Add Project" to initialize a new project record.'}
              </p>
              {!isCancelledView && can('PROJECT_CREATE_INSPECTION') && (
                <button
                  type="button"
                  onClick={handleAddProjectClick}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#24160c] text-white rounded-md text-xs font-semibold hover:bg-[#382315] transition cursor-pointer min-h-[40px]"
                >
                  <Plus className="w-3.5 h-3.5 text-[#c79e7c]" />
                  <span>Add Project</span>
                </button>
              )}
            </div>
          ) : (
            paginatedProjects.map((p) => {
              const badge = getStatusBadgeConfig(p.status);
              const installDate = getProjectInstallDate(p);
              const removalDate = getProjectRemovalDate(p);
              const fin = getProjectFinancials(p);
              const disSummary = getProjectDismantleSummary(p);
              const isDismantleCompleted =
                disSummary.totalUnits > 0
                  ? disSummary.allDismantled
                  : p.dismantleStatus === 'COMPLETED' ||
                  p.status === 'CLOSED' ||
                  p.status === 'RETURNED_RECONCILIATION' ||
                  Boolean(p.actualDismantlingDate);
              const effColor = getEffectiveProjectColor(p, fin.balance, isDismantleCompleted);
              const colorMeta = PROJECT_COLOR_META[effColor];
              const cardThemeClass =
                effColor === 'GREEN'
                  ? 'bg-emerald-50/90 border-emerald-200'
                  : effColor === 'BLUE'
                    ? 'bg-sky-50/90 border-sky-200'
                    : effColor === 'RED'
                      ? 'bg-rose-50/90 border-rose-200'
                      : 'bg-white border-[#e5dac8]';

              return (
                <div key={p.id} className={`rounded-xl border p-4 shadow-2xs space-y-3 ${cardThemeClass}`}>
                  {/* Top Section: Project ID, Status & Colour Badges, Customer Name */}
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/projects/${p.id}`} className="font-mono font-bold text-[#24160c] text-sm hover:underline">
                        {p.projectCode}
                      </Link>
                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${badge.className}`}>
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${badge.dotColor}`} />
                          <span>{badge.label}</span>
                        </span>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${colorMeta.badgeClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${colorMeta.dotClass}`} />
                          <span>{colorMeta.shortLabel}</span>
                        </span>
                        {p.manualVerificationRequired && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap">
                            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                            <span>Verify</span>
                          </span>
                        )}
                        {disSummary.dismantledCount > 0 && !disSummary.allDismantled && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap">
                            {disSummary.dismantledCount}/{disSummary.totalUnits} Dismantled
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="font-bold text-[#24160c] text-[15px] leading-snug break-words">{p.customerName}</div>
                    {p.customerPhone && (
                      <div className="text-xs font-mono text-stone-500">{p.customerPhone}</div>
                    )}
                  </div>

                  {/* Middle Section: Site Name, Supervisor, Installation Date, Removal Date */}
                  {isCancelledView ? (
                    <div className="bg-rose-50/70 p-3 rounded-lg border border-rose-200/70 text-xs space-y-1">
                      <div className="text-rose-900">
                        <strong className="text-rose-950">Cancelled:</strong> {formatDate(p.cancelledAt || p.updatedAt)}
                      </div>
                      <div className="text-rose-800">
                        <strong className="text-rose-950">Reason:</strong> {p.cancellationReason || 'Pre-installation cancellation'}
                      </div>
                      {p.cancelledByName && (
                        <div className="text-[11px] text-rose-700">By: {p.cancelledByName}</div>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-2.5 border-t border-black/10 text-[13px]">
                        <div className="col-span-2 flex items-start gap-1.5 text-stone-700">
                          <Building2 className="w-4 h-4 text-[#8f6541] shrink-0 mt-0.5" />
                          <span className="font-medium break-words">{p.siteName}</span>
                        </div>
                        <div>
                          <span className="text-stone-500 block text-[11px]">Supervisor</span>
                          <span className="font-semibold text-stone-800">{p.supervisorName || '—'}</span>
                        </div>
                        <div>
                          <span className="text-stone-500 block text-[11px]">Follow-up Date</span>
                          {(() => {
                            if (!p.followUpDate) return <span className="font-mono text-stone-400">—</span>;
                            const fStatus = getFollowUpStatus(p.followUpDate, removalDate, p.status);
                            return (
                              <span className={`font-mono font-semibold inline-flex items-center gap-1 ${fStatus.isOverdue || fStatus.isDueToday ? 'text-rose-700' : 'text-stone-800'}`}>
                                {formatDate(p.followUpDate)}
                              </span>
                            );
                          })()}
                        </div>
                        <div>
                          <span className="text-stone-500 block text-[11px]">Installation Date</span>
                          <span className="font-mono font-medium text-stone-800">
                            {isDateNotApplicableStatus(p.status) || !installDate ? 'N/A' : formatDate(installDate)}
                          </span>
                        </div>
                        <div>
                          <span className="text-stone-500 block text-[11px]">Removal Date</span>
                          <span className="font-mono font-medium text-stone-800">
                            {isDateNotApplicableStatus(p.status) || !removalDate ? 'N/A' : formatDate(removalDate)}
                          </span>
                        </div>
                      </div>

                      {/* Bottom Section: Total, Received, Balance, Remaining Days */}
                      <div className="pt-2.5 border-t border-black/10 space-y-2.5">
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <span className="text-stone-500 block text-[11px]">Total</span>
                            <span className="font-mono font-bold text-sm text-[#24160c]">{formatINR(fin.total, false)}</span>
                          </div>
                          <div>
                            <span className="text-stone-500 block text-[11px]">Received</span>
                            <span className="font-mono font-semibold text-sm text-emerald-700">{formatINR(fin.received, false)}</span>
                          </div>
                          <div>
                            <span className="text-stone-500 block text-[11px]">Balance</span>
                            <span className={`font-mono font-bold text-sm ${fin.balance > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                              {formatINR(fin.balance, false)}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-stone-500">Remaining Days</span>
                          {(() => {
                            if (disSummary.allDismantled) {
                              return (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-bold border bg-stone-100 text-stone-700 border-stone-300">
                                  <span className="w-1.5 h-1.5 rounded-full bg-stone-500" />
                                  <span>Dismantled</span>
                                </span>
                              );
                            }
                            const effectiveRem =
                              p.scaffoldingItems && p.scaffoldingItems.length > 0
                                ? removalDate
                                : p.bufferEndDate || removalDate;
                            const remInfo = getRemainingDaysInfo(effectiveRem, p.status);
                            return (
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-bold border ${remInfo.badgeClass}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${remInfo.dotClass}`} />
                                <span>{remInfo.label}</span>
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                    </>
                  )}

                  {/* Actions */}
                  <div className="pt-1 flex items-center gap-2">
                    <Link
                      href={`/projects/${p.id}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#24160c] hover:bg-[#382315] text-white font-semibold rounded-lg transition text-xs min-h-[40px]"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#c79e7c]" />
                      <span>View Details</span>
                    </Link>

                    {!isCancelledView && can('PROJECT_CREATE_INSPECTION') && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(p)}
                        className="px-3.5 py-2.5 text-[#24160c] bg-white hover:bg-[#faf6ee] border border-[#d6c7b2] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer min-h-[40px]"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#8f6541]" />
                        <span>Edit</span>
                      </button>
                    )}

                    {can('PROJECT_CLOSE') && (
                      <button
                        type="button"
                        onClick={() => openDeleteModal(p)}
                        aria-label="Delete project"
                        className="px-3 py-2.5 text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-lg text-xs font-semibold inline-flex items-center justify-center transition cursor-pointer min-h-[40px] min-w-[40px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block sticky top-0 z-20 h-0 overflow-visible pointer-events-none">
          {isHeaderStuck && stickyColWidths.length > 0 && (
            <div
              ref={stickyHeaderScrollRef}
              className="overflow-hidden bg-[#fbf9f5] border-b border-[#e8decb] shadow-sm pointer-events-auto"
            >
              <table
                className="text-left text-xs table-fixed"
                style={{ width: stickyTableWidth > 0 ? `${stickyTableWidth}px` : '100%' }}
              >
                <colgroup>
                  {stickyColWidths.map((w, idx) => (
                    <col key={idx} style={{ width: `${w}px` }} />
                  ))}
                </colgroup>
                <thead className="bg-[#fbf9f5] text-stone-600 uppercase tracking-wider text-[10px] font-semibold">
                  {isCancelledView ? (
                    <tr>
                      <th className="px-4 py-3">Project ID</th>
                      <th className="px-4 py-3">Customer & Site</th>
                      <th className="px-4 py-3">Supervisor</th>
                      <th className="px-4 py-3">Cancellation Date</th>
                      <th className="px-4 py-3">Mandatory Cancellation Reason</th>
                      <th className="px-4 py-3">Cancelled By</th>
                      <th className="px-4 py-3 whitespace-nowrap text-center">Actions</th>
                    </tr>
                  ) : (
                    <tr>
                      <th {...getColumnHeaderProps('projectId', 'Project ID', 'px-3 py-3 whitespace-nowrap', true)}>Project ID</th>
                      <th {...getColumnHeaderProps('customerName', 'Customer Name', 'px-3 py-3 whitespace-nowrap', true)}>Customer Name</th>
                      <th {...getColumnHeaderProps('siteName', 'Site Name', 'px-3 py-3 whitespace-nowrap', true)}>Site Name</th>
                      <th {...getColumnHeaderProps('supervisor', 'Supervisor', 'px-3 py-3 whitespace-nowrap', true)}>Supervisor</th>
                      <th {...getColumnHeaderProps('installationDate', 'Installation Date', 'px-3 py-3 whitespace-nowrap', true)}>Installation Date</th>
                      <th {...getColumnHeaderProps('removalDate', 'Removal Date', 'px-3 py-3 whitespace-nowrap', true)}>Removal Date</th>
                      <th {...getColumnHeaderProps('remainingDays', 'Remaining Days', 'px-3 py-3 whitespace-nowrap', true)}>Remaining Days</th>
                      <th {...getColumnHeaderProps('status', 'Status', 'px-3 py-3 whitespace-nowrap', true)}>Status</th>
                      <th {...getColumnHeaderProps('totalAmount', 'Total Amount', 'px-3 py-3 whitespace-nowrap text-right', true)}>Total Amount</th>
                      <th {...getColumnHeaderProps('paymentReceived', 'Payment Received', 'px-3 py-3 whitespace-nowrap text-right', true)}>Payment Received</th>
                      <th {...getColumnHeaderProps('balanceAmount', 'Balance Amount', 'px-3 py-3 whitespace-nowrap text-right', true)}>Balance Amount</th>
                      <th {...getColumnHeaderProps('followUpDate', 'Follow-up Date', 'px-3 py-3 whitespace-nowrap', true)}>Follow-up Date</th>
                      <th {...getColumnHeaderProps('actions', 'Actions', 'px-4 py-3 whitespace-nowrap text-center min-w-[220px] w-[220px]', true)}>Actions</th>
                    </tr>
                  )}
                </thead>
              </table>
            </div>
          )}
        </div>

        <div
          ref={tableScrollRef}
          onScroll={(e) => {
            if (stickyHeaderScrollRef.current) {
              stickyHeaderScrollRef.current.scrollLeft = e.currentTarget.scrollLeft;
            }
          }}
          className="hidden md:block overflow-x-auto md:rounded-lg"
        >
          <table className="w-full text-left text-xs">
            <thead ref={theadRef} className="bg-[#fbf9f5] text-stone-600 uppercase tracking-wider text-[10px] font-semibold border-b border-[#e8decb]">
              {isCancelledView ? (
                <tr>
                  <th className="px-4 py-3">Project ID</th>
                  <th className="px-4 py-3">Customer & Site</th>
                  <th className="px-4 py-3">Supervisor</th>
                  <th className="px-4 py-3">Cancellation Date</th>
                  <th className="px-4 py-3">Mandatory Cancellation Reason</th>
                  <th className="px-4 py-3">Cancelled By</th>
                  <th className="px-4 py-3 whitespace-nowrap text-center min-w-[160px] w-[160px]">Actions</th>
                </tr>
              ) : (
                <tr>
                  <th {...getColumnHeaderProps('projectId', 'Project ID', 'px-3 py-3 whitespace-nowrap')}>Project ID</th>
                  <th {...getColumnHeaderProps('customerName', 'Customer Name', 'px-3 py-3 whitespace-nowrap')}>Customer Name</th>
                  <th {...getColumnHeaderProps('siteName', 'Site Name', 'px-3 py-3 whitespace-nowrap')}>Site Name</th>
                  <th {...getColumnHeaderProps('supervisor', 'Supervisor', 'px-3 py-3 whitespace-nowrap')}>Supervisor</th>
                  <th {...getColumnHeaderProps('installationDate', 'Installation Date', 'px-3 py-3 whitespace-nowrap')}>Installation Date</th>
                  <th {...getColumnHeaderProps('removalDate', 'Removal Date', 'px-3 py-3 whitespace-nowrap')}>Removal Date</th>
                  <th {...getColumnHeaderProps('remainingDays', 'Remaining Days', 'px-3 py-3 whitespace-nowrap')}>Remaining Days</th>
                  <th {...getColumnHeaderProps('status', 'Status', 'px-3 py-3 whitespace-nowrap')}>Status</th>
                  <th {...getColumnHeaderProps('totalAmount', 'Total Amount', 'px-3 py-3 whitespace-nowrap text-right')}>Total Amount</th>
                  <th {...getColumnHeaderProps('paymentReceived', 'Payment Received', 'px-3 py-3 whitespace-nowrap text-right')}>Payment Received</th>
                  <th {...getColumnHeaderProps('balanceAmount', 'Balance Amount', 'px-3 py-3 whitespace-nowrap text-right')}>Balance Amount</th>
                  <th {...getColumnHeaderProps('followUpDate', 'Follow-up Date', 'px-3 py-3 whitespace-nowrap')}>Follow-up Date</th>
                  <th {...getColumnHeaderProps('actions', 'Actions', 'px-4 py-3 whitespace-nowrap text-center min-w-[220px] w-[220px]')}>Actions</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-[#f0e8db]">
              {loading ? (
                <tr>
                  <td colSpan={isCancelledView ? 7 : 13} className="px-4 py-12 text-center text-stone-400">
                    Loading project records...
                  </td>
                </tr>
              ) : filteredProjects.length === 0 ? (
                <tr>
                  <td colSpan={isCancelledView ? 7 : 13} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center justify-center text-stone-400 gap-2 max-w-sm mx-auto">
                      {isCancelledView ? (
                        <>
                          <Archive className="w-8 h-8 text-stone-300" />
                          <p className="font-semibold text-stone-700 text-sm">No Cancelled Projects</p>
                          <p className="text-xs text-stone-500">
                            Pre-installation projects that are cancelled will appear in this archive folder.
                          </p>
                        </>
                      ) : (
                        <>
                          <FolderKanban className="w-8 h-8 text-stone-300" />
                          <p className="font-semibold text-stone-700 text-sm">No active project records found</p>
                          <p className="text-xs text-stone-500 mb-2">
                            {currentUser?.role === 'WORKER'
                              ? 'You have not worked on any registered sites yet.'
                              : 'Click "+ Add Project" to add a new project record.'}
                          </p>
                          {can('PROJECT_CREATE_INSPECTION') && (
                            <button
                              type="button"
                              onClick={handleAddProjectClick}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#24160c] text-white rounded-md text-xs font-semibold hover:bg-[#382315] transition cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5 text-[#c79e7c]" />
                              <span>Add Project</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedProjects.map((p) => {
                  const badge = getStatusBadgeConfig(p.status);
                  const preInstall = isPreInstallation(p.status, p.actualInstallationDate);
                  const installDate = getProjectInstallDate(p);
                  const removalDate = getProjectRemovalDate(p);
                  const fin = getProjectFinancials(p);

                  if (isCancelledView) {
                    return (
                      <tr key={p.id} className="hover:bg-rose-50/30 transition">
                        <td className="px-4 py-3 font-mono font-bold text-rose-900 whitespace-nowrap">
                          <Link href={`/projects/${p.id}`} className="hover:underline">
                            {p.projectCode}
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-stone-900">{p.customerName}</div>
                          <div className="text-stone-500 text-[11px] truncate max-w-xs">{p.siteName}</div>
                        </td>
                        <td className="px-4 py-3 text-stone-700 whitespace-nowrap">
                          {p.supervisorName || '—'}
                        </td>
                        <td className="px-4 py-3 text-stone-700 whitespace-nowrap font-mono">
                          {formatDate(p.cancelledAt || p.updatedAt)}
                        </td>
                        <td className="px-4 py-3 max-w-sm">
                          <div className="text-rose-900 bg-rose-50 p-1.5 rounded border border-rose-200/80 font-medium text-[11px] line-clamp-2">
                            {p.cancellationReason || 'Pre-installation cancellation'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-stone-700 whitespace-nowrap">
                          {p.cancelledByName || 'Ali/Abdeali(Admin)'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-center align-middle min-w-[160px] w-[160px]">
                          <div className="inline-flex items-center justify-center gap-2">
                            <Link
                              href={`/projects/${p.id}`}
                              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#24160c] bg-[#f7f2eb] hover:bg-[#ebdcc9] border border-[#d6c7b2] rounded-md transition shadow-2xs"
                              title="View Project Details"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#8f6541] shrink-0" />
                              <span>View</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => openDeleteModal(p)}
                              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-md transition shadow-2xs cursor-pointer"
                              title="Delete Project"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  const disSummary = getProjectDismantleSummary(p);
                  const isDismantleCompleted =
                    disSummary.totalUnits > 0
                      ? disSummary.allDismantled
                      : p.dismantleStatus === 'COMPLETED' ||
                      p.status === 'CLOSED' ||
                      p.status === 'RETURNED_RECONCILIATION' ||
                      Boolean(p.actualDismantlingDate);
                  const effColor = getEffectiveProjectColor(p, fin.balance, isDismantleCompleted);
                  const colorMeta = PROJECT_COLOR_META[effColor];
                  const rowHighlightClass = p.projectColor
                    ? colorMeta.rowClass
                    : disSummary.hasDismantledWithBalance
                      ? 'bg-rose-50/85 hover:bg-rose-100/80'
                      : isDismantleCompleted
                        ? fin.balance > 0
                          ? 'bg-rose-50/85 hover:bg-rose-100/80'
                          : 'bg-emerald-50/85 hover:bg-emerald-100/80'
                        : 'hover:bg-[#fcfbf9]';

                  return (
                    <tr key={p.id} className={`${rowHighlightClass} transition`}>
                      <td className="px-3 py-3 font-mono font-bold text-[#24160c] whitespace-nowrap">
                        <Link href={`/projects/${p.id}`} className="hover:underline hover:text-[#8f6541]">
                          {p.projectCode}
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-stone-900 whitespace-nowrap">{p.customerName}</div>
                        {p.customerPhone && (
                          <div className="text-[10px] text-stone-400 font-mono">{p.customerPhone}</div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-stone-800 max-w-[180px] truncate" title={p.siteName}>
                          {p.siteName}
                        </div>
                        {p.siteAddress && (
                          <div className="text-[10px] text-stone-400 max-w-[180px] truncate" title={p.siteAddress}>
                            {p.siteAddress}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-stone-700 whitespace-nowrap">
                        <div>{p.supervisorName || '—'}</div>
                        {(p.staffNames && p.staffNames.length > 0) && (
                          <div className="text-[10px] text-[#8f6541]">
                            +{p.staffNames.length} staff
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-stone-700 whitespace-nowrap font-mono">
                        {isDateNotApplicableStatus(p.status) || !installDate ? (
                          <span className="font-mono font-medium text-stone-500">N/A</span>
                        ) : (
                          formatDate(installDate)
                        )}
                      </td>
                      <td className="px-3 py-3 text-stone-700 whitespace-nowrap font-mono">
                        <div>
                          {isDateNotApplicableStatus(p.status) || !removalDate ? (
                            <span className="font-mono font-medium text-stone-500">N/A</span>
                          ) : (
                            formatDate(removalDate)
                          )}
                        </div>
                        {p.status === 'BUFFER_PERIOD' && p.bufferEndDate && (
                          <div className="text-[10px] font-sans font-semibold text-amber-800">
                            {p.bufferDaysApplied ? `Buffer Period Active (+${p.bufferDaysApplied}d)` : 'Buffer Period Active'}
                          </div>
                        )}
                        {!isDateNotApplicableStatus(p.status) && installDate && (() => {
                          const dur = calculateRentalDurationBreakdown(installDate, removalDate);
                          if (!dur.display || dur.isInvalid) return null;
                          return (
                            <div className={`text-[10px] font-sans ${dur.isOngoing ? 'text-emerald-700 font-semibold' : 'text-[#8f6541]'}`}>
                              {dur.display}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {(() => {
                          if (disSummary.allDismantled) {
                            return (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold border bg-stone-100 text-stone-700 border-stone-300">
                                <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-stone-500" />
                                <span>Dismantled</span>
                              </span>
                            );
                          }
                          const effectiveRem =
                            p.scaffoldingItems && p.scaffoldingItems.length > 0
                              ? removalDate
                              : p.bufferEndDate || removalDate;
                          const remInfo = getRemainingDaysInfo(effectiveRem, p.status);
                          return (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] border ${remInfo.severity === 'danger' || remInfo.severity === 'overdue'
                                ? 'font-bold shadow-2xs'
                                : 'font-semibold'
                                } ${remInfo.badgeClass}`}
                              title={
                                remInfo.isAlert
                                  ? '7-Day Removal Expiry Alert: Removal date is approaching or overdue'
                                  : undefined
                              }
                            >
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${remInfo.dotClass}`} />
                              <span>{remInfo.label}</span>
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1.5">
                          <div>
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${badge.className}`}>
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${badge.dotColor}`} />
                              <span>{badge.label}</span>
                            </span>
                          </div>
                          <div>
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${colorMeta.badgeClass}`}>
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${colorMeta.dotClass}`} />
                              <span>Colour: {colorMeta.shortLabel}</span>
                            </span>
                          </div>
                          {p.manualVerificationRequired && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap"
                              title={p.manualVerificationReason || 'Manual status verification required'}
                            >
                              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                              <span>Verify Status</span>
                            </span>
                          )}
                          {disSummary.dismantledCount > 0 && !disSummary.allDismantled && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap">
                              {disSummary.dismantledCount} / {disSummary.totalUnits} Dismantled
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono font-bold text-[#24160c] whitespace-nowrap text-right">
                        {formatINR(fin.total, false)}
                      </td>
                      <td className="px-3 py-3 font-mono font-semibold text-emerald-700 whitespace-nowrap text-right">
                        {formatINR(fin.received, false)}
                      </td>
                      <td className={`px-3 py-3 font-mono font-bold whitespace-nowrap text-right ${fin.balance > 0 ? 'text-amber-800' : 'text-emerald-700'}`}>
                        {formatINR(fin.balance, false)}
                      </td>
                      <td className="px-3 py-3 text-stone-700 whitespace-nowrap font-mono">
                        {p.followUpDate ? (() => {
                          const fStatus = getFollowUpStatus(p.followUpDate, removalDate, p.status);
                          return (
                            <div title={p.followUpNotes || ''}>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold ${fStatus.isOverdue || fStatus.isDueToday
                                    ? 'text-rose-700'
                                    : 'text-[#714f36]'
                                    }`}
                                >
                                  <Bell className={`w-3 h-3 shrink-0 ${fStatus.isOverdue || fStatus.isDueToday ? 'text-rose-600' : ''}`} />
                                  <span>{formatDate(p.followUpDate)}</span>
                                </span>
                                {fStatus.isOverdue && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 text-[9px] font-sans font-bold uppercase tracking-wide">
                                    Overdue
                                  </span>
                                )}
                                {fStatus.isDueToday && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-sans font-bold uppercase tracking-wide">
                                    Today
                                  </span>
                                )}
                              </div>
                              {p.followUpNotes && (
                                <div className="text-[10px] text-stone-400 font-sans max-w-[140px] truncate mt-0.5">
                                  {p.followUpNotes}
                                </div>
                              )}
                            </div>
                          );
                        })() : (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-center align-middle min-w-[220px] w-[220px]">
                        <div className="inline-flex items-center justify-center gap-2">
                          <Link
                            href={`/projects/${p.id}`}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#24160c] bg-[#f7f2eb] hover:bg-[#ebdcc9] border border-[#d6c7b2] rounded-md transition shadow-2xs"
                            title="View Project Details"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#8f6541] shrink-0" />
                            <span>View</span>
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(p)}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#4d301c] bg-white hover:bg-[#faf6ee] border border-[#d6c7b2] rounded-md transition shadow-2xs cursor-pointer"
                            title="Edit Project"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#8f6541] shrink-0" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openDeleteModal(p)}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-md transition shadow-2xs cursor-pointer"
                            title="Delete Project"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* PAGINATION CONTROLS */}
      {!loading && filteredProjects.length > 0 && (
        <div className="bg-white border border-[#e8decb] rounded-lg p-3 sm:px-4 sm:py-3 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          {/* Summary status */}
          <div className="text-[#7d6553] text-[11px] font-medium">
            Showing <span className="font-bold font-mono text-[#24160c]">{(currentPage - 1) * PAGE_SIZE + 1}</span>–
            <span className="font-bold font-mono text-[#24160c]">{Math.min(currentPage * PAGE_SIZE, filteredProjects.length)}</span> of{' '}
            <span className="font-bold font-mono text-[#24160c]">{filteredProjects.length}</span> {isCancelledView ? 'cancelled projects' : 'projects'}
            {filteredProjects.length < (isCancelledView ? (statusCounts.CANCELLED || 0) : (statusCounts.ALL || 0)) && (
              <span className="text-[#9c826e]"> (filtered from {isCancelledView ? (statusCounts.CANCELLED || 0) : (statusCounts.ALL || 0)} total)</span>
            )}
          </div>

          {/* Navigation Controls */}
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5 select-none">
              {/* Previous Button */}
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition shadow-2xs ${currentPage <= 1
                    ? 'bg-[#faf6ee] text-[#b09b88] border-[#e8decb] cursor-not-allowed opacity-50'
                    : 'bg-white text-[#4d301c] border-[#d8c8b4] hover:bg-[#faf6ee] hover:text-[#24160c] cursor-pointer'
                  }`}
                title="Previous Page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              {/* Dynamic Page Numbers */}
              <div className="flex items-center gap-1">
                {getPageNumbers(currentPage, totalPages).map((pageNum, idx) => {
                  if (pageNum === '...') {
                    return (
                      <span key={`dots-${idx}`} className="px-2 py-1 text-xs font-mono text-[#9c826e]">
                        ...
                      </span>
                    );
                  }
                  const isSelected = pageNum === currentPage;
                  return (
                    <button
                      key={`page-${pageNum}`}
                      type="button"
                      onClick={() => setCurrentPage(pageNum as number)}
                      className={`min-w-[30px] h-[30px] text-xs font-mono font-bold rounded-md transition flex items-center justify-center cursor-pointer shadow-2xs ${isSelected
                          ? 'bg-[#24150c] text-white border border-[#24150c] shadow-xs'
                          : 'bg-white text-[#4d301c] border border-[#d8c8b4] hover:bg-[#faf6ee] hover:text-[#24160c]'
                        }`}
                      title={`Page ${pageNum}`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
              </div>

              {/* Next Button */}
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition shadow-2xs ${currentPage >= totalPages
                    ? 'bg-[#faf6ee] text-[#b09b88] border-[#e8decb] cursor-not-allowed opacity-50'
                    : 'bg-white text-[#4d301c] border-[#d8c8b4] hover:bg-[#faf6ee] hover:text-[#24160c] cursor-pointer'
                  }`}
                title="Next Page"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* CANCEL PROJECT CONFIRMATION MODAL */}
      {projectToCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140b06]/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => !cancelling && setProjectToCancel(null)} />
          <div className="relative z-10 w-full max-w-lg bg-white rounded-xl shadow-2xl border border-[#d6c7b2] p-6 text-stone-800 space-y-4 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-[#f0e8db] pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-800 flex items-center justify-center shrink-0 border border-rose-200">
                  <AlertOctagon className="w-5 h-5 text-rose-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#24160c]">
                    Cancel Project: {projectToCancel.projectCode}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Pre-installation project cancellation and inventory release
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setProjectToCancel(null)}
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
                <span className="font-bold text-[#24160c]">{projectToCancel.customerName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Site Location:</span>
                <span className="font-semibold text-stone-800 truncate max-w-[260px]">{projectToCancel.siteName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Current Lifecycle Status:</span>
                <span className="font-mono font-semibold text-[#8f6541] bg-white px-2 py-0.5 rounded border border-[#ebdcc9]">
                  {projectToCancel.status}
                </span>
              </div>

              {/* Reserved Stock Details */}
              {projectToCancel.materials && projectToCancel.materials.some(m => (m.reservedQuantity || 0) > 0) && (
                <div className="pt-2 border-t border-[#ebdcc9] flex items-center justify-between text-[#8c5e39]">
                  <span className="font-semibold flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" />
                    <span>Active Reserved Scaffolding:</span>
                  </span>
                  <span className="font-mono font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-300">
                    {projectToCancel.materials.reduce((sum, m) => sum + (m.reservedQuantity || 0), 0)} pieces will be released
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
              <div>• Project will be transitioned to <strong className="text-rose-900">Cancelled</strong> status and moved out of active directory into the <strong className="text-stone-900">Cancelled Projects Folder</strong>.</div>
              <div>• Any active material reservations will be automatically released back to warehouse usable stock.</div>
              <div>• All existing project records, quotations, dimensions, site photos, and logs will remain permanently saved in read-only mode for audit compliance.</div>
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
                onClick={() => setProjectToCancel(null)}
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

      {/* Access Restriction Modal */}
      {restrictionModal?.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140b06]/70 backdrop-blur-xs">
          <div className="relative w-full max-w-md bg-white rounded-lg shadow-xl border border-[#d6c7b2] p-6 text-stone-800 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#fbf7f0] text-[#8f6541] flex items-center justify-center shrink-0 border border-[#ebdcc9]">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-serif font-bold text-[#24160c]">
                  {restrictionModal.title}
                </h3>
                <p className="text-xs text-stone-600 mt-1.5 leading-relaxed whitespace-pre-line">
                  {restrictionModal.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRestrictionModal(null)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#fbf9f5] rounded-md p-3 border border-[#ede3d4] text-[11px] text-stone-600 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#24160c]">
                <Lock className="w-3.5 h-3.5 text-[#8f6541]" />
                <span>ERP Role Matrix:</span>
              </div>
              <div>• <strong className="text-stone-900">ADMIN:</strong> Full control over all ERP modules, inventory, accounts, and audits</div>
              <div>• <strong className="text-stone-900">SUPERVISOR:</strong> Site Registration, field inspection, and commissioning execution</div>
              <div>• <strong className="text-stone-900">WORKER:</strong> View only sites worked on with read-only workforce log access</div>
            </div>

            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => setRestrictionModal(null)}
                className="w-full sm:w-auto px-5 py-2 bg-[#24160c] hover:bg-[#382315] text-white rounded-md text-xs font-semibold transition"
              >
                Acknowledge
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ACCEPT QUOTATION CONFIRMATION MODAL (Section 1) */}
      {acceptModalProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140b06]/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => !actionLoading && setAcceptModalProject(null)} />
          <div className="relative z-10 w-full max-w-lg bg-white rounded-xl shadow-2xl border border-[#d6c7b2] p-6 text-stone-800 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-[#f0e8db] pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 border border-emerald-200">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#24160c]">
                    Accept Commercial Quotation
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5 font-mono">
                    {acceptModalProject.projectCode} • {acceptModalProject.customerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setAcceptModalProject(null)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {actionError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="bg-[#fbf9f5] rounded-lg p-3.5 border border-[#ede3d4] text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Customer:</span>
                <span className="font-bold text-[#24160c]">{acceptModalProject.customerName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Site Location:</span>
                <span className="font-semibold text-stone-800 truncate max-w-[260px]">{acceptModalProject.siteName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Quotation Total:</span>
                <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-300">
                  {acceptModalProject.quotationAmount ? formatINR(acceptModalProject.quotationAmount) : formatINR(acceptModalProject.agreedProjectPrice)}
                </span>
              </div>
            </div>

            <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-md text-[11px] text-emerald-950 leading-relaxed space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-emerald-900">
                <Info className="w-3.5 h-3.5 text-emerald-700" />
                <span>Approval Confirmation:</span>
              </div>
              <div>• Approving this quotation will transition the project status to <strong className="text-emerald-900">Quotation Accepted</strong>.</div>
              <div>• The approval date, time, and your administrator ID will be permanently saved in the database.</div>
              <div>• The project will become officially eligible to proceed to <strong className="text-stone-900">Project Confirmation & Plan</strong>.</div>
            </div>

            <div className="pt-2 border-t border-[#f0e8db] flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setAcceptModalProject(null)}
                className="px-4 py-2 rounded-md border border-[#d6c7b2] text-stone-700 hover:bg-[#fbf9f5] text-xs font-semibold transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleConfirmAccept}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 border border-emerald-800 rounded-md shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
                    <span>Approving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirm & Accept Quotation</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT QUOTATION CONFIRMATION MODAL (Section 1) */}
      {rejectModalProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140b06]/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => !actionLoading && setRejectModalProject(null)} />
          <div className="relative z-10 w-full max-w-lg bg-white rounded-xl shadow-2xl border border-[#d6c7b2] p-6 text-stone-800 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-[#f0e8db] pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-800 flex items-center justify-center shrink-0 border border-rose-200">
                  <XCircle className="w-5 h-5 text-rose-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#24160c]">
                    Reject Commercial Quotation
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5 font-mono">
                    {rejectModalProject.projectCode} • {rejectModalProject.customerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setRejectModalProject(null)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {actionError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="bg-[#fbf9f5] rounded-lg p-3.5 border border-[#ede3d4] text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Customer:</span>
                <span className="font-bold text-[#24160c]">{rejectModalProject.customerName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Site Location:</span>
                <span className="font-semibold text-stone-800 truncate max-w-[260px]">{rejectModalProject.siteName}</span>
              </div>
            </div>

            {/* Mandatory Reason Input */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#24160c]">
                Mandatory Rejection Reason <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                value={rejectionReason}
                onChange={(e) => {
                  setRejectionReason(e.target.value);
                  if (actionError) setActionError(null);
                }}
                placeholder="Enter mandatory reason for rejecting this quotation (e.g. Commercial rate revision requested, site measurement mismatch, alternate package requested)..."
                className="w-full p-2.5 text-xs bg-white border border-[#d6c7b2] rounded-md focus:border-rose-600 focus:ring-1 focus:ring-rose-600 focus:outline-none"
              />
            </div>

            <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-md text-[11px] text-rose-950 leading-relaxed space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-rose-900">
                <Info className="w-3.5 h-3.5 text-rose-700" />
                <span>Rejection Rules:</span>
              </div>
              <div>• Status will update to <strong className="text-rose-900">Quotation Rejected</strong> with a red indicator.</div>
              <div>• The project is <strong className="text-rose-950 font-bold">blocked</strong> from proceeding to Project Confirmation & Plan until revised.</div>
              <div>• The quotation can be edited, which will return it to Pending Approval for re-evaluation.</div>
            </div>

            <div className="pt-2 border-t border-[#f0e8db] flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setRejectModalProject(null)}
                className="px-4 py-2 rounded-md border border-[#d6c7b2] text-stone-700 hover:bg-[#fbf9f5] text-xs font-semibold transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading || !rejectionReason.trim()}
                onClick={handleConfirmReject}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 border border-rose-800 rounded-md shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
                    <span>Rejecting...</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject Quotation</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FLOATING PORTAL DROPDOWN: QUOTATION APPROVAL ACTIONS */}
      {isMounted && menuAnchor && createPortal(
        <div
          ref={quotationMenuRef}
          style={{
            position: 'fixed',
            top: menuAnchor.position.top !== undefined ? `${menuAnchor.position.top}px` : undefined,
            bottom: menuAnchor.position.bottom !== undefined ? `${menuAnchor.position.bottom}px` : undefined,
            left: `${menuAnchor.position.left}px`,
            width: '220px',
            zIndex: 9999,
          }}
          className="bg-white rounded-lg shadow-2xl border border-[#d6c7b2] py-1.5 animate-in fade-in zoom-in-95 duration-100 select-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3.5 py-1.5 border-b border-[#f0e8db] flex items-center justify-between">
            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">
              Quotation Approval
            </span>
            <span className="text-[9px] font-mono font-bold text-[#8f6541] bg-[#fbf7f0] px-1.5 py-0.5 rounded border border-[#ebdcc9]">
              {menuAnchor.project.projectCode}
            </span>
          </div>

          <div className="py-1">
            {/* Option 1: Accept */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const p = menuAnchor.project;
                setMenuAnchor(null);
                setAcceptModalProject(p);
              }}
              className="w-full text-left px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 flex items-center gap-2.5 transition cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="flex flex-col">
                <span>Accept Quotation</span>
                <span className="text-[10px] text-emerald-700 font-normal">Approve & enable confirmation</span>
              </div>
            </button>

            {/* Option 2: Reject */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const p = menuAnchor.project;
                setMenuAnchor(null);
                setRejectModalProject(p);
                setRejectionReason('');
              }}
              className="w-full text-left px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-50 flex items-center gap-2.5 transition cursor-pointer"
            >
              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <div className="flex flex-col">
                <span>Reject Quotation</span>
                <span className="text-[10px] text-rose-700 font-normal">Decline with mandatory reason</span>
              </div>
            </button>

            {/* Option 3: Edit */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const p = menuAnchor.project;
                setMenuAnchor(null);
                handleEditQuotation(p);
              }}
              className="w-full text-left px-3.5 py-2 text-xs font-semibold text-[#4d301c] hover:bg-[#faf6ee] flex items-center gap-2.5 transition cursor-pointer border-t border-[#f4ede3] mt-0.5"
            >
              <Edit3 className="w-4 h-4 text-[#8f6541] shrink-0" />
              <div className="flex flex-col">
                <span>Edit Quotation</span>
                <span className="text-[10px] text-stone-500 font-normal">Revise rates, items & remarks</span>
              </div>
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* ADD / EDIT PROJECT FORM MODAL */}
      <ProjectFormModal
        isOpen={projectFormOpen}
        editingProject={editingProject}
        currentUser={currentUser}
        onClose={() => {
          setProjectFormOpen(false);
          setEditingProject(null);
        }}
        onSaved={handleProjectSaved}
      />

      {/* DELETE PROJECT CONFIRMATION DIALOG */}
      {projectToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140b06]/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => !deleting && setProjectToDelete(null)} />
          <div className="relative z-10 w-full max-w-md bg-white rounded-xl shadow-2xl border border-[#d6c7b2] p-6 text-stone-800 space-y-4">
            <div className="flex items-start justify-between border-b border-[#f0e8db] pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-800 flex items-center justify-center shrink-0 border border-rose-200">
                  <Trash2 className="w-5 h-5 text-rose-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#24160c]">
                    Delete Project: {projectToDelete.projectCode}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Permanent removal from Project Directory
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setProjectToDelete(null)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {deleteError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="bg-[#fbf9f5] rounded-lg p-3.5 border border-[#ede3d4] text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Customer:</span>
                <span className="font-bold text-[#24160c]">{projectToDelete.customerName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Site:</span>
                <span className="font-semibold text-stone-800 truncate max-w-[230px]">{projectToDelete.siteName}</span>
              </div>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Are you sure you want to permanently delete this project? Any reserved warehouse materials will be released automatically, and this action will be recorded in the audit log.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#f0e8db]">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setProjectToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-stone-700 bg-white hover:bg-[#faf6ee] border border-[#d8c8b4] rounded-md transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleExecuteDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-md transition cursor-pointer disabled:opacity-50"
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Project</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
