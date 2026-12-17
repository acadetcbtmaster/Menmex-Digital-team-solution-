import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  AFFIDAVIT_STATUSES,
  type AffidavitApplicationRecord,
  type AffidavitDocumentRecord,
  type AffidavitFieldConfig,
  type AffidavitServiceRecord,
  type AffidavitStatus,
  type CommonCustomerFieldKey
} from '../types/affidavit.ts';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  X
} from 'lucide-react';

const ALL_CUSTOMER_FIELD_KEYS: { key: CommonCustomerFieldKey; label: string }[] = [
  { key: 'firstName', label: 'First Name' },
  { key: 'middleName', label: 'Middle Name' },
  { key: 'surname', label: 'Surname' },
  { key: 'dateOfBirth', label: 'Date of Birth' },
  { key: 'gender', label: 'Gender' },
  { key: 'maritalStatus', label: 'Marital Status' },
  { key: 'occupation', label: 'Occupation' },
  { key: 'phoneNumber', label: 'Phone Number' },
  { key: 'email', label: 'Email' },
  { key: 'residentialAddress', label: 'Residential Address' },
  { key: 'nationality', label: 'Nationality' },
  { key: 'stateOfOrigin', label: 'State of Origin' },
  { key: 'lga', label: 'LGA' },
  { key: 'townOfOrigin', label: 'Town of Origin' },
  { key: 'idType', label: 'ID Type' },
  { key: 'idNumber', label: 'ID Number' },
  { key: 'passportPhoto', label: 'Passport Photo' },
  { key: 'signature', label: 'Signature Specimen' }
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

export const AdminAffidavitPanel: React.FC<{ initialTab?: 'applications' | 'catalogue' }> = ({
  initialTab = 'applications'
}) => {
  const { authFetch } = useApp();
  const [subTab, setSubTab] = useState<'applications' | 'catalogue'>(initialTab);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Applications state
  const [applications, setApplications] = useState<AffidavitApplicationRecord[]>([]);
  const [services, setServices] = useState<AffidavitServiceRecord[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Selected application detail & editing state
  const [selectedApp, setSelectedApp] = useState<AffidavitApplicationRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<AffidavitStatus>('Pending Review');
  const [adminNotes, setAdminNotes] = useState('');
  const [correctionNote, setCorrectionNote] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [savingApp, setSavingApp] = useState(false);
  const [uploadingFinal, setUploadingFinal] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<{ url: string; mime: string; name: string } | null>(null);
  const finalFileInputRef = useRef<HTMLInputElement>(null);

  // Catalogue & field editor state
  const [catalogueSearch, setCatalogueSearch] = useState('');
  const [editingService, setEditingService] = useState<AffidavitServiceRecord | null>(null);
  const [isCreatingService, setIsCreatingService] = useState(false);
  const [editingFields, setEditingFields] = useState<AffidavitFieldConfig[]>([]);
  const [savingService, setSavingService] = useState(false);
  const [deleteServiceTarget, setDeleteServiceTarget] = useState<AffidavitServiceRecord | null>(null);
  const [deletingService, setDeletingService] = useState(false);
  const [bulkFeeNgn, setBulkFeeNgn] = useState<number>(5000);
  const [bulkPaymentRequired, setBulkPaymentRequired] = useState<boolean>(true);
  const [savingBulkPricing, setSavingBulkPricing] = useState(false);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  const loadServices = async () => {
    try {
      const res = await authFetch('/api/admin/affidavits/services', {}, 'admin');
      const json = await res.json();
      if (json.success && Array.isArray(json.services)) {
        setServices(json.services);
      }
    } catch {
      // ignore
    }
  };

  const loadApplications = async () => {
    setLoadingApps(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (serviceFilter) params.set('serviceId', serviceFilter);
      if (statusFilter && statusFilter !== 'All') params.set('status', statusFilter);

      const res = await authFetch(`/api/admin/affidavits/applications?${params.toString()}`, {}, 'admin');
      const json = await res.json();
      if (json.success && Array.isArray(json.applications)) {
        setApplications(json.applications);
        if (selectedApp) {
          const refreshed = json.applications.find((a: AffidavitApplicationRecord) => a.id === selectedApp.id);
          if (refreshed) openApplicationDetail(refreshed);
        }
      }
    } catch {
      setBanner({ type: 'error', message: 'Failed to load affidavit applications.' });
    } finally {
      setLoadingApps(false);
    }
  };

  useEffect(() => {
    loadServices();
    loadApplications();
  }, []);

  useEffect(() => {
    loadApplications();
  }, [serviceFilter, statusFilter]);

  const openApplicationDetail = (app: AffidavitApplicationRecord) => {
    setSelectedApp(app);
    setNextStatus(app.status);
    setAdminNotes(app.adminNotes || '');
    setCorrectionNote(app.correctionNote || '');
    setRejectionReason(app.rejectionReason || '');
  };

  const handleSaveApplicationReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    setBanner(null);
    setSavingApp(true);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/status`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: nextStatus,
            adminNotes,
            correctionNote: nextStatus === 'Correction Required' ? correctionNote : correctionNote || null,
            rejectionReason: nextStatus === 'Rejected' ? rejectionReason : rejectionReason || null
          })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to update application.' });
        return;
      }
      setBanner({ type: 'success', message: `Application ${selectedApp.referenceNumber} updated to "${nextStatus}".` });
      openApplicationDetail(json.application);
      loadApplications();
    } catch {
      setBanner({ type: 'error', message: 'Network error updating status.' });
    } finally {
      setSavingApp(false);
    }
  };

  const handleUploadFinalProcessed = async (file: File) => {
    if (!selectedApp) return;
    setBanner(null);
    if (file.size > 5 * 1024 * 1024) {
      setBanner({ type: 'error', message: 'Processed file exceeds 5MB limit.' });
      return;
    }
    setUploadingFinal(true);
    try {
      const fileBase64 = await readFileAsBase64(file);
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/final-document`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            fileBase64,
            markReadyStatus: nextStatus === 'Completed' ? 'Completed' : 'Ready for Collection'
          })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Upload failed.' });
        return;
      }
      setBanner({
        type: 'success',
        message: `Processed file "${file.name}" attached and unlocked for customer download.`
      });
      openApplicationDetail(json.application);
      loadApplications();
    } catch {
      setBanner({ type: 'error', message: 'Failed to attach final processed file.' });
    } finally {
      setUploadingFinal(false);
    }
  };

  const handleAdminDocAccess = async (doc: AffidavitDocumentRecord, preview = false) => {
    try {
      const res = await authFetch(
        `/api/affidavits/documents/${doc.id}/download${preview ? '?inline=1' : ''}`,
        {},
        'admin'
      );
      if (!res.ok) {
        setBanner({ type: 'error', message: 'Failed to retrieve document.' });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (preview) {
        setPreviewUrl({ url, mime: doc.mimeType, name: doc.originalFileName });
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = doc.originalFileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
    } catch {
      setBanner({ type: 'error', message: 'Network error retrieving document.' });
    }
  };

  const handleExportPacket = async (app: AffidavitApplicationRecord, format: 'txt' | 'json') => {
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${app.id}/export?format=${format}`,
        {},
        'admin'
      );
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${app.referenceNumber}_summary.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      // ignore
    }
  };

  const openServiceEditor = (svc: AffidavitServiceRecord) => {
    setIsCreatingService(false);
    setEditingService({ ...svc });
    setEditingFields((svc.fields || []).map((f) => ({ ...f })));
  };

  const openCreateServiceEditor = () => {
    const nextOrder = services.reduce((max, s) => Math.max(max, Number(s.numberOrder || 0)), 0) + 1;
    setIsCreatingService(true);
    setEditingService({
      id: 'new',
      numberOrder: nextOrder,
      slug: 'new-affidavit-type',
      title: '',
      description: '',
      instructions:
        'Complete your reusable customer profile, provide the required affidavit particulars below, and upload any supporting document.',
      categoryGroup: 'General & Facts',
      requiredCustomerFields: [
        'firstName',
        'surname',
        'phoneNumber',
        'email',
        'residentialAddress',
        'idType',
        'idNumber'
      ],
      requiredDocumentTypes: [
        {
          categoryKey: 'valid_id',
          label: 'Valid Identification Card (NIN / Voter Card / International Passport)',
          required: false
        }
      ],
      requiresPassportPhoto: false,
      requiresSignature: true,
      feeNgn: bulkFeeNgn || 5000,
      paymentRequired: true,
      isActive: true,
      updatedAt: new Date().toISOString()
    });
    setEditingFields([]);
  };

  const handleSaveServiceAndFields = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService) return;
    if (!editingService.title.trim()) {
      setBanner({ type: 'error', message: 'Please enter an Affidavit Title.' });
      return;
    }
    setSavingService(true);
    setBanner(null);
    try {
      if (isCreatingService) {
        const resCreate = await authFetch(
          '/api/admin/affidavits/services',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...editingService,
              fields: editingFields
            })
          },
          'admin'
        );
        const jsonCreate = await resCreate.json();
        if (!resCreate.ok || !jsonCreate.success) {
          setBanner({ type: 'error', message: jsonCreate.message || 'Failed to add new affidavit type.' });
          return;
        }
        setBanner({
          type: 'success',
          message: `Added "${jsonCreate.service?.title || editingService.title}" (${editingFields.length} custom field(s)) to the catalogue.`
        });
        await loadServices();
        setEditingService(null);
        setIsCreatingService(false);
        return;
      }

      const resMeta = await authFetch(
        `/api/admin/affidavits/services/${editingService.id}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(editingService)
        },
        'admin'
      );
      const jsonMeta = await resMeta.json();
      if (!resMeta.ok || !jsonMeta.success) {
        setBanner({ type: 'error', message: jsonMeta.message || 'Failed to update affidavit metadata.' });
        return;
      }

      const resFields = await authFetch(
        `/api/admin/affidavits/services/${editingService.id}/fields`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields: editingFields })
        },
        'admin'
      );
      const jsonFields = await resFields.json();
      if (!resFields.ok || !jsonFields.success) {
        setBanner({ type: 'error', message: jsonFields.message || 'Failed to update dynamic fields.' });
        return;
      }

      setBanner({
        type: 'success',
        message: `Saved "${editingService.title}" and its ${editingFields.length} dynamic field(s).`
      });
      await loadServices();
      setEditingService(null);
    } catch {
      setBanner({ type: 'error', message: 'Network error saving affidavit configuration.' });
    } finally {
      setSavingService(false);
    }
  };

  const handleConfirmDeleteService = async () => {
    if (!deleteServiceTarget) return;
    setDeletingService(true);
    setBanner(null);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/services/${deleteServiceTarget.id}`,
        { method: 'DELETE' },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to delete affidavit type.' });
        setDeleteServiceTarget(null);
        return;
      }
      setBanner({ type: 'success', message: json.message || `"${deleteServiceTarget.title}" deleted.` });
      if (editingService?.id === deleteServiceTarget.id) {
        setEditingService(null);
        setIsCreatingService(false);
      }
      setDeleteServiceTarget(null);
      await loadServices();
    } catch {
      setBanner({ type: 'error', message: 'Network error deleting affidavit type.' });
    } finally {
      setDeletingService(false);
    }
  };

  const handleBulkPricingUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBulkPricing(true);
    setBanner(null);
    try {
      const res = await authFetch(
        '/api/admin/affidavits/services/bulk-pricing',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            feeNgn: Math.max(0, Number(bulkFeeNgn || 0)),
            paymentRequired: bulkPaymentRequired
          })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to update bulk pricing.' });
        return;
      }
      if (Array.isArray(json.services)) {
        setServices(json.services);
      } else {
        await loadServices();
      }
      setBanner({
        type: 'success',
        message: `Updated all ${services.length || 37} affidavits to ₦${Number(bulkFeeNgn || 0).toLocaleString()} (${bulkPaymentRequired ? 'Payment Required' : 'Free Access'}).`
      });
    } catch {
      setBanner({ type: 'error', message: 'Network error applying bulk pricing.' });
    } finally {
      setSavingBulkPricing(false);
    }
  };

  const filteredCatalogue = services.filter((s) => {
    const q = catalogueSearch.trim().toLowerCase();
    return (
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.categoryGroup.toLowerCase().includes(q) ||
      String(s.numberOrder) === q
    );
  });

  return (
    <div className="space-y-5">
      {/* Top Switcher & Feedback */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('applications')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === 'applications'
                ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
            }`}
          >
            Affidavit Applications ({applications.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('catalogue')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === 'catalogue'
                ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
            }`}
          >
            37 Affidavit Catalogue & Dynamic Fields
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            loadServices();
            loadApplications();
          }}
          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#E5E7EB] hover:bg-[#EFF6FF] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingApps ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs sm:text-sm flex items-center justify-between gap-2 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================= TAB 1: AFFIDAVIT APPLICATIONS ================= */}
      {subTab === 'applications' && (
        <div className="space-y-5">
          {/* Search & Filters */}
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadApplications()}
                placeholder="Search customer name or reference (AFF-...)..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={serviceFilter}
                onChange={(e) => setServiceFilter(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden"
              >
                <option value="">All 37 Affidavit Types</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.numberOrder} {s.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden"
              >
                <option value="All">All Statuses</option>
                {AFFIDAVIT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1">
              <button
                type="button"
                onClick={loadApplications}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
              >
                Go
              </button>
            </div>
          </div>

          {selectedApp ? (
            /* INDIVIDUAL APPLICATION INSPECTION & MANAGEMENT */
            <div className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setSelectedApp(null)}
                  className="text-xs font-bold text-[#2563EB] hover:underline cursor-pointer"
                >
                  ← Back to Affidavit Applications
                </button>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportPacket(selectedApp, 'txt')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EFF6FF] border border-sky-200 text-xs font-bold text-[#2563EB] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Summary (.txt)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPacket(selectedApp, 'json')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>JSON</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-[#EFF6FF]/60 border border-[#E5E7EB]">
                  <span className="text-slate-500 block">Reference Number</span>
                  <span className="font-mono-nums font-extrabold text-sm text-[#2563EB]">
                    {selectedApp.referenceNumber}
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-[#EFF6FF]/60 border border-[#E5E7EB]">
                  <span className="text-slate-500 block">Affidavit Type</span>
                  <span className="font-extrabold text-sm text-[#111827]">
                    {selectedApp.affidavitTitleSnapshot}
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-[#EFF6FF]/60 border border-[#E5E7EB]">
                  <span className="text-slate-500 block">Paystack Reference</span>
                  <span className="font-mono-nums font-bold text-[#111827]">
                    {selectedApp.paymentReference || 'None / Waived'}
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-[#EFF6FF]/60 border border-[#E5E7EB]">
                  <span className="text-slate-500 block">Submitted Date</span>
                  <span className="font-mono-nums font-bold text-[#111827]">
                    {new Date(selectedApp.submittedAt || selectedApp.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Customer Info */}
              <div className="rounded-2xl border border-[#E5E7EB] p-4 sm:p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                  Customer Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  {Object.entries(selectedApp.customerInfoSnapshot || {})
                    .filter(([k, v]) => v && k !== 'userId' && k !== 'updatedAt')
                    .map(([k, v]) => (
                      <div key={k}>
                        <span className="text-slate-500 capitalize block">{k.replace(/([A-Z])/g, ' $1')}</span>
                        <span className="font-semibold text-[#111827]">{String(v)}</span>
                      </div>
                    ))}
                </div>
              </div>

              {/* Dynamic Affidavit Answers */}
              <div className="rounded-2xl border border-[#E5E7EB] p-4 sm:p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                  Affidavit-Specific Responses
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {(selectedApp.answers || []).map((ans) => (
                    <div key={ans.id} className="p-3 rounded-xl bg-slate-50 border border-[#E5E7EB]">
                      <span className="text-slate-500 block">{ans.fieldLabel}</span>
                      <span className="font-semibold text-[#111827] whitespace-pre-wrap">
                        {ans.fieldValue || '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Uploaded Supporting & Final Documents */}
              <div className="rounded-2xl border border-[#E5E7EB] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                    Uploaded & Processed Documents ({(selectedApp.documents || []).length})
                  </h3>

                  <div>
                    <input
                      ref={finalFileInputRef}
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadFinalProcessed(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingFinal}
                      onClick={() => finalFileInputRef.current?.click()}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {uploadingFinal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                      <span>Attach Final Legally Processed File</span>
                    </button>
                  </div>
                </div>

                {(selectedApp.documents || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No documents attached to this application.</p>
                ) : (
                  <div className="space-y-2">
                    {(selectedApp.documents || []).map((doc) => (
                      <div
                        key={doc.id}
                        className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                          doc.isFinalProcessed
                            ? 'bg-emerald-50 border-emerald-200'
                            : 'bg-[#EFF6FF]/40 border-[#E5E7EB]'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-[#111827] block truncate">
                            {doc.isFinalProcessed && '[FINAL PROCESSED] '}
                            {doc.originalFileName}
                          </span>
                          <span className="text-slate-500">
                            Category: {doc.documentCategory} · {Math.max(1, Math.round(doc.fileSize / 1024))} KB
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleAdminDocAccess(doc, true)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdminDocAccess(doc, false)}
                            className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Status & Notes Update Form */}
              <form
                onSubmit={handleSaveApplicationReview}
                className="rounded-2xl bg-[#EFF6FF]/50 border border-[#E5E7EB] p-4 sm:p-5 space-y-4 text-xs"
              >
                <h3 className="font-bold uppercase tracking-wider text-[#2563EB]">
                  Review Decision, Status & Admin Notes
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-[#111827] mb-1">Application Status</label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as AffidavitStatus)}
                      className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                    >
                      {AFFIDAVIT_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#111827] mb-1">
                      Internal Admin Notes (Private)
                    </label>
                    <input
                      type="text"
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      placeholder="Court filing batch, registry desk, verification notes..."
                      className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                    />
                  </div>
                </div>

                {nextStatus === 'Correction Required' && (
                  <div>
                    <label className="block font-semibold text-rose-700 mb-1">
                      Correction Instructions for Customer
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={correctionNote}
                      onChange={(e) => setCorrectionNote(e.target.value)}
                      placeholder="Explain clearly what customer must fix or re-upload..."
                      className="w-full p-3 bg-white border border-rose-200 rounded-xl focus:border-rose-400 focus:outline-hidden"
                    />
                  </div>
                )}

                {nextStatus === 'Rejected' && (
                  <div>
                    <label className="block font-semibold text-rose-700 mb-1">Rejection Reason</label>
                    <textarea
                      rows={2}
                      required
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Provide clear rejection reason..."
                      className="w-full p-3 bg-white border border-rose-200 rounded-xl focus:border-rose-400 focus:outline-hidden"
                    />
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingApp}
                    className="min-h-[44px] px-6 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {savingApp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>Save Status Update</span>
                  </button>
                </div>
              </form>

              {/* Full Status History */}
              {selectedApp.statusHistory && selectedApp.statusHistory.length > 0 && (
                <div className="rounded-2xl border border-[#E5E7EB] p-4 space-y-2 text-xs">
                  <h3 className="font-bold text-slate-500 uppercase">Status History Log</h3>
                  <ul className="space-y-1.5">
                    {selectedApp.statusHistory.map((h) => (
                      <li key={h.id} className="flex flex-wrap justify-between gap-2 text-slate-600 border-b border-slate-100 last:border-0 pb-1">
                        <span>
                          <strong className="text-[#111827]">{h.status}</strong> by {h.changedByName}: {h.note}
                        </span>
                        <span className="font-mono-nums">{new Date(h.createdAt).toLocaleString()}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : loadingApps ? (
            <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
              <span>Loading affidavit applications...</span>
            </div>
          ) : applications.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#E5E7EB] p-8 text-center text-xs text-slate-500">
              No affidavit applications match your current filters.
            </div>
          ) : (
            <div className="space-y-3">
              {applications.map((app) => {
                const snap = app.customerInfoSnapshot || {};
                const fullName =
                  [snap.firstName, snap.middleName, snap.surname].filter(Boolean).join(' ') ||
                  app.userFullName ||
                  'Applicant';
                return (
                  <div
                    key={app.id}
                    className="bg-white rounded-2xl border border-[#E5E7EB] hover:border-[#38BDF8] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-nums text-xs font-extrabold text-[#2563EB] bg-[#EFF6FF] px-2.5 py-0.5 rounded-md">
                          {app.referenceNumber}
                        </span>
                        <h3 className="text-sm font-bold text-[#111827] truncate">
                          {app.affidavitTitleSnapshot}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-600">
                        Applicant: <strong className="text-[#111827]">{fullName}</strong> ·{' '}
                        {snap.phoneNumber || app.userPhone || 'No phone'} ·{' '}
                        <span className="font-mono-nums">{new Date(app.createdAt).toLocaleDateString()}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="px-3 py-1 rounded-full bg-[#EFF6FF] border border-sky-200 text-[#2563EB] text-xs font-semibold">
                        {app.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => openApplicationDetail(app)}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold cursor-pointer"
                      >
                        Manage
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: 37 AFFIDAVIT CATALOGUE & DYNAMIC FIELD EDITOR ================= */}
      {subTab === 'catalogue' && (
        <div className="space-y-5">
          {editingService ? (
            <form
              onSubmit={handleSaveServiceAndFields}
              className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-7 space-y-6 text-xs"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => {
                    setEditingService(null);
                    setIsCreatingService(false);
                  }}
                  className="font-bold text-[#2563EB] hover:underline cursor-pointer"
                >
                  ← Back to Affidavit Catalogue
                </button>
                <span className="font-mono-nums font-bold text-slate-500">
                  {isCreatingService
                    ? `New Type #${editingService.numberOrder}`
                    : `#${editingService.numberOrder} · ${editingService.slug}`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#111827] mb-1">Affidavit Title</label>
                  <input
                    type="text"
                    required
                    value={editingService.title}
                    onChange={(e) => setEditingService({ ...editingService, title: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm font-semibold focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#111827] mb-1">Category Group</label>
                  <input
                    type="text"
                    required
                    value={editingService.categoryGroup}
                    onChange={(e) => setEditingService({ ...editingService, categoryGroup: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block font-semibold text-[#111827] mb-1">Fee (NGN)</label>
                    <input
                      type="number"
                      min={0}
                      value={editingService.feeNgn}
                      onChange={(e) =>
                        setEditingService({ ...editingService, feeNgn: Number(e.target.value || 0) })
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl font-mono-nums focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                    />
                  </div>
                  <div className="pb-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-[#111827] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingService.paymentRequired}
                        onChange={(e) =>
                          setEditingService({ ...editingService, paymentRequired: e.target.checked })
                        }
                        className="accent-[#2563EB]"
                      />
                      <span>Require Payment First</span>
                    </label>
                  </div>
                  <div className="pb-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-[#111827] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingService.isActive}
                        onChange={(e) => setEditingService({ ...editingService, isActive: e.target.checked })}
                        className="accent-[#2563EB]"
                      />
                      <span>Active Service</span>
                    </label>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#111827] mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={editingService.description}
                    onChange={(e) => setEditingService({ ...editingService, description: e.target.value })}
                    className="w-full p-3 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#111827] mb-1">Customer Application Instructions</label>
                  <textarea
                    rows={2}
                    value={editingService.instructions}
                    onChange={(e) => setEditingService({ ...editingService, instructions: e.target.value })}
                    className="w-full p-3 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Applicable Customer Profile Fields Toggle */}
              <div className="p-4 rounded-2xl bg-[#EFF6FF]/40 border border-[#E5E7EB] space-y-2.5">
                <h4 className="font-bold text-[#111827] uppercase tracking-wider">
                  Applicable Reusable Customer Fields (Only selected fields show to applicant)
                </h4>
                <div className="flex flex-wrap gap-2">
                  {ALL_CUSTOMER_FIELD_KEYS.map((item) => {
                    const checked = editingService.requiredCustomerFields.includes(item.key);
                    return (
                      <label
                        key={item.key}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                          checked
                            ? 'bg-white border-[#2563EB] text-[#2563EB]'
                            : 'bg-slate-50 border-[#E5E7EB] text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...editingService.requiredCustomerFields, item.key]
                              : editingService.requiredCustomerFields.filter((k) => k !== item.key);
                            setEditingService({ ...editingService, requiredCustomerFields: next });
                          }}
                          className="accent-[#2563EB]"
                        />
                        <span>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Specific Fields Editor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-[#111827] uppercase tracking-wider">
                    Dynamic Affidavit-Specific Questions ({editingFields.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingFields((prev) => [
                        ...prev,
                        {
                          id: `${editingService.id}-fld-${Date.now()}`,
                          affidavitServiceId: editingService.id,
                          fieldKey: `custom_field_${prev.length + 1}`,
                          label: 'New Custom Question',
                          fieldType: 'text',
                          placeholder: '',
                          helpText: '',
                          options: [],
                          isRequired: true,
                          sortOrder: prev.length + 1
                        }
                      ])
                    }
                    className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] border border-sky-200 text-[#2563EB] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Question</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {editingFields.map((fld, idx) => (
                    <div key={fld.id} className="p-3.5 rounded-2xl border border-[#E5E7EB] bg-slate-50/70 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                        <div className="sm:col-span-5">
                          <label className="text-[11px] text-slate-500 block">Label</label>
                          <input
                            type="text"
                            value={fld.label}
                            onChange={(e) => {
                              const copy = [...editingFields];
                              copy[idx] = { ...fld, label: e.target.value };
                              setEditingFields(copy);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="text-[11px] text-slate-500 block">Field Key</label>
                          <input
                            type="text"
                            value={fld.fieldKey}
                            onChange={(e) => {
                              const copy = [...editingFields];
                              copy[idx] = { ...fld, fieldKey: e.target.value };
                              setEditingFields(copy);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg font-mono"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[11px] text-slate-500 block">Input Type</label>
                          <select
                            value={fld.fieldType}
                            onChange={(e) => {
                              const copy = [...editingFields];
                              copy[idx] = { ...fld, fieldType: e.target.value as AffidavitFieldConfig['fieldType'] };
                              setEditingFields(copy);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg"
                          >
                            <option value="text">Text</option>
                            <option value="textarea">Textarea</option>
                            <option value="date">Date</option>
                            <option value="select">Select</option>
                            <option value="tel">Phone</option>
                            <option value="number">Number</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2 flex items-center justify-between pt-4">
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={fld.isRequired}
                              onChange={(e) => {
                                const copy = [...editingFields];
                                copy[idx] = { ...fld, isRequired: e.target.checked };
                                setEditingFields(copy);
                              }}
                            />
                            <span>Req</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => setEditingFields(editingFields.filter((_, i) => i !== idx))}
                            className="text-rose-600 hover:text-rose-700 cursor-pointer"
                            aria-label="Remove question"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {fld.fieldType === 'select' && (
                        <div>
                          <label className="text-[11px] text-slate-500 block">
                            Dropdown Options (comma separated)
                          </label>
                          <input
                            type="text"
                            value={(fld.options || []).join(', ')}
                            onChange={(e) => {
                              const copy = [...editingFields];
                              copy[idx] = {
                                ...fld,
                                options: e.target.value
                                  .split(',')
                                  .map((o) => o.trim())
                                  .filter(Boolean)
                              };
                              setEditingFields(copy);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => {
                    setEditingService(null);
                    setIsCreatingService(false);
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingService}
                  className="min-h-[42px] px-6 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {savingService ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{isCreatingService ? 'Create Affidavit Type' : 'Save Affidavit Configuration'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Bulk Fee Update Bar */}
              <form
                onSubmit={handleBulkPricingUpdate}
                className="bg-[#EFF6FF]/70 rounded-2xl border border-sky-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <strong className="text-[#111827] block">Bulk Affidavit Fee &amp; Payment Gate</strong>
                  <span className="text-slate-600">
                    Update all {services.length || 37} affidavit types in one click, or edit individual fees below.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-[#111827]">₦</span>
                    <input
                      type="number"
                      min={0}
                      value={bulkFeeNgn}
                      onChange={(e) => setBulkFeeNgn(Number(e.target.value || 0))}
                      className="w-28 min-h-[38px] px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-xl font-mono-nums font-bold focus:border-[#2563EB] focus:outline-hidden"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-[#111827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkPaymentRequired}
                      onChange={(e) => setBulkPaymentRequired(e.target.checked)}
                      className="accent-[#2563EB]"
                    />
                    <span>Require Payment</span>
                  </label>
                  <button
                    type="submit"
                    disabled={savingBulkPricing}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {savingBulkPricing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Apply to All {services.length || 37}</span>
                  </button>
                </div>
              </form>

              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={catalogueSearch}
                    onChange={(e) => setCatalogueSearch(e.target.value)}
                    placeholder={`Filter ${services.length} affidavit types by title, number (#15, #21), or category...`}
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
                  <span className="text-xs font-mono-nums font-semibold text-slate-500">
                    Showing {filteredCatalogue.length} of {services.length} Affidavit Types
                  </span>
                  <button
                    type="button"
                    onClick={openCreateServiceEditor}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Affidavit Type</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredCatalogue.map((svc) => (
                  <div
                    key={svc.id}
                    className="bg-white rounded-2xl border border-[#E5E7EB] p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-nums text-xs font-bold text-[#2563EB]">
                          #{svc.numberOrder}
                        </span>
                        <h3 className="text-xs sm:text-sm font-bold text-[#111827] truncate">{svc.title}</h3>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {svc.categoryGroup} · {(svc.fields || []).length} fields ·{' '}
                        <span className="font-mono-nums font-semibold text-[#2563EB]">
                          {svc.paymentRequired && svc.feeNgn > 0
                            ? `₦${Number(svc.feeNgn).toLocaleString()} (Paid Gate)`
                            : 'Free'}
                        </span>{' '}
                        · {svc.isActive ? 'Active' : 'Hidden'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openServiceEditor(svc)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteServiceTarget(svc)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        title={`Delete ${svc.title}`}
                        aria-label={`Delete ${svc.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECURE DOCUMENT PREVIEW MODAL */}
      {previewUrl && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E5E7EB] max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
              <span className="text-sm font-bold text-[#111827] truncate">{previewUrl.name}</span>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl.url);
                  setPreviewUrl(null);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-50 flex items-center justify-center">
              {previewUrl.mime === 'application/pdf' ? (
                <iframe
                  src={previewUrl.url}
                  title={previewUrl.name}
                  className="w-full h-[65vh] rounded-xl border border-[#E5E7EB]"
                />
              ) : (
                <img
                  src={previewUrl.url}
                  alt={previewUrl.name}
                  className="max-w-full max-h-[65vh] object-contain rounded-xl"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* DELETE AFFIDAVIT TYPE CONFIRMATION MODAL */}
      {deleteServiceTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E5E7EB] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-base font-extrabold text-[#111827] flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-600" />
                <span>Delete Affidavit Type?</span>
              </h3>
              <button
                type="button"
                onClick={() => setDeleteServiceTarget(null)}
                disabled={deletingService}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Are you sure you want to permanently remove{' '}
              <strong className="text-[#111827]">
                #{deleteServiceTarget.numberOrder} {deleteServiceTarget.title}
              </strong>{' '}
              from the Affidavit Services catalogue? Affidavit types with linked payments or submitted applications cannot be deleted.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteServiceTarget(null)}
                disabled={deletingService}
                className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteService}
                disabled={deletingService}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deletingService && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Affidavit Type</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
