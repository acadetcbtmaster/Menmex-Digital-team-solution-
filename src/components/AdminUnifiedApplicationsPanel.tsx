import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  getAttributionSummary,
  getRequestStatusStyle,
  type AdminAttributionFields
} from '../utils/statusStyles.ts';

export interface UnifiedAdminApplicationItem extends AdminAttributionFields {
  id: string;
  kind: 'attestation' | 'affidavit' | 'enquiry' | 'contact';
  sourceLabel: string;
  referenceNumber: string;
  serviceTitle: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  paymentStatus: string;
  paymentReference: string;
  amountNgn: number;
  status: string;
  createdAt: string;
  openTab: 'attestation' | 'affidavits' | 'enquiries' | 'contacts';
}

interface AdminUnifiedApplicationsPanelProps {
  onOpenTab: (tab: 'attestation' | 'affidavits' | 'enquiries' | 'contacts') => void;
  onAfterDelete?: () => void;
}

export const AdminUnifiedApplicationsPanel: React.FC<AdminUnifiedApplicationsPanelProps> = ({
  onOpenTab,
  onAfterDelete
}) => {
  const { authFetch } = useApp();
  const [items, setItems] = useState<UnifiedAdminApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'attestation' | 'affidavit' | 'enquiry' | 'contact'>('all');
  const [deleteTarget, setDeleteTarget] = useState<UnifiedAdminApplicationItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/unified-applications', {}, 'admin');
      const json = await res.json();
      if (res.ok && json.success && Array.isArray(json.items)) {
        setItems(json.items);
      } else {
        showToast('error', json.message || 'Failed to load unified applications inbox.');
      }
    } catch {
      showToast('error', 'Network error loading unified applications.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== 'all' && item.kind !== typeFilter) return false;
      if (!q) return true;
      return (
        item.applicantName.toLowerCase().includes(q) ||
        item.applicantEmail.toLowerCase().includes(q) ||
        item.applicantPhone.toLowerCase().includes(q) ||
        item.referenceNumber.toLowerCase().includes(q) ||
        item.serviceTitle.toLowerCase().includes(q) ||
        item.sourceLabel.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q)
      );
    });
  }, [items, search, typeFilter]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const endpoint =
        deleteTarget.kind === 'attestation'
          ? `/api/admin/attestation/applications/${deleteTarget.id}`
          : deleteTarget.kind === 'affidavit'
            ? `/api/admin/affidavits/applications/${deleteTarget.id}`
            : deleteTarget.kind === 'enquiry'
              ? `/api/enquiries/${deleteTarget.id}`
              : `/api/contacts/${deleteTarget.id}`;

      const res = await authFetch(endpoint, { method: 'DELETE' }, 'admin');
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success !== false) {
        showToast('success', json.message || 'Item deleted permanently.');
        setDeleteTarget(null);
        await loadAll();
        onAfterDelete?.();
      } else {
        showToast('error', json.message || 'Could not delete this item.');
      }
    } catch {
      showToast('error', 'Network error deleting item.');
    } finally {
      setDeleting(false);
    }
  };

  const kindBadge = (kind: UnifiedAdminApplicationItem['kind']) => {
    if (kind === 'attestation') return 'bg-sky-50 text-[#2563EB] border-sky-200';
    if (kind === 'affidavit') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    if (kind === 'enquiry') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  const paymentBadge = (status: string) => {
    if (status === 'verified') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'pending') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (status === 'failed') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-slate-50 text-slate-500 border-slate-200';
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  };

  const counts = useMemo(
    () => ({
      all: items.length,
      attestation: items.filter((i) => i.kind === 'attestation').length,
      affidavit: items.filter((i) => i.kind === 'affidavit').length,
      enquiry: items.filter((i) => i.kind === 'enquiry').length,
      contact: items.filter((i) => i.kind === 'contact').length
    }),
    [items]
  );

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden shadow-xs">
        <div className="p-4 sm:p-5 border-b border-[#E5E7EB] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#111827]">
                All Applications &amp; Requests ({filtered.length})
              </h3>
              <p className="text-xs text-slate-500">
                Every incoming attestation, universal document/affidavit, support enquiry, and contact message in one single inbox.
              </p>
            </div>
            <button
              type="button"
              onClick={loadAll}
              className="px-3.5 py-2 bg-[#EFF6FF] hover:bg-blue-100/70 text-[#2563EB] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by applicant, phone, email, reference, or service..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-xl text-xs focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-xl text-xs font-semibold text-[#111827]"
            >
              <option value="all">All Types ({counts.all})</option>
              <option value="attestation">Attestation ({counts.attestation})</option>
              <option value="affidavit">Universal Services / Affidavits ({counts.affidavit})</option>
              <option value="enquiry">Support / Enquiries ({counts.enquiry})</option>
              <option value="contact">Contact Messages ({counts.contact})</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
            <span>Loading all applications...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No applications or requests match your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EFF6FF]/60 border-b border-[#E5E7EB] text-slate-600 uppercase text-[10px] tracking-wider font-bold">
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Service &amp; Ref</th>
                  <th className="py-3 px-4">Applicant</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Submitted</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filtered.map((item) => {
                  const statusStyle = getRequestStatusStyle(item.status);
                  const attribution = getAttributionSummary(item);
                  return (
                  <tr key={`${item.kind}-${item.id}`} className={`hover:bg-[#EFF6FF]/30 transition-colors ${statusStyle.rowAccentClass}`}>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${kindBadge(item.kind)}`}>
                        {item.sourceLabel}
                      </span>
                    </td>
                    <td className="py-3 px-4 max-w-[240px]">
                      <div className="font-bold text-[#111827] truncate">{item.serviceTitle}</div>
                      <div className="font-mono-nums text-[11px] text-[#2563EB]">{item.referenceNumber}</div>
                      {attribution.hasAny && (
                        <div className="text-[10px] font-semibold text-slate-600 mt-0.5 leading-snug">
                          {attribution.compactText}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#111827]">{item.applicantName}</div>
                      <div className="text-[11px] text-slate-500 font-mono-nums">
                        {item.applicantPhone || item.applicantEmail || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {item.paymentStatus === 'none' ? (
                        <span className="text-[11px] text-slate-400">N/A</span>
                      ) : item.paymentStatus === 'free' ? (
                        <span className="text-[11px] font-semibold text-slate-600">Free</span>
                      ) : (
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold capitalize ${paymentBadge(item.paymentStatus)}`}>
                          {item.paymentStatus === 'verified' ? 'Paid' : item.paymentStatus}
                          {item.amountNgn > 0 ? ` · ₦${item.amountNgn.toLocaleString()}` : ''}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${statusStyle.badgeClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dotClass}`} />
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 font-mono-nums whitespace-nowrap text-[11px]">
                      {formatDate(item.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenTab(item.openTab)}
                          className="px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Attend</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                          title="Delete record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E5E7EB] w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-base font-extrabold text-[#111827] flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-600" />
                <span>Delete Permanently?</span>
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Delete <strong className="text-[#111827]">{deleteTarget.serviceTitle}</strong> ({deleteTarget.referenceNumber}) from{' '}
              <strong>{deleteTarget.applicantName}</strong>? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
