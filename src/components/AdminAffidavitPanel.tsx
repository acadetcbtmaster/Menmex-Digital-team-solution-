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
  type DeliveryFieldConfig,
  type DeliveryFieldInputType,
  type DocumentTemplateRecord,
  type FulfilmentMethod
} from '../types/affidavit.ts';
import type { DocumentCategoryRecord } from '../types/attestation.ts';
import { ServiceCardVisual } from './ServiceCardVisual.tsx';
import { DocumentPreviewModal, type PreviewDocumentState } from './DocumentPreviewModal.tsx';
import { DependentQuestionEditor } from './DependentQuestionEditor.tsx';
import { getActiveDependentConfig, hasConfiguredOptionMappings } from '../utils/dependentFields.ts';
import {
  buildApplicationReceivedWhatsAppMessage,
  buildWhatsAppChatUrl,
  formatWhatsAppForStorage
} from '../utils/whatsapp.ts';
import {
  getAttributionSummary,
  getRequestStatusStyle
} from '../utils/statusStyles.ts';
import { ensureTypedBlob, triggerBlobDownload } from '../utils/fileActions.ts';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  History,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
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
  const { authFetch, adminUser } = useApp();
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
  const [previewingTemplatePdf, setPreviewingTemplatePdf] = useState(false);
  const [pdfTemplateOverride, setPdfTemplateOverride] = useState('');
  const [pdfCouncilHeader, setPdfCouncilHeader] = useState('');
  const [pdfOfficerName, setPdfOfficerName] = useState('');
  const [pdfSigningTitle, setPdfSigningTitle] = useState('');
  const [pdfIssueDate, setPdfIssueDate] = useState('');
  const [pdfNinNumber, setPdfNinNumber] = useState('');

  // Digital product delivery form state
  const [digitalPin, setDigitalPin] = useState('');
  const [digitalSerial, setDigitalSerial] = useState('');
  const [digitalToken, setDigitalToken] = useState('');
  const [digitalAccessLink, setDigitalAccessLink] = useState('');
  const [digitalInstructions, setDigitalInstructions] = useState('');
  const [deliveringDigital, setDeliveringDigital] = useState(false);

  // Manual Processing & Digital Delivery Workspace state
  const [manualDeliveryValues, setManualDeliveryValues] = useState<Record<string, string>>({});
  const [manualInstructions, setManualInstructions] = useState('');
  const [manualDraftStatus, setManualDraftStatus] = useState<AffidavitStatus>('Processing');
  const [savingManualDraft, setSavingManualDraft] = useState(false);
  const [previewingManualPdf, setPreviewingManualPdf] = useState(false);
  const [approvingManual, setApprovingManual] = useState(false);
  const [resendingManualEmail, setResendingManualEmail] = useState(false);
  const [approvingRelease, setApprovingRelease] = useState(false);
  const [adminTaxId, setAdminTaxId] = useState('');
  const [showAdminTaxId, setShowAdminTaxId] = useState(false);
  const [savingTaxId, setSavingTaxId] = useState(false);
  const [loadingNinSummaryPdf, setLoadingNinSummaryPdf] = useState(false);
  const [passportPreviewUrl, setPassportPreviewUrl] = useState<string | null>(null);
  const [signaturePreviewUrl, setSignaturePreviewUrl] = useState<string | null>(null);
  const [signaturePreviewMime, setSignaturePreviewMime] = useState<string>('');
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  // Two-way editable note exchange state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteEditable, setNoteEditable] = useState(true);
  const [noteMarkAwaitingInfo, setNoteMarkAwaitingInfo] = useState(true);
  const [noteNotifyCustomer, setNoteNotifyCustomer] = useState(true);
  const [sendingNote, setSendingNote] = useState(false);
  const [updatingNoteId, setUpdatingNoteId] = useState<string | null>(null);

  const [previewUrl, setPreviewUrl] = useState<PreviewDocumentState | null>(null);
  const finalFileInputRef = useRef<HTMLInputElement>(null);

  // Catalogue & field editor state
  const [catalogueSearch, setCatalogueSearch] = useState('');
  const [catalogueCategoryFilter, setCatalogueCategoryFilter] = useState('');
  const [editingService, setEditingService] = useState<AffidavitServiceRecord | null>(null);
  const [isCreatingService, setIsCreatingService] = useState(false);
  const [editingFields, setEditingFields] = useState<AffidavitFieldConfig[]>([]);
  const [savingService, setSavingService] = useState(false);
  const [uploadingServiceImage, setUploadingServiceImage] = useState(false);
  const [pendingServiceImageBase64, setPendingServiceImageBase64] = useState<string | null>(null);
  const serviceImageInputRef = useRef<HTMLInputElement | null>(null);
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
    const matchedTpl = templates.find((t) => t.id === (matchedSvc?.templateId || ''));
    setPdfTemplateOverride(matchedSvc?.templateId || '');
    const submittedCouncil = (app.answers || []).find((a) => a.fieldKey === 'council_name')?.fieldValue || '';
    const submittedNin = (app.answers || []).find((a) => a.fieldKey === 'nin_number')?.fieldValue || '';
    const submittedIssueDate =
      matchedSvc?.id === 'svc-nin-information-summary' ||
      matchedTpl?.id === 'tpl-nin-information-summary' ||
      matchedTpl?.fieldMappings?.__layout_preset === 'nin_information_summary_exact'
        ? matchedSvc?.configuredIssueDate || matchedTpl?.fieldMappings?.configuredIssueDate || ''
        : (app.answers || []).find((a) => a.fieldKey === 'issue_date')?.fieldValue || '';
    setPdfCouncilHeader(submittedCouncil);
    setPdfOfficerName('');
    setPdfSigningTitle('');
    setPdfIssueDate(submittedIssueDate);
    setPdfNinNumber(submittedNin);
    setDigitalPin(app.fulfilmentPayload?.pin || '');
    setDigitalSerial(app.fulfilmentPayload?.serialNumber || '');
    setDigitalToken(app.fulfilmentPayload?.token || '');
    setDigitalAccessLink(app.fulfilmentPayload?.accessLink || '');
    setDigitalInstructions(app.fulfilmentPayload?.instructions || '');

    const initialManualValues: Record<string, string> = {};
    for (const fld of matchedSvc?.deliveryFields || []) {
      initialManualValues[fld.fieldKey] = '';
    }
    const existingDlvVals =
      app.manualDelivery?.deliveryData || app.fulfilmentPayload?.deliveryValues || {};
    for (const [k, v] of Object.entries(existingDlvVals)) {
      initialManualValues[k] = String(v ?? '');
    }
    setManualDeliveryValues(initialManualValues);
    setManualInstructions(
      app.manualDelivery?.instructions ||
        app.fulfilmentPayload?.instructions ||
        matchedSvc?.externalInstructions ||
        ''
    );
    const draftStatuses: AffidavitStatus[] = [
      'Awaiting Processing',
      'Processing',
      'Ready for Approval',
      'Requires Correction',
      'Correction Required',
      'Rejected'
    ];
    setManualDraftStatus(draftStatuses.includes(app.status) ? app.status : 'Processing');
    setAdminTaxId(app.adminTaxId || '');
    setShowAdminTaxId(false);

    // Record this admin as the starter (non-blocking) if not yet started, and refresh live attribution
    if (!app.startedByAdminId && !app.startedByAdminName) {
      authFetch(`/api/admin/affidavits/applications/${encodeURIComponent(app.id)}`, {}, 'admin')
        .then((r) => r.json())
        .then((json) => {
          if (json?.success && json.application) {
            setSelectedApp((prev) => (prev && prev.id === app.id ? json.application : prev));
            setApplications((prev) => prev.map((item) => (item.id === app.id ? json.application : item)));
          }
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    if (!selectedApp) {
      setPassportPreviewUrl(null);
      return;
    }
    const passportDocId =
      selectedApp.customerInfoSnapshot?.passportPhotoDocId ||
      (selectedApp.documents || []).find((d) => d.documentCategory === 'passport_photo')?.id ||
      null;
    if (!passportDocId) {
      setPassportPreviewUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const res = await authFetch(
          `/api/affidavits/documents/${passportDocId}/download?inline=1`,
          {},
          'admin'
        );
        if (!res.ok) return;
        const blob = await res.blob();
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setPassportPreviewUrl(objectUrl);
      } catch {
        // ignore thumbnail miss
      }
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedApp?.id, selectedApp?.customerInfoSnapshot?.passportPhotoDocId]);

  useEffect(() => {
    if (!selectedApp) {
      setSignaturePreviewUrl(null);
      setSignaturePreviewMime('');
      return;
    }
    const sigDoc =
      (selectedApp.documents || []).find(
        (d) =>
          d.id === selectedApp.customerInfoSnapshot?.signatureDocId ||
          d.documentCategory === 'signature'
      ) || null;
    if (!sigDoc) {
      setSignaturePreviewUrl(null);
      setSignaturePreviewMime('');
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const res = await authFetch(
          `/api/affidavits/documents/${sigDoc.id}/download?inline=1`,
          {},
          'admin'
        );
        if (!res.ok) return;
        const rawBlob = await res.blob();
        const { blob, mime } = await ensureTypedBlob(
          rawBlob,
          res.headers.get('content-type') || sigDoc.mimeType,
          sigDoc.originalFileName
        );
        if (!active) return;
        setSignaturePreviewMime(mime);
        objectUrl = URL.createObjectURL(blob);
        setSignaturePreviewUrl(objectUrl);
      } catch {
        // ignore thumbnail miss
      }
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedApp?.id, selectedApp?.customerInfoSnapshot?.signatureDocId]);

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
            adminTaxId,
            notifyCustomer,
            correctionNote:
              nextStatus === 'Correction Required' ||
              nextStatus === 'Awaiting Supporting Documents' ||
              nextStatus === 'Awaiting Additional Information'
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

  const handlePreviewTemplatePdf = async () => {
    if (!selectedApp || !pdfTemplateOverride) return;
    setBanner(null);
    setPreviewingTemplatePdf(true);
    try {
      const res = await authFetch(
        '/api/admin/document-templates/preview-pdf',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            templateId: pdfTemplateOverride,
            applicationId: selectedApp.id,
            councilHeader: pdfCouncilHeader.trim() || undefined,
            authorisedOfficerName: pdfOfficerName.trim() || undefined,
            signingTitle: pdfSigningTitle.trim() || undefined,
            issueDate: pdfIssueDate.trim() || undefined
          })
        },
        'admin'
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        setBanner({ type: 'error', message: errJson.message || 'Unable to generate PDF preview.' });
        return;
      }
      const rawBlob = await res.blob();
      const fileName = `${selectedApp.referenceNumber}_Preview.pdf`;
      const { blob, mime } = await ensureTypedBlob(rawBlob, 'application/pdf', fileName);
      const url = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { url, mime, name: fileName, size: blob.size };
      });
    } catch {
      setBanner({ type: 'error', message: 'Network error previewing PDF document.' });
    } finally {
      setPreviewingTemplatePdf(false);
    }
  };

  const handleSaveConfiguredServiceIssueDate = async (serviceId: string, nextDate: string) => {
    setBanner(null);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/services/${encodeURIComponent(serviceId)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ configuredIssueDate: nextDate.trim() })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to save Issue Date configuration.' });
        return;
      }
      setServices((prev) => prev.map((s) => (s.id === serviceId ? json.service : s)));
      setBanner({ type: 'success', message: `Updated default PDF Issue Date to ${nextDate || 'blank'}.` });
    } catch {
      setBanner({ type: 'error', message: 'Network error saving Issue Date configuration.' });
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
            councilHeader: pdfCouncilHeader.trim() || undefined,
            authorisedOfficerName: pdfOfficerName.trim() || undefined,
            signingTitle: pdfSigningTitle.trim() || undefined,
            issueDate: pdfIssueDate.trim() || undefined,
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
      const emailSuffix = json.emailResult?.message ? ` ${json.emailResult.message}` : '';
      setBanner({
        type: 'success',
        message: `Approved & generated PDF (${json.document?.originalFileName || 'document.pdf'}) and unlocked it on customer dashboard.${emailSuffix}`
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

  const handleSaveManualDraft = async () => {
    if (!selectedApp) return;
    setBanner(null);
    setSavingManualDraft(true);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/manual-draft`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deliveryValues: manualDeliveryValues,
            instructions: manualInstructions,
            adminNote: adminNotes,
            status: manualDraftStatus,
            correctionNote,
            rejectionReason
          })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to save work-in-progress draft.' });
        return;
      }
      setBanner({
        type: 'success',
        message: `Saved processing draft v${json.delivery?.version || 1} (${manualDraftStatus}) privately. Customer cannot view drafts until approved.`
      });
      if (json.application) openApplicationDetail(json.application);
      loadApplications();
    } catch {
      setBanner({ type: 'error', message: 'Network error saving manual processing draft.' });
    } finally {
      setSavingManualDraft(false);
    }
  };

  const handlePreviewManualCardPdf = async () => {
    if (!selectedApp) return;
    setBanner(null);
    setPreviewingManualPdf(true);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/manual-preview-pdf`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deliveryValues: manualDeliveryValues,
            instructions: manualInstructions
          })
        },
        'admin'
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        setBanner({ type: 'error', message: errJson.message || 'Unable to generate card preview.' });
        return;
      }
      const rawBlob = await res.blob();
      const fileName = `${selectedApp.referenceNumber}_MenMex_Card_Preview.pdf`;
      const { blob, mime } = await ensureTypedBlob(rawBlob, 'application/pdf', fileName);
      const url = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { url, mime, name: fileName, size: blob.size };
      });
    } catch {
      setBanner({ type: 'error', message: 'Network error generating PDF card preview.' });
    } finally {
      setPreviewingManualPdf(false);
    }
  };

  const handleApproveAndSendManualDelivery = async () => {
    if (!selectedApp) return;
    setBanner(null);
    setApprovingManual(true);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/manual-approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deliveryValues: manualDeliveryValues,
            instructions: manualInstructions,
            adminNote: adminNotes
          })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to approve & release digital delivery.' });
        return;
      }
      const emailMsg = json.emailResult?.message ? ` ${json.emailResult.message}` : '';
      setBanner({
        type: 'success',
        message: `Approved & generated Official MenMex Card PDF for ${selectedApp.referenceNumber}.${emailMsg}`
      });
      if (json.application) openApplicationDetail(json.application);
      loadApplications();
    } catch {
      setBanner({ type: 'error', message: 'Network error approving manual delivery.' });
    } finally {
      setApprovingManual(false);
    }
  };

  const handleResendManualEmail = async () => {
    if (!selectedApp) return;
    setBanner(null);
    setResendingManualEmail(true);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/manual-resend-email`,
        { method: 'POST' },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to resend delivery email.' });
        return;
      }
      setBanner({
        type: json.emailResult?.status === 'failed' ? 'error' : 'success',
        message: json.emailResult?.message || 'Delivery email dispatch completed.'
      });
      if (json.application) openApplicationDetail(json.application);
      loadApplications();
    } catch {
      setBanner({ type: 'error', message: 'Network error resending delivery email.' });
    } finally {
      setResendingManualEmail(false);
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
      const keepDraft = selectedApp.status !== 'Completed';
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/final-document`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            fileBase64,
            markReadyStatus: keepDraft ? (selectedApp.status === 'Submitted' ? 'Under Review' : selectedApp.status) : 'Completed'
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
        message: keepDraft
          ? `Authorised document "${file.name}" uploaded privately. Preview it below, then click "Approve & Release Certificate" to send it to the customer.`
          : `Processed file "${file.name}" updated.`
      });
      openApplicationDetail(json.application);
      loadApplications();
    } catch {
      setBanner({ type: 'error', message: 'Failed to attach final processed file.' });
    } finally {
      setUploadingFinal(false);
    }
  };

  const handleApproveReleaseCertificate = async (forceResend = false) => {
    if (!selectedApp) return;
    setBanner(null);
    setApprovingRelease(true);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/approve-release`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ adminNotes, adminTaxId, forceResend })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Could not approve and release document.' });
        return;
      }
      setBanner({
        type: json.emailResult?.status === 'failed' ? 'error' : 'success',
        message: json.message || 'Certificate approved and released to customer.'
      });
      if (json.application) openApplicationDetail(json.application);
      loadApplications();
    } catch {
      setBanner({ type: 'error', message: 'Network error approving and releasing certificate.' });
    } finally {
      setApprovingRelease(false);
    }
  };

  const handleSavePrivateTaxId = async () => {
    if (!selectedApp) return;
    setBanner(null);
    setSavingTaxId(true);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/status`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            adminTaxId,
            adminNotes,
            notifyCustomer: false,
            historyNote: 'Updated private administrative Tax ID field (internal only).'
          })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to save private Tax ID.' });
        return;
      }
      setBanner({
        type: 'success',
        message: `Private Admin-Only Tax ID saved for ${selectedApp.referenceNumber}. It remains hidden from customer view and documents.`
      });
      if (json.application) openApplicationDetail(json.application);
      loadApplications();
    } catch {
      setBanner({ type: 'error', message: 'Network error saving private Tax ID.' });
    } finally {
      setSavingTaxId(false);
    }
  };

  const handleAccessNinSummaryPdf = async (download = false) => {
    if (!selectedApp) return;
    setBanner(null);
    setLoadingNinSummaryPdf(true);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/nin-summary-pdf${download ? '?download=1' : ''}`,
        {},
        'admin'
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        setBanner({ type: 'error', message: errJson.message || 'Unable to generate Application Summary PDF.' });
        return;
      }
      const rawBlob = await res.blob();
      const fileName = `${selectedApp.referenceNumber}_MenMex_Application_Summary.pdf`;
      const { blob, mime } = await ensureTypedBlob(rawBlob, 'application/pdf', fileName);
      if (download) {
        triggerBlobDownload(blob, fileName, mime);
      } else {
        const url = URL.createObjectURL(blob);
        setPreviewUrl((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return { url, mime, name: fileName, size: blob.size };
        });
      }
    } catch {
      setBanner({ type: 'error', message: 'Network error generating Application Summary PDF.' });
    } finally {
      setLoadingNinSummaryPdf(false);
    }
  };

  const handleAdminDocAccess = async (doc: AffidavitDocumentRecord, preview = false) => {
    setBanner(null);
    setBusyDocId(`${doc.id}:${preview ? 'preview' : 'download'}`);
    try {
      const res = await authFetch(
        `/api/affidavits/documents/${doc.id}/download${preview ? '?inline=1' : ''}`,
        {},
        'admin'
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        setBanner({
          type: 'error',
          message: errJson.message || `Failed to retrieve "${doc.originalFileName}".`
        });
        return;
      }
      const rawBlob = await res.blob();
      const fileName = doc.originalFileName || 'document';
      const { blob, mime } = await ensureTypedBlob(
        rawBlob,
        res.headers.get('content-type') || doc.mimeType,
        fileName
      );
      if (preview) {
        const url = URL.createObjectURL(blob);
        setPreviewUrl((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return { url, mime, name: fileName, size: blob.size || doc.fileSize };
        });
      } else {
        triggerBlobDownload(blob, fileName, mime);
        setBanner({ type: 'success', message: `Downloading "${fileName}".` });
      }
    } catch {
      setBanner({ type: 'error', message: 'Network error retrieving document.' });
    } finally {
      setBusyDocId(null);
    }
  };

  const handleSendApplicantNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    if (!noteContent.trim()) {
      setBanner({ type: 'error', message: 'Please enter the note or information to send to the applicant.' });
      return;
    }
    setSendingNote(true);
    setBanner(null);
    try {
      const matchedSvc = services.find((s) => s.id === selectedApp.affidavitServiceId);
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/notes`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title:
              noteTitle.trim() ||
              matchedSvc?.revisionNoteLabel ||
              'Information to Review & Edit',
            content: noteContent.trim(),
            editableByApplicant: noteEditable,
            markAwaitingInfo: noteMarkAwaitingInfo,
            notifyCustomer: noteNotifyCustomer
          })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to send note to applicant.' });
        return;
      }
      setSelectedApp(json.application);
      setApplications((prev) => prev.map((a) => (a.id === json.application.id ? json.application : a)));
      setNextStatus(json.application.status);
      setNoteTitle('');
      setNoteContent('');
      setBanner({
        type: 'success',
        message: noteEditable
          ? 'Editable note sent to the applicant. They can now edit it and send it back.'
          : 'Information note sent to the applicant.'
      });
    } catch {
      setBanner({ type: 'error', message: 'Network error sending note.' });
    } finally {
      setSendingNote(false);
    }
  };

  const handleAcknowledgeNote = async (noteId: string) => {
    if (!selectedApp) return;
    setUpdatingNoteId(noteId);
    setBanner(null);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/notes/${noteId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'acknowledged' })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Unable to update note status.' });
        return;
      }
      setSelectedApp(json.application);
      setApplications((prev) => prev.map((a) => (a.id === json.application.id ? json.application : a)));
      setBanner({ type: 'success', message: 'Applicant reply marked as reviewed.' });
    } catch {
      setBanner({ type: 'error', message: 'Network error updating note.' });
    } finally {
      setUpdatingNoteId(null);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!selectedApp) return;
    setUpdatingNoteId(noteId);
    setBanner(null);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${selectedApp.id}/notes/${noteId}`,
        { method: 'DELETE' },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Unable to delete note.' });
        return;
      }
      setSelectedApp(json.application);
      setApplications((prev) => prev.map((a) => (a.id === json.application.id ? json.application : a)));
      setBanner({ type: 'success', message: 'Note removed.' });
    } catch {
      setBanner({ type: 'error', message: 'Network error deleting note.' });
    } finally {
      setUpdatingNoteId(null);
    }
  };

  const handleExportPacket = async (app: AffidavitApplicationRecord, format: 'txt' | 'json') => {
    try {
      const res = await authFetch(
        `/api/admin/affidavits/applications/${app.id}/export?format=${format}`,
        {},
        'admin'
      );
      if (!res.ok) {
        setBanner({ type: 'error', message: 'Unable to export application summary.' });
        return;
      }
      const blob = await res.blob();
      triggerBlobDownload(
        blob,
        `${app.referenceNumber}_summary.${format}`,
        format === 'json' ? 'application/json' : 'text/plain'
      );
    } catch {
      setBanner({ type: 'error', message: 'Network error exporting summary.' });
    }
  };

  const openServiceEditor = (svc: AffidavitServiceRecord) => {
    setIsCreatingService(false);
    setPendingServiceImageBase64(null);
    setEditingService({
      ...svc,
      categoryId: svc.categoryId || categories[0]?.id || 'cat-affidavits-attestations',
      fulfilmentMethod: svc.fulfilmentMethod || 'admin_processing',
      templateId: svc.templateId || null,
      estimatedMinutes: svc.estimatedMinutes ?? 15,
      processingInfo: svc.processingInfo || '',
      externalUrl: svc.externalUrl || '',
      externalInstructions: svc.externalInstructions || '',
      optionalCustomerFields: Array.isArray(svc.optionalCustomerFields) ? [...svc.optionalCustomerFields] : [],
      requiredDocumentTypes: (svc.requiredDocumentTypes || []).map((d) => ({ ...d })),
      deliveryFields: (svc.deliveryFields || []).map((df) => ({ ...df })),
      whatsappContactEnabled: svc.whatsappContactEnabled ?? true,
      whatsappContactRequired: Boolean(svc.whatsappContactRequired)
    });
    setEditingFields(
      (svc.fields || []).map((f) => ({
        ...f,
        validationRules: f.validationRules
          ? {
              ...f.validationRules,
              ...(f.validationRules.dependentConfig
                ? {
                    dependentConfig: {
                      ...f.validationRules.dependentConfig,
                      optionsByParentValue: f.validationRules.dependentConfig.optionsByParentValue
                        ? Object.fromEntries(
                            Object.entries(f.validationRules.dependentConfig.optionsByParentValue).map(([k, v]) => [
                              k,
                              Array.isArray(v) ? [...v] : []
                            ])
                          )
                        : {},
                      showForParentValues: Array.isArray(f.validationRules.dependentConfig.showForParentValues)
                        ? [...f.validationRules.dependentConfig.showForParentValues]
                        : undefined
                    }
                  }
                : {})
            }
          : {}
      }))
    );
  };

  const openCreateServiceEditor = () => {
    const nextOrder = services.reduce((max, s) => Math.max(max, Number(s.numberOrder || 0)), 0) + 1;
    setIsCreatingService(true);
    setPendingServiceImageBase64(null);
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
      imageUrl: null,
      externalUrl: '',
      externalInstructions: '',
      requiredCustomerFields: ['firstName', 'surname', 'phoneNumber', 'email'],
      optionalCustomerFields: [],
      requiredDocumentTypes: [],
      deliveryFields: [],
      requiresPassportPhoto: false,
      requiresSignature: false,
      feeNgn: bulkFeeNgn || 5000,
      paymentRequired: true,
      isActive: true,
      allowApplicantRevisionNotes: true,
      revisionNoteLabel: 'Information / Note for Applicant to Review & Edit',
      whatsappContactEnabled: true,
      whatsappContactRequired: false,
      updatedAt: new Date().toISOString()
    });
    setEditingFields([]);
  };

  const handleSelectServiceImage = async (file: File | null) => {
    if (!file || !editingService) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setBanner({ type: 'error', message: 'Please select a JPG, PNG, or WEBP image.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setBanner({ type: 'error', message: 'Image must be 5MB or smaller.' });
      return;
    }

    const base64DataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    }).catch(() => '');

    if (!base64DataUrl) {
      setBanner({ type: 'error', message: 'Could not read the selected image.' });
      return;
    }

    if (isCreatingService || editingService.id === 'new') {
      setPendingServiceImageBase64(base64DataUrl);
      setEditingService({ ...editingService, imageUrl: base64DataUrl });
      setBanner({ type: 'success', message: 'Picture selected. Click "Create Service" to save it.' });
      return;
    }

    setUploadingServiceImage(true);
    setBanner(null);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/services/${encodeURIComponent(editingService.id)}/image`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileBase64: base64DataUrl })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to upload service picture.' });
        return;
      }
      setEditingService((prev) =>
        prev && prev.id === editingService.id ? { ...prev, imageUrl: json.imageUrl } : prev
      );
      setBanner({ type: 'success', message: 'Service card picture updated.' });
      await loadServices();
    } catch {
      setBanner({ type: 'error', message: 'Network error uploading service picture.' });
    } finally {
      setUploadingServiceImage(false);
    }
  };

  const handleRemoveServiceImage = async () => {
    if (!editingService) return;
    if (isCreatingService || editingService.id === 'new') {
      setPendingServiceImageBase64(null);
      setEditingService({ ...editingService, imageUrl: null });
      return;
    }

    setUploadingServiceImage(true);
    setBanner(null);
    try {
      const res = await authFetch(
        `/api/admin/affidavits/services/${encodeURIComponent(editingService.id)}/image`,
        { method: 'DELETE' },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: 'error', message: json.message || 'Failed to remove service picture.' });
        return;
      }
      setEditingService((prev) => (prev && prev.id === editingService.id ? { ...prev, imageUrl: null } : prev));
      setBanner({ type: 'success', message: 'Service card picture removed. Reverted to number badge.' });
      await loadServices();
    } catch {
      setBanner({ type: 'error', message: 'Network error removing service picture.' });
    } finally {
      setUploadingServiceImage(false);
    }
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
        const createdId = jsonCreate.service?.id;
        if (createdId && pendingServiceImageBase64) {
          await authFetch(
            `/api/admin/affidavits/services/${encodeURIComponent(createdId)}/image`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ fileBase64: pendingServiceImageBase64 })
            },
            'admin'
          ).catch(() => {});
          setPendingServiceImageBase64(null);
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
          className={`sticky top-3 z-40 shadow-md p-3.5 rounded-2xl border text-xs sm:text-sm flex items-center justify-between gap-2 ${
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

              {/* Admin Processing Attribution Banner */}
              {(() => {
                const attr = getAttributionSummary(selectedApp);
                if (!attr.hasAny) return null;
                return (
                  <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    <ShieldCheck className="w-4 h-4 text-[#2563EB] shrink-0" />
                    {attr.sameActor ? (
                      <span>
                        <strong>Started &amp; Completed by:</strong> {attr.completedLabel}
                      </span>
                    ) : (
                      <>
                        {attr.startedLabel && (
                          <span>
                            <strong>Started by:</strong> {attr.startedLabel}
                          </span>
                        )}
                        {attr.startedLabel && attr.completedLabel && <span className="text-slate-400">·</span>}
                        {attr.completedLabel && (
                          <span>
                            <strong>Completed by:</strong> {attr.completedLabel}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                );
              })()}

              {/* Customer Info + Passport Photograph */}
              <div className="rounded-2xl border border-[#E5E7EB] p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                    Customer Information
                  </h3>
                  {(selectedApp.affidavitServiceId === 'svc-nimc-nin-slip-processing' ||
                    ((selectedApp.fulfilmentMethodSnapshot || 'admin_processing') === 'admin_processing' &&
                      /nimc/i.test(selectedApp.affidavitTitleSnapshot || '')) ||
                    Boolean(passportPreviewUrl)) && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={loadingNinSummaryPdf}
                        onClick={() => handleAccessNinSummaryPdf(false)}
                        className="min-h-[34px] px-3 py-1.5 rounded-xl bg-[#EFF6FF] border border-sky-200 hover:bg-sky-100 text-[#0369A1] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {loadingNinSummaryPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>Preview MenMex Summary Card PDF</span>
                      </button>
                      <button
                        type="button"
                        disabled={loadingNinSummaryPdf}
                        onClick={() => handleAccessNinSummaryPdf(true)}
                        className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#2563EB] text-[#111827] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Download Summary PDF</span>
                      </button>
                    </div>
                  )}
                </div>

                {(() => {
                  const snap = selectedApp.customerInfoSnapshot || {};
                  const passportDoc =
                    (selectedApp.documents || []).find(
                      (d) =>
                        d.id === snap.passportPhotoDocId ||
                        d.documentCategory === 'passport_photo'
                    ) || null;
                  const signatureDoc =
                    (selectedApp.documents || []).find(
                      (d) =>
                        d.id === snap.signatureDocId ||
                        d.documentCategory === 'signature'
                    ) || null;
                  const rawWaNumber = String(selectedApp.whatsappNumber || snap.whatsappNumber || '').trim();
                  const formattedWaNumber = rawWaNumber ? formatWhatsAppForStorage(rawWaNumber) : '';
                  const customerFullName =
                    [snap.firstName, snap.middleName, snap.surname].filter(Boolean).join(' ').trim() ||
                    selectedApp.userFullName ||
                    'Applicant';
                  const waMessage = buildApplicationReceivedWhatsAppMessage(
                    customerFullName,
                    selectedApp.affidavitTitleSnapshot,
                    {
                      referenceNumber: selectedApp.referenceNumber,
                      actor: adminUser
                        ? {
                            name: adminUser.name,
                            roleLabel: adminUser.roleLabel || adminUser.role,
                            adminCode: adminUser.adminCode || (adminUser.isSuperAdmin ? 'SA-001' : ''),
                            isSuperAdmin: Boolean(adminUser.isSuperAdmin || adminUser.adminRole === 'super_admin')
                          }
                        : undefined
                    }
                  );
                  const waChatUrl = rawWaNumber ? buildWhatsAppChatUrl(rawWaNumber, waMessage) : null;

                  return (
                    <div className="space-y-4">
                      {/* Dedicated Applicant WhatsApp Contact & Quick Response */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                            <MessageCircle className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                              WhatsApp Number
                            </div>
                            {rawWaNumber ? (
                              <div className="text-sm font-bold text-[#111827] font-mono break-all">
                                {formattedWaNumber || rawWaNumber}
                              </div>
                            ) : (
                              <div className="text-xs font-medium text-slate-600">
                                No WhatsApp number provided by applicant.
                              </div>
                            )}
                          </div>
                        </div>

                        {waChatUrl ? (
                          <a
                            href={waChatUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors shrink-0"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>Chat on WhatsApp</span>
                          </a>
                        ) : (
                          <span className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-semibold text-slate-500 inline-flex items-center justify-center gap-1.5 shrink-0">
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>{rawWaNumber ? 'Invalid WhatsApp Number' : 'Unavailable'}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col md:flex-row gap-4">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs flex-1">
                          {Object.entries(snap)
                            .filter(
                              ([k, v]) =>
                                v &&
                                k !== 'userId' &&
                                k !== 'updatedAt' &&
                                k !== 'passportPhotoDocId' &&
                                k !== 'signatureDocId' &&
                                k !== 'whatsappNumber'
                            )
                            .map(([k, v]) => (
                              <div key={k}>
                                <span className="text-slate-500 capitalize block">{k.replace(/([A-Z])/g, ' $1')}</span>
                                <span className="font-semibold text-[#111827] break-words">{String(v)}</span>
                              </div>
                            ))}
                        </div>

                      {(passportDoc || signatureDoc) && (
                        <div className="shrink-0 flex flex-wrap gap-3">
                          {passportDoc && (
                            <div className="w-full sm:w-44 p-3 rounded-xl bg-[#EFF6FF]/50 border border-sky-200 flex flex-col items-center gap-2 text-center">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#2563EB]">
                                Passport Photograph
                              </span>
                              {passportPreviewUrl ? (
                                <img
                                  src={passportPreviewUrl}
                                  alt="Customer passport photograph"
                                  className="w-24 h-28 object-cover rounded-lg border border-[#111827]/20 bg-white"
                                />
                              ) : (
                                <div className="w-24 h-28 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center text-[11px] text-slate-400">
                                  Loading...
                                </div>
                              )}
                              <div className="flex items-center gap-1.5 w-full justify-center">
                                <button
                                  type="button"
                                  disabled={busyDocId === `${passportDoc.id}:preview`}
                                  onClick={() => handleAdminDocAccess(passportDoc, true)}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] text-[11px] font-semibold text-[#2563EB] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  {busyDocId === `${passportDoc.id}:preview` && (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  )}
                                  <span>Full View</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyDocId === `${passportDoc.id}:download`}
                                  onClick={() => handleAdminDocAccess(passportDoc, false)}
                                  className="px-2.5 py-1 rounded-lg bg-[#2563EB] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  {busyDocId === `${passportDoc.id}:download` && (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  )}
                                  <span>Save</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {signatureDoc && (
                            <div className="w-full sm:w-44 p-3 rounded-xl bg-slate-50 border border-[#E5E7EB] flex flex-col items-center gap-2 text-center">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700">
                                Signature Specimen
                              </span>
                              {signaturePreviewUrl && signaturePreviewMime.startsWith('image/') ? (
                                <img
                                  src={signaturePreviewUrl}
                                  alt="Customer signature specimen"
                                  className="w-28 h-20 object-contain rounded-lg border border-slate-200 bg-white p-1"
                                />
                              ) : (
                                <div className="w-28 h-20 rounded-lg border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-[10px] text-slate-500 px-1">
                                  <FileText className="w-5 h-5 text-[#2563EB] mb-0.5" />
                                  <span className="truncate max-w-full">{signatureDoc.originalFileName}</span>
                                </div>
                              )}
                              <div className="flex items-center gap-1.5 w-full justify-center">
                                <button
                                  type="button"
                                  disabled={busyDocId === `${signatureDoc.id}:preview`}
                                  onClick={() => handleAdminDocAccess(signatureDoc, true)}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] text-[11px] font-semibold text-[#2563EB] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  {busyDocId === `${signatureDoc.id}:preview` && (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  )}
                                  <span>Preview</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyDocId === `${signatureDoc.id}:download`}
                                  onClick={() => handleAdminDocAccess(signatureDoc, false)}
                                  className="px-2.5 py-1 rounded-lg bg-[#2563EB] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  {busyDocId === `${signatureDoc.id}:download` && (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  )}
                                  <span>Save</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                      </div>
                    </div>
                  );
                })()}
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

                {/* 1. Automated Template PDF Generator (ONLY for automatic_pdf services — never for manual authority-issued certificates) */}
                {selectedApp.fulfilmentMethodSnapshot === 'automatic_pdf' && templates.length > 0 && (() => {
                  const selectedTpl = templates.find((t) => t.id === pdfTemplateOverride);
                  const isLgaExact = Boolean(
                    selectedTpl &&
                      (selectedTpl.id === 'tpl-lga-letter-of-identification' ||
                        selectedTpl.fieldMappings?.__layout_preset === 'lga_identification_exact')
                  );
                  const isNinSummaryExact = Boolean(
                    selectedTpl &&
                      (selectedTpl.id === 'tpl-nin-information-summary' ||
                        selectedTpl.fieldMappings?.__layout_preset === 'nin_information_summary_exact')
                  );
                  return (
                    <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <strong className="text-[#111827] block">
                            {isNinSummaryExact
                              ? 'Automated A4 Portrait NIN Information Summary PDF (Preview & Approve)'
                              : 'Automated A4 PDF Generation (Preserves Submission Date)'}
                          </strong>
                          <span className="text-[11px] text-slate-500">
                            {isNinSummaryExact
                              ? 'Populates Section A from verified customer entries, passport photo, Tracking ID, and the administrator-configured Issue Date. Section B renders strictly as a fixed template panel.'
                              : `Generates a formatted PDF from the Document Template using the applicant's submitted answers and submission date (${new Date(selectedApp.submittedAt || selectedApp.createdAt).toLocaleDateString()}).`}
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
                            disabled={previewingTemplatePdf || !pdfTemplateOverride}
                            onClick={handlePreviewTemplatePdf}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EFF6FF] border border-sky-200 text-[#0369A1] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {previewingTemplatePdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>Preview PDF</span>
                          </button>
                          <button
                            type="button"
                            disabled={generatingPdf || !pdfTemplateOverride}
                            onClick={handleGeneratePdfFromTemplate}
                            className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {generatingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                            <span>
                              {isNinSummaryExact
                                ? 'Approve & Generate Summary PDF'
                                : isLgaExact
                                ? 'Approve & Issue PDF'
                                : 'Generate Official PDF'}
                            </span>
                          </button>
                        </div>
                      </div>
                      {isNinSummaryExact && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 items-end">
                          <div>
                            <label className="block text-[11px] font-bold text-[#111827] mb-1">
                              Administrator-Configured Issue Date *
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="date"
                                value={pdfIssueDate}
                                onChange={(e) => setPdfIssueDate(e.target.value)}
                                className="flex-1 min-h-[38px] px-3 py-1.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaveConfiguredServiceIssueDate(selectedApp.affidavitServiceId, pdfIssueDate)
                                }
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-[#E5E7EB] text-[11px] font-bold text-[#111827] cursor-pointer whitespace-nowrap"
                              >
                                Save Default
                              </button>
                            </div>
                          </div>
                          <div className="sm:col-span-2 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                            <strong>Admin-Controlled Issue Date &amp; Fixed Layout:</strong> Customers do not enter Issue Date. Tracking ID (<span className="font-mono">{selectedApp.referenceNumber}</span>) and submitted NIN (<span className="font-mono">{pdfNinNumber || 'Missing'}</span>) populate Section A; Section B stays strictly fixed and blank/neutral.
                          </div>
                        </div>
                      )}
                      {isLgaExact && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
                          <div>
                            <label className="block text-[11px] font-bold text-[#111827] mb-1">
                              Header Council / LGA Name (Optional override)
                            </label>
                            <input
                              type="text"
                              value={pdfCouncilHeader}
                              onChange={(e) => setPdfCouncilHeader(e.target.value)}
                              placeholder="Defaults to applicant's submitted LGA"
                              className="w-full min-h-[38px] px-3 py-1.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#111827] mb-1">
                              Authorised Officer&apos;s Name (For Approval)
                            </label>
                            <input
                              type="text"
                              value={pdfOfficerName}
                              onChange={(e) => setPdfOfficerName(e.target.value)}
                              placeholder="Enter approving officer's full name"
                              className="w-full min-h-[38px] px-3 py-1.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#111827] mb-1">
                              Signing Title (Optional)
                            </label>
                            <input
                              type="text"
                              value={pdfSigningTitle}
                              onChange={(e) => setPdfSigningTitle(e.target.value)}
                              placeholder="Local Government Chairman / Secretary"
                              className="w-full min-h-[38px] px-3 py-1.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#111827] mb-1">
                              Issue Date (Optional — defaults to submission date)
                            </label>
                            <input
                              type="date"
                              value={pdfIssueDate}
                              onChange={(e) => setPdfIssueDate(e.target.value)}
                              className="w-full min-h-[38px] px-3 py-1.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 2. Universal Manual Processing & Digital Delivery Workspace */}
                {selectedApp.fulfilmentMethodSnapshot === 'manual_digital_delivery' && (() => {
                  const matchedSvc = services.find((s) => s.id === selectedApp.affidavitServiceId);
                  const configuredDeliveryFields = (matchedSvc?.deliveryFields || []).length > 0
                    ? [...(matchedSvc?.deliveryFields || [])].sort((a, b) => a.sortOrder - b.sortOrder)
                    : [
                        { id: 'fallback-pin', fieldKey: 'pin_token', label: 'PIN / Token / Code', fieldType: 'text' as const, isRequired: true, isSensitive: true, placement: 'right' as const, sortOrder: 1 },
                        { id: 'fallback-serial', fieldKey: 'serial_number', label: 'Serial Number', fieldType: 'text' as const, isRequired: false, isSensitive: true, placement: 'right' as const, sortOrder: 2 }
                      ];
                  const latestDelivery = selectedApp.manualDelivery;
                  return (
                    <div className="bg-white rounded-2xl border-2 border-[#38BDF8] p-4 sm:p-5 space-y-5 shadow-xs">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sky-100 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-[#0284C7]" />
                            <strong className="text-sm text-[#0F172A]">
                              Manual Processing &amp; Digital Delivery Workspace
                            </strong>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Enter verified credentials below. Drafts remain strictly hidden from the customer until you click{' '}
                            <strong>Approve &amp; Send Official Card</strong>.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                            {selectedApp.paymentReference ? `Paid (${selectedApp.paymentReference})` : 'Payment Verified / Waived'}
                          </span>
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-bold ${getRequestStatusStyle(selectedApp.status).badgeClass}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${getRequestStatusStyle(selectedApp.status).dotClass}`} />
                            Status: {selectedApp.status}
                          </span>
                          {latestDelivery && (
                            <span
                              className={`px-2.5 py-1 rounded-full border font-bold ${
                                latestDelivery.isApproved
                                  ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                                  : 'bg-amber-50 border-amber-200 text-amber-800'
                              }`}
                            >
                              {latestDelivery.isApproved
                                ? `Approved v${latestDelivery.version}`
                                : `Private Draft v${latestDelivery.version}`}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Configured Delivery Fields Input Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {configuredDeliveryFields.map((df) => {
                          const val = manualDeliveryValues[df.fieldKey] ?? '';
                          const updateVal = (v: string) =>
                            setManualDeliveryValues((prev) => ({ ...prev, [df.fieldKey]: v }));
                          return (
                            <div
                              key={df.id}
                              className={df.fieldType === 'textarea' ? 'sm:col-span-2' : ''}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <label className="font-bold text-[#111827] text-[11px]">
                                  {df.label} {df.isRequired && <span className="text-rose-600">*</span>}
                                </label>
                                <span className="text-[10px] text-slate-400 uppercase">
                                  Card: {df.placement}
                                  {df.isSensitive ? ' · Monospace' : ''}
                                </span>
                              </div>
                              {df.fieldType === 'textarea' ? (
                                <textarea
                                  rows={2}
                                  value={val}
                                  onChange={(e) => updateVal(e.target.value)}
                                  placeholder={df.placeholder || `Enter ${df.label}...`}
                                  className="w-full p-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                                />
                              ) : df.fieldType === 'select' && (df.options || []).length > 0 ? (
                                <select
                                  value={val}
                                  onChange={(e) => updateVal(e.target.value)}
                                  className="w-full min-h-[40px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                                >
                                  <option value="">-- Select {df.label} --</option>
                                  {(df.options || []).map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  type={
                                    df.fieldType === 'number'
                                      ? 'number'
                                      : df.fieldType === 'date'
                                      ? 'date'
                                      : df.fieldType === 'url'
                                      ? 'url'
                                      : 'text'
                                  }
                                  value={val}
                                  onChange={(e) => updateVal(e.target.value)}
                                  placeholder={df.placeholder || `Enter ${df.label}...`}
                                  className={`w-full min-h-[40px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden ${
                                    df.isSensitive ? 'font-mono font-bold text-[#0F172A]' : ''
                                  }`}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Instructions + Draft Status + Notes */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-[#111827] mb-1">
                            Customer Delivery Instructions (Shown on PDF Card Footer &amp; Email)
                          </label>
                          <textarea
                            rows={2}
                            value={manualInstructions}
                            onChange={(e) => setManualInstructions(e.target.value)}
                            placeholder="Clear usage steps for the customer (e.g. Visit portal, enter Serial Number and PIN)..."
                            className="w-full p-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#111827] mb-1">
                            Work-in-Progress Status (For Saving Drafts)
                          </label>
                          <select
                            value={manualDraftStatus}
                            onChange={(e) => setManualDraftStatus(e.target.value as AffidavitStatus)}
                            className="w-full min-h-[40px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl font-semibold focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          >
                            <option value="Awaiting Processing">Awaiting Processing</option>
                            <option value="Processing">Processing</option>
                            <option value="Ready for Approval">Ready for Approval</option>
                            <option value="Requires Correction">Requires Correction</option>
                            <option value="Rejected">Rejected</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#111827] mb-1">
                            Internal Processing Note (Private to Admins)
                          </label>
                          <input
                            type="text"
                            value={adminNotes}
                            onChange={(e) => setAdminNotes(e.target.value)}
                            placeholder="Internal batch / verification ref..."
                            className="w-full min-h-[40px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>

                        {(manualDraftStatus === 'Requires Correction' || manualDraftStatus === 'Correction Required') && (
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-bold text-rose-700 mb-1">
                              Correction Request Message for Customer
                            </label>
                            <textarea
                              rows={2}
                              value={correctionNote}
                              onChange={(e) => setCorrectionNote(e.target.value)}
                              placeholder="Explain what the customer needs to correct or re-upload..."
                              className="w-full p-2.5 bg-white border border-rose-200 rounded-xl"
                            />
                          </div>
                        )}
                      </div>

                      {/* Workspace Action Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-sky-100">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={savingManualDraft || approvingManual}
                            onClick={handleSaveManualDraft}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:bg-[#EFF6FF] text-[#111827] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {savingManualDraft ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 text-[#2563EB]" />}
                            <span>Save Draft ({manualDraftStatus})</span>
                          </button>

                          <button
                            type="button"
                            disabled={previewingManualPdf}
                            onClick={handlePreviewManualCardPdf}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#EFF6FF] border border-sky-200 hover:bg-sky-100 text-[#0369A1] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {previewingManualPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>Preview MenMex Card PDF</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {latestDelivery?.isApproved && (
                            <button
                              type="button"
                              disabled={resendingManualEmail}
                              onClick={handleResendManualEmail}
                              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-emerald-700 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {resendingManualEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                              <span>Resend Email</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={approvingManual || savingManualDraft}
                            onClick={handleApproveAndSendManualDelivery}
                            className="min-h-[40px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#2563EB] hover:opacity-95 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {approvingManual ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                            <span>
                              {latestDelivery?.isApproved
                                ? 'Re-Approve & Update Card + Email'
                                : 'Approve, Generate Card & Email Customer'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Delivery & Revision History */}
                      {(selectedApp.manualDeliveries || []).length > 0 && (
                        <div className="pt-3 border-t border-slate-100 space-y-2">
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                            <History className="w-3.5 h-3.5" />
                            <span>Delivery &amp; Revision History ({(selectedApp.manualDeliveries || []).length})</span>
                          </h4>
                          <div className="space-y-1.5">
                            {(selectedApp.manualDeliveries || []).map((dlv) => {
                              const dlvDoc = dlv.pdfDocumentId
                                ? (selectedApp.documents || []).find((d) => d.id === dlv.pdfDocumentId)
                                : undefined;
                              return (
                                <div
                                  key={dlv.id}
                                  className="p-2.5 rounded-xl bg-slate-50 border border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2 text-[11px]"
                                >
                                  <div className="space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-mono font-bold text-[#0F172A]">v{dlv.version}</span>
                                      <span
                                        className={`px-2 py-0.5 rounded font-bold ${
                                          dlv.isApproved
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-amber-100 text-amber-800'
                                        }`}
                                      >
                                        {dlv.isApproved ? 'Approved & Released' : 'Private Draft'}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded font-semibold ${
                                          dlv.emailStatus === 'sent'
                                            ? 'bg-sky-100 text-[#0369A1]'
                                            : dlv.emailStatus === 'logged'
                                            ? 'bg-slate-200 text-slate-700'
                                            : dlv.emailStatus === 'failed'
                                            ? 'bg-rose-100 text-rose-700'
                                            : 'bg-slate-100 text-slate-500'
                                        }`}
                                      >
                                        Email: {dlv.emailStatus}
                                        {dlv.emailRecipient ? ` (${dlv.emailRecipient})` : ''}
                                      </span>
                                    </div>
                                    <p className="text-slate-500">
                                      {dlv.isApproved
                                        ? `Approved by ${dlv.approvedByName || 'Admin'} · ${dlv.approvedAt ? new Date(dlv.approvedAt).toLocaleString() : ''}`
                                        : `Draft saved by ${dlv.createdByName || 'Admin'} · ${new Date(dlv.updatedAt).toLocaleString()}`}
                                      {dlv.emailError ? ` · Note: ${dlv.emailError}` : ''}
                                    </p>
                                  </div>
                                  {dlvDoc && (
                                    <button
                                      type="button"
                                      onClick={() => handleAdminDocAccess(dlvDoc, true)}
                                      className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] text-[#2563EB] font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>View Card PDF</span>
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 3. Digital Product / PIN / Serial / Token Delivery (Legacy Quick Form) */}
                {(selectedApp.fulfilmentMethodSnapshot === 'digital_product' ||
                  selectedApp.fulfilmentMethodSnapshot === 'external_service') && (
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

                {/* 4. Manual Authority-Issued Certificate / Processed Document Release Workspace */}
                {(selectedApp.fulfilmentMethodSnapshot || 'admin_processing') === 'admin_processing' && (() => {
                  const isNimcService =
                    selectedApp.affidavitServiceId === 'svc-nimc-nin-slip-processing' ||
                    /nimc|nin slip/i.test(selectedApp.affidavitTitleSnapshot || '');
                  return (
                  <div className="bg-white rounded-2xl border-2 border-emerald-200 p-4 sm:p-5 space-y-4 shadow-xs">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                          <strong className="text-sm text-[#0F172A]">
                            {isNimcService
                              ? 'NIMC NIN Slip Processing & Official Release'
                              : 'Manual Authority-Issued Document & Release'}
                          </strong>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 max-w-2xl">
                          {isNimcService
                            ? 'Use the MenMex Application Summary PDF above for intake review. Upload only the genuine NIMC-issued NIN slip without modifying its contents. Uploaded slips stay private until you preview and click Approve & Release.'
                            : 'Upload only the genuine, authorised document issued by the appropriate civil registration authority (PDF, JPG, or PNG, max 5MB). Uploaded files remain private until you preview and click Approve & Release Certificate.'}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          selectedApp.status === 'Completed' && selectedApp.finalDocument
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : selectedApp.finalDocument
                            ? 'bg-amber-50 border-amber-200 text-amber-800'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        {selectedApp.status === 'Completed' && selectedApp.finalDocument
                          ? 'Approved & Released'
                          : selectedApp.finalDocument
                          ? 'Uploaded — Pending Approval'
                          : 'Awaiting Upload'}
                      </span>
                    </div>

                    {/* Private Admin-Only Tax ID (Manual Entry — Never Auto-Generated or Customer Visible) */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-[#2563EB]" />
                          <span>Private Admin-Only Tax ID (Internal Record Only)</span>
                        </label>
                        <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                          Hidden from Customer &amp; PDF
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <input
                            type={showAdminTaxId ? 'text' : 'password'}
                            value={adminTaxId}
                            onChange={(e) => setAdminTaxId(e.target.value)}
                            placeholder="Manually enter Tax ID for internal admin reference..."
                            autoComplete="off"
                            className="w-full min-h-[38px] px-3 py-1.5 pr-10 bg-white border border-[#E5E7EB] rounded-xl font-mono text-xs focus:border-[#2563EB] focus:outline-hidden"
                          />
                          <button
                            type="button"
                            onClick={() => setShowAdminTaxId((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                            aria-label={showAdminTaxId ? 'Hide Tax ID' : 'Show Tax ID'}
                          >
                            {showAdminTaxId ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={savingTaxId}
                          onClick={handleSavePrivateTaxId}
                          className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {savingTaxId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                          <span>Save Tax ID</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        This value is entered manually by administrators only, never auto-generated, never sent to the applicant, and never embedded in PDFs.
                      </p>
                    </div>

                    {selectedApp.finalDocument && (
                      <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-bold text-[#111827] block truncate">
                            {selectedApp.finalDocument.originalFileName}
                          </span>
                          <span className="text-slate-600 text-[11px]">
                            {Math.max(1, Math.round(selectedApp.finalDocument.fileSize / 1024))} KB · Uploaded{' '}
                            {new Date(selectedApp.finalDocument.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleAdminDocAccess(selectedApp.finalDocument!, true)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-[#111827] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdminDocAccess(selectedApp.finalDocument!, false)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-[#111827] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span>Download</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={uploadingFinal}
                        onClick={() => finalFileInputRef.current?.click()}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {uploadingFinal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        <span>
                          {selectedApp.finalDocument
                            ? 'Replace Uploaded File'
                            : isNimcService
                            ? 'Upload Genuine NIMC-Issued Slip'
                            : 'Upload Authorised Certificate'}
                        </span>
                      </button>

                      {selectedApp.status === 'Completed' && selectedApp.finalDocument ? (
                        <button
                          type="button"
                          disabled={approvingRelease}
                          onClick={() => handleApproveReleaseCertificate(true)}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {approvingRelease ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                          <span>Resend Release Email</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={approvingRelease || !selectedApp.finalDocument}
                          onClick={() => handleApproveReleaseCertificate(false)}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {approvingRelease ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                          <span>{isNimcService ? 'Approve & Release NIMC Slip' : 'Approve & Release Certificate'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })()}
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

              {/* TWO-WAY EDITABLE NOTE EXCHANGE: Send Note / Info to Applicant -> Applicant Edits & Resends */}
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 sm:p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
                      <MessageSquare className="w-4 h-4" />
                      <span>Send Information / Editable Note to Applicant</span>
                    </h3>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Send details or a draft note after submission. When editable is enabled, the applicant can edit your note directly and send it back with an optional comment or attachment.
                    </p>
                  </div>
                  {(selectedApp.noteExchanges || []).filter((n) => n.status === 'returned_by_applicant').length > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                      {(selectedApp.noteExchanges || []).filter((n) => n.status === 'returned_by_applicant').length} Reply Received
                    </span>
                  )}
                </div>

                {/* Compose New Note Form */}
                <form onSubmit={handleSendApplicantNote} className="bg-white rounded-2xl border border-indigo-200 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-[#111827] mb-1">Note Heading / Title</label>
                      <input
                        type="text"
                        value={noteTitle}
                        onChange={(e) => setNoteTitle(e.target.value)}
                        placeholder={
                          services.find((s) => s.id === selectedApp.affidavitServiceId)?.revisionNoteLabel ||
                          'e.g. Confirm Details / Draft Note to Edit'
                        }
                        className="w-full min-h-[40px] px-3 py-2 bg-slate-50 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-indigo-500 focus:outline-hidden"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-[#111827] mb-1">
                        Message / Information Text (Applicant can edit this exact text if checked below)
                      </label>
                      <textarea
                        rows={3}
                        value={noteContent}
                        onChange={(e) => setNoteContent(e.target.value)}
                        placeholder="Write the note, draft information, or corrections you want the applicant to review, edit, and send back..."
                        className="w-full p-3 bg-slate-50 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-indigo-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <label className="inline-flex items-center gap-1.5 font-semibold text-[#111827] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={noteEditable}
                        onChange={(e) => setNoteEditable(e.target.checked)}
                        className="accent-indigo-600"
                      />
                      <span>Allow applicant to edit &amp; send back</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold text-[#111827] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={noteMarkAwaitingInfo}
                        onChange={(e) => setNoteMarkAwaitingInfo(e.target.checked)}
                        className="accent-indigo-600"
                      />
                      <span>Set status to Awaiting Additional Information</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold text-[#111827] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={noteNotifyCustomer}
                        onChange={(e) => setNoteNotifyCustomer(e.target.checked)}
                        className="accent-indigo-600"
                      />
                      <span>Email applicant notification</span>
                    </label>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={sendingNote}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {sendingNote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>Send Note to Applicant</span>
                    </button>
                  </div>
                </form>

                {/* Exchange History */}
                {(selectedApp.noteExchanges || []).length > 0 && (
                  <div className="space-y-3">
                    {(selectedApp.noteExchanges || []).map((item) => {
                      const attachDoc = item.applicantAttachmentDocId
                        ? (selectedApp.documents || []).find((d) => d.id === item.applicantAttachmentDocId) || null
                        : null;
                      return (
                        <div
                          key={item.id}
                          className={`rounded-2xl border p-4 space-y-2.5 bg-white ${
                            item.status === 'returned_by_applicant'
                              ? 'border-emerald-300'
                              : item.status === 'acknowledged'
                              ? 'border-slate-200'
                              : 'border-amber-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="text-[#111827]">{item.title || 'Note to Applicant'}</strong>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  item.status === 'returned_by_applicant'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : item.status === 'acknowledged'
                                    ? 'bg-slate-100 text-slate-700'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {item.status === 'returned_by_applicant'
                                  ? 'Edited & Returned by Applicant'
                                  : item.status === 'acknowledged'
                                  ? 'Reviewed'
                                  : item.editableByApplicant
                                  ? 'Waiting for Applicant Edit'
                                  : 'Sent (Read-only)'}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-mono-nums">
                              Sent {new Date(item.sentAt).toLocaleString()}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                              <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                                Original Sent by Admin ({item.sentByName})
                              </span>
                              <p className="whitespace-pre-wrap text-[#111827]">{item.content}</p>
                            </div>

                            {item.status !== 'sent_to_applicant' && (
                              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                                <span className="text-[10px] font-bold uppercase text-emerald-800 block mb-1">
                                  Edited &amp; Sent Back by Applicant
                                  {item.respondedAt ? ` (${new Date(item.respondedAt).toLocaleString()})` : ''}
                                </span>
                                <p className="whitespace-pre-wrap text-[#111827] font-medium">
                                  {item.applicantEditedContent || item.content}
                                </p>
                                {item.applicantNote && (
                                  <p className="mt-1.5 pt-1.5 border-t border-emerald-200 text-[11px] text-emerald-900">
                                    <strong>Applicant comment:</strong> {item.applicantNote}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>

                          {attachDoc && (
                            <div className="p-2.5 rounded-xl bg-[#EFF6FF]/60 border border-sky-200 flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[#111827] truncate">
                                Attachment: {attachDoc.originalFileName}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleAdminDocAccess(attachDoc, true)}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] text-[#2563EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Preview</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAdminDocAccess(attachDoc, false)}
                                  className="px-2.5 py-1 rounded-lg bg-[#2563EB] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Save</span>
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                            {item.status === 'returned_by_applicant' && (
                              <button
                                type="button"
                                disabled={updatingNoteId === item.id}
                                onClick={() => handleAcknowledgeNote(item.id)}
                                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Mark Reviewed</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={updatingNoteId === item.id}
                              onClick={() => handleDeleteNote(item.id)}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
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

                {(nextStatus === 'Correction Required' ||
                  nextStatus === 'Requires Correction' ||
                  nextStatus === 'Awaiting Supporting Documents' ||
                  nextStatus === 'Awaiting Additional Information') && (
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
                const rowStatusStyle = getRequestStatusStyle(app.status);
                const rowAttr = getAttributionSummary(app);
                return (
                  <div
                    key={app.id}
                    className={`bg-white rounded-2xl border border-[#E5E7EB] hover:border-[#38BDF8] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${rowStatusStyle.rowAccentClass}`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-nums text-xs font-extrabold text-[#2563EB] bg-[#EFF6FF] px-2.5 py-0.5 rounded-md">
                          {app.referenceNumber}
                        </span>
                        <h3 className="text-sm font-bold text-[#111827] truncate">
                          {app.affidavitTitleSnapshot}
                        </h3>
                        {(app.noteExchanges || []).some((n) => n.status === 'returned_by_applicant') && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                            Applicant Reply Received
                          </span>
                        )}
                        {!(app.noteExchanges || []).some((n) => n.status === 'returned_by_applicant') &&
                          (app.noteExchanges || []).some((n) => n.status === 'sent_to_applicant') && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold">
                              Note Sent
                            </span>
                          )}
                      </div>
                      <p className="text-xs text-slate-600">
                        Applicant: <strong className="text-[#111827]">{fullName}</strong> ·{' '}
                        {snap.phoneNumber || app.userPhone || 'No phone'} ·{' '}
                        <span className="font-mono-nums">{new Date(app.createdAt).toLocaleDateString()}</span>
                      </p>
                      {rowAttr.hasAny && (
                        <p className="text-[11px] font-semibold text-slate-700">
                          {rowAttr.compactText}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${rowStatusStyle.badgeClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${rowStatusStyle.dotClass}`} />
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

              {/* Service Card Picture (Replaces Blue Number Square) */}
              <div className="p-4 rounded-2xl bg-[#EFF6FF]/60 border border-sky-200 flex flex-col sm:flex-row sm:items-center gap-4">
                <ServiceCardVisual
                  imageUrl={editingService.imageUrl}
                  numberOrder={editingService.numberOrder}
                  title={editingService.title || 'Service preview'}
                  sizeClass="w-16 h-16"
                  textClass="text-base"
                />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="text-xs font-bold text-[#111827]">Service Card Picture</div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Upload a picture to replace the blue number badge ({String(editingService.numberOrder).padStart(2, '0')}) on customer cards. Accepts JPG, PNG, or WEBP (max 5MB).
                  </p>
                  <input
                    ref={serviceImageInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = '';
                      void handleSelectServiceImage(f);
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={uploadingServiceImage}
                      onClick={() => serviceImageInputRef.current?.click()}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 border border-[#38BDF8] text-[#1D4ED8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {uploadingServiceImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5" />
                      )}
                      <span>{editingService.imageUrl ? 'Change Picture' : 'Upload Picture'}</span>
                    </button>
                    {editingService.imageUrl && (
                      <button
                        type="button"
                        disabled={uploadingServiceImage}
                        onClick={() => void handleRemoveServiceImage()}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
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
                      <div className="space-y-3">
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
                        <div>
                          <label className="block font-bold text-[#111827] mb-1">
                            Configured Issue Date (Admin-Controlled on Generated PDF)
                          </label>
                          <input
                            type="date"
                            value={editingService.configuredIssueDate || ''}
                            onChange={(e) =>
                              setEditingService({ ...editingService, configuredIssueDate: e.target.value })
                            }
                            className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#E5E7EB] rounded-xl font-semibold focus:border-[#2563EB] focus:outline-hidden"
                          />
                          <p className="text-[11px] text-slate-600 mt-1">
                            When set, generated PDFs retrieve this Issue Date directly from backend configuration (customers cannot edit or enter Issue Date).
                          </p>
                        </div>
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

                  {editingService.fulfilmentMethod === 'manual_digital_delivery' && (
                    <div className="pt-3 border-t border-sky-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-[#0F172A] uppercase tracking-wider">
                            Configurable Delivery Output Fields ({(editingService.deliveryFields || []).length})
                          </h4>
                          <p className="text-[11px] text-slate-600">
                            Define the exact fields admins fill out during manual processing and render onto the horizontal MenMex Card PDF.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const current = editingService.deliveryFields || [];
                            const next: DeliveryFieldConfig = {
                              id: `dlv-${Date.now()}-${current.length + 1}`,
                              fieldKey: `delivery_field_${current.length + 1}`,
                              label: 'New Delivery Field',
                              fieldType: 'text',
                              placeholder: '',
                              options: [],
                              isRequired: true,
                              isSensitive: false,
                              placement: 'right',
                              sortOrder: current.length + 1
                            };
                            setEditingService({ ...editingService, deliveryFields: [...current, next] });
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white border border-sky-300 text-[#0284C7] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Delivery Field</span>
                        </button>
                      </div>

                      {/* Optional Preset Helpers for Quick Configuration */}
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-semibold text-slate-500">Quick Presets:</span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingService({
                              ...editingService,
                              deliveryFields: [
                                { id: 'p-ey', fieldKey: 'exam_year', label: 'Examination Year', fieldType: 'text', placeholder: 'e.g. 2026', isRequired: true, isSensitive: false, placement: 'left', sortOrder: 1 },
                                { id: 'p-et', fieldKey: 'exam_type', label: 'Examination Type', fieldType: 'text', placeholder: 'e.g. NECO SSCE Internal', isRequired: true, isSensitive: false, placement: 'left', sortOrder: 2 },
                                { id: 'p-pin', fieldKey: 'pin_token', label: 'Result Checker Token / PIN', fieldType: 'text', placeholder: 'e.g. 883920194812', isRequired: true, isSensitive: true, placement: 'right', sortOrder: 3 },
                                { id: 'p-ser', fieldKey: 'serial_number', label: 'Card Serial Number', fieldType: 'text', placeholder: 'e.g. NEC-2026-00921', isRequired: true, isSensitive: true, placement: 'right', sortOrder: 4 }
                              ]
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-[#2563EB] font-semibold cursor-pointer"
                        >
                          + Exam Checker PIN / Token Set
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingService({
                              ...editingService,
                              deliveryFields: [
                                { id: 'p-ref', fieldKey: 'official_reference', label: 'Official Confirmation / Code', fieldType: 'text', placeholder: 'e.g. VER-2026-881', isRequired: true, isSensitive: true, placement: 'right', sortOrder: 1 },
                                { id: 'p-url', fieldKey: 'portal_url', label: 'Official Portal URL', fieldType: 'url', placeholder: 'https://...', isRequired: false, isSensitive: false, placement: 'right', sortOrder: 2 },
                                { id: 'p-rem', fieldKey: 'official_remarks', label: 'Processing Remarks', fieldType: 'textarea', placeholder: 'Summary notes...', isRequired: false, isSensitive: false, placement: 'footer', sortOrder: 3 }
                              ]
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-[#2563EB] font-semibold cursor-pointer"
                        >
                          + Digital Credential / Portal Set
                        </button>
                      </div>

                      {(editingService.deliveryFields || []).length === 0 ? (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                          Add at least one delivery field above (e.g. PIN/Token, Serial Number, Reference Code) so admins can fulfil paid orders.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {(editingService.deliveryFields || []).map((df, dIdx) => (
                            <div
                              key={df.id}
                              className="p-3 rounded-xl bg-white border border-[#E5E7EB] space-y-2"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <input
                                  type="text"
                                  value={df.label}
                                  onChange={(e) => {
                                    const copy = [...(editingService.deliveryFields || [])];
                                    copy[dIdx] = { ...df, label: e.target.value };
                                    setEditingService({ ...editingService, deliveryFields: copy });
                                  }}
                                  placeholder="Field Label (e.g. PIN / Token)"
                                  className="sm:col-span-4 px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-semibold"
                                />
                                <input
                                  type="text"
                                  value={df.fieldKey}
                                  onChange={(e) => {
                                    const copy = [...(editingService.deliveryFields || [])];
                                    copy[dIdx] = {
                                      ...df,
                                      fieldKey: e.target.value.toLowerCase().replace(/[^a-z0-9_]+/g, '_')
                                    };
                                    setEditingService({ ...editingService, deliveryFields: copy });
                                  }}
                                  placeholder="field_key"
                                  className="sm:col-span-3 px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono"
                                />
                                <select
                                  value={df.fieldType}
                                  onChange={(e) => {
                                    const copy = [...(editingService.deliveryFields || [])];
                                    copy[dIdx] = {
                                      ...df,
                                      fieldType: e.target.value as DeliveryFieldInputType
                                    };
                                    setEditingService({ ...editingService, deliveryFields: copy });
                                  }}
                                  className="sm:col-span-2 px-2 py-1.5 border border-[#E5E7EB] rounded-lg font-semibold"
                                >
                                  <option value="text">Text</option>
                                  <option value="textarea">Multi-line</option>
                                  <option value="number">Number</option>
                                  <option value="date">Date</option>
                                  <option value="select">Dropdown</option>
                                  <option value="url">URL</option>
                                </select>
                                <select
                                  value={df.placement}
                                  onChange={(e) => {
                                    const copy = [...(editingService.deliveryFields || [])];
                                    copy[dIdx] = {
                                      ...df,
                                      placement: e.target.value as DeliveryFieldConfig['placement']
                                    };
                                    setEditingService({ ...editingService, deliveryFields: copy });
                                  }}
                                  className="sm:col-span-2 px-2 py-1.5 border border-[#E5E7EB] rounded-lg font-semibold"
                                  title="Card Column Placement"
                                >
                                  <option value="right">Right (Credentials)</option>
                                  <option value="left">Left (Details)</option>
                                  <option value="footer">Footer Notes</option>
                                </select>
                                <div className="sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingService({
                                        ...editingService,
                                        deliveryFields: (editingService.deliveryFields || [])
                                          .filter((_, i) => i !== dIdx)
                                          .map((item, i) => ({ ...item, sortOrder: i + 1 }))
                                      })
                                    }
                                    className="p-1.5 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                                    aria-label="Delete delivery field"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <div className="flex flex-wrap items-center gap-3">
                                  <label className="inline-flex items-center gap-1 cursor-pointer font-semibold">
                                    <input
                                      type="checkbox"
                                      checked={df.isRequired}
                                      onChange={(e) => {
                                        const copy = [...(editingService.deliveryFields || [])];
                                        copy[dIdx] = { ...df, isRequired: e.target.checked };
                                        setEditingService({ ...editingService, deliveryFields: copy });
                                      }}
                                      className="accent-[#2563EB]"
                                    />
                                    <span>Required to Approve</span>
                                  </label>
                                  <label className="inline-flex items-center gap-1 cursor-pointer font-semibold">
                                    <input
                                      type="checkbox"
                                      checked={df.isSensitive}
                                      onChange={(e) => {
                                        const copy = [...(editingService.deliveryFields || [])];
                                        copy[dIdx] = { ...df, isSensitive: e.target.checked };
                                        setEditingService({ ...editingService, deliveryFields: copy });
                                      }}
                                      className="accent-[#2563EB]"
                                    />
                                    <span>Highlight as Credential / PIN (Monospace Box)</span>
                                  </label>
                                </div>
                                {df.fieldType === 'select' && (
                                  <input
                                    type="text"
                                    value={(df.options || []).join(', ')}
                                    onChange={(e) => {
                                      const copy = [...(editingService.deliveryFields || [])];
                                      copy[dIdx] = {
                                        ...df,
                                        options: e.target.value.split(',').map((o) => o.trim()).filter(Boolean)
                                      };
                                      setEditingService({ ...editingService, deliveryFields: copy });
                                    }}
                                    placeholder="Dropdown options (comma separated)"
                                    className="flex-1 min-w-[200px] px-2.5 py-1 border border-[#E5E7EB] rounded-lg"
                                  />
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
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
                    const optionalList = editingService.optionalCustomerFields || [];
                    const isOptional = optionalList.includes(item.key);
                    return (
                      <div
                        key={item.key}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-2 ${
                          checked
                            ? 'bg-white border-[#2563EB] text-[#2563EB]'
                            : 'bg-slate-50 border-[#E5E7EB] text-slate-600'
                        }`}
                      >
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...editingService.requiredCustomerFields, item.key]
                                : editingService.requiredCustomerFields.filter((k) => k !== item.key);
                              const nextOpt = e.target.checked
                                ? optionalList
                                : optionalList.filter((k) => k !== item.key);
                              setEditingService({
                                ...editingService,
                                requiredCustomerFields: next,
                                optionalCustomerFields: nextOpt
                              });
                            }}
                            className="accent-[#2563EB]"
                          />
                          <span>{item.label}</span>
                        </label>
                        {checked && item.key !== 'middleName' && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextOpt = isOptional
                                ? optionalList.filter((k) => k !== item.key)
                                : [...optionalList, item.key];
                              setEditingService({ ...editingService, optionalCustomerFields: nextOpt });
                            }}
                            className={`text-[10px] px-1.5 py-0.5 rounded cursor-pointer ${
                              isOptional
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-sky-50 text-sky-700'
                            }`}
                          >
                            {isOptional ? 'Optional' : 'Required'}
                          </button>
                        )}
                      </div>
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
                  <div key={dIdx} className="space-y-2 bg-white p-2.5 rounded-xl border border-[#E5E7EB]">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <input
                        type="text"
                        value={docSlot.requiredWhenFieldKey || ''}
                        onChange={(e) => {
                          const copy = [...(editingService.requiredDocumentTypes || [])];
                          copy[dIdx] = {
                            ...docSlot,
                            requiredWhenFieldKey: e.target.value.trim() || undefined
                          };
                          setEditingService({ ...editingService, requiredDocumentTypes: copy });
                        }}
                        placeholder="Optional: Require only when field_key equals..."
                        className="px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono bg-slate-50"
                      />
                      <input
                        type="text"
                        value={docSlot.requiredWhenEquals || ''}
                        onChange={(e) => {
                          const copy = [...(editingService.requiredDocumentTypes || [])];
                          copy[dIdx] = {
                            ...docSlot,
                            requiredWhenEquals: e.target.value || undefined
                          };
                          setEditingService({ ...editingService, requiredDocumentTypes: copy });
                        }}
                        placeholder="Matching answer value (e.g. Certificate Replacement / Reissue)"
                        className="px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg bg-slate-50"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Dedicated System Field: WhatsApp Contact Configuration */}
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp Contact</span>
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Display the dedicated WhatsApp Number system field on this service&apos;s application form.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editingService.whatsappContactEnabled ?? true}
                    aria-label="Toggle WhatsApp Contact field"
                    onClick={() =>
                      setEditingService({
                        ...editingService,
                        whatsappContactEnabled: !(editingService.whatsappContactEnabled ?? true)
                      })
                    }
                    className={`min-h-[34px] px-3.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer shrink-0 ${
                      (editingService.whatsappContactEnabled ?? true)
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-600 border-[#E5E7EB] hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        (editingService.whatsappContactEnabled ?? true) ? 'bg-white' : 'bg-slate-400'
                      }`}
                    />
                    <span>{(editingService.whatsappContactEnabled ?? true) ? 'ON' : 'OFF'}</span>
                  </button>
                </div>

                {(editingService.whatsappContactEnabled ?? true) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-200/80">
                    <span className="text-xs font-semibold text-[#111827]">Field Requirement</span>
                    <div className="inline-flex rounded-xl border border-emerald-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingService({ ...editingService, whatsappContactRequired: false })
                        }
                        className={`min-h-[32px] px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          !editingService.whatsappContactRequired
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 hover:text-[#111827]'
                        }`}
                      >
                        Optional
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingService({ ...editingService, whatsappContactRequired: true })
                        }
                        className={`min-h-[32px] px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          editingService.whatsappContactRequired
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 hover:text-[#111827]'
                        }`}
                      >
                        Required
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Applicant Revision & Editable Note Exchange Option */}
              <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-indigo-900 uppercase tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Applicant Revision &amp; Editable Note Exchange</span>
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Enable sending notes or information to applicants after submission so they can edit your note and send it back.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 font-bold text-indigo-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingService.allowApplicantRevisionNotes ?? true}
                      onChange={(e) =>
                        setEditingService({
                          ...editingService,
                          allowApplicantRevisionNotes: e.target.checked
                        })
                      }
                      className="accent-indigo-600"
                    />
                    <span>Enable Editable Notes</span>
                  </label>
                </div>
                {(editingService.allowApplicantRevisionNotes ?? true) && (
                  <div>
                    <label className="block font-semibold text-[#111827] mb-1">
                      Default Note Heading Shown to Applicants
                    </label>
                    <input
                      type="text"
                      value={editingService.revisionNoteLabel || ''}
                      onChange={(e) =>
                        setEditingService({
                          ...editingService,
                          revisionNoteLabel: e.target.value
                        })
                      }
                      placeholder="Information / Note for Applicant to Review & Edit"
                      className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-indigo-200 rounded-xl focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>
                )}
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
                                const oldKey = fld.fieldKey;
                                const newKey = e.target.value.toLowerCase().replace(/[^a-z0-9_]+/g, '_');
                                const copy = editingFields.map((item, i) => {
                                  if (i === idx) {
                                    return { ...item, fieldKey: newKey };
                                  }
                                  if (
                                    oldKey &&
                                    newKey &&
                                    item.validationRules?.dependentConfig?.parentFieldKey === oldKey
                                  ) {
                                    return {
                                      ...item,
                                      validationRules: {
                                        ...item.validationRules,
                                        dependentConfig: {
                                          ...item.validationRules.dependentConfig,
                                          parentFieldKey: newKey
                                        }
                                      }
                                    };
                                  }
                                  return item;
                                });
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
                            {(() => {
                              const activeDep = getActiveDependentConfig(fld);
                              const usesMapped = activeDep && hasConfiguredOptionMappings(activeDep);
                              return (
                                <>
                                  <label className="text-[11px] text-slate-500 block">
                                    {usesMapped
                                      ? 'Default / Fallback Choices (optional — linked options below take priority)'
                                      : 'Choices / Options (comma separated)'}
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
                                    placeholder={
                                      usesMapped
                                        ? 'Managed by "Link to Another Question" mappings below'
                                        : 'Option 1, Option 2, Option 3'
                                    }
                                    className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg"
                                  />
                                </>
                              );
                            })()}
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
                        <DependentQuestionEditor
                          field={fld}
                          fieldIndex={idx}
                          allFields={editingFields}
                          onChange={(nextFld) => {
                            const copy = [...editingFields];
                            copy[idx] = nextFld;
                            setEditingFields(copy);
                          }}
                        />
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
                      <div className="flex items-center gap-3 min-w-0">
                        <ServiceCardVisual
                          imageUrl={svc.imageUrl}
                          numberOrder={svc.numberOrder}
                          title={svc.title}
                          sizeClass="w-10 h-10"
                          textClass="text-xs"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-nums text-[11px] font-bold text-[#2563EB]">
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

      {/* SECURE DOCUMENT PREVIEW MODAL (PDF Canvas + Image Zoom + Text + Download) */}
      <DocumentPreviewModal
        preview={previewUrl}
        onClose={() => setPreviewUrl(null)}
      />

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
