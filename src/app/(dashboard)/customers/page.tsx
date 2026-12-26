'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { 
  Building2, 
  Search, 
  Plus, 
  Phone, 
  Mail, 
  MapPin, 
  ChevronRight, 
  ChevronLeft,
  FolderKanban,
  ReceiptIndianRupee,
  Users,
  Briefcase,
  Layers,
  X,
  CreditCard,
  LayoutGrid,
  Table as TableIcon,
  Download,
  ShieldCheck,
  ExternalLink,
  Info,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  ArrowUpDown,
  BadgeCheck,
  Eye,
  FileText,
  Pencil,
  Trash2
} from 'lucide-react';
import { Customer, Project } from '@/lib/schema';
import { formatINR, formatDate, classifyProjectColor } from '@/lib/formatters';
import { scrollToFirstInvalidField } from '@/lib/form-validation';
import { isValidGSTIN } from '@/lib/validations';
import { validateIndianMobile } from '@/lib/phone';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/auth-context';
import MultiSelectFilter from '@/components/ui/MultiSelectFilter';

type ViewMode = 'grid' | 'table';
type CustomerFilterKey = 'ACTIVE_RENTALS' | 'OUTSTANDING' | 'GST';
type SortField = 'NAME_ASC' | 'NAME_DESC' | 'OUTSTANDING_DESC' | 'PROJECTS_DESC' | 'RECENT';

const PAGE_SIZE = 10;

function isCustomerGstRegistered(c?: Customer | null): boolean {
  if (!c || !c.gstin) return false;
  const val = c.gstin.trim();
  if (!val || val.toUpperCase() === 'N/A' || val.toUpperCase() === 'NONE' || val.toUpperCase() === 'NULL') {
    return false;
  }
  return isValidGSTIN(val);
}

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

export default function CustomersPage() {
  const router = useRouter();
  const { can, currentUser } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [selectedFilters, setSelectedFilters] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortField>('NAME_ASC');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerProjects, setCustomerProjects] = useState<Project[]>([]);
  const [loadingCustomerProjects, setLoadingCustomerProjects] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!selectedCustomer) {
      setCustomerProjects([]);
      return;
    }
    let cancelled = false;
    setLoadingCustomerProjects(true);
    fetch('/api/projects')
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const list: Project[] = Array.isArray(data?.projects) ? data.projects : Array.isArray(data) ? data : [];
        setCustomerProjects(list.filter((p) => p.customerId === selectedCustomer.id));
      })
      .catch(() => {
        if (!cancelled) setCustomerProjects([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingCustomerProjects(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCustomer]);

  // Quick Register Form State
  const [companyName, setCompanyName] = useState('');
  const [referenceName, setReferenceName] = useState('');
  const [phone, setPhone] = useState('');
  const [hasGst, setHasGst] = useState(false);
  const [gstin, setGstin] = useState('');
  const [gstError, setGstError] = useState<string | null>(null);
  const [billingAddress, setBillingAddress] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Edit Customer Form State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editCompanyName, setEditCompanyName] = useState('');
  const [editReferenceName, setEditReferenceName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editHasGst, setEditHasGst] = useState(false);
  const [editGstin, setEditGstin] = useState('');
  const [editGstError, setEditGstError] = useState<string | null>(null);
  const [editBillingAddress, setEditBillingAddress] = useState('');
  const [isEditSubmitting, setIsEditSubmitting] = useState(false);
  const [editFormError, setEditFormError] = useState<string | null>(null);

  useEffect(() => {
    if (formError) {
      requestAnimationFrame(() => scrollToFirstInvalidField({ formError }, ['formError']));
    }
  }, [formError]);

  useEffect(() => {
    if (editFormError) {
      requestAnimationFrame(() => scrollToFirstInvalidField({ editFormError }, ['editFormError']));
    }
  }, [editFormError]);

  // Delete Customer Confirmation State
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const validateEditGst = (val: string) => {
    if (!val || !val.trim()) {
      setEditGstError('GSTIN is required when GST Number is selected');
      return false;
    }
    if (!isValidGSTIN(val)) {
      setEditGstError('Invalid 15-character Indian GSTIN format (e.g. 23AAACT1234F1Z9)');
      return false;
    }
    setEditGstError(null);
    return true;
  };

  const handleOpenEdit = (customer: Customer) => {
    setEditingCustomer(customer);
    setEditCompanyName(customer.companyName || '');
    setEditReferenceName(customer.referenceName || '');
    setEditPhone(customer.phone || '');
    const isGst = isCustomerGstRegistered(customer);
    setEditHasGst(isGst);
    setEditGstin(isGst ? (customer.gstin || '') : '');
    setEditGstError(null);
    setEditBillingAddress(customer.billingAddress || '');
    setEditFormError(null);
    setEditModalOpen(true);
  };

  const handleUpdateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    setEditFormError(null);

    if (!editCompanyName.trim() || !editPhone.trim() || !editBillingAddress.trim()) {
      setEditFormError('Please fill in all mandatory fields.');
      return;
    }
    const editPhoneCheck = validateIndianMobile(editPhone);
    if (!editPhoneCheck.valid) {
      setEditFormError(editPhoneCheck.error || 'Phone number must be exactly 10 digits.');
      return;
    }

    if (editHasGst) {
      if (!editGstin.trim()) {
        setEditFormError('Please enter client GST Number or uncheck the GST Number option.');
        return;
      }
      if (!isValidGSTIN(editGstin)) {
        setEditFormError('Please enter a valid 15-character Indian GSTIN or uncheck the GST Number option.');
        return;
      }
    }

    setIsEditSubmitting(true);
    try {
      const res = await fetch(`/api/customers/${editingCustomer.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: editCompanyName.trim(),
          referenceName: editReferenceName.trim() || undefined,
          phone: editPhone.trim(),
          billingAddress: editBillingAddress.trim(),
          gstin: editHasGst && editGstin.trim() ? editGstin.trim().toUpperCase() : 'N/A',
          actorId: currentUser?.id,
          actorName: currentUser?.fullName,
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        const updated = json.data;
        setCustomers(prev => prev.map(c => c.id === updated.id ? updated : c));
        if (selectedCustomer?.id === updated.id) {
          setSelectedCustomer(updated);
        }
        setEditModalOpen(false);
        setBannerMessage(`Customer ${updated.companyName} updated successfully.`);
        fetchCustomers();
        setTimeout(() => setBannerMessage(null), 5000);
      } else {
        setEditFormError(json.error || 'Failed to update customer');
      }
    } catch (e: any) {
      setEditFormError(e.message || 'An error occurred during customer update');
    } finally {
      setIsEditSubmitting(false);
    }
  };

  const handleOpenDelete = (customer: Customer) => {
    setCustomerToDelete(customer);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!customerToDelete) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/customers/${customerToDelete.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorId: currentUser?.id,
          actorName: currentUser?.fullName,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setCustomers(prev => prev.filter(c => c.id !== customerToDelete.id));
        if (selectedCustomer?.id === customerToDelete.id) {
          setSelectedCustomer(null);
        }
        setBannerMessage(`Customer ${customerToDelete.companyName} deleted successfully.`);
        setCustomerToDelete(null);
        fetchCustomers();
        setTimeout(() => setBannerMessage(null), 5000);
      } else {
        setDeleteError(json.error || 'Failed to delete customer');
      }
    } catch (e: any) {
      setDeleteError(e.message || 'An error occurred while deleting the customer.');
    } finally {
      setIsDeleting(false);
    }
  };

  const validateGst = (val: string) => {
    if (!val || !val.trim()) {
      setGstError('GSTIN is required when GST Number is selected');
      return false;
    }
    if (!isValidGSTIN(val)) {
      setGstError('Invalid 15-character Indian GSTIN format (e.g. 23AAACT1234F1Z9)');
      return false;
    }
    setGstError(null);
    return true;
  };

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
    fetchCustomers();
  }, []);

  const fetchCustomers = async () => {
    try {
      const res = await fetch('/api/customers');
      const json = await res.json();
      if (json.success) setCustomers(json.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!companyName.trim() || !phone.trim() || !billingAddress.trim()) {
      setFormError('Please fill in all mandatory fields.');
      return;
    }
    const createPhoneCheck = validateIndianMobile(phone);
    if (!createPhoneCheck.valid) {
      setFormError(createPhoneCheck.error || 'Phone number must be exactly 10 digits.');
      return;
    }

    if (hasGst) {
      if (!gstin.trim()) {
        setFormError('Please enter client GST Number or uncheck the GST Number option.');
        return;
      }
      if (!isValidGSTIN(gstin)) {
        setFormError('Please enter a valid 15-character Indian GSTIN or uncheck the GST Number option.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: companyName.trim(),
          referenceName: referenceName.trim() || undefined,
          phone: phone.trim(),
          email: '',
          billingAddress: billingAddress.trim(),
          city: 'Indore',
          state: 'Madhya Pradesh',
          gstin: hasGst && gstin.trim() ? gstin.trim().toUpperCase() : 'N/A',
          actorId: currentUser?.id,
          actorName: currentUser?.fullName,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setCustomers([json.data, ...customers]);
        setModalOpen(false);
        // Reset form
        setCompanyName('');
        setReferenceName('');
        setPhone('');
        setBillingAddress('');
        setHasGst(false);
        setGstin('');
        setGstError(null);
      } else {
        setFormError(json.error || 'Failed to create customer');
      }
    } catch (e: any) {
      setFormError(e.message || 'An error occurred during customer registration');
    } finally {
      setIsSubmitting(false);
    }
  };

  // KPI Calculations
  const totalOutstanding = useMemo(() => {
    return customers.reduce((acc, c) => acc + (c.outstandingBalance || 0), 0);
  }, [customers]);

  const totalActiveRentals = useMemo(() => {
    return customers.reduce((acc, c) => acc + (c.activeRentalsCount || 0), 0);
  }, [customers]);

  // Filtering and Sorting
  const filteredCustomers = useMemo(() => {
    let result = [...customers];

    // Multi-Select Filter (OR logic across selected customer categories)
    if (selectedFilters.length > 0) {
      result = result.filter((c) =>
        selectedFilters.some((f) => {
          if (f === 'ACTIVE_RENTALS') return (c.activeRentalsCount || 0) > 0;
          if (f === 'OUTSTANDING') return (c.outstandingBalance || 0) > 0;
          if (f === 'GST') return isCustomerGstRegistered(c);
          return false;
        })
      );
    }

    // Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(c => 
        (c.customerCode && c.customerCode.toLowerCase().includes(q)) ||
        (c.companyName && c.companyName.toLowerCase().includes(q)) ||
        (c.referenceName && c.referenceName.toLowerCase().includes(q)) ||
        (c.contactPerson && c.contactPerson.toLowerCase().includes(q)) ||
        (c.phone && c.phone.includes(q)) ||
        (c.alternatePhone && c.alternatePhone.includes(q)) ||
        (c.billingAddress && c.billingAddress.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.city && c.city.toLowerCase().includes(q)) ||
        (isCustomerGstRegistered(c) && c.gstin!.toLowerCase().includes(q))
      );
    }

    // Sorting
    result.sort((a, b) => {
      switch (sortBy) {
        case 'NAME_ASC':
          return String(a.companyName || (a as any).name || '').localeCompare(
            String(b.companyName || (b as any).name || '')
          );
        case 'NAME_DESC':
          return String(b.companyName || (b as any).name || '').localeCompare(
            String(a.companyName || (a as any).name || '')
          );
        case 'OUTSTANDING_DESC':
          return (b.outstandingBalance || 0) - (a.outstandingBalance || 0);
        case 'PROJECTS_DESC':
          return (b.projectsCount || 0) - (a.projectsCount || 0);
        case 'RECENT':
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        default:
          return 0;
      }
    });

    return result;
  }, [customers, selectedFilters, searchQuery, sortBy]);

  // Reset to page 1 when search query, filter, or sort order changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedFilters, sortBy]);

  // Dynamic Pagination Calculations
  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / PAGE_SIZE));

  // If the current page becomes out of bounds (e.g. after customer deletion or list shrinkage), move to the previous available page
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  // Paginated customers for current page
  const paginatedCustomers = useMemo(() => {
    const startIndex = (currentPage - 1) * PAGE_SIZE;
    return filteredCustomers.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredCustomers, currentPage]);

  // Export CSV function
  const exportToCSV = () => {
    const headers = [
      'Customer Code',
      'Company Name',
      'Reference Name',
      'Contact Person',
      'Phone',
      'GSTIN',
      'Sites Count',
      'Projects Count',
      'Active Rentals',
      'Outstanding Balance (INR)',
      'Status'
    ];

    const rows = filteredCustomers.map(c => [
      c.customerCode,
      `"${c.companyName.replace(/"/g, '""')}"`,
      `"${(c.referenceName || '').replace(/"/g, '""')}"`,
      `"${c.contactPerson.replace(/"/g, '""')}"`,
      `"${c.phone}"`,
      `"${c.gstin || 'N/A'}"`,
      c.sitesCount || 0,
      c.projectsCount || 0,
      c.activeRentalsCount || 0,
      c.outstandingBalance || 0,
      c.status || 'ACTIVE'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `alokhandwala_customers_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Improved Initials generator that filters out symbols like '&'
  const getCompanyInitials = (name: string) => {
    if (!name) return 'CU';
    const words = name.trim().split(/\s+/).filter(w => /^[a-zA-Z0-9]/.test(w));
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  // Helper to format currency cleanly without unnecessary .00
  const formatCompactINR = (amount: number) => {
    if (amount >= 10000000) {
      return `₹${(amount / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`;
    }
    if (amount >= 100000) {
      return `₹${(amount / 100000).toFixed(2).replace(/\.00$/, '')} L`;
    }
    return formatINR(amount).replace(/\.00$/, '');
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#e5dac8]">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-[#9c826e]">
            <span>Commercial Directory</span>
          </div>
          <h1 className="text-xl font-bold text-[#24160c] mt-0.5 tracking-tight">
            Customers
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          <button
            onClick={exportToCSV}
            title="Download CSV Spreadsheet"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#4d301c] bg-white border border-[#d8c8b4] rounded-md hover:bg-[#faf6ee] transition shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-[#8c5e39]" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#24150c] hover:bg-[#382315] border border-[#4d301c] rounded-md shadow-2xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#c79e7c]" />
            <span>Quick Register</span>
          </button>
        </div>
      </div>

      {bannerMessage && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center justify-between shadow-2xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bannerMessage}</span>
          </div>
          <button 
            type="button" 
            onClick={() => setBannerMessage(null)} 
            className="text-emerald-700 hover:text-emerald-900 p-0.5 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. REFINED KPI METRICS ROW */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#e8decb] rounded-lg p-3.5 shadow-2xs hover:border-[#c79e7c] transition-colors">
          <div className="flex items-center justify-between text-xs text-[#7d6553] mb-1">
            <span className="font-medium text-[11px] uppercase tracking-wider">Total Accounts</span>
            <div className="w-6 h-6 rounded-md bg-[#faf6ee] border border-[#ebdcc9] flex items-center justify-center text-[#8c5e39]">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold font-mono text-[#24160c] mt-0.5">{customers.length}</div>
          <div className="text-[11px] text-[#9c826e] mt-1 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
            <span>Registered enterprise partners</span>
          </div>
        </div>

        <div className="bg-white border border-[#e8decb] rounded-lg p-3.5 shadow-2xs hover:border-[#c79e7c] transition-colors">
          <div className="flex items-center justify-between text-xs text-[#7d6553] mb-1">
            <span className="font-medium text-[11px] uppercase tracking-wider">Active Site Rentals</span>
            <div className="w-6 h-6 rounded-md bg-[#faf6ee] border border-[#ebdcc9] flex items-center justify-center text-[#8c5e39]">
              <Layers className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold font-mono text-[#24160c] mt-0.5">{totalActiveRentals}</div>
          <div className="text-[11px] text-[#9c826e] mt-1 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600"></span>
            <span>Projects deployed on site</span>
          </div>
        </div>

        <Link
          href="/customers/receivables"
          className="block bg-white border border-[#e8decb] rounded-lg p-3.5 shadow-2xs hover:border-[#8c5e39] hover:bg-[#fcfaf6] transition-all cursor-pointer group"
          title="View Outstanding & Overdue Projects"
        >
          <div className="flex items-center justify-between text-xs text-[#7d6553] mb-1">
            <span className="font-medium text-[11px] uppercase tracking-wider group-hover:text-[#59371d]">Total Receivables</span>
            <div className="w-6 h-6 rounded-md bg-[#faf6ee] border border-[#ebdcc9] flex items-center justify-center text-[#8c5e39] group-hover:bg-[#24150c] group-hover:text-[#c79e7c] transition-colors">
              <ReceiptIndianRupee className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className={`text-xl font-bold font-mono mt-0.5 ${totalOutstanding > 0 ? 'text-amber-800' : 'text-[#24160c]'}`}>
            {formatINR(totalOutstanding).replace(/\.00$/, '')}
          </div>
          <div className="text-[11px] text-[#9c826e] mt-1 flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full ${totalOutstanding > 0 ? 'bg-amber-600' : 'bg-emerald-600'}`}></span>
              <span>{totalOutstanding > 0 ? 'Pending ledger dues' : 'All accounts fully settled'}</span>
            </span>
            <span className="text-[10px] font-semibold text-[#8c5e39] group-hover:underline">View Projects →</span>
          </div>
        </Link>

        <div className="bg-white border border-[#e8decb] rounded-lg p-3.5 shadow-2xs hover:border-[#c79e7c] transition-colors">
          <div className="flex items-center justify-between text-xs text-[#7d6553] mb-1">
            <span className="font-medium text-[11px] uppercase tracking-wider">Total Sites</span>
            <div className="w-6 h-6 rounded-md bg-[#faf6ee] border border-[#ebdcc9] flex items-center justify-center text-[#8c5e39]">
              <MapPin className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold font-mono text-[#5c3e24] mt-0.5">
            {customers.reduce((acc, c) => acc + (c.sitesCount || 0), 0)}
          </div>
          <div className="text-[11px] text-[#9c826e] mt-1 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#8c5e39]"></span>
            <span>Client project locations</span>
          </div>
        </div>
      </div>

      {/* 3. UNIFIED SEARCH, FILTER TABS & TOOLBAR */}
      <div className="bg-white p-3 rounded-lg border border-[#e8decb] shadow-2xs space-y-2.5">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#9c826e] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by company name, client code (e.g. CUST-0001), contact person, phone, or GSTIN..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-1.5 text-xs bg-[#faf6ee]/50 border border-[#d8c8b4] rounded-md focus:outline-none focus:ring-1 focus:ring-[#8c5e39] text-[#24160c] placeholder:text-[#9c826e]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9c826e] hover:text-[#24160c] p-0.5"
                title="Clear search query"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right Toolbar Controls */}
          <div className="flex items-center gap-2 self-end md:self-auto shrink-0 text-xs">
            {/* Sort Selector */}
            <div className="flex items-center gap-1.5 bg-[#faf6ee] border border-[#d8c8b4] rounded-md px-2 py-1 text-[#4d301c]">
              <ArrowUpDown className="w-3 h-3 text-[#8c5e39]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortField)}
                className="bg-transparent border-none text-xs text-[#24160c] font-medium focus:outline-none cursor-pointer"
              >
                <option value="NAME_ASC">Company Name (A–Z)</option>
                <option value="NAME_DESC">Company Name (Z–A)</option>
                <option value="OUTSTANDING_DESC">Highest Outstanding</option>
                <option value="PROJECTS_DESC">Most Projects</option>
                <option value="RECENT">Recently Registered</option>
              </select>
            </div>

            {/* View Switcher */}
            <div className="flex items-center border border-[#d8c8b4] rounded-md p-0.5 bg-[#faf6ee]">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1 rounded transition ${viewMode === 'grid' ? 'bg-white text-[#24160c] shadow-2xs font-semibold' : 'text-[#9c826e] hover:text-[#24160c]'}`}
                title="Card Grid View"
                aria-label="Card Grid View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`p-1 rounded transition ${viewMode === 'table' ? 'bg-white text-[#24160c] shadow-2xs font-semibold' : 'text-[#9c826e] hover:text-[#24160c]'}`}
                title="Table View"
                aria-label="Table View"
              >
                <TableIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Multi-Select Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f2eadf] text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[#9c826e] text-[10px] font-semibold uppercase tracking-wider">Filter:</span>
            <div className="w-56">
              <MultiSelectFilter
                placeholder={`All Accounts (${customers.length})`}
                options={[
                  {
                    value: 'ACTIVE_RENTALS',
                    label: 'Active Rentals',
                    count: customers.filter(c => (c.activeRentalsCount || 0) > 0).length,
                  },
                  {
                    value: 'OUTSTANDING',
                    label: 'Outstanding Dues',
                    count: customers.filter(c => (c.outstandingBalance || 0) > 0).length,
                  },
                  {
                    value: 'GST',
                    label: 'GST Registered',
                    count: customers.filter(c => isCustomerGstRegistered(c)).length,
                  },
                ]}
                selectedValues={selectedFilters}
                onChange={setSelectedFilters}
                searchableThreshold={99}
              />
            </div>
          </div>

          <div className="text-[11px] text-[#7d6553] font-medium">
            Showing <span className="font-bold text-[#24160c] font-mono">
              {filteredCustomers.length > 0 ? `${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, filteredCustomers.length)}` : '0'}
            </span> of <span className="font-bold text-[#24160c] font-mono">{filteredCustomers.length}</span> accounts
          </div>
        </div>
      </div>

      {/* 4. MAIN CONTENT DISPLAY: CARD GRID OR TABLE */}
      {loading ? (
        <div className="py-20 text-center bg-white border border-[#e8decb] rounded-lg shadow-2xs space-y-3">
          <div className="w-7 h-7 border-2 border-[#8c5e39] border-t-transparent rounded-full animate-spin mx-auto"></div>
          <div className="text-xs font-medium text-[#7d6553]">Loading master accounts directory...</div>
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="py-16 text-center bg-white border border-[#e8decb] rounded-lg shadow-2xs space-y-2.5 p-6">
          <Building2 className="w-8 h-8 text-[#9c826e] mx-auto opacity-60" />
          <h3 className="text-sm font-bold text-[#24160c]">No Matching Accounts Found</h3>
          <p className="text-xs text-[#7d6553] max-w-md mx-auto">
            {searchQuery 
              ? `No corporate records matched "${searchQuery}". Please check your spelling or clear active filters.`
              : 'No corporate accounts match the selected category filter.'}
          </p>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="px-3 py-1 text-xs font-semibold text-[#8c5e39] hover:underline"
            >
              Reset Search Filter
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* REFINED CARD GRID VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {paginatedCustomers.map((c) => {
            const hasOutstanding = (c.outstandingBalance || 0) > 0;
            const hasRentals = (c.activeRentalsCount || 0) > 0;
            const initials = getCompanyInitials(c.companyName);

            return (
              <div
                key={c.id}
                className="bg-white rounded-lg border border-[#e8decb] hover:border-[#c79e7c] transition-all flex flex-col justify-between shadow-2xs hover:shadow-xs group"
              >
                {/* Card Top Section */}
                <div className="p-4 space-y-3">
                  {/* Avatar, Customer Code, Status Badge */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-md bg-[#24150c] text-[#fdf8f4] flex items-center justify-center font-bold text-xs tracking-wider border border-[#4d301c] shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[10px] font-bold text-[#59371d] bg-[#faf6ee] border border-[#ebdcc9] px-1.5 py-0.2 rounded">
                            {c.customerCode}
                          </span>
                          {isCustomerGstRegistered(c) && (
                            <span className="font-mono text-[9px] text-[#7d6553] bg-[#fbf9f5] px-1 py-0.2 rounded border border-[#e8decb]" title={`GSTIN: ${c.gstin}`}>
                              GST
                            </span>
                          )}
                        </div>
                        <h3 className="font-bold text-sm text-[#24160c] mt-0.5 leading-snug truncate group-hover:text-[#8c5e39] transition-colors" title={c.companyName}>
                          {c.companyName}
                        </h3>
                      </div>
                    </div>

                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#faf6ee] text-[#59371d] border border-[#ebdcc9] shrink-0">
                      {c.status || 'ACTIVE'}
                    </span>
                  </div>

                  {/* Reference / Division subtitle (fixed height so cards align evenly) */}
                  <div className="text-[11px] text-[#7d6553] flex items-center gap-1.5 h-4 overflow-hidden">
                    {c.referenceName ? (
                      <>
                        <span className="text-[#9c826e] font-medium">Ref:</span>
                        <span className="font-medium text-[#4d301c] truncate">{c.referenceName}</span>
                      </>
                    ) : (
                      <span className="text-[#9c826e] italic">Registered Commercial Account</span>
                    )}
                  </div>

                  {/* Contact Information List */}
                  <div className="space-y-1.5 text-xs text-[#574830] pt-2.5 border-t border-[#f2eadf]">
                    <div className="flex items-center gap-2 text-[#24160c]">
                      <Users className="w-3.5 h-3.5 text-[#8c5e39] shrink-0" />
                      <span className="font-medium truncate">{c.contactPerson}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-[#9c826e] shrink-0" />
                      <div className="flex items-center gap-1.5 truncate">
                        <a 
                          href={`tel:${c.phone}`} 
                          className="truncate font-mono text-xs hover:text-[#8c5e39] hover:underline"
                          title="Click to dial primary number"
                        >
                          {c.phone}
                        </a>
                        {c.alternatePhone && (
                          <span className="font-mono text-[10px] text-[#8c5e39] bg-[#faf6ee] px-1.5 py-0.5 rounded border border-[#ebdcc9] shrink-0" title="Alternate number">
                            / {c.alternatePhone}
                          </span>
                        )}
                      </div>
                    </div>
                    {c.reviewFlag && (
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded">
                        <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                        <span className="truncate" title={c.reviewFlag}>{c.reviewFlag}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Activity & Financial Footer */}
                <div className="bg-[#faf6ee]/50 border-t border-[#ebdcc9] p-3 space-y-2.5">
                  {/* Clean 3-Column Metrics Ribbon */}
                  <div className="grid grid-cols-3 divide-x divide-[#ebdcc9] bg-white border border-[#ebdcc9] rounded-md py-1.5 text-center font-mono text-xs">
                    <div>
                      <span className="text-[#7d6553] font-sans block text-[10px]">Sites</span>
                      <span className="font-bold text-[#24160c]">{c.sitesCount || 0}</span>
                    </div>
                    <div>
                      <span className="text-[#7d6553] font-sans block text-[10px]">Projects</span>
                      <span className="font-bold text-[#24160c]">{c.projectsCount || 0}</span>
                    </div>
                    <div>
                      <span className="text-[#7d6553] font-sans block text-[10px]">Rentals</span>
                      <span className={`font-bold ${hasRentals ? 'text-[#8c5e39]' : 'text-[#7d6553]'}`}>
                        {c.activeRentalsCount || 0}
                      </span>
                    </div>
                  </div>

                  {/* Financial & Action Buttons */}
                  <div className="flex items-center justify-between pt-0.5">
                    <Link
                      href={`/customers/receivables?customerId=${c.id}`}
                      className="block group"
                      title="View Outstanding Projects for this customer"
                    >
                      <div className="text-[10px] text-[#7d6553] uppercase tracking-wider font-mono font-semibold">
                        Outstanding Dues
                      </div>
                      <div className={`font-mono font-bold text-xs group-hover:underline ${hasOutstanding ? 'text-amber-800' : 'text-[#24160c]'}`}>
                        {formatINR(c.outstandingBalance || 0).replace(/\.00$/, '')}
                      </div>
                    </Link>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setSelectedCustomer(c)}
                        className="px-2.5 py-1 text-xs font-semibold text-[#4d301c] bg-white hover:bg-[#faf6ee] border border-[#d8c8b4] rounded-md transition shadow-2xs cursor-pointer"
                        title="View Detailed Account Dossier"
                      >
                        Details
                      </button>
                      <Link
                        href={`/projects?customerId=${c.id}`}
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-[#24150c] hover:bg-[#382315] border border-[#4d301c] rounded-md transition flex items-center gap-1 shadow-2xs"
                      >
                        <span>Projects</span>
                        <ChevronRight className="w-3 h-3 text-[#c79e7c]" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ENTERPRISE TABLE VIEW */
        <div className="bg-white rounded-lg border border-[#e8decb] shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#fbf9f5] text-[#7d6553] uppercase tracking-wider text-[10px] font-semibold border-b border-[#ebdcc9]">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Company & Division</th>
                  <th className="px-4 py-2.5">Contact Person</th>
                  <th className="px-4 py-2.5">Phone</th>
                  <th className="px-4 py-2.5">Billing Address & GST</th>
                  <th className="px-4 py-2.5 text-center">Engagements</th>
                  <th className="px-4 py-2.5 text-right">Outstanding</th>
                  <th className="px-4 py-2.5 text-center">Status</th>
                  <th className="px-4 py-2.5 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2eadf]">
                {paginatedCustomers.map((c) => {
                  const hasOutstanding = (c.outstandingBalance || 0) > 0;
                  const initials = getCompanyInitials(c.companyName);

                  return (
                    <tr key={c.id} className="hover:bg-[#faf6ee]/60 transition-colors">
                      <td className="px-4 py-2.5 font-mono font-bold text-[#59371d] whitespace-nowrap">
                        <span className="bg-[#faf6ee] border border-[#ebdcc9] px-1.5 py-0.5 rounded text-[11px]">
                          {c.customerCode}
                        </span>
                      </td>

                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded bg-[#24150c] text-white flex items-center justify-center font-bold text-[10px] shrink-0">
                            {initials}
                          </div>
                          <div>
                            <div 
                              className="font-bold text-[#24160c] hover:text-[#8c5e39] cursor-pointer" 
                              onClick={() => setSelectedCustomer(c)}
                            >
                              {c.companyName}
                            </div>
                            {c.referenceName && (
                              <div className="text-[10px] text-[#7d6553]">{c.referenceName}</div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-2.5 text-[#24160c] font-medium">
                        {c.contactPerson}
                      </td>

                      <td className="px-4 py-2.5">
                        <div className="font-mono text-[11px] text-[#4d301c]">
                          <a href={`tel:${c.phone}`} className="hover:text-[#8c5e39] hover:underline">{c.phone}</a>
                        </div>
                      </td>

                      <td className="px-4 py-2.5">
                        <div className="text-[#24160c] truncate max-w-[200px]" title={c.billingAddress}>{c.billingAddress}</div>
                        {isCustomerGstRegistered(c) ? (
                          <div className="font-mono text-[10px] text-[#59371d] font-semibold">{c.gstin}</div>
                        ) : (
                          <div className="text-[10px] text-[#9c826e] font-mono">GST: N/A</div>
                        )}
                      </td>

                      <td className="px-4 py-2.5 text-center font-mono">
                        <div className="inline-flex items-center gap-1.5 bg-[#faf6ee] border border-[#ebdcc9] px-2 py-0.5 rounded text-[11px]">
                          <span title="Sites">{c.sitesCount || 0}S</span>
                          <span className="text-[#d8c8b4]">/</span>
                          <span title="Projects">{c.projectsCount || 0}P</span>
                          <span className="text-[#d8c8b4]">/</span>
                          <span className="font-bold text-[#8c5e39]" title="Active Rentals">{c.activeRentalsCount || 0}R</span>
                        </div>
                      </td>

                      <td className={`px-4 py-2.5 text-right font-mono font-bold ${hasOutstanding ? 'text-amber-800' : 'text-[#24160c]'}`}>
                        <Link
                          href={`/customers/receivables?customerId=${c.id}`}
                          className="hover:underline"
                          title="View Outstanding Projects for this customer"
                        >
                          {formatINR(c.outstandingBalance || 0).replace(/\.00$/, '')}
                        </Link>
                      </td>

                      <td className="px-4 py-2.5 text-center">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#faf6ee] text-[#59371d] border border-[#ebdcc9]">
                          {c.status || 'ACTIVE'}
                        </span>
                      </td>

                      <td className="px-4 py-2.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setSelectedCustomer(c)}
                            className="px-2 py-1 text-[11px] font-medium text-[#4d301c] bg-white hover:bg-[#faf6ee] border border-[#d8c8b4] rounded shadow-2xs transition cursor-pointer"
                            title="View Dossier"
                          >
                            Details
                          </button>
                          <Link
                            href={`/projects?customerId=${c.id}`}
                            className="px-2 py-1 text-[11px] font-medium text-white bg-[#24150c] hover:bg-[#382315] border border-[#4d301c] rounded shadow-2xs transition flex items-center gap-0.5"
                            title="View Projects"
                          >
                            <span>Projects</span>
                            <ChevronRight className="w-3 h-3 text-[#c79e7c]" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. PAGINATION CONTROLS */}
      {!loading && filteredCustomers.length > PAGE_SIZE && (
        <div className="bg-white border border-[#e8decb] rounded-lg p-3 sm:px-4 sm:py-3 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          {/* Summary status */}
          <div className="text-[#7d6553] text-[11px] font-medium">
            Showing <span className="font-bold font-mono text-[#24160c]">{(currentPage - 1) * PAGE_SIZE + 1}</span>–
            <span className="font-bold font-mono text-[#24160c]">{Math.min(currentPage * PAGE_SIZE, filteredCustomers.length)}</span> of{' '}
            <span className="font-bold font-mono text-[#24160c]">{filteredCustomers.length}</span> customers
            {filteredCustomers.length < customers.length && (
              <span className="text-[#9c826e]"> (filtered from {customers.length} total)</span>
            )}
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center gap-1.5 select-none">
            {/* Previous Button */}
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition shadow-2xs ${
                currentPage <= 1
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
                    className={`min-w-[30px] h-[30px] text-xs font-mono font-bold rounded-md transition flex items-center justify-center cursor-pointer shadow-2xs ${
                      isSelected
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
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition shadow-2xs ${
                currentPage >= totalPages
                  ? 'bg-[#faf6ee] text-[#b09b88] border-[#e8decb] cursor-not-allowed opacity-50'
                  : 'bg-white text-[#4d301c] border-[#d8c8b4] hover:bg-[#faf6ee] hover:text-[#24160c] cursor-pointer'
              }`}
              title="Next Page"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 6. CUSTOMER PROFILE DOSSIER MODAL */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#140b06]/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div 
            className="fixed inset-0" 
            onClick={() => setSelectedCustomer(null)} 
          />
          <div className="relative z-10 bg-white rounded-lg max-w-2xl w-full p-5 shadow-2xl border border-[#d6c7b2] space-y-4 max-h-[90vh] overflow-y-auto main-scrollbar">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-[#f0e8db] pb-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-md bg-[#24150c] text-white flex items-center justify-center font-bold text-xs tracking-wider border border-[#4d301c]">
                  {getCompanyInitials(selectedCustomer.companyName)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-[#59371d] bg-[#faf6ee] border border-[#ebdcc9] px-1.5 py-0.2 rounded">
                      {selectedCustomer.customerCode}
                    </span>
                    <span className="px-2 py-0.2 rounded text-[10px] font-semibold bg-[#faf6ee] text-[#59371d] border border-[#ebdcc9]">
                      {selectedCustomer.status || 'ACTIVE'}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#24160c] mt-0.5">{selectedCustomer.companyName}</h3>
                </div>
              </div>
              <button
                onClick={() => setSelectedCustomer(null)}
                className="text-[#9c826e] hover:text-[#24160c] p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Dossier Body */}
            <div className="space-y-3.5 text-xs">
              {/* Financial Snapshot Strip */}
              <div className="grid grid-cols-3 gap-2 bg-[#faf6ee] p-3 rounded-md border border-[#ebdcc9] text-center font-mono">
                <div>
                  <div className="text-[10px] text-[#7d6553] font-sans">Outstanding Balance</div>
                  <div className={`font-bold text-sm mt-0.5 ${(selectedCustomer.outstandingBalance || 0) > 0 ? 'text-amber-800' : 'text-[#24160c]'}`}>
                    {formatINR(selectedCustomer.outstandingBalance || 0)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#7d6553] font-sans">Active Site Rentals</div>
                  <div className="font-bold text-sm text-[#8c5e39] mt-0.5">{selectedCustomer.activeRentalsCount || 0}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#7d6553] font-sans">Total Projects</div>
                  <div className="font-bold text-sm text-[#24160c] mt-0.5">{selectedCustomer.projectsCount || 0}</div>
                </div>
              </div>

              {/* Two Column Profile Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Column 1: Primary Contact */}
                <div className="p-3 bg-white border border-[#ebdcc9] rounded-md space-y-2">
                  <div className="text-[11px] font-bold text-[#59371d] uppercase tracking-wider flex items-center gap-1.5 border-b border-[#f2eadf] pb-1.5">
                    <Users className="w-3.5 h-3.5 text-[#8c5e39]" />
                    <span>Primary Contact Profile</span>
                  </div>
                  <div className="space-y-1.5 text-[#574830]">
                    <div>
                      <span className="text-[#9c826e] block text-[10px]">Customer Name:</span>
                      <span className="font-semibold text-[#24160c]">{selectedCustomer.companyName}</span>
                    </div>
                    <div>
                      <span className="text-[#9c826e] block text-[10px]">Direct Phone:</span>
                      <a href={`tel:${selectedCustomer.phone}`} className="font-mono text-[#8c5e39] hover:underline font-semibold">
                        {selectedCustomer.phone}
                      </a>
                    </div>
                    {selectedCustomer.alternatePhone && (
                      <div>
                        <span className="text-[#9c826e] block text-[10px]">Alternate Phone:</span>
                        <a href={`tel:${selectedCustomer.alternatePhone}`} className="font-mono text-[#8c5e39] hover:underline font-semibold">
                          {selectedCustomer.alternatePhone}
                        </a>
                      </div>
                    )}
                    {selectedCustomer.reviewFlag && (
                      <div className="p-2 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900 flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span><strong>Review Flag:</strong> {selectedCustomer.reviewFlag}</span>
                      </div>
                    )}
                    {selectedCustomer.referenceName && (
                      <div>
                        <span className="text-[#9c826e] block text-[10px]">Reference Name:</span>
                        <span className="font-medium text-[#24160c]">{selectedCustomer.referenceName}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Column 2: Legal & Statutory Address */}
                <div className="p-3 bg-white border border-[#ebdcc9] rounded-md space-y-2">
                  <div className="text-[11px] font-bold text-[#59371d] uppercase tracking-wider flex items-center gap-1.5 border-b border-[#f2eadf] pb-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#8c5e39]" />
                    <span>Statutory & Billing Details</span>
                  </div>
                  <div className="space-y-1.5 text-[#574830]">
                    <div>
                      <span className="text-[#9c826e] block text-[10px]">GSTIN Registration:</span>
                      {isCustomerGstRegistered(selectedCustomer) ? (
                        <span className="font-mono font-bold text-[#59371d] bg-[#faf6ee] px-1.5 py-0.5 rounded border border-[#ebdcc9]">
                          {selectedCustomer.gstin}
                        </span>
                      ) : (
                        <span className="font-mono text-[#9c826e] font-semibold">N/A</span>
                      )}
                    </div>
                    <div>
                      <span className="text-[#9c826e] block text-[10px]">Address:</span>
                      <p className="text-[#574830] leading-relaxed bg-[#fbf9f5] p-2 rounded border border-[#ebdcc9]/60">
                        {selectedCustomer.billingAddress || 'No detailed address registered.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Site-Wise & Project History */}
              <div className="p-3 bg-white border border-[#ebdcc9] rounded-md space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#f2eadf] pb-1.5">
                  <div className="text-[11px] font-bold text-[#59371d] uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#8c5e39]" />
                    <span>Site-Wise Project History ({customerProjects.length})</span>
                  </div>
                </div>
                {loadingCustomerProjects ? (
                  <div className="py-3 text-center text-[11px] text-[#9c826e]">Loading site & project history...</div>
                ) : customerProjects.length === 0 ? (
                  <div className="py-3 text-center text-[11px] text-[#9c826e]">No projects recorded for this customer yet.</div>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto main-scrollbar pr-1">
                    {Object.entries(
                      customerProjects.reduce<Record<string, Project[]>>((acc, p) => {
                        const key = p.siteName || 'General Site';
                        if (!acc[key]) acc[key] = [];
                        acc[key].push(p);
                        return acc;
                      }, {})
                    ).map(([siteName, siteProjs]) => (
                      <div key={siteName} className="p-2 bg-[#fbf9f5] border border-[#ebdcc9] rounded-md space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-[#24160c]">
                          <span className="truncate">{siteName}</span>
                          <span className="text-[10px] font-semibold text-[#8c5e39] shrink-0">
                            {siteProjs.length} {siteProjs.length === 1 ? 'Project' : 'Projects'}
                          </span>
                        </div>
                        <div className="divide-y divide-[#efe5d7]">
                          {siteProjs.map((proj) => {
                            const col = classifyProjectColor(proj).color;
                            const colBadge =
                              col === 'GREEN'
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                : col === 'BLUE'
                                ? 'bg-sky-100 text-sky-900 border-sky-300'
                                : col === 'RED'
                                ? 'bg-rose-100 text-rose-900 border-rose-300'
                                : 'bg-white text-stone-700 border-stone-300';
                            const agreed = proj.totalAmount ?? proj.agreedProjectPrice ?? 0;
                            const recv = proj.paymentReceived ?? 0;
                            const bal = proj.balanceAmount ?? Math.max(0, agreed - recv);
                            return (
                              <div key={proj.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <Link href={`/projects/${proj.id}`} className="font-mono font-bold text-[#24160c] hover:underline">
                                      {proj.projectCode}
                                    </Link>
                                    <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold border ${colBadge}`}>
                                      {col}
                                    </span>
                                    {proj.rentalDurationLabel && (
                                      <span className="text-[10px] text-[#7c6550]">({proj.rentalDurationLabel})</span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-[#8c735b] font-mono">
                                    {proj.installationDate ? formatDate(proj.installationDate) : 'N/A'} → {proj.removalDate ? formatDate(proj.removalDate) : 'N/A'}
                                    {proj.supervisorName ? ` • ${proj.supervisorName}` : ''}
                                  </div>
                                  {Array.isArray(proj.scaffoldingItems) && proj.scaffoldingItems.length > 0 && (
                                    <div className="flex flex-wrap gap-1 mt-1">
                                      {proj.scaffoldingItems.map((item, idx) => {
                                        const hasDims =
                                          typeof item.width === 'number' &&
                                          typeof item.depth === 'number' &&
                                          typeof item.height === 'number';
                                        const unitLbl = item.unit === 'METERS' ? 'm' : 'ft';
                                        return (
                                          <span
                                            key={item.id || idx}
                                            className="px-1.5 py-0.5 rounded bg-[#f4ede2] border border-[#e2d4c0] text-[9px] font-mono text-[#4d301c]"
                                          >
                                            S{item.scaffoldingNumber || idx + 1}:{' '}
                                            {hasDims ? `${item.width}×${item.depth}×${item.height} ${unitLbl}` : 'Not Available'}
                                          </span>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                                <div className="text-right font-mono shrink-0">
                                  <div className="font-bold text-[#24160c]">{formatINR(agreed)}</div>
                                  <div className={`text-[10px] ${bal > 0 ? 'text-rose-700 font-semibold' : 'text-emerald-700'}`}>
                                    {bal > 0 ? `Bal: ${formatINR(bal)}` : `Paid: ${formatINR(recv)}`}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Shortcuts */}
              <div className="flex items-center justify-between pt-2.5 border-t border-[#f0e8db]">
                <div className="text-[11px] text-[#9c826e]">
                  Registered: {formatDate(selectedCustomer.createdAt)}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(selectedCustomer)}
                    className="px-3 py-1.5 bg-white hover:bg-[#faf6ee] text-[#4d301c] font-semibold rounded-md border border-[#d8c8b4] transition shadow-2xs flex items-center gap-1.5 cursor-pointer text-xs"
                    title="Edit Customer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#8c5e39]" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenDelete(selectedCustomer)}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold rounded-md border border-rose-200 transition shadow-2xs flex items-center gap-1.5 cursor-pointer text-xs"
                    title="Delete Customer"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                    <span>Delete</span>
                  </button>
                  <Link
                    href={`/projects?customerId=${selectedCustomer.id}`}
                    className="px-3.5 py-1.5 bg-[#24150c] hover:bg-[#382315] text-white font-semibold rounded-md transition flex items-center gap-1 shadow-2xs border border-[#4d301c]"
                  >
                    <span>View All Projects</span>
                    <ExternalLink className="w-3 h-3 text-[#c79e7c]" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. QUICK REGISTER MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#140b06]/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div 
            className="fixed inset-0" 
            onClick={() => setModalOpen(false)} 
          />
          <div className="relative z-10 bg-white rounded-lg max-w-xl w-full p-5 shadow-2xl border border-[#d6c7b2] space-y-4 max-h-[90vh] overflow-y-auto main-scrollbar">
            <div className="flex items-center justify-between border-b border-[#f0e8db] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#24160c] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#8c5e39]" />
                  <span>Register Corporate Account</span>
                </h3>
                <p className="text-xs text-[#7d6553] mt-0.5">Quickly add a commercial partner to the master ERP database.</p>
              </div>
              <button 
                onClick={() => setModalOpen(false)}
                className="text-[#9c826e] hover:text-[#24160c] p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div data-field="formError" role="alert" className="p-2.5 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateCustomer} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24160c] mb-1">
                  Customer Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Hasan Malubhaiwala"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                  className="w-full p-2 border border-[#d8c8b4] rounded-md text-xs bg-[#faf6ee]/50 focus:bg-white focus:border-[#8c5e39] focus:outline-none font-medium text-[#24160c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#24160c] mb-1">
                  Reference Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Burhanuddin Dewas"
                  value={referenceName}
                  onChange={(e) => setReferenceName(e.target.value)}
                  className="w-full p-2 border border-[#d8c8b4] rounded-md text-xs bg-[#faf6ee]/50 focus:bg-white focus:border-[#8c5e39] focus:outline-none text-[#24160c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#24160c] mb-1">
                  Phone / Mobile Number <span className="text-rose-600">*</span>
                </label>
                <input
                  type="tel"
                  placeholder="e.g. +91 98200 45678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  className="w-full p-2 border border-[#d8c8b4] rounded-md text-xs bg-[#faf6ee]/50 focus:bg-white focus:border-[#8c5e39] focus:outline-none text-[#24160c]"
                />
              </div>

              {/* GST Number Checkbox & Conditional Input */}
              <div className="p-3 bg-[#faf6ee]/60 border border-[#ebdcc9] rounded-md space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={hasGst}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setHasGst(checked);
                        if (!checked) {
                          setGstError(null);
                        } else if (gstin && gstin !== 'N/A') {
                          validateGst(gstin);
                        }
                      }}
                      className="w-4 h-4 rounded border-[#d6c7b2] text-[#8f6541] focus:ring-[#8f6541] accent-[#8f6541]"
                    />
                    <span className="font-semibold text-[#24160c]">GST Number</span>
                  </label>
                  <span className="text-[11px] font-mono font-medium text-[#7d6553]">
                    {hasGst ? 'GST Registered' : 'N/A'}
                  </span>
                </div>

                {hasGst && (
                  <div className="space-y-1 pt-1">
                    <label className="block text-[11px] font-semibold text-[#24160c]">
                      GSTIN (15 Characters) <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 23AAACT1234F1Z9"
                      value={gstin}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
                        setGstin(val);
                        validateGst(val);
                      }}
                      maxLength={15}
                      className={`w-full p-2 border rounded-md uppercase font-mono text-xs bg-white focus:outline-none text-[#24160c] ${
                        gstError ? 'border-rose-400 focus:border-rose-500' : 'border-[#d8c8b4] focus:border-[#8c5e39]'
                      }`}
                    />
                    {gstError && (
                      <span className="text-[11px] text-rose-600 block">{gstError}</span>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-[#24160c] mb-1">
                  Address <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Complete address..."
                  value={billingAddress}
                  onChange={(e) => setBillingAddress(e.target.value)}
                  required
                  className="w-full p-2 border border-[#d8c8b4] rounded-md text-xs bg-[#faf6ee]/50 focus:bg-white focus:border-[#8c5e39] focus:outline-none text-[#24160c]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#f0e8db]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={isSubmitting}
                  className="px-3.5 py-1.5 text-[#7d6553] hover:text-[#24160c] rounded-md border border-[#d8c8b4] font-medium transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 bg-[#24150c] hover:bg-[#382315] text-white rounded-md font-semibold transition flex items-center gap-1.5 shadow-2xs border border-[#4d301c] cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#c79e7c]" />
                      <span>Save Customer</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. EDIT CUSTOMER MODAL */}
      {editModalOpen && editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#140b06]/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div 
            className="fixed inset-0" 
            onClick={() => !isEditSubmitting && setEditModalOpen(false)} 
          />
          <div className="relative z-10 bg-white rounded-lg max-w-xl w-full p-5 shadow-2xl border border-[#d6c7b2] space-y-4 max-h-[90vh] overflow-y-auto main-scrollbar">
            <div className="flex items-center justify-between border-b border-[#f0e8db] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#24160c] flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-[#8c5e39]" />
                  <span>Edit Customer Details</span>
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[#faf6ee] text-[#8c5e39] border border-[#ebdcc9]">
                    {editingCustomer.customerCode}
                  </span>
                </h3>
                <p className="text-xs text-[#7d6553] mt-0.5">Update contact, statutory, and billing details for this account.</p>
              </div>
              <button 
                type="button"
                onClick={() => setEditModalOpen(false)}
                disabled={isEditSubmitting}
                className="text-[#9c826e] hover:text-[#24160c] p-1 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editFormError && (
              <div data-field="editFormError" role="alert" className="p-2.5 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{editFormError}</span>
              </div>
            )}

            <form onSubmit={handleUpdateCustomer} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24160c] mb-1">
                  Customer Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Reliable Associates"
                  value={editCompanyName}
                  onChange={(e) => setEditCompanyName(e.target.value)}
                  required
                  className="w-full p-2 border border-[#d8c8b4] rounded-md text-xs bg-[#faf6ee]/50 focus:bg-white focus:border-[#8c5e39] focus:outline-none font-medium text-[#24160c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#24160c] mb-1">
                  Reference Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Hasan"
                  value={editReferenceName}
                  onChange={(e) => setEditReferenceName(e.target.value)}
                  className="w-full p-2 border border-[#d8c8b4] rounded-md text-xs bg-[#faf6ee]/50 focus:bg-white focus:border-[#8c5e39] focus:outline-none text-[#24160c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#24160c] mb-1">
                  Phone / Mobile Number <span className="text-rose-600">*</span>
                </label>
                <input
                  type="tel"
                  placeholder="e.g. +91 98200 45678"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  required
                  className="w-full p-2 border border-[#d8c8b4] rounded-md text-xs bg-[#faf6ee]/50 focus:bg-white focus:border-[#8c5e39] focus:outline-none text-[#24160c]"
                />
              </div>

              {/* GST Number Checkbox & Conditional Input */}
              <div className="p-3 bg-[#faf6ee]/60 border border-[#ebdcc9] rounded-md space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editHasGst}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setEditHasGst(checked);
                        if (!checked) {
                          setEditGstError(null);
                        } else if (editGstin && editGstin !== 'N/A') {
                          validateEditGst(editGstin);
                        }
                      }}
                      className="w-4 h-4 rounded border-[#d6c7b2] text-[#8f6541] focus:ring-[#8f6541] accent-[#8f6541]"
                    />
                    <span className="font-semibold text-[#24160c]">GST Number</span>
                  </label>
                  <span className="text-[11px] font-mono font-medium text-[#7d6553]">
                    {editHasGst ? 'GST Registered' : 'N/A'}
                  </span>
                </div>

                {editHasGst && (
                  <div className="space-y-1 pt-1">
                    <label className="block text-[11px] font-semibold text-[#24160c]">
                      GSTIN (15 Characters) <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 23AAACT1234F1Z9"
                      value={editGstin}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
                        setEditGstin(val);
                        validateEditGst(val);
                      }}
                      maxLength={15}
                      className={`w-full p-2 border rounded-md uppercase font-mono text-xs bg-white focus:outline-none text-[#24160c] ${
                        editGstError ? 'border-rose-400 focus:border-rose-500' : 'border-[#d8c8b4] focus:border-[#8c5e39]'
                      }`}
                    />
                    {editGstError && (
                      <span className="text-[11px] text-rose-600 block">{editGstError}</span>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-[#24160c] mb-1">
                  Address <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Complete address..."
                  value={editBillingAddress}
                  onChange={(e) => setEditBillingAddress(e.target.value)}
                  required
                  className="w-full p-2 border border-[#d8c8b4] rounded-md text-xs bg-[#faf6ee]/50 focus:bg-white focus:border-[#8c5e39] focus:outline-none text-[#24160c]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#f0e8db]">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  disabled={isEditSubmitting}
                  className="px-3.5 py-1.5 text-[#7d6553] hover:text-[#24160c] rounded-md border border-[#d8c8b4] font-medium transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isEditSubmitting}
                  className="px-4 py-1.5 bg-[#24150c] hover:bg-[#382315] text-white rounded-md font-semibold transition flex items-center gap-1.5 shadow-2xs border border-[#4d301c] cursor-pointer"
                >
                  {isEditSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#c79e7c]" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. DELETE CUSTOMER CONFIRMATION MODAL */}
      {customerToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140b06]/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div 
            className="fixed inset-0" 
            onClick={() => !isDeleting && setCustomerToDelete(null)} 
          />
          <div className="relative z-10 w-full max-w-md bg-white rounded-xl shadow-2xl border border-[#d6c7b2] p-6 text-stone-800 space-y-4">
            <div className="flex items-start justify-between border-b border-[#f0e8db] pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-800 flex items-center justify-center shrink-0 border border-rose-200">
                  <Trash2 className="w-5 h-5 text-rose-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#24160c]">
                    Delete Customer: {customerToDelete.customerCode}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Permanent removal from Commercial Directory
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setCustomerToDelete(null)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {deleteError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="bg-[#fbf9f5] rounded-lg p-3.5 border border-[#ede3d4] text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Customer Name:</span>
                <span className="font-bold text-[#24160c]">{customerToDelete.companyName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Phone:</span>
                <span className="font-mono text-stone-800">{customerToDelete.phone}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Active Site Rentals:</span>
                <span className="font-semibold text-[#8c5e39]">{customerToDelete.activeRentalsCount || 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Outstanding Balance:</span>
                <span className="font-bold font-mono text-[#24160c]">{formatINR(customerToDelete.outstandingBalance || 0)}</span>
              </div>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Are you sure you want to permanently delete this customer? This action will remove the customer record and be recorded in the audit log.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#f0e8db]">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setCustomerToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-stone-700 bg-white hover:bg-[#faf6ee] border border-[#d8c8b4] rounded-md transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-md transition flex items-center gap-1.5 shadow-2xs cursor-pointer border border-rose-800"
              >
                {isDeleting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5 text-white" />
                    <span>Delete Customer</span>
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
