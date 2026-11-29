'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { ChallanForm } from '@/components/challans/ChallanForm';
import { Challan } from '@/lib/schema';
import { useAuth } from '@/lib/auth/auth-context';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

export default function EditChallanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { can } = useAuth();
  const [challan, setChallan] = useState<(Challan & { project?: { id: string; projectCode: string; status: string; dismantleStatus?: string } }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/challans/${id}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(json => {
        if (json.success) setChallan(json.data);
        else setError(json.error || 'Challan not found');
      })
      .catch(() => setError('Failed to load challan details'))
      .finally(() => setLoading(false));
  }, [id]);

  if (!can('CHALLAN_EDIT')) {
    return (
      <div className="max-w-lg mx-auto bg-white p-8 rounded-lg border border-[#e5dac8] text-center space-y-3 mt-10">
        <ShieldAlert className="w-8 h-8 text-rose-700 mx-auto" />
        <h2 className="text-sm font-bold text-[#24160c]">Access Restricted</h2>
        <p className="text-xs text-stone-500">
          Only authorized Administrators and Supervisors can edit challans.
        </p>
        <Link
          href="/challans"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#24160c] text-[#c79e7c] rounded-md text-xs font-bold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Challan Directory</span>
        </Link>
      </div>
    );
  }

  if (loading) {
    return <div className="p-10 text-center text-xs text-stone-500">Loading challan editor...</div>;
  }

  if (error || !challan) {
    return (
      <div className="max-w-lg mx-auto bg-white p-8 rounded-lg border border-[#e5dac8] text-center space-y-3 mt-10">
        <h2 className="text-sm font-bold text-rose-800">{error || 'Challan not found'}</h2>
        <Link
          href="/challans"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#24160c] text-[#c79e7c] rounded-md text-xs font-bold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Challan Directory</span>
        </Link>
      </div>
    );
  }

  if (challan.project && (challan.project.status === 'CLOSED' || challan.project.dismantleStatus === 'COMPLETED')) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-xl border border-[#d6c7b2] shadow-lg overflow-hidden mt-10 text-xs">
        <div className="bg-[#5c1622] px-5 py-4 text-white flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-[#c79e7c]" />
          <h2 className="text-sm font-bold">Project Is Closed</h2>
        </div>
        <div className="p-5 space-y-3 text-stone-700 leading-relaxed">
          <p>
            This Challan belongs to a project that has already been closed. You cannot edit this Challan while the project is closed.
          </p>
          <p>
            If you need to make changes to this Challan, first reopen the associated project using the <strong>Undo / Reopen Project</strong> option. After reopening the project, you can edit the Challan.
          </p>
        </div>
        <div className="px-5 py-3.5 bg-[#fbf9f5] border-t border-[#e8decb] flex justify-end gap-2">
          <Link
            href={`/challans/${challan.id}`}
            className="px-4 py-1.5 bg-white border border-[#d6c7b2] rounded-md font-semibold text-stone-700"
          >
            Cancel
          </Link>
          <Link
            href={`/projects/${challan.project.id}`}
            className="px-4 py-1.5 bg-[#24160c] hover:bg-[#382315] text-[#c79e7c] rounded-md font-bold"
          >
            View Project
          </Link>
        </div>
      </div>
    );
  }

  return <ChallanForm editingChallan={challan} />;
}

