import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  AFFIDAVIT_STATUSES,
  DYNAMIC_FIELD_TYPE_OPTIONS,
  FULFILMENT_METHOD_OPTIONS,
  type AffidavitApplicationRecord,
  type AffidavitDocumentRecord,
  type AffidavitFieldConfig,
  type AffidavitServiceRecord,
  type AffidavitStatus,
  type CommonCustomerFieldKey,
  type DocumentTemplateRecord,
  type FulfilmentMethod
} from '../types/affidavit.ts';
import type { DocumentCategoryRecord } from '../types/attestation.ts';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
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

  // Applications & Catalog state
  const [applications, setApplications] = useState<AffidavitApplicationRecord[]>([]);
  const [services, setServices] = useState<AffidavitServiceRecord[]>([]);
  const [categories, setCategories] = useState<DocumentCategoryRecord[]>([]);
  const [templates, setTemplates] = useState<DocumentTemplateRecord[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Selected application detail & fulfilment state
  const [selectedApp, setSelectedApp] = useState<AffidavitApplicationRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<AffidavitStatus>('Pending Review');
  const [adminNotes, setAdminNotes] = useState('');
  const [correctionNote, setCorrectionNote] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [savingApp, setSavingApp] = useState(false);
  const [uploadingFinal, setUploadingFinal] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfTemplateOverride, setPdfTemplateOverride] = useState('');

  // Digital product delivery form state
  const [digitalPin, setDigitalPin] = useState('');
  const [digitalSerial, setDigitalSerial] = useState('');
  const [digitalToken, setDigitalToken] = useState('');
  const [digitalAccessLink, setDigitalAccessLink] = useState('');
  const [digitalInstructions, setDigitalInstructions] = useState('');
  const [deliveringDigital, setDeliveringDigital] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<{ url: string; mime: string; name: string } | null>(null);
  const finalFileInputRef = useRef<HTMLInputElement>(null);

  // Catalogue & field editor state
  const [catalogueSearch, setCatalogueSearch] = useState('');
  const [catalogueCategoryFilter, setCatalogueCategoryFilter] = useState('');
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
      const [svcRes, catRes, tplRes] = await Promise.all([
        authFetch('/api/admin/affidavits/services', {}, 'admin'),
        authFetch('/api/admin/document-services/catalog', {}, 'admin'),
        authFetch('/api/admin/document-templates', {}, 'admin')
      ]);
      const [svcJson, catJson, tplJson] = await Promise.all([
        svcRes.json(),
        catRes.json(),
        tplRes.json()
      ]);
      if (svcJson.success && Array.isArray(svcJson.services)) {
        setServices(svcJson.services);
      }
      if (catJson.success && Array.isArray(catJson.categories)) {
        setCategories(catJson.categories);
      }
      if (tplJson.success && Array.isArray(tplJson.templates)) {
        setTemplates(tplJson.templates);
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
      if (categoryFilter) params.set('categoryId', categoryFilter);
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
      setBanner({ type: 'error', message: 'Failed to load service applications.' });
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
  }, [categoryFilter, serviceFilter, statusFilter]);

  const openApplicationDetail = (app: AffidavitApplicationRecord) => {
    setSelectedApp(app);
    setNextStatus(app.status);
    setAdminNotes(app.adminNotes || '');
    setCorrectionNote(app.correctionNote || '');
    setRejectionReason(app.rejectionReason || '');
    const matchedSvc = services.find((s) => s.id === app.affidavitServiceId);
    setPdfTemplateOverride(matchedSvc?.templateId || '');
    setDigitalPin(app.fulfilmentPayload?.pin || '');
    setDigitalSerial(app.fulfilmentPayload?.serialNumber || '');
    setDigitalToken(app.fulfilmentPayload?.token || '');
    setDigitalAccessLink(app.fulfilmentPayload?.accessLink || '');
    setDigitalInstructions(app.fulfilmentPayload?.instructions || '');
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
            notifyCustomer,
            correctionNote:
              nextStatus === 'Correction Required' || nextStatus === 'Awaiting Additional Information'
                ? correctionNote
                : correctionNote || null,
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

  const handleGeneratePdfFromTemplate = async () => {
    if (!selectedApp) return;
    setBanner(null);
    setGeneratingPdf(true);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/generate-pdf`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            templateId: pdfTemplateOverride || undefined,
            targetStatus: 'Completed'
          })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to generate official PDF.' });
        return;
      }
      setBanner({
        type: 'success',
        message: `Generated A4 PDF (${json.document?.originalFileName || 'document.pdf'}) using customer submission date and unlocked it for download.`
      });
      openApplicationDetail(json.application);
      loadApplications();
    } catch {
      setBanner({ type: 'error', message: 'Network error generating PDF document.' });
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDeliverDigitalProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    setBanner(null);
    setDeliveringDigital(true);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/deliver-digital`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pin: digitalPin,
            serialNumber: digitalSerial,
            token: digitalToken,
            accessLink: digitalAccessLink,
            instructions: digitalInstructions,
            targetStatus: 'Completed'
          })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to deliver digital credentials.' });
        return;
      }
      setBanner({
        type: 'success',
        message: `Digital fulfilment details delivered to customer dashboard for ${selectedApp.referenceNumber}.`
      });
      openApplicationDetail(json.application);
      loadApplications();
    } catch {
      setBanner({ type: 'error', message: 'Network error delivering digital credentials.' });
    } finally {
      setDeliveringDigital(false);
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
    setEditingService({
      ...svc,
      categoryId: svc.categoryId || categories[0]?.id || 'cat-affidavits-attestations',
      fulfilmentMethod: svc.fulfilmentMethod || 'admin_processing',
      templateId: svc.templateId || null,
      estimatedMinutes: svc.estimatedMinutes ?? 15,
      processingInfo: svc.processingInfo || '',
      externalUrl: svc.externalUrl || '',
      externalInstructions: svc.externalInstructions || '',
      requiredDocumentTypes: (svc.requiredDocumentTypes || []).map((d) => ({ ...d }))
    });
    setEditingFields(
      (svc.fields || []).map((f) => ({
        ...f,
        validationRules: f.validationRules ? { ...f.validationRules } : {}
      }))
    );
  };

  const openCreateServiceEditor = () => {
    const nextOrder = services.reduce((max, s) => Math.max(max, Number(s.numberOrder || 0)), 0) + 1;
    setIsCreatingService(true);
    setEditingService({
      id: 'new',
      numberOrder: nextOrder,
      slug: 'new-service',
      title: '',
      description: '',
      instructions:
        'Provide the requested profile details, answer the service questions below, and upload any required document.',
      categoryGroup: 'General & Personal',
      categoryId: categories[0]?.id || 'cat-affidavits-attestations',
      fulfilmentMethod: 'automatic_pdf',
      templateId: templates.find((t) => t.isActive)?.id || null,
      estimatedMinutes: 15,
      processingInfo: '',
      iconName: 'FileText',
      externalUrl: '',
      externalInstructions: '',
      requiredCustomerFields: ['firstName', 'surname', 'phoneNumber', 'email'],
      requiredDocumentTypes: [],
      requiresPassportPhoto: false,
      requiresSignature: false,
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
        message: `Updated all ${services.length} services to ₦${Number(bulkFeeNgn || 0).toLocaleString()} (${bulkPaymentRequired ? 'Payment Required' : 'Free Access'}).`
      });
    } catch {
      setBanner({ type: 'error', message: 'Network error applying bulk pricing.' });
    } finally {
      setSavingBulkPricing(false);
    }
  };

  const filteredCatalogue = services.filter((s) => {
    const q = catalogueSearch.trim().toLowerCase();
    const matchesCat =
      !catalogueCategoryFilter || (s.categoryId || 'cat-affidavits-attestations') === catalogueCategoryFilter;
    const matchesSearch =
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.categoryGroup.toLowerCase().includes(q) ||
      String(s.numberOrder) === q;
    return matchesCat && matchesSearch;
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
            Service Applications ({applications.length})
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
            Universal Service Builder ({services.length})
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

      {/* ================= TAB 1: UNIVERSAL SERVICE APPLICATIONS ================= */}
      {subTab === 'applications' && (
        <div className="space-y-5">
          {/* Search & Filters */}
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadApplications()}
                placeholder="Search customer, email, phone, or ref (DOC-...)..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden"
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={serviceFilter}
                onChange={(e) => setServiceFilter(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden"
              >
                <option value="">All Services</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.numberOrder} {s.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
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

              {/* Dynamic Service Answers */}
              <div className="rounded-2xl border border-[#E5E7EB] p-4 sm:p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                  Customer Submitted Question Responses
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {(selectedApp.answers || []).map((ans) => {
                    const matchedDoc = (selectedApp.documents || []).find((d) => d.id === ans.fieldValue);
                    return (
                      <div key={ans.id} className="p-3 rounded-xl bg-slate-50 border border-[#E5E7EB] space-y-1">
                        <span className="text-slate-500 block">{ans.fieldLabel}</span>
                        {matchedDoc ? (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#111827] truncate">{matchedDoc.originalFileName}</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAdminDocAccess(matchedDoc, true)}
                                className="px-2 py-1 rounded bg-white border border-[#E5E7EB] text-[11px] font-semibold text-[#2563EB] cursor-pointer"
                              >
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAdminDocAccess(matchedDoc, false)}
                                className="px-2 py-1 rounded bg-[#2563EB] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <span className="font-semibold text-[#111827] whitespace-pre-wrap">
                            {ans.fieldValue || '—'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* FULFILMENT ENGINE PANEL: Automatic PDF / Digital Product PIN / Manual Final Document */}
              <div className="rounded-2xl border border-sky-200 bg-[#EFF6FF]/40 p-4 sm:p-5 space-y-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      <span>Fulfilment &amp; Delivery Engine</span>
                    </h3>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Method: <strong className="text-[#111827]">{selectedApp.fulfilmentMethodSnapshot || 'admin_processing'}</strong>
                      {selectedApp.categoryNameSnapshot ? ` · Category: ${selectedApp.categoryNameSnapshot}` : ''}
                    </p>
                  </div>
                  {selectedApp.fulfilledAt && (
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                      Fulfilled {new Date(selectedApp.fulfilledAt).toLocaleDateString()}
                    </span>
                  )}
                </div>

                {/* 1. Automated Template PDF Generator */}
                {(selectedApp.fulfilmentMethodSnapshot === 'automatic_pdf' || templates.length > 0) && (
                  <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <strong className="text-[#111827] block">Automated A4 PDF Generation (Preserves Submission Date)</strong>
                        <span className="text-[11px] text-slate-500">
                          Generates a formatted PDF from the Document Template using the applicant&apos;s submitted answers and submission date (
                          {new Date(selectedApp.submittedAt || selectedApp.createdAt).toLocaleDateString()}).
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={pdfTemplateOverride}
                          onChange={(e) => setPdfTemplateOverride(e.target.value)}
                          className="min-h-[38px] px-2.5 py-1.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl font-semibold"
                        >
                          <option value="">Select Template...</option>
                          {templates.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={generatingPdf || !pdfTemplateOverride}
                          onClick={handleGeneratePdfFromTemplate}
                          className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {generatingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                          <span>Generate Official PDF</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Digital Product / PIN / Serial / Token Delivery */}
                {(selectedApp.fulfilmentMethodSnapshot === 'digital_product' ||
                  selectedApp.fulfilmentMethodSnapshot === 'external_service' ||
                  Boolean(selectedApp.fulfilmentPayload?.pin || selectedApp.fulfilmentPayload?.token)) && (
                  <form
                    onSubmit={handleDeliverDigitalProduct}
                    className="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[#2563EB]" />
                      <strong className="text-[#111827]">
                        Digital Credential Delivery (PIN / Serial Number / Token / Access Link)
                      </strong>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">PIN / Code</label>
                        <input
                          type="text"
                          value={digitalPin}
                          onChange={(e) => setDigitalPin(e.target.value)}
                          placeholder="e.g. 9284-1102-8834"
                          className="w-full px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Serial Number</label>
                        <input
                          type="text"
                          value={digitalSerial}
                          onChange={(e) => setDigitalSerial(e.target.value)}
                          placeholder="e.g. WEC-2026-88412"
                          className="w-full px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Token / License Key</label>
                        <input
                          type="text"
                          value={digitalToken}
                          onChange={(e) => setDigitalToken(e.target.value)}
                          placeholder="Optional voucher/license token"
                          className="w-full px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Portal / Download URL</label>
                        <input
                          type="url"
                          value={digitalAccessLink}
                          onChange={(e) => setDigitalAccessLink(e.target.value)}
                          placeholder="https://..."
                          className="w-full px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Customer Usage Instructions</label>
                        <textarea
                          rows={2}
                          value={digitalInstructions}
                          onChange={(e) => setDigitalInstructions(e.target.value)}
                          placeholder="Clear instructions for using this PIN or accessing the service..."
                          className="w-full p-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={deliveringDigital}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {deliveringDigital ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>Deliver Digital Credentials &amp; Complete</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Uploaded Supporting & Final Documents */}
              <div className="rounded-2xl border border-[#E5E7EB] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                    Uploaded &amp; Processed Documents ({(selectedApp.documents || []).length})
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
                      <span>Attach Final Processed File</span>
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
                            {doc.isFinalProcessed && '[FINAL OUTPUT] '}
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
                  Review Decision, Status &amp; Admin Notes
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
                      placeholder="Filing batch, verification notes..."
                      className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                    />
                  </div>
                </div>

                {(nextStatus === 'Correction Required' || nextStatus === 'Awaiting Additional Information') && (
                  <div>
                    <label className="block font-semibold text-rose-700 mb-1">
                      Instructions / Missing Information Request for Customer
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={correctionNote}
                      onChange={(e) => setCorrectionNote(e.target.value)}
                      placeholder="Explain clearly what the customer needs to update or re-upload..."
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

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 font-semibold text-[#111827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifyCustomer}
                      onChange={(e) => setNotifyCustomer(e.target.checked)}
                      className="accent-[#2563EB]"
                    />
                    <span>Send customer notification alert</span>
                  </label>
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

      {/* ================= TAB 2: UNIVERSAL DYNAMIC SERVICE & FORM BUILDER ================= */}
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
                  ← Back to Universal Service Builder
                </button>
                <span className="font-mono-nums font-bold text-slate-500">
                  {isCreatingService
                    ? `New Service #${editingService.numberOrder}`
                    : `#${editingService.numberOrder} · ${editingService.slug}`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#111827] mb-1">Service Title *</label>
                  <input
                    type="text"
                    required
                    value={editingService.title}
                    onChange={(e) => setEditingService({ ...editingService, title: e.target.value })}
                    placeholder="e.g. Statutory Declaration of Age, WAEC Result Checker PIN..."
                    className="w-full min-h-[42px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm font-semibold focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#111827] mb-1">Document Category *</label>
                  <select
                    value={editingService.categoryId || 'cat-affidavits-attestations'}
                    onChange={(e) => setEditingService({ ...editingService, categoryId: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl font-semibold focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  >
                    {categories.length === 0 ? (
                      <option value="cat-affidavits-attestations">Affidavits &amp; Attestations</option>
                    ) : (
                      categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.title}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#111827] mb-1">Sub-Group / Filter Tag</label>
                  <input
                    type="text"
                    required
                    value={editingService.categoryGroup}
                    onChange={(e) => setEditingService({ ...editingService, categoryGroup: e.target.value })}
                    placeholder="e.g. Identity & Vital Records, Exam PINs & Tokens"
                    className="w-full min-h-[42px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:col-span-2 items-end">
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
                  <div>
                    <label className="block font-semibold text-[#111827] mb-1">Est. Mins</label>
                    <input
                      type="number"
                      min={1}
                      value={editingService.estimatedMinutes ?? 15}
                      onChange={(e) =>
                        setEditingService({ ...editingService, estimatedMinutes: Number(e.target.value || 15) })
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

                {/* Fulfilment Method & Template Configuration */}
                <div className="sm:col-span-2 p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-bold text-[#111827] mb-1">Fulfilment / Processing Method *</label>
                      <select
                        value={editingService.fulfilmentMethod || 'admin_processing'}
                        onChange={(e) =>
                          setEditingService({
                            ...editingService,
                            fulfilmentMethod: e.target.value as FulfilmentMethod
                          })
                        }
                        className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl font-semibold focus:border-[#2563EB] focus:outline-hidden"
                      >
                        {FULFILMENT_METHOD_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-slate-600 mt-1">
                        {FULFILMENT_METHOD_OPTIONS.find((o) => o.value === (editingService.fulfilmentMethod || 'admin_processing'))?.shortDesc}
                      </p>
                    </div>

                    {(editingService.fulfilmentMethod || 'admin_processing') === 'automatic_pdf' && (
                      <div>
                        <label className="block font-bold text-[#111827] mb-1">
                          Assigned Document Template *
                        </label>
                        <select
                          value={editingService.templateId || ''}
                          onChange={(e) =>
                            setEditingService({ ...editingService, templateId: e.target.value || null })
                          }
                          className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl font-semibold focus:border-[#2563EB] focus:outline-hidden"
                        >
                          <option value="">-- Select a Document Template --</option>
                          {templates.map((tpl) => (
                            <option key={tpl.id} value={tpl.id}>
                              {tpl.name} {!tpl.isActive ? '(Inactive)' : ''}
                            </option>
                          ))}
                        </select>
                        {!editingService.templateId && (
                          <p className="text-[11px] text-amber-700 font-semibold mt-1">
                            Service remains hidden from customers until an active template is assigned. Create templates under Document Templates tab.
                          </p>
                        )}
                      </div>
                    )}

                    {editingService.fulfilmentMethod === 'external_service' && (
                      <div>
                        <label className="block font-bold text-[#111827] mb-1">External Portal URL (Optional)</label>
                        <input
                          type="url"
                          value={editingService.externalUrl || ''}
                          onChange={(e) => setEditingService({ ...editingService, externalUrl: e.target.value })}
                          placeholder="https://..."
                          className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl"
                        />
                      </div>
                    )}
                  </div>

                  {editingService.fulfilmentMethod === 'external_service' && (
                    <div>
                      <label className="block font-bold text-[#111827] mb-1">External Processing Instructions</label>
                      <textarea
                        rows={2}
                        value={editingService.externalInstructions || ''}
                        onChange={(e) =>
                          setEditingService({ ...editingService, externalInstructions: e.target.value })
                        }
                        placeholder="Provide clear external submission steps or collection guidance for customers..."
                        className="w-full p-2.5 bg-white border border-[#E5E7EB] rounded-xl"
                      />
                    </div>
                  )}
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
                  Reusable Customer Profile Fields (Only selected fields show to applicant &amp; auto-fill from profile)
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

              {/* Supporting Document Upload Slots Editor */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-[#E5E7EB] space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-[#111827] uppercase tracking-wider">
                    Supporting Document Upload Slots ({(editingService.requiredDocumentTypes || []).length})
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingService({
                        ...editingService,
                        requiredDocumentTypes: [
                          ...(editingService.requiredDocumentTypes || []),
                          {
                            categoryKey: `supporting_doc_${(editingService.requiredDocumentTypes || []).length + 1}`,
                            label: 'Supporting Evidence / ID Copy',
                            required: false
                          }
                        ]
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-white border border-[#E5E7EB] text-[#2563EB] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Upload Slot</span>
                  </button>
                </div>
                {(editingService.requiredDocumentTypes || []).map((docSlot, dIdx) => (
                  <div key={dIdx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border border-[#E5E7EB]">
                    <input
                      type="text"
                      value={docSlot.label}
                      onChange={(e) => {
                        const copy = [...(editingService.requiredDocumentTypes || [])];
                        copy[dIdx] = { ...docSlot, label: e.target.value };
                        setEditingService({ ...editingService, requiredDocumentTypes: copy });
                      }}
                      placeholder="Slot label (e.g. Birth Certificate Scan)"
                      className="sm:col-span-6 px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg"
                    />
                    <input
                      type="text"
                      value={docSlot.categoryKey}
                      onChange={(e) => {
                        const copy = [...(editingService.requiredDocumentTypes || [])];
                        copy[dIdx] = {
                          ...docSlot,
                          categoryKey: e.target.value.toLowerCase().replace(/[^a-z0-9_]+/g, '_')
                        };
                        setEditingService({ ...editingService, requiredDocumentTypes: copy });
                      }}
                      placeholder="slot_key"
                      className="sm:col-span-3 px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono"
                    />
                    <label className="sm:col-span-2 inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={Boolean(docSlot.required)}
                        onChange={(e) => {
                          const copy = [...(editingService.requiredDocumentTypes || [])];
                          copy[dIdx] = { ...docSlot, required: e.target.checked };
                          setEditingService({ ...editingService, requiredDocumentTypes: copy });
                        }}
                        className="accent-[#2563EB]"
                      />
                      <span>Required</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingService({
                          ...editingService,
                          requiredDocumentTypes: (editingService.requiredDocumentTypes || []).filter((_, i) => i !== dIdx)
                        })
                      }
                      className="sm:col-span-1 flex justify-end text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Dynamic Service-Specific Question Builder (13 Types, Ordering, Duplication, Validation Rules) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-[#111827] uppercase tracking-wider">
                    Dynamic Service Questions ({editingFields.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingFields((prev) => [
                        ...prev,
                        {
                          id: `${editingService.id}-fld-${Date.now()}`,
                          affidavitServiceId: editingService.id,
                          fieldKey: `question_${prev.length + 1}`,
                          label: 'New Custom Question',
                          fieldType: 'text',
                          placeholder: '',
                          helpText: '',
                          options: [],
                          validationRules: {},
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
                  {editingFields.map((fld, idx) => {
                    const needsOptions = ['select', 'radio', 'checkbox_group'].includes(fld.fieldType);
                    const isTextOrTel = ['text', 'textarea', 'tel'].includes(fld.fieldType);
                    const isNumber = fld.fieldType === 'number';
                    return (
                      <div key={fld.id} className="p-4 rounded-2xl border border-[#E5E7EB] bg-slate-50/70 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                          <div className="sm:col-span-4">
                            <label className="text-[11px] text-slate-500 block">Question Label *</label>
                            <input
                              type="text"
                              value={fld.label}
                              onChange={(e) => {
                                const copy = [...editingFields];
                                copy[idx] = { ...fld, label: e.target.value };
                                setEditingFields(copy);
                              }}
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg font-semibold"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="text-[11px] text-slate-500 block">Template Variable / Key</label>
                            <input
                              type="text"
                              value={fld.fieldKey}
                              onChange={(e) => {
                                const copy = [...editingFields];
                                copy[idx] = {
                                  ...fld,
                                  fieldKey: e.target.value.toLowerCase().replace(/[^a-z0-9_]+/g, '_')
                                };
                                setEditingFields(copy);
                              }}
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg font-mono"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="text-[11px] text-slate-500 block">Question Input Type</label>
                            <select
                              value={fld.fieldType}
                              onChange={(e) => {
                                const copy = [...editingFields];
                                copy[idx] = { ...fld, fieldType: e.target.value as AffidavitFieldConfig['fieldType'] };
                                setEditingFields(copy);
                              }}
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg font-semibold"
                            >
                              {DYNAMIC_FIELD_TYPE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2 flex items-center justify-between pt-4 gap-1">
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={fld.isRequired}
                                onChange={(e) => {
                                  const copy = [...editingFields];
                                  copy[idx] = { ...fld, isRequired: e.target.checked };
                                  setEditingFields(copy);
                                }}
                                className="accent-[#2563EB]"
                              />
                              <span>Req</span>
                            </label>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => {
                                const copy = [...editingFields];
                                [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                                setEditingFields(copy);
                              }}
                              className="p-1 rounded bg-white border border-[#E5E7EB] disabled:opacity-40 cursor-pointer"
                              title="Move Up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === editingFields.length - 1}
                              onClick={() => {
                                const copy = [...editingFields];
                                [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                                setEditingFields(copy);
                              }}
                              className="p-1 rounded bg-white border border-[#E5E7EB] disabled:opacity-40 cursor-pointer"
                              title="Move Down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const cloned: AffidavitFieldConfig = {
                                  ...fld,
                                  id: `${editingService.id}-fld-${Date.now()}`,
                                  fieldKey: `${fld.fieldKey}_copy`,
                                  label: `${fld.label} (Copy)`,
                                  sortOrder: editingFields.length + 1
                                };
                                const copy = [...editingFields];
                                copy.splice(idx + 1, 0, cloned);
                                setEditingFields(copy);
                              }}
                              className="p-1 rounded bg-white border border-[#E5E7EB] text-slate-600 cursor-pointer"
                              title="Duplicate Question"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingFields(editingFields.filter((_, i) => i !== idx))}
                              className="p-1 rounded bg-white border border-rose-200 text-rose-600 hover:text-rose-700 cursor-pointer"
                              aria-label="Remove question"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={fld.placeholder || ''}
                            onChange={(e) => {
                              const copy = [...editingFields];
                              copy[idx] = { ...fld, placeholder: e.target.value };
                              setEditingFields(copy);
                            }}
                            placeholder="Placeholder hint (optional)"
                            className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg"
                          />
                          <input
                            type="text"
                            value={fld.helpText || ''}
                            onChange={(e) => {
                              const copy = [...editingFields];
                              copy[idx] = { ...fld, helpText: e.target.value };
                              setEditingFields(copy);
                            }}
                            placeholder="Help text shown below question (optional)"
                            className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg"
                          />
                        </div>

                        {needsOptions && (
                          <div>
                            <label className="text-[11px] text-slate-500 block">
                              Choices / Options (comma separated)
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
                              placeholder="Option 1, Option 2, Option 3"
                              className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg"
                            />
                          </div>
                        )}

                        {(isTextOrTel || isNumber) && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                            {isTextOrTel && (
                              <>
                                <input
                                  type="number"
                                  min={0}
                                  value={fld.validationRules?.minLength ?? ''}
                                  onChange={(e) => {
                                    const copy = [...editingFields];
                                    copy[idx] = {
                                      ...fld,
                                      validationRules: {
                                        ...fld.validationRules,
                                        minLength: e.target.value ? Number(e.target.value) : undefined
                                      }
                                    };
                                    setEditingFields(copy);
                                  }}
                                  placeholder="Min chars"
                                  className="px-2 py-1 bg-white border border-[#E5E7EB] rounded-lg text-[11px]"
                                />
                                <input
                                  type="number"
                                  min={1}
                                  value={fld.validationRules?.maxLength ?? ''}
                                  onChange={(e) => {
                                    const copy = [...editingFields];
                                    copy[idx] = {
                                      ...fld,
                                      validationRules: {
                                        ...fld.validationRules,
                                        maxLength: e.target.value ? Number(e.target.value) : undefined
                                      }
                                    };
                                    setEditingFields(copy);
                                  }}
                                  placeholder="Max chars"
                                  className="px-2 py-1 bg-white border border-[#E5E7EB] rounded-lg text-[11px]"
                                />
                                <input
                                  type="text"
                                  value={fld.validationRules?.pattern ?? ''}
                                  onChange={(e) => {
                                    const copy = [...editingFields];
                                    copy[idx] = {
                                      ...fld,
                                      validationRules: {
                                        ...fld.validationRules,
                                        pattern: e.target.value || undefined
                                      }
                                    };
                                    setEditingFields(copy);
                                  }}
                                  placeholder="Regex (optional)"
                                  className="px-2 py-1 bg-white border border-[#E5E7EB] rounded-lg text-[11px] font-mono"
                                />
                                <input
                                  type="text"
                                  value={fld.validationRules?.patternMessage ?? ''}
                                  onChange={(e) => {
                                    const copy = [...editingFields];
                                    copy[idx] = {
                                      ...fld,
                                      validationRules: {
                                        ...fld.validationRules,
                                        patternMessage: e.target.value || undefined
                                      }
                                    };
                                    setEditingFields(copy);
                                  }}
                                  placeholder="Regex error message"
                                  className="px-2 py-1 bg-white border border-[#E5E7EB] rounded-lg text-[11px]"
                                />
                              </>
                            )}
                            {isNumber && (
                              <>
                                <input
                                  type="number"
                                  value={fld.validationRules?.min ?? ''}
                                  onChange={(e) => {
                                    const copy = [...editingFields];
                                    copy[idx] = {
                                      ...fld,
                                      validationRules: {
                                        ...fld.validationRules,
                                        min: e.target.value !== '' ? Number(e.target.value) : undefined
                                      }
                                    };
                                    setEditingFields(copy);
                                  }}
                                  placeholder="Min value"
                                  className="px-2 py-1 bg-white border border-[#E5E7EB] rounded-lg text-[11px]"
                                />
                                <input
                                  type="number"
                                  value={fld.validationRules?.max ?? ''}
                                  onChange={(e) => {
                                    const copy = [...editingFields];
                                    copy[idx] = {
                                      ...fld,
                                      validationRules: {
                                        ...fld.validationRules,
                                        max: e.target.value !== '' ? Number(e.target.value) : undefined
                                      }
                                    };
                                    setEditingFields(copy);
                                  }}
                                  placeholder="Max value"
                                  className="px-2 py-1 bg-white border border-[#E5E7EB] rounded-lg text-[11px]"
                                />
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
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
                  <span>{isCreatingService ? 'Create Service' : 'Save Service Configuration'}</span>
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
                  <strong className="text-[#111827] block">Bulk Service Fee &amp; Payment Gate</strong>
                  <span className="text-slate-600">
                    Update all {services.length} configured services in one click, or edit individual fees below.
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
                    <span>Apply to All ({services.length})</span>
                  </button>
                </div>
              </form>

              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-1 flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={catalogueSearch}
                      onChange={(e) => setCatalogueSearch(e.target.value)}
                      placeholder="Filter services by title, number, or sub-group..."
                      className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                    />
                  </div>
                  <select
                    value={catalogueCategoryFilter}
                    onChange={(e) => setCatalogueCategoryFilter(e.target.value)}
                    className="min-h-[42px] px-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                  >
                    <option value="">All Document Categories</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
                  <span className="text-xs font-mono-nums font-semibold text-slate-500">
                    Showing {filteredCatalogue.length} of {services.length} Services
                  </span>
                  <button
                    type="button"
                    onClick={openCreateServiceEditor}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add New Service</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredCatalogue.map((svc) => {
                  const catTitle =
                    categories.find((c) => c.id === (svc.categoryId || 'cat-affidavits-attestations'))?.title ||
                    svc.categoryGroup;
                  return (
                    <div
                      key={svc.id}
                      className="bg-white rounded-2xl border border-[#E5E7EB] p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-nums text-xs font-bold text-[#2563EB]">
                            #{svc.numberOrder}
                          </span>
                          <h3 className="text-xs sm:text-sm font-bold text-[#111827] truncate">{svc.title}</h3>
                          {svc.isReady === false && (
                            <span
                              title={svc.readinessReason || 'Setup incomplete'}
                              className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                            >
                              Incomplete
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {catTitle} · {svc.fulfilmentMethod || 'admin_processing'} · {(svc.fields || []).length} Qs ·{' '}
                          <span className="font-mono-nums font-semibold text-[#2563EB]">
                            {svc.paymentRequired && svc.feeNgn > 0
                              ? `₦${Number(svc.feeNgn).toLocaleString()}`
                              : 'Free'}
                          </span>
                        </p>
                        {svc.isReady === false && svc.readinessReason && (
                          <p className="text-[10px] text-amber-700 font-medium">{svc.readinessReason}</p>
                        )}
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
                  );
                })}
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
