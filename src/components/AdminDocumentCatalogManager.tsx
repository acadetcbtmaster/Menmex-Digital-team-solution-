import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  AttestationServiceConfig,
  DocumentAvailabilityStatus,
  DocumentCategoryRecord
} from '../types/attestation.ts';
import { DocumentServiceIcon } from './DocumentServiceIcon.tsx';
import {
  Plus,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  RefreshCw,
  FolderPlus,
  FilePlus2,
  Clock,
  Lock,
  Trash2
} from 'lucide-react';

const ICON_OPTIONS = [
  'FileText',
  'FileCheck2',
  'Award',
  'CalendarCheck',
  'BadgeCheck',
  'Users',
  'Files',
  'ShieldCheck',
  'FolderOpen',
  'ScrollText'
];

export const AdminDocumentCatalogManager: React.FC = () => {
  const { authFetch, refreshDocumentCatalog } = useApp();

  const [categories, setCategories] = useState<DocumentCategoryRecord[]>([]);
  const [services, setServices] = useState<AttestationServiceConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catTitle, setCatTitle] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catIcon, setCatIcon] = useState('FileCheck2');
  const [catSortOrder, setCatSortOrder] = useState('1');
  const [catActive, setCatActive] = useState(true);

  // Document service modal state
  const [svcModalOpen, setSvcModalOpen] = useState(false);
  const [editingSvcId, setEditingSvcId] = useState<string | null>(null);
  const [svcTitle, setSvcTitle] = useState('');
  const [svcCategoryId, setSvcCategoryId] = useState('cat-affidavits-attestations');
  const [svcDescription, setSvcDescription] = useState('');
  const [svcProcessingInfo, setSvcProcessingInfo] = useState('');
  const [svcFeeNgn, setSvcFeeNgn] = useState('0');
  const [svcEstMinutes, setSvcEstMinutes] = useState('10');
  const [svcAvailability, setSvcAvailability] = useState<DocumentAvailabilityStatus>('coming_soon');
  const [svcIcon, setSvcIcon] = useState('FileText');
  const [svcSortOrder, setSvcSortOrder] = useState('10');
  const [svcActive, setSvcActive] = useState(true);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'category'; id: string; title: string; childCount: number }
    | { kind: 'service'; id: string; title: string }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/document-services/catalog', {}, 'admin');
      const json = await res.json();
      if (json.success) {
        setCategories(json.categories || []);
        setServices(json.services || []);
      }
    } catch {
      showToast('error', 'Unable to load document categories and services.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const openNewCategoryModal = () => {
    setEditingCatId(null);
    setCatTitle('');
    setCatDescription('');
    setCatIcon('FileCheck2');
    setCatSortOrder(String(categories.length + 1));
    setCatActive(true);
    setCatModalOpen(true);
  };

  const openEditCategoryModal = (cat: DocumentCategoryRecord) => {
    setEditingCatId(cat.id);
    setCatTitle(cat.title);
    setCatDescription(cat.description);
    setCatIcon(cat.iconName || 'FileCheck2');
    setCatSortOrder(String(cat.sortOrder ?? 1));
    setCatActive(Boolean(cat.isActive));
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingCatId
        ? `/api/admin/document-categories/${editingCatId}`
        : '/api/admin/document-categories';
      const method = editingCatId ? 'PUT' : 'POST';
      const res = await authFetch(
        url,
        {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: catTitle.trim(),
            description: catDescription.trim(),
            iconName: catIcon,
            sortOrder: Number(catSortOrder) || 1,
            isActive: catActive
          })
        },
        'admin'
      );
      const json = await res.json();
      if (json.success) {
        setCatModalOpen(false);
        await Promise.all([loadCatalog(), refreshDocumentCatalog()]);
        showToast('success', editingCatId ? 'Category updated cleanly.' : 'New document category created.');
      } else {
        showToast('error', json.message || 'Failed to save category.');
      }
    } catch {
      showToast('error', 'Network error saving category.');
    } finally {
      setSaving(false);
    }
  };

  const openNewServiceModal = (defaultCatId?: string) => {
    setEditingSvcId(null);
    setSvcTitle('');
    setSvcCategoryId(defaultCatId || categories[0]?.id || 'cat-affidavits-attestations');
    setSvcDescription('');
    setSvcProcessingInfo('Configured by MenMex Administrator.');
    setSvcFeeNgn('0');
    setSvcEstMinutes('10');
    setSvcAvailability('coming_soon');
    setSvcIcon('FileText');
    setSvcSortOrder(String(services.length + 1));
    setSvcActive(true);
    setSvcModalOpen(true);
  };

  const openEditServiceModal = (svc: AttestationServiceConfig) => {
    setEditingSvcId(svc.id);
    setSvcTitle(svc.title);
    setSvcCategoryId(svc.categoryId || 'cat-affidavits-attestations');
    setSvcDescription(svc.description);
    setSvcProcessingInfo(svc.processingInfo || '');
    setSvcFeeNgn(String(svc.feeNgn ?? 0));
    setSvcEstMinutes(String(svc.estimatedMinutes ?? 5));
    setSvcAvailability(svc.availabilityStatus || 'available');
    setSvcIcon(svc.iconName || 'FileText');
    setSvcSortOrder(String(svc.sortOrder ?? 1));
    setSvcActive(Boolean(svc.isActive));
    setSvcModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingSvcId
        ? `/api/admin/document-services/${editingSvcId}`
        : '/api/admin/document-services';
      const method = editingSvcId ? 'PUT' : 'POST';
      const res = await authFetch(
        url,
        {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: svcTitle.trim(),
            categoryId: svcCategoryId,
            description: svcDescription.trim(),
            processingInfo: svcProcessingInfo.trim(),
            feeNgn: Math.max(0, Number(svcFeeNgn) || 0),
            estimatedMinutes: Math.max(1, Number(svcEstMinutes) || 5),
            availabilityStatus: svcAvailability,
            iconName: svcIcon,
            sortOrder: Math.max(1, Number(svcSortOrder) || 1),
            isActive: svcActive
          })
        },
        'admin'
      );
      const json = await res.json();
      if (json.success) {
        setSvcModalOpen(false);
        await Promise.all([loadCatalog(), refreshDocumentCatalog()]);
        showToast('success', editingSvcId ? 'Document service updated.' : 'Document service added.');
      } else {
        showToast('error', json.message || 'Failed to save document service.');
      }
    } catch {
      showToast('error', 'Network error saving document service.');
    } finally {
      setSaving(false);
    }
  };

  const quickToggleStatus = async (
    svc: AttestationServiceConfig,
    availabilityStatus: DocumentAvailabilityStatus
  ) => {
    try {
      const res = await authFetch(
        `/api/admin/document-services/${svc.id}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ availabilityStatus })
        },
        'admin'
      );
      const json = await res.json();
      if (json.success) {
        await Promise.all([loadCatalog(), refreshDocumentCatalog()]);
        showToast('success', `${svc.title} marked as ${availabilityStatus.replace('_', ' ')}.`);
      }
    } catch {
      showToast('error', 'Unable to update availability status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const endpoint =
        deleteTarget.kind === 'category'
          ? `/api/admin/document-categories/${deleteTarget.id}`
          : `/api/admin/document-services/${deleteTarget.id}`;

      const res = await authFetch(endpoint, { method: 'DELETE' }, 'admin');
      const json = await res.json();
      if (res.ok && json.success) {
        setDeleteTarget(null);
        await Promise.all([loadCatalog(), refreshDocumentCatalog()]);
        showToast('success', json.message || 'Deleted cleanly.');
      } else {
        showToast('error', json.message || 'Unable to delete selected item.');
      }
    } catch {
      showToast('error', 'Network error while deleting item.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center gap-2 ${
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

      {/* Top Action Header */}
      <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#111827]">
            Document Categories & Services Manager
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Create or edit document categories, add new document services, adjust fees, or toggle Available / Coming Soon status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadCatalog}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#EFF6FF] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openNewCategoryModal}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-sky-200 bg-[#EFF6FF] hover:bg-blue-100/70 text-[#2563EB] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Add Category</span>
          </button>
          <button
            type="button"
            onClick={() => openNewServiceModal()}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Add Document Service</span>
          </button>
        </div>
      </div>

      {/* Categories & Services Tree */}
      <div className="space-y-5">
        {categories.map((cat) => {
          const catServices = services.filter(
            (s) => (s.categoryId || 'cat-affidavits-attestations') === cat.id
          );

          return (
            <div
              key={cat.id}
              className="bg-white rounded-3xl border border-[#E5E7EB] overflow-hidden"
            >
              {/* Category Header Row */}
              <div className="p-5 bg-[#EFF6FF]/60 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-white border border-sky-200 text-[#2563EB] flex items-center justify-center shrink-0">
                    <DocumentServiceIcon name={cat.iconName} className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-[#111827]">{cat.title}</h3>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          cat.isActive
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-[#E5E7EB]'
                        }`}
                      >
                        {cat.isActive ? 'Published' : 'Hidden'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">{cat.description}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditCategoryModal(cat)}
                    className="px-3 py-1.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Edit Category</span>
                  </button>
                  {cat.id !== 'cat-affidavits-attestations' && cat.slug !== 'affidavits-attestations' && (
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          kind: 'category',
                          id: cat.id,
                          title: cat.title,
                          childCount: catServices.length
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Category</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openNewServiceModal(cat.id)}
                    className="px-3 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Document</span>
                  </button>
                </div>
              </div>

              {/* Services List */}
              {catServices.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No document services inside this category yet.
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB]">
                  {catServices.map((svc) => {
                    const status = svc.availabilityStatus || 'available';
                    return (
                      <div
                        key={svc.id}
                        className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#EFF6FF]/20 transition-colors"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                            <DocumentServiceIcon name={svc.iconName} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#111827]">{svc.title}</span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                  status === 'available'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : status === 'coming_soon'
                                      ? 'bg-sky-50 text-[#2563EB] border-sky-200'
                                      : 'bg-slate-100 text-slate-600 border-[#E5E7EB]'
                                }`}
                              >
                                {status === 'available'
                                  ? 'Available'
                                  : status === 'coming_soon'
                                    ? 'Coming Soon'
                                    : 'Unavailable'}
                              </span>
                              {!svc.isActive && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  Deactivated
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">{svc.description}</p>
                            <div className="text-[11px] text-slate-500 font-mono-nums">
                              Fee: ₦{Number(svc.feeNgn || 0).toLocaleString()} · Order #{svc.sortOrder ?? 1} · Est.{' '}
                              {svc.estimatedMinutes || 5} mins
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {status !== 'available' && (
                            <button
                              type="button"
                              onClick={() => quickToggleStatus(svc, 'available')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-semibold cursor-pointer"
                            >
                              Mark Available
                            </button>
                          )}
                          {status !== 'coming_soon' && (
                            <button
                              type="button"
                              onClick={() => quickToggleStatus(svc, 'coming_soon')}
                              className="px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-sky-100 text-[#2563EB] border border-sky-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Clock className="w-3 h-3" />
                              <span>Coming Soon</span>
                            </button>
                          )}
                          {status !== 'unavailable' && (
                            <button
                              type="button"
                              onClick={() => quickToggleStatus(svc, 'unavailable')}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-[#E5E7EB] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Lock className="w-3 h-3" />
                              <span>Unavailable</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditServiceModal(svc)}
                            className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#EFF6FF] border border-[#E5E7EB] hover:border-[#38BDF8] text-xs font-bold text-[#111827] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span>Edit</span>
                          </button>
                          {svc.slug !== 'parent-guardian-attestation' && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'service',
                                  id: svc.id,
                                  title: svc.title
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Category Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E5E7EB] shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-base font-bold text-[#111827]">
                {editingCatId ? 'Edit Document Category' : 'Add Document Category'}
              </h3>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-4 pt-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Category Title *
                </label>
                <input
                  type="text"
                  required
                  value={catTitle}
                  onChange={(e) => setCatTitle(e.target.value)}
                  placeholder="e.g. ACADEMIC & CLEARANCE DOCUMENTS"
                  className="w-full px-3.5 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm font-semibold focus:bg-white focus:outline-hidden focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Description *
                </label>
                <textarea
                  rows={3}
                  required
                  value={catDescription}
                  onChange={(e) => setCatDescription(e.target.value)}
                  placeholder="Describe the document services grouped under this category..."
                  className="w-full px-3.5 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Icon
                  </label>
                  <select
                    value={catIcon}
                    onChange={(e) => setCatIcon(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs font-semibold"
                  >
                    {ICON_OPTIONS.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={catSortOrder}
                    onChange={(e) => setCatSortOrder(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs font-mono-nums"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={(e) => setCatActive(e.target.checked)}
                  className="w-4 h-4 accent-[#2563EB]"
                />
                <span>Category is active & visible on Document Services page</span>
              </label>

              <div className="pt-3 border-t border-[#E5E7EB] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingCatId ? 'Save Category' : 'Create Category'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Document Service Modal */}
      {svcModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E5E7EB] shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <h3 className="text-base font-bold text-[#111827]">
                {editingSvcId ? 'Edit Document Service' : 'Add New Document Service'}
              </h3>
              <button
                type="button"
                onClick={() => setSvcModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-4 pt-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Document Name *
                </label>
                <input
                  type="text"
                  required
                  value={svcTitle}
                  onChange={(e) => setSvcTitle(e.target.value)}
                  placeholder="e.g. Declaration of Age Affidavit"
                  className="w-full px-3.5 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm font-semibold focus:bg-white focus:outline-hidden focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Category
                  </label>
                  <select
                    value={svcCategoryId}
                    onChange={(e) => setSvcCategoryId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs font-semibold"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Availability Status
                  </label>
                  <select
                    value={svcAvailability}
                    onChange={(e) => setSvcAvailability(e.target.value as DocumentAvailabilityStatus)}
                    className="w-full px-3 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs font-semibold"
                  >
                    <option value="available">Available</option>
                    <option value="coming_soon">Coming Soon</option>
                    <option value="unavailable">Unavailable</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Short Description *
                </label>
                <textarea
                  rows={2}
                  required
                  value={svcDescription}
                  onChange={(e) => setSvcDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Fee (NGN)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={svcFeeNgn}
                    onChange={(e) => setSvcFeeNgn(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs font-bold font-mono-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Est. Minutes
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={svcEstMinutes}
                    onChange={(e) => setSvcEstMinutes(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs font-mono-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Order
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={svcSortOrder}
                    onChange={(e) => setSvcSortOrder(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs font-mono-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Icon
                </label>
                <select
                  value={svcIcon}
                  onChange={(e) => setSvcIcon(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs font-semibold"
                >
                  {ICON_OPTIONS.map((ic) => (
                    <option key={ic} value={ic}>
                      {ic}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={svcActive}
                  onChange={(e) => setSvcActive(e.target.checked)}
                  className="w-4 h-4 accent-[#2563EB]"
                />
                <span>Service is active (visible inside category list)</span>
              </label>

              <div className="pt-3 border-t border-[#E5E7EB] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSvcModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingSvcId ? 'Save Changes' : 'Add Service'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E5E7EB] shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#111827]">
                    {deleteTarget.kind === 'category' ? 'Delete Category?' : 'Delete Document Service?'}
                  </h3>
                  <p className="text-xs text-slate-500">This action removes it from the Document Services catalog.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 text-xs text-rose-900 space-y-1">
              <div className="font-bold">{deleteTarget.title}</div>
              {deleteTarget.kind === 'category' && deleteTarget.childCount > 0 ? (
                <p>
                  This added category currently contains <strong>{deleteTarget.childCount}</strong> document service(s). Unused added services inside it will also be removed.
                </p>
              ) : (
                <p>
                  Are you sure you want to permanently delete this{' '}
                  {deleteTarget.kind === 'category' ? 'category' : 'added document/attestation service'}?
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
