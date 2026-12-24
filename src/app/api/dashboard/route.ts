import { NextRequest, NextResponse } from 'next/server';
import { dbStore, DatabaseState } from '@/lib/db/store';
import { classifyDbError } from '@/lib/db/postgres';
import {
  classifyProjectColor,
  computeProjectFinancialSummary,
  getEffectiveRemovalDate,
  getRemainingDaysInfo,
  isReceivableEligibleProjectStatus,
} from '@/lib/formatters';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

const DASHBOARD_SLICES: (keyof DatabaseState)[] = [
  'projects',
  'customers',
  'materials',
  'invoices',
  'payments',
  'categories',
  'shiftingRequests',
  'removalRequests',
  'rentalExtensions',
  'bufferRequests',
];

export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const auth = await requireApiAuth(req, { roles: ['ADMIN', 'ACCOUNTANT', 'SUPERVISOR'] });
    if (!auth.ok) return auth.response;

    await dbStore.ensureSynced(false, DASHBOARD_SLICES);
    const projects = dbStore.getProjects();
    const customers = dbStore.getCustomers();
    const materials = dbStore.getMaterials();
    const invoices = dbStore.getInvoices();
    const payments = dbStore.getPayments();
    const categories = dbStore.getCategories();
    const shiftings = dbStore.getShiftingRequests();
    const removals = dbStore.getRemovalRequests();
    const extensions = dbStore.getRentalExtensions();
    const buffers = dbStore.getBufferRequests();

    const now = new Date();

    // Summary Calculations
    const totalCustomers = customers.length;
    const totalProjects = projects.filter(p => p.status !== 'CANCELLED').length;
    const cancelledCount = projects.filter(p => p.status === 'CANCELLED').length;
    const notInstalledCount = projects.filter(p => p.status === 'NOT_INSTALLED').length;
    const confirmedCount = projects.filter(p => p.status === 'CONFIRMED_PROJECT').length;
    const scheduledCount = projects.filter(p => p.status === 'SCHEDULED').length;
    const activeRentalCount = projects.filter(p => p.status === 'ACTIVE_RENTAL' || p.status === 'INSTALLED' || p.status === 'EXTENDED').length;
    const bufferCount = projects.filter(p => p.status === 'BUFFER_PERIOD').length;
    const extensionRequestedCount = projects.filter(p => p.status === 'EXTENSION_REQUESTED').length;
    const shiftingCount = projects.filter(p => p.status === 'SHIFTING_PENDING' || p.status === 'SHIFTING_IN_PROGRESS').length;
    const removalCount = projects.filter(p => p.status === 'REMOVAL_PENDING').length;

    // Overdue removals: buffer end date passed or rental end date passed while in removal pending
    const overdueRemovalsCount = projects.filter(p => {
      if (p.status === 'BUFFER_PERIOD' && p.bufferEndDate) {
        return new Date(p.bufferEndDate) < now;
      }
      if (p.status === 'REMOVAL_PENDING' && p.rentalEndDate) {
        return new Date(p.rentalEndDate) < now;
      }
      return false;
    }).length;

    // Inventory metrics
    const usableWarehouseQty = materials.reduce((sum, m) => sum + m.usableWarehouseQty, 0);
    const reservedQty = materials.reduce((sum, m) => sum + m.reservedQty, 0);
    const siteAllocatedQty = materials.reduce((sum, m) => sum + m.siteAllocatedQty, 0);
    const damagedQty = materials.reduce((sum, m) => sum + m.damagedQty, 0);
    const missingQty = materials.reduce((sum, m) => sum + m.missingQty, 0);
    const lowStockCount = materials.filter(m => (m.usableWarehouseQty - m.reservedQty) <= m.minimumStockThreshold).length;

    // Project Colour Counts (using central classifyProjectColor)
    const colorCounts = { GREEN: 0, BLUE: 0, RED: 0, WHITE: 0 };
    for (const p of projects) {
      if (p.status === 'CANCELLED') continue;
      const cls = classifyProjectColor(p);
      if (!cls.isPreInstallation) {
        colorCounts[cls.color] += 1;
      }
    }

    // Financial metrics (Single Source of Truth from receivable-eligible project statuses)
    // Only include Confirmed, Scheduled, Active Rental / Installed, and Removal Pending projects
    const financialProjects = projects
      .filter((p) => isReceivableEligibleProjectStatus(p.status))
      .map((p) => {
      const fin = computeProjectFinancialSummary(p);
      const totalAgreedPrice = fin.totalAgreedAmount;
      const totalPaymentReceived = fin.totalReceived;
      const balanceAmount = fin.totalBalance;
      return {
        id: p.id,
        projectCode: p.projectCode,
        siteName: p.siteName,
        customerName: p.customerName,
        status: p.status,
        totalAgreedPrice,
        totalPaymentReceived,
        balanceAmount,
      };
    });

    const totalProjectAmount = Math.round(financialProjects.reduce((sum, p) => sum + p.totalAgreedPrice, 0) * 100) / 100;
    const totalProjectReceived = Math.round(financialProjects.reduce((sum, p) => sum + p.totalPaymentReceived, 0) * 100) / 100;
    const totalProjectOverdue = Math.round(financialProjects.reduce((sum, p) => sum + Math.max(0, p.balanceAmount), 0) * 100) / 100;

    const totalInvoiced = invoices.reduce((sum, i) => sum + i.totalAmount, 0);
    const totalCollected = payments.reduce((sum, p) => sum + p.amount, 0);
    const outstandingReceivables = invoices.reduce((sum, i) => sum + i.outstandingAmount, 0);
    const monthlyRentalRunRate = projects
      .filter(p => ['ACTIVE_RENTAL', 'INSTALLED', 'EXTENDED'].includes(p.status))
      .reduce((sum, p) => sum + p.monthlyRentalRate, 0);

    // Chart Data: Projects by Status
    const statusCounts: Record<string, number> = {};
    for (const p of projects) {
      statusCounts[p.status] = (statusCounts[p.status] || 0) + 1;
    }
    const projectsByStatusData = Object.entries(statusCounts).map(([status, count]) => ({
      name: status.replace(/_/g, ' '),
      status,
      count,
    }));

    // Chart Data: Material Allocation by Category
    const categoryAllocationData = categories.map(cat => {
      const catMaterials = materials.filter(m => m.categoryId === cat.id);
      return {
        category: cat.name.split('/')[0].trim(),
        warehouse: catMaterials.reduce((sum, m) => sum + m.usableWarehouseQty, 0),
        onSite: catMaterials.reduce((sum, m) => sum + m.siteAllocatedQty, 0),
        reserved: catMaterials.reduce((sum, m) => sum + m.reservedQty, 0),
      };
    });

    // Upcoming Deadlines
    const upcomingDeadlines = projects
      .filter(p => Boolean(getEffectiveRemovalDate(p)) && !['CLOSED', 'RETURNED_RECONCILIATION', 'CANCELLED'].includes(p.status))
      .map(p => {
        const targetDate = getEffectiveRemovalDate(p);
        const rem = getRemainingDaysInfo(targetDate, p.status, now);
        return {
          id: p.id,
          projectCode: p.projectCode,
          customerName: p.customerName,
          siteName: p.siteName,
          status: p.status,
          targetDate,
          daysLeft: rem.days ?? 999,
          type: p.status === 'BUFFER_PERIOD' && p.bufferEndDate ? 'BUFFER_DEADLINE' : 'RENTAL_EXPIRY',
        };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 5);

    return NextResponse.json({
      success: true,
      data: {
        cards: {
          totalCustomers,
          totalProjects,
          cancelledCount,
          notInstalledCount,
          confirmedCount,
          scheduledCount,
          activeRentalCount,
          bufferCount,
          extensionRequestedCount,
          shiftingCount,
          removalCount,
          overdueRemovalsCount,
          usableWarehouseQty,
          reservedQty,
          siteAllocatedQty,
          damagedQty,
          missingQty,
          lowStockCount,
          totalInvoiced,
          totalCollected,
          outstandingReceivables,
          monthlyRentalRunRate,
          totalProjectAmount,
          totalProjectReceived,
          totalProjectOverdue,
          colorCounts,
        },
        financialProjects,
        charts: {
          projectsByStatus: projectsByStatusData,
          categoryAllocation: categoryAllocationData,
        },
        upcomingDeadlines,
      },
    });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/dashboard] GET error (${Date.now() - startedAt}ms) [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message },
      { status: classified.isDbError ? classified.status : 500 }
    );
  }
}
