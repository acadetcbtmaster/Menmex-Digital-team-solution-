import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { openPaystackInline } from '../utils/paystackInline.ts';
import { ServiceCardVisual } from '../components/ServiceCardVisual.tsx';
import {
  collectDescendantKeys,
  getActiveDependentConfig,
  getDependentInactiveReason,
  getEffectiveFieldOptions,
  hasConfiguredOptionMappings,
  isDependentFieldActive,
  isOptionFieldType
} from '../utils/dependentFields.ts';
import { formatWhatsAppForStorage, isValidWhatsAppNumber } from '../utils/whatsapp.ts';
import type {
  AffidavitApplicationRecord,
  AffidavitDocumentRecord,
  AffidavitFieldConfig,
  AffidavitPaymentRecord,
  AffidavitServiceRecord,
  CommonCustomerFieldKey,
  CustomerAffidavitProfile
} from '../types/affidavit.ts';
import type { DocumentCategoryRecord } from '../types/attestation.ts';
import {
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Check,
  CheckCircle2,
  CreditCard,
  Edit3,
  ExternalLink,
  FileCheck2,
  Info,
  Loader2,
  Lock,
  MessageCircle,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck
} from 'lucide-react';

interface CustomerFieldMeta {
  key: CommonCustomerFieldKey;
  label: string;
  type: 'text' | 'date' | 'select' | 'tel' | 'email' | 'textarea';
  placeholder?: string;
  required?: boolean;
  options?: string[];
  colSpan?: 2;
}

const CUSTOMER_FIELD_DEFINITIONS: Record<CommonCustomerFieldKey, CustomerFieldMeta> = {
  firstName: { key: 'firstName', label: 'First Name', type: 'text', placeholder: 'Enter first name', required: true },
  middleName: { key: 'middleName', label: 'Middle Name (Optional)', type: 'text', placeholder: 'Optional middle name', required: false },
  surname: { key: 'surname', label: 'Surname / Last Name', type: 'text', placeholder: 'Enter surname', required: true },
  dateOfBirth: { key: 'dateOfBirth', label: 'Date of Birth', type: 'date', required: true },
  gender: { key: 'gender', label: 'Gender', type: 'select', options: ['Male', 'Female', 'Other'], required: true },
  maritalStatus: { key: 'maritalStatus', label: 'Marital Status', type: 'select', options: ['Single', 'Married', 'Divorced', 'Widowed'], required: true },
  occupation: { key: 'occupation', label: 'Occupation / Profession', type: 'text', placeholder: 'e.g., Student / Engineer / Trader', required: true },
  phoneNumber: { key: 'phoneNumber', label: 'Phone Number', type: 'tel', placeholder: 'e.g., 08031234567', required: true },
  email: { key: 'email', label: 'Email Address', type: 'email', placeholder: 'applicant@example.com', required: true },
  residentialAddress: { key: 'residentialAddress', label: 'Current Residential Address', type: 'textarea', placeholder: 'House number, street, city, state', required: true, colSpan: 2 },
  nationality: { key: 'nationality', label: 'Nationality', type: 'text', placeholder: 'e.g., Nigerian', required: true },
  stateOfOrigin: { key: 'stateOfOrigin', label: 'State of Origin', type: 'text', placeholder: 'e.g., Kogi State', required: true },
  lga: { key: 'lga', label: 'Local Government Area (LGA)', type: 'text', placeholder: 'e.g., Lokoja', required: true },
  townOfOrigin: { key: 'townOfOrigin', label: 'Town / Village of Origin', type: 'text', placeholder: 'Enter hometown', required: true },
  idType: { key: 'idType', label: 'Identification Type', type: 'select', options: ['NIN', 'National Voter Card', 'Driver Licence', 'International Passport', 'Student ID'], required: true },
  idNumber: { key: 'idNumber', label: 'Identification Number', type: 'text', placeholder: 'Enter ID number', required: true },
  passportPhoto: { key: 'passportPhoto', label: 'Passport Photograph', type: 'text', required: false },
  signature: { key: 'signature', label: 'Applicant Signature Specimen', type: 'text', required: false }
};

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

function getProfileValue(profile: Partial<CustomerAffidavitProfile>, key: CommonCustomerFieldKey): string {
  if (key === 'passportPhoto') return profile.passportPhotoDocId || '';
  if (key === 'signature') return profile.signatureDocId || '';
  return String((profile as any)[key] || '');
}

export const AffidavitServicesView: React.FC<{ embeddedInPortal?: boolean; onFinishedPortal?: () => void }> = ({
  embeddedInPortal = false,
  onFinishedPortal
}) => {
  const {
    studentUser,
    studentLogout,
    authFetch,
    goBack,
    setActiveTab,
    selectedAffidavitIdOrSlug,
    setSelectedAffidavitIdOrSlug,
    editingAffidavitAppId,
    setEditingAffidavitAppId,
    setPostLoginTab,
    pendingAffidavitPaymentRef,
    setPendingAffidavitPaymentRef
  } = useApp();

  // Catalog state
  const [services, setServices] = useState<AffidavitServiceRecord[]>([]);
  const [categories, setCategories] = useState<DocumentCategoryRecord[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [docCategoryFilter, setDocCategoryFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');

  // Gateway & payment gate state
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [paystackPublicKey, setPaystackPublicKey] = useState('');
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [paymentRequired, setPaymentRequired] = useState(false);
  const [verifiedPayment, setVerifiedPayment] = useState<AffidavitPaymentRecord | null>(null);
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [verifyingRefInput, setVerifyingRefInput] = useState('');
  const [paymentStatusNotice, setPaymentStatusNotice] = useState<string | null>(null);

  // Selected service & wizard state
  const [selectedService, setSelectedService] = useState<AffidavitServiceRecord | null>(null);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [profileLoadedFromSaved, setProfileLoadedFromSaved] = useState(false);

  const [customerInfo, setCustomerInfo] = useState<Partial<CustomerAffidavitProfile>>({
    nationality: 'Nigerian',
    idType: 'NIN'
  });
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [uploadedDocs, setUploadedDocs] = useState<AffidavitDocumentRecord[]>([]);
  const [declarationConfirmed, setDeclarationConfirmed] = useState(false);

  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [savingStep, setSavingStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [submittedApp, setSubmittedApp] = useState<AffidavitApplicationRecord | null>(null);

  const passportInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);
  const [passportPreviewUrl, setPassportPreviewUrl] = useState<string | null>(null);

  const loadCatalogue = async () => {
    setLoadingCatalog(true);
    try {
      const res = await fetch('/api/affidavits/services');
      const json = await res.json();
      if (json.success && Array.isArray(json.services)) {
        setServices(json.services);
      }
      if (Array.isArray(json.categories)) {
        setCategories(json.categories);
      }
      if (json.gateway) {
        setGatewayConfigured(Boolean(json.gateway.configured));
        setPaystackPublicKey(json.gateway.publicKey || '');
      }
    } catch {
      setErrorBanner('Could not load official services catalogue. Please refresh.');
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    loadCatalogue();
  }, []);

  // Load saved customer profile whenever authenticated
  useEffect(() => {
    if (!studentUser) return;
    (async () => {
      try {
        const res = await authFetch('/api/affidavits/customer-profile');
        const json = await res.json();
        if (json.success && json.profile) {
          setCustomerInfo(json.profile);
          const hasSaved = Boolean(json.profile.surname || json.profile.residentialAddress || json.profile.idNumber);
          setProfileLoadedFromSaved(hasSaved);
        }
      } catch {
        // ignore
      }
    })();
  }, [studentUser?.id]);

  // Live authenticated preview of customer's uploaded passport photograph
  useEffect(() => {
    const docId = customerInfo.passportPhotoDocId;
    if (!studentUser || !docId) {
      setPassportPreviewUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const res = await authFetch(`/api/affidavits/documents/${docId}/download?inline=1`);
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
  }, [studentUser?.id, customerInfo.passportPhotoDocId]);

  // Auto-open pre-selected affidavit (e.g., returning from login) or Correction Required edit mode
  useEffect(() => {
    if (loadingCatalog || services.length === 0) return;

    if (editingAffidavitAppId && studentUser) {
      (async () => {
        try {
          const res = await authFetch(`/api/affidavits/applications/${editingAffidavitAppId}`);
          const json = await res.json();
          if (json.success && json.application) {
            const app: AffidavitApplicationRecord = json.application;
            const svc = services.find((s) => s.id === app.affidavitServiceId) || null;
            if (svc) {
              setSelectedService(svc);
              setCustomerInfo({
                ...(app.customerInfoSnapshot || {}),
                whatsappNumber: app.whatsappNumber || app.customerInfoSnapshot?.whatsappNumber || ''
              });
              const nextAns: Record<string, string> = {};
              for (const a of app.answers || []) {
                nextAns[a.fieldKey] = a.fieldValue;
              }
              setAnswersMap(nextAns);
              setUploadedDocs((app.documents || []).filter((d) => !d.isFinalProcessed));
              setDeclarationConfirmed(Boolean(app.declarationConfirmed));
              setWizardStep(1);
            }
          }
        } catch {
          // ignore
        }
      })();
      return;
    }

    if (selectedAffidavitIdOrSlug) {
      const match = services.find(
        (s) => s.id === selectedAffidavitIdOrSlug || s.slug === selectedAffidavitIdOrSlug
      );
      if (match) {
        setSelectedService(match);
        setSelectedAffidavitIdOrSlug(null);
      }
    }
  }, [loadingCatalog, services, selectedAffidavitIdOrSlug, editingAffidavitAppId, studentUser?.id]);

  const categoryGroups = useMemo(() => {
    const base =
      docCategoryFilter === 'All'
        ? services
        : services.filter((s) => (s.categoryId || 'cat-affidavits-attestations') === docCategoryFilter);
    const groups = Array.from(new Set(base.map((s) => s.categoryGroup))).filter(Boolean);
    return ['All', ...groups];
  }, [services, docCategoryFilter]);

  const filteredServices = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return services.filter((svc) => {
      const matchDocCat =
        docCategoryFilter === 'All' || (svc.categoryId || 'cat-affidavits-attestations') === docCategoryFilter;
      const matchGroup = categoryFilter === 'All' || svc.categoryGroup === categoryFilter;
      const matchQuery =
        !q ||
        svc.title.toLowerCase().includes(q) ||
        svc.description.toLowerCase().includes(q) ||
        svc.categoryGroup.toLowerCase().includes(q) ||
        String(svc.numberOrder) === q;
      return matchDocCat && matchGroup && matchQuery;
    });
  }, [services, searchTerm, categoryFilter, docCategoryFilter]);

  const checkAvailablePayment = async (svc: AffidavitServiceRecord) => {
    const svcRequiresPay = Boolean(svc.paymentRequired) && Number(svc.feeNgn || 0) > 0;
    setPaymentRequired(svcRequiresPay);
    if (!studentUser || !svcRequiresPay) {
      setVerifiedPayment(null);
      return;
    }
    setCheckingPayment(true);
    try {
      const res = await authFetch(`/api/affidavits/payments/available/${svc.id}`);
      const json = await res.json();
      if (json.gateway) {
        setGatewayConfigured(Boolean(json.gateway.configured));
        setPaystackPublicKey(json.gateway.publicKey || '');
      }
      if (json.success) {
        setPaymentRequired(Boolean(json.paymentRequired));
        setVerifiedPayment(json.unlocked && json.payment ? json.payment : null);
      }
    } catch {
      // keep fallback state
    } finally {
      setCheckingPayment(false);
    }
  };

  useEffect(() => {
    if (!selectedService || !studentUser || editingAffidavitAppId) {
      return;
    }
    checkAvailablePayment(selectedService);
  }, [selectedService?.id, studentUser?.id, editingAffidavitAppId]);

  const verifyAffidavitPaymentReference = async (reference: string) => {
    setErrorBanner(null);
    setPaymentStatusNotice(`Verifying payment reference ${reference} with Paystack...`);
    setPaymentProcessing(true);
    try {
      const res = await authFetch('/api/affidavits/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference })
      });
      const json = await res.json();
      if (res.ok && json.success && json.payment) {
        setVerifiedPayment(json.payment);
        setPaymentStatusNotice(null);
        setErrorBanner(null);
        setWizardStep(1);
        if (!selectedService && json.payment.affidavitServiceId) {
          const matched = services.find((s) => s.id === json.payment.affidavitServiceId);
          if (matched) setSelectedService(matched);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (res.status === 202 || json.pending) {
        setErrorBanner(null);
        setPaymentStatusNotice(
          json.message || 'Transaction is still awaiting confirmation on Paystack. Complete payment or retry shortly.'
        );
      } else {
        setPaymentStatusNotice(null);
        setErrorBanner(json.message || 'Server could not verify this Paystack payment reference.');
      }
    } catch {
      setPaymentStatusNotice(null);
      setErrorBanner('Network error verifying affidavit payment.');
    } finally {
      setPaymentProcessing(false);
    }
  };

  useEffect(() => {
    if (studentUser && pendingAffidavitPaymentRef && !loadingCatalog) {
      const ref = pendingAffidavitPaymentRef;
      setPendingAffidavitPaymentRef(null);
      verifyAffidavitPaymentReference(ref);
    }
  }, [studentUser?.id, pendingAffidavitPaymentRef, loadingCatalog]);

  const handleInitiateAffidavitPayment = async () => {
    if (!selectedService) return;
    setErrorBanner(null);
    setPaymentStatusNotice(null);
    setPaymentProcessing(true);
    try {
      const res = await authFetch('/api/affidavits/payments/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ affidavitServiceId: selectedService.id })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (res.status === 401 || json.code === 'SESSION_EXPIRED') {
          await studentLogout();
          setPaymentProcessing(false);
          return;
        }
        setErrorBanner(json.message || 'Could not initialize Paystack payment.');
        setPaymentProcessing(false);
        return;
      }

      if (json.alreadyUnlocked) {
        setVerifiedPayment(json.payment || null);
        setPaymentProcessing(false);
        return;
      }

      setVerifyingRefInput(json.reference || '');
      const pubKey = json.publicKey || paystackPublicKey;

      const opened = studentUser
        ? await openPaystackInline({
            accessCode: json.accessCode,
            publicKey: pubKey,
            email: studentUser.email,
            amountKobo: json.amountKobo,
            reference: json.reference,
            onSuccess: (ref) => {
              verifyAffidavitPaymentReference(ref);
            },
            onClose: () => {
              setPaymentProcessing(false);
              setPaymentStatusNotice(
                `Payment window closed. Reference: ${json.reference}. If you completed payment, click "Verify Payment" below. You can also continue from My Applications.`
              );
            }
          })
        : false;

      if (!opened) {
        setPaymentProcessing(false);
        if (json.authorizationUrl) {
          setPaymentStatusNotice(
            `Payment initialized (Ref: ${json.reference}). Inline checkout could not load — click "Verify Payment" after completing payment in your Paystack popup, or open it from My Applications.`
          );
          window.open(json.authorizationUrl, '_blank', 'noopener,noreferrer');
        } else {
          setErrorBanner('Paystack checkout session could not open. Please try again.');
        }
      }
    } catch {
      setErrorBanner('Network error starting Paystack payment.');
      setPaymentProcessing(false);
    }
  };

  const handleSelectAffidavit = (svc: AffidavitServiceRecord) => {
    setErrorBanner(null);
    setPaymentStatusNotice(null);
    setVerifiedPayment(null);
    setVerifyingRefInput('');
    setSubmittedApp(null);
    setEditingAffidavitAppId(null);
    setAnswersMap({});
    setUploadedDocs([]);
    setDeclarationConfirmed(false);
    setWizardStep(1);
    setSelectedService(svc);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRequireLoginThenResume = (svc: AffidavitServiceRecord) => {
    setSelectedAffidavitIdOrSlug(svc.slug);
    setPostLoginTab('affidavit-services');
    setActiveTab('student-portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const applicableCustomerFields: CustomerFieldMeta[] = useMemo(() => {
    if (!selectedService) return [];
    const optionalSet = new Set(selectedService.optionalCustomerFields || []);
    return selectedService.requiredCustomerFields
      .filter((k) => k !== 'passportPhoto' && k !== 'signature')
      .map((k) => {
        const def = CUSTOMER_FIELD_DEFINITIONS[k];
        if (!def) return null;
        if (optionalSet.has(k)) {
          return {
            ...def,
            required: false,
            label: def.label.includes('(Optional)') ? def.label : `${def.label} (Optional)`
          };
        }
        return def;
      })
      .filter(Boolean) as CustomerFieldMeta[];
  }, [selectedService]);

  const isDocSlotRequired = (docOpt: AffidavitServiceRecord['requiredDocumentTypes'][number]) => {
    const conditional = Boolean(
      docOpt.requiredWhenFieldKey &&
        docOpt.requiredWhenEquals !== undefined &&
        String(answersMap[docOpt.requiredWhenFieldKey] || '').trim().toLowerCase() ===
          String(docOpt.requiredWhenEquals).trim().toLowerCase()
    );
    return { isRequired: Boolean(docOpt.required) || conditional, isConditional: conditional };
  };

  const isPassportRequired = Boolean(
    selectedService &&
      (selectedService.requiresPassportPhoto || selectedService.requiredCustomerFields.includes('passportPhoto')) &&
      !(selectedService.optionalCustomerFields || []).includes('passportPhoto')
  );
  const isSignatureRequired = Boolean(
    selectedService &&
      (selectedService.requiresSignature || selectedService.requiredCustomerFields.includes('signature')) &&
      !(selectedService.optionalCustomerFields || []).includes('signature')
  );
  const showPassportUploader = Boolean(
    selectedService &&
      (selectedService.requiresPassportPhoto || selectedService.requiredCustomerFields.includes('passportPhoto'))
  );
  const showSignatureUploader = Boolean(
    selectedService &&
      (selectedService.requiresSignature || selectedService.requiredCustomerFields.includes('signature'))
  );

  const handleUploadFile = async (
    file: File,
    documentCategory: string,
    assignTo?: 'passportPhoto' | 'signature' | { answerFieldKey: string }
  ) => {
    setErrorBanner(null);
    const allowedTypes = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      setErrorBanner('Only JPG, PNG, and PDF files are permitted.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorBanner(`"${file.name}" exceeds the 5MB maximum file limit.`);
      return;
    }

    setUploadingKey(documentCategory);
    try {
      const fileBase64 = await readFileAsBase64(file);
      const res = await authFetch('/api/affidavits/documents/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: editingAffidavitAppId || null,
          documentCategory,
          fileName: file.name,
          mimeType: file.type,
          fileBase64
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.document) {
        setErrorBanner(json.message || 'Upload failed.');
        return;
      }

      const uploaded: AffidavitDocumentRecord = json.document;
      setUploadedDocs((prev) => [uploaded, ...prev]);

      if (assignTo === 'passportPhoto') {
        const nextProfile = { ...customerInfo, passportPhotoDocId: uploaded.id };
        setCustomerInfo(nextProfile);
        await authFetch('/api/affidavits/customer-profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passportPhotoDocId: uploaded.id })
        });
      } else if (assignTo === 'signature') {
        const nextProfile = { ...customerInfo, signatureDocId: uploaded.id };
        setCustomerInfo(nextProfile);
        await authFetch('/api/affidavits/customer-profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ signatureDocId: uploaded.id })
        });
      } else if (assignTo && typeof assignTo === 'object' && assignTo.answerFieldKey) {
        setAnswersMap((prev) => ({
          ...prev,
          [assignTo.answerFieldKey]: uploaded.id
        }));
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Network error uploading document.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    try {
      await authFetch(`/api/affidavits/documents/${docId}`, { method: 'DELETE' });
      setUploadedDocs((prev) => prev.filter((d) => d.id !== docId));
      if (customerInfo.passportPhotoDocId === docId) {
        setCustomerInfo((prev) => ({ ...prev, passportPhotoDocId: null }));
      }
      if (customerInfo.signatureDocId === docId) {
        setCustomerInfo((prev) => ({ ...prev, signatureDocId: null }));
      }
    } catch {
      // ignore
    }
  };

  const handleSecurePreviewDownload = async (doc: AffidavitDocumentRecord, inline = false) => {
    try {
      const res = await authFetch(`/api/affidavits/documents/${doc.id}/download${inline ? '?inline=1' : ''}`);
      if (!res.ok) {
        setErrorBanner('Unable to access document securely.');
        return;
      }
      const blob = await res.blob();
      const safeName = doc.originalFileName || 'document';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 100);
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setErrorBanner('Download failed.');
    }
  };

  const validateAndContinueStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);

    for (const meta of applicableCustomerFields) {
      if (meta.required && !getProfileValue(customerInfo, meta.key).trim()) {
        setErrorBanner(`Please complete required field: ${meta.label}`);
        return;
      }
    }

    if (selectedService && (selectedService.whatsappContactEnabled ?? true)) {
      const rawWa = String(customerInfo.whatsappNumber || '').trim();
      if (selectedService.whatsappContactRequired && !rawWa) {
        setErrorBanner('Please enter your WhatsApp Number before continuing.');
        return;
      }
      if (rawWa && !isValidWhatsAppNumber(rawWa)) {
        setErrorBanner('Please enter a valid WhatsApp Number including country code (e.g., +2348012345678).');
        return;
      }
    }

    if (isPassportRequired && !customerInfo.passportPhotoDocId) {
      setErrorBanner('Please upload your Passport Photograph (JPG or PNG) before continuing.');
      return;
    }
    if (isSignatureRequired && !customerInfo.signatureDocId) {
      setErrorBanner('Please upload your Signature Specimen before continuing.');
      return;
    }

    setSavingStep(true);
    try {
      await authFetch('/api/affidavits/customer-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(customerInfo)
      });
      setWizardStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setErrorBanner('Could not save your profile details. Please try again.');
    } finally {
      setSavingStep(false);
    }
  };

  const validateAndContinueStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    const dynamicFields = selectedService?.fields || [];
    for (const fld of dynamicFields) {
      const depCfg = getActiveDependentConfig(fld);
      const isActive = isDependentFieldActive(fld, dynamicFields, answersMap);
      if (depCfg && !isActive) {
        continue;
      }
      const effectiveOptions = depCfg ? getEffectiveFieldOptions(fld, dynamicFields, answersMap) : (fld.options || []);
      const hasOptionRestrictions = depCfg && hasConfiguredOptionMappings(depCfg) && isOptionFieldType(fld.fieldType);
      if (hasOptionRestrictions && effectiveOptions.length === 0) {
        continue;
      }

      const rawVal = String(answersMap[fld.fieldKey] || '').trim();
      if (fld.fieldType === 'checkbox_group') {
        let arr: string[] = [];
        try {
          const parsed = JSON.parse(rawVal || '[]');
          if (Array.isArray(parsed)) arr = parsed.map((v) => String(v).trim()).filter(Boolean);
        } catch {
          arr = rawVal ? rawVal.split(',').map((s) => s.trim()).filter(Boolean) : [];
        }
        if (fld.isRequired && arr.length === 0) {
          setErrorBanner(`Please select at least one option for "${fld.label}".`);
          return;
        }
        continue;
      }

      if (fld.isRequired && !rawVal) {
        setErrorBanner(
          fld.fieldType === 'file' || fld.fieldType === 'image' || fld.fieldType === 'document' || fld.fieldType === 'signature'
            ? `Please upload the required file for "${fld.label}".`
            : `Please fill in "${fld.label}".`
        );
        return;
      }

      if (
        rawVal &&
        (fld.fieldType === 'select' || fld.fieldType === 'radio') &&
        effectiveOptions.length > 0 &&
        !effectiveOptions.includes(rawVal)
      ) {
        setErrorBanner(`Please select a valid option for "${fld.label}".`);
        return;
      }

      if (rawVal && fld.validationRules) {
        const rules = fld.validationRules;
        if (rules.minLength !== undefined && rawVal.length < rules.minLength) {
          setErrorBanner(`"${fld.label}" must be at least ${rules.minLength} characters.`);
          return;
        }
        if (rules.maxLength !== undefined && rawVal.length > rules.maxLength) {
          setErrorBanner(`"${fld.label}" must not exceed ${rules.maxLength} characters.`);
          return;
        }
        if (fld.fieldType === 'number') {
          const num = Number(rawVal);
          if (Number.isNaN(num)) {
            setErrorBanner(`"${fld.label}" must be a valid number.`);
            return;
          }
          if (rules.min !== undefined && num < rules.min) {
            setErrorBanner(`"${fld.label}" must be at least ${rules.min}.`);
            return;
          }
          if (rules.max !== undefined && num > rules.max) {
            setErrorBanner(`"${fld.label}" must not exceed ${rules.max}.`);
            return;
          }
        }
        if (rules.pattern) {
          try {
            const re = new RegExp(rules.pattern);
            if (!re.test(rawVal)) {
              setErrorBanner(rules.patternMessage || `"${fld.label}" format is invalid.`);
              return;
            }
          } catch {
            // ignore invalid admin regex pattern
          }
        }
      }
    }
    setWizardStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) return;
    setErrorBanner(null);

    if (!declarationConfirmed) {
      setErrorBanner('Please tick the confirmation box verifying that your submitted details are accurate.');
      return;
    }

    for (const docOpt of selectedService.requiredDocumentTypes || []) {
      const { isRequired, isConditional } = isDocSlotRequired(docOpt);
      if (!isRequired) continue;
      const found = uploadedDocs.some((d) => d.documentCategory === docOpt.categoryKey);
      if (!found) {
        setErrorBanner(
          isConditional
            ? `Please upload "${docOpt.label}" (required for ${docOpt.requiredWhenEquals}).`
            : `Please upload the required document: ${docOpt.label}.`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const allServiceFields = selectedService.fields || [];
      const answersPayload = allServiceFields.map((f) => {
        const depCfg = getActiveDependentConfig(f);
        const active = !depCfg || isDependentFieldActive(f, allServiceFields, answersMap);
        return {
          fieldKey: f.fieldKey,
          fieldLabel: f.label,
          fieldValue: active ? answersMap[f.fieldKey] || '' : ''
        };
      });

      const docIds = uploadedDocs.map((d) => d.id);
      const endpoint = editingAffidavitAppId
        ? `/api/affidavits/applications/${editingAffidavitAppId}`
        : '/api/affidavits/applications';
      const method = editingAffidavitAppId ? 'PUT' : 'POST';

      const waEnabled = selectedService.whatsappContactEnabled ?? true;
      const rawWaSubmit = String(customerInfo.whatsappNumber || '').trim();
      const normalizedWaSubmit = waEnabled && rawWaSubmit ? formatWhatsAppForStorage(rawWaSubmit) : '';
      const customerInfoPayload: Partial<CustomerAffidavitProfile> = {
        ...customerInfo,
        ...(waEnabled ? { whatsappNumber: normalizedWaSubmit } : {})
      };

      const res = await authFetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          affidavitServiceId: selectedService.id,
          customerInfo: customerInfoPayload,
          whatsappNumber: normalizedWaSubmit,
          answers: answersPayload,
          documentIds: docIds,
          declarationConfirmed,
          paymentId: verifiedPayment?.id || null,
          paymentReference: verifiedPayment?.reference || null
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorBanner(json.message || 'Submission failed.');
        return;
      }

      setSubmittedApp(json.application);
      setVerifiedPayment(null);
      setVerifyingRefInput('');
      setEditingAffidavitAppId(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setErrorBanner('Network error submitting application.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatAnswerDisplay = (fld: AffidavitFieldConfig, rawVal: string): string => {
    if (!rawVal) return '—';
    if (fld.fieldType === 'checkbox_group') {
      try {
        const parsed = JSON.parse(rawVal);
        if (Array.isArray(parsed)) return parsed.length ? parsed.join(', ') : '—';
      } catch {
        return rawVal;
      }
    }
    if (fld.fieldType === 'file' || fld.fieldType === 'image' || fld.fieldType === 'document' || fld.fieldType === 'signature') {
      const matched = uploadedDocs.find((d) => d.id === rawVal);
      return matched ? `${matched.originalFileName} (${Math.max(1, Math.round(matched.fileSize / 1024))} KB)` : rawVal;
    }
    return rawVal;
  };

  const renderDynamicInput = (fld: AffidavitFieldConfig) => {
    const allFields = selectedService?.fields || [];
    const depCfg = getActiveDependentConfig(fld);
    const isDepActive = !depCfg || isDependentFieldActive(fld, allFields, answersMap);
    const inactiveReason = depCfg ? getDependentInactiveReason(fld, allFields, answersMap) : null;
    const effectiveOptions = depCfg ? getEffectiveFieldOptions(fld, allFields, answersMap) : (fld.options || []);
    const hasOptionRestrictions = depCfg && hasConfiguredOptionMappings(depCfg) && isOptionFieldType(fld.fieldType);
    const isDisabled = Boolean(depCfg && (!isDepActive || (hasOptionRestrictions && effectiveOptions.length === 0)));
    const isEffectivelyRequired = Boolean(fld.isRequired && !isDisabled);

    const val = isDisabled ? '' : answersMap[fld.fieldKey] || '';
    const onChange = (nextVal: string) =>
      setAnswersMap((prev) => {
        const updated: Record<string, string> = {
          ...prev,
          [fld.fieldKey]: nextVal
        };
        if (prev[fld.fieldKey] !== nextVal) {
          const descendants = collectDescendantKeys(allFields, fld.fieldKey);
          for (const dKey of descendants) {
            updated[dKey] = '';
          }
        }
        return updated;
      });

    const baseInputClass = `w-full min-h-[44px] px-3.5 py-2.5 text-sm border rounded-xl focus:outline-hidden ${
      isDisabled
        ? 'bg-slate-100 border-[#E5E7EB] text-slate-400 cursor-not-allowed'
        : 'bg-[#EFF6FF]/40 border-[#E5E7EB] focus:bg-white focus:border-[#2563EB] text-[#111827]'
    }`;

    if (fld.fieldType === 'textarea') {
      return (
        <textarea
          rows={3}
          required={isEffectivelyRequired}
          disabled={isDisabled}
          minLength={fld.validationRules?.minLength}
          maxLength={fld.validationRules?.maxLength}
          placeholder={isDisabled && inactiveReason ? inactiveReason : fld.placeholder}
          value={val}
          onChange={(e) => onChange(e.target.value)}
          className={`${baseInputClass} min-h-[96px]`}
        />
      );
    }
    if (fld.fieldType === 'select') {
      return (
        <select
          required={isEffectivelyRequired}
          disabled={isDisabled}
          value={val}
          onChange={(e) => onChange(e.target.value)}
          className={baseInputClass}
        >
          <option value="">
            {isDisabled && inactiveReason ? inactiveReason : 'Select an option...'}
          </option>
          {effectiveOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }
    if (fld.fieldType === 'radio') {
      if (isDisabled) {
        return (
          <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 border border-[#E5E7EB] text-xs text-slate-500">
            {inactiveReason || 'Selection unavailable until parent question is answered.'}
          </div>
        );
      }
      return (
        <div className="flex flex-wrap gap-2">
          {effectiveOptions.map((opt) => {
            const active = val === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => onChange(opt)}
                className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  active
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white border-transparent'
                    : 'bg-[#EFF6FF]/40 text-[#111827] border-[#E5E7EB] hover:border-[#38BDF8]'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      );
    }
    if (fld.fieldType === 'yes_no') {
      return (
        <div className="flex flex-wrap gap-2.5">
          {['Yes', 'No'].map((opt) => {
            const active = val === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={isDisabled}
                onClick={() => onChange(opt)}
                className={`min-h-[42px] px-5 py-2 rounded-xl border text-xs font-bold transition-colors ${
                  isDisabled
                    ? 'bg-slate-100 text-slate-400 border-[#E5E7EB] cursor-not-allowed'
                    : active
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white border-transparent cursor-pointer'
                    : 'bg-[#EFF6FF]/40 text-[#111827] border-[#E5E7EB] hover:border-[#38BDF8] cursor-pointer'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      );
    }
    if (fld.fieldType === 'checkbox_group') {
      if (isDisabled) {
        return (
          <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 border border-[#E5E7EB] text-xs text-slate-500">
            {inactiveReason || 'Choices unavailable until parent question is answered.'}
          </div>
        );
      }
      let selectedList: string[] = [];
      try {
        const parsed = JSON.parse(val || '[]');
        if (Array.isArray(parsed)) selectedList = parsed.map(String);
      } catch {
        selectedList = val ? val.split(',').map((s) => s.trim()).filter(Boolean) : [];
      }
      const toggleOption = (opt: string) => {
        const next = selectedList.includes(opt)
          ? selectedList.filter((item) => item !== opt)
          : [...selectedList, opt];
        onChange(JSON.stringify(next));
      };
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {effectiveOptions.map((opt) => {
            const checked = selectedList.includes(opt);
            return (
              <label
                key={opt}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  checked
                    ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                    : 'bg-[#EFF6FF]/30 border-[#E5E7EB] text-[#111827]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleOption(opt)}
                  className="w-4 h-4 accent-[#2563EB]"
                />
                <span>{opt}</span>
              </label>
            );
          })}
        </div>
      );
    }
    if (fld.fieldType === 'file' || fld.fieldType === 'image' || fld.fieldType === 'document' || fld.fieldType === 'signature') {
      if (isDisabled) {
        return (
          <div className="px-3.5 py-3 rounded-2xl bg-slate-100 border border-[#E5E7EB] text-xs text-slate-500">
            {inactiveReason || 'Upload unavailable until parent question is answered.'}
          </div>
        );
      }
      const catKey = `question_${fld.fieldKey}`;
      const matchedDoc = uploadedDocs.find((d) => d.id === val || d.documentCategory === catKey);
      const acceptAttr = fld.fieldType === 'image' ? 'image/jpeg,image/png' : 'image/jpeg,image/png,application/pdf';
      const inputDomId = `q-upload-${fld.fieldKey}`;
      return (
        <div className="p-3.5 rounded-2xl bg-[#EFF6FF]/40 border border-[#E5E7EB] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-600">
              {fld.fieldType === 'image'
                ? 'Accepted: JPG or PNG (Max 5MB)'
                : fld.fieldType === 'signature'
                ? 'Upload clear signature specimen (JPG, PNG, or PDF)'
                : 'Accepted: JPG, PNG, or PDF (Max 5MB)'}
            </span>
            <div>
              <input
                id={inputDomId}
                type="file"
                accept={acceptAttr}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUploadFile(file, catKey, { answerFieldKey: fld.fieldKey });
                  e.target.value = '';
                }}
              />
              <label
                htmlFor={inputDomId}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#2563EB] text-xs font-bold text-[#2563EB] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {uploadingKey === catKey ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{matchedDoc ? 'Replace File' : 'Upload File'}</span>
              </label>
            </div>
          </div>
          {matchedDoc && (
            <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-emerald-200 text-xs">
              <span className="truncate font-semibold text-[#111827]">
                {matchedDoc.originalFileName} ({Math.max(1, Math.round(matchedDoc.fileSize / 1024))} KB)
              </span>
              <button
                type="button"
                onClick={async () => {
                  await handleDeleteDocument(matchedDoc.id);
                  onChange('');
                }}
                className="text-rose-600 hover:text-rose-700 cursor-pointer shrink-0"
                aria-label="Remove uploaded file"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      );
    }
    return (
      <input
        type={fld.fieldType}
        required={isEffectivelyRequired}
        disabled={isDisabled}
        min={fld.fieldType === 'number' ? fld.validationRules?.min : undefined}
        max={fld.fieldType === 'number' ? fld.validationRules?.max : undefined}
        minLength={fld.validationRules?.minLength}
        maxLength={fld.validationRules?.maxLength}
        placeholder={isDisabled && inactiveReason ? inactiveReason : fld.placeholder}
        value={val}
        onChange={(e) => onChange(e.target.value)}
        className={baseInputClass}
      />
    );
  };

  // ================= CONFIRMATION SCREEN =================
  if (submittedApp) {
    const fulfilment = submittedApp.fulfilmentMethodSnapshot || selectedService?.fulfilmentMethod || 'admin_processing';
    return (
      <div className={embeddedInPortal ? 'space-y-5' : 'bg-white py-8 sm:py-12 min-h-[75vh]'}>
        <div className="max-w-2xl mx-auto px-4 sm:px-6">
          <div className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-bold">
                Application Submitted
              </span>
              <h1 className="text-2xl font-extrabold text-[#111827]">
                {submittedApp.affidavitTitleSnapshot}
              </h1>
              <p className="text-sm text-slate-600">
                Your application has been recorded and queued for verification and processing.
              </p>
            </div>

            <div className="bg-[#EFF6FF]/60 rounded-2xl border border-sky-200 p-5 space-y-2">
              <div className="text-xs font-semibold text-slate-500 uppercase">Application Reference</div>
              <div className="text-2xl font-mono-nums font-extrabold text-[#2563EB]">
                {submittedApp.referenceNumber}
              </div>
              <div className="text-xs font-semibold text-[#111827]">
                Status: <span className="text-[#2563EB]">{submittedApp.status}</span>
              </div>
            </div>

            <div className="text-left bg-slate-50 rounded-2xl border border-[#E5E7EB] p-4 text-xs text-slate-600 space-y-1.5">
              <strong className="text-[#111827] block">What happens next:</strong>
              <p>• Your saved customer profile is preserved for future MenMex service requests.</p>
              {fulfilment === 'automatic_pdf' && (
                <p>• Once reviewed and approved by an administrator, your official A4 PDF document is generated automatically for download in My Applications &amp; My Documents.</p>
              )}
              {fulfilment === 'manual_digital_delivery' && (
                <p>• Your paid application is in the Manual Processing queue. Once an administrator completes processing and approves your card, your official horizontal MenMex Card PDF and delivery credentials will unlock in your dashboard and be sent to your registered email address.</p>
              )}
              {fulfilment === 'digital_product' && (
                <p>• Your digital PIN, serial number, token, or access credentials will be delivered straight to this application card once fulfilled by an administrator.</p>
              )}
              {fulfilment === 'external_service' && (
                <p>• An administrator is processing your external portal submission and will attach your confirmation slip or receipt here.</p>
              )}
              {fulfilment === 'admin_processing' && (
                <p>• An administrator will review your details, uploaded supporting documents, and deliver your finalized document or notify you if a correction is needed.</p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
              <button
                type="button"
                onClick={() => {
                  setSubmittedApp(null);
                  setSelectedService(null);
                  if (embeddedInPortal && onFinishedPortal) {
                    onFinishedPortal();
                  } else {
                    setActiveTab('student-portal');
                  }
                }}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-sm font-bold cursor-pointer"
              >
                Track in My Applications
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubmittedApp(null);
                  setSelectedService(null);
                }}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white border border-[#E5E7EB] text-[#111827] text-sm font-semibold hover:bg-[#EFF6FF] cursor-pointer"
              >
                Browse Other Services
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ================= SELECTED SERVICE DETAIL / APPLICATION WIZARD =================
  if (selectedService) {
    return (
      <div className={embeddedInPortal ? 'space-y-5' : 'bg-white py-6 sm:py-10 min-h-[75vh]'}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
          {/* Top Back Bar */}
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => {
                setSelectedService(null);
                setEditingAffidavitAppId(null);
                setErrorBanner(null);
              }}
              className="min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-[#111827] hover:text-[#2563EB] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>All Official Services</span>
            </button>
            <span className="text-xs font-mono-nums font-bold text-[#2563EB]">
              #{selectedService.numberOrder} · {selectedService.categoryGroup}
            </span>
          </div>

          {/* Service Summary Banner */}
          <div className="rounded-3xl bg-gradient-to-br from-[#EFF6FF] to-white border border-[#E5E7EB] p-5 sm:p-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <ServiceCardVisual
                  imageUrl={selectedService.imageUrl}
                  numberOrder={selectedService.numberOrder}
                  title={selectedService.title}
                  sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                />
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#111827] min-w-0">
                  {selectedService.title}
                </h1>
              </div>
              {selectedService.paymentRequired && selectedService.feeNgn > 0 ? (
                <span className="px-3 py-1 rounded-xl bg-white border border-sky-200 text-xs font-bold text-[#2563EB] font-mono-nums">
                  Processing Fee: ₦{selectedService.feeNgn.toLocaleString()}
                </span>
              ) : (
                <span className="px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                  Free Service
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              {selectedService.description}
            </p>
            <div className="p-3.5 rounded-2xl bg-white border border-sky-100 flex items-start gap-2.5 text-xs text-slate-600">
              <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
              <div>
                <strong className="text-[#111827]">Application Instructions: </strong>
                {selectedService.instructions}
              </div>
            </div>
            {selectedService.fulfilmentMethod === 'external_service' &&
              (selectedService.externalInstructions || selectedService.externalUrl) && (
                <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-2 text-xs text-[#0F172A]">
                  {selectedService.externalInstructions && (
                    <p>
                      <strong>External Portal Guide: </strong>
                      {selectedService.externalInstructions}
                    </p>
                  )}
                  {selectedService.externalUrl && /^https?:\/\//i.test(selectedService.externalUrl) && (
                    <a
                      href={selectedService.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-bold text-[#2563EB] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Official External Portal</span>
                    </a>
                  )}
                </div>
              )}
          </div>

          {/* Auth Gate if user isn't logged in yet */}
          {!studentUser ? (
            <div className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-8 space-y-5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] mx-auto flex items-center justify-center">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="text-lg font-extrabold text-[#111827]">
                  Sign In to Pay &amp; Access Form
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Your personal information and uploaded documents are stored privately in your MenMex account and automatically reused for future affidavit requests.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => handleRequireLoginThenResume(selectedService)}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Sign In / Create Account to Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : !editingAffidavitAppId && checkingPayment ? (
            <div className="bg-white rounded-3xl border border-[#E5E7EB] p-8 text-center flex items-center justify-center gap-2.5 text-sm text-slate-600">
              <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
              <span>Checking payment status for {selectedService.title}...</span>
            </div>
          ) : !editingAffidavitAppId && paymentRequired && !verifiedPayment ? (
            /* PAYMENT GATE: PAY BEFORE FORM ACCESS */
            <div className="bg-white rounded-3xl border-2 border-[#38BDF8] p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
                <div>
                  <span className="text-xs font-extrabold text-[#2563EB] uppercase tracking-wider">
                    Payment Required · Step 1 Before Form Access
                  </span>
                  <h2 className="text-xl font-extrabold text-[#0F172A] mt-0.5">
                    Unlock {selectedService.title} Form
                  </h2>
                </div>
                <CreditCard className="w-7 h-7 text-[#2563EB] shrink-0" />
              </div>

              <p className="text-xs sm:text-sm text-slate-700 font-medium">
                Complete the affidavit processing fee via Paystack. The application form unlocks immediately once your payment is verified on our server.
              </p>

              <div className="p-5 rounded-2xl bg-gradient-to-br from-[#BAE6FD]/80 via-[#E0F2FE] to-[#EFF6FF] border-2 border-[#38BDF8] flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-[#1E293B] block">Official Processing Fee</span>
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#1D4ED8] font-mono-nums">
                    ₦{Number(selectedService.feeNgn || 5000).toLocaleString()}
                  </span>
                </div>
                <div className="text-right text-xs text-[#1E293B]">
                  <span className="block font-extrabold text-[#0F172A]">Paystack Secured</span>
                  <span className="font-semibold">Card · Transfer · USSD</span>
                </div>
              </div>

              {!gatewayConfigured && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                  <strong>Paystack API Keys Needed on Server:</strong>
                  <p>
                    Configure <code className="font-mono-nums">PAYSTACK_SECRET_KEY</code> and{' '}
                    <code className="font-mono-nums">PAYSTACK_PUBLIC_KEY</code> in your server environment variables to process online payments.
                  </p>
                </div>
              )}

              {errorBanner && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-700 flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>{errorBanner}</span>
                </div>
              )}

              {paymentStatusNotice && (
                <div className="p-3.5 rounded-2xl bg-[#EFF6FF] border border-sky-200 text-xs sm:text-sm text-[#1D4ED8] font-semibold flex items-center gap-2.5">
                  <Info className="w-4 h-4 shrink-0" />
                  <span>{paymentStatusNotice}</span>
                </div>
              )}

              <button
                type="button"
                disabled={paymentProcessing || !selectedService.isActive}
                onClick={handleInitiateAffidavitPayment}
                className="w-full min-h-[50px] py-3 px-6 rounded-2xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {paymentProcessing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                <span>Pay ₦{Number(selectedService.feeNgn || 5000).toLocaleString()} &amp; Unlock Form</span>
              </button>

              <div className="pt-4 border-t border-[#E5E7EB] space-y-2.5">
                <span className="text-xs font-bold text-[#111827] block">
                  Already paid? Verify Reference:
                </span>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={verifyingRefInput}
                    onChange={(e) => setVerifyingRefInput(e.target.value)}
                    placeholder="PAY-AFF-2026-..."
                    className="flex-1 min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs font-mono-nums focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  />
                  <button
                    type="button"
                    disabled={paymentProcessing || !verifyingRefInput.trim()}
                    onClick={() => verifyAffidavitPaymentReference(verifyingRefInput.trim())}
                    className="min-h-[44px] px-5 py-2 bg-[#111827] hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    Verify Payment
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {verifiedPayment && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Payment Verified · Form Unlocked</span>
                  </span>
                  <span className="font-mono-nums font-bold">{verifiedPayment.reference}</span>
                </div>
              )}
              {/* Stepper */}
              <div className="grid grid-cols-4 gap-2">
                {[
                  { step: 1 as const, label: '1. Applicant Info' },
                  { step: 2 as const, label: '2. Service Details' },
                  { step: 3 as const, label: '3. Documents' },
                  { step: 4 as const, label: '4. Review & Submit' }
                ].map((item) => {
                  const active = wizardStep === item.step;
                  const passed = wizardStep > item.step;
                  return (
                    <button
                      type="button"
                      key={item.step}
                      onClick={() => {
                        if (item.step < wizardStep) setWizardStep(item.step);
                      }}
                      className={`min-h-[42px] px-2 py-2 rounded-xl text-[11px] sm:text-xs font-bold border text-center transition-colors ${
                        active
                          ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white border-transparent'
                          : passed
                          ? 'bg-[#EFF6FF] text-[#2563EB] border-sky-200 cursor-pointer'
                          : 'bg-white text-slate-400 border-[#E5E7EB]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {errorBanner && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-700 flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>{errorBanner}</span>
                </div>
              )}

              {/* STEP 1: REUSABLE COMMON CUSTOMER INFORMATION */}
              {wizardStep === 1 && (
                <form
                  onSubmit={validateAndContinueStep1}
                  className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-7 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
                    <div>
                      <h2 className="text-lg font-extrabold text-[#111827]">
                        Step 1: Applicant Personal Information
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Only showing fields configured for {selectedService.title}.
                      </p>
                    </div>
                    {profileLoadedFromSaved && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Auto-filled from Saved Profile</span>
                      </span>
                    )}
                  </div>

                  {applicableCustomerFields.length === 0 && !showPassportUploader && !showSignatureUploader ? (
                    <div className="p-4 rounded-2xl bg-[#EFF6FF]/60 border border-sky-200 text-xs text-[#111827]">
                      Your MenMex account details ({studentUser.fullName} · {studentUser.email}) are already linked. Click Continue below to answer the service-specific questions.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    {applicableCustomerFields.map((meta) => {
                      const val = getProfileValue(customerInfo, meta.key);
                      const spanClass = meta.colSpan === 2 ? 'sm:col-span-2' : '';
                      const inputCls =
                        'w-full min-h-[44px] px-3.5 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden text-sm text-[#111827]';

                      return (
                        <div key={meta.key} className={spanClass}>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            {meta.label} {meta.required && <span className="text-rose-500">*</span>}
                          </label>
                          {meta.type === 'select' ? (
                            <select
                              required={meta.required}
                              value={val}
                              onChange={(e) =>
                                setCustomerInfo((prev) => ({ ...prev, [meta.key]: e.target.value }))
                              }
                              className={inputCls}
                            >
                              <option value="">Select {meta.label}...</option>
                              {(meta.options || []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : meta.type === 'textarea' ? (
                            <textarea
                              rows={2}
                              required={meta.required}
                              placeholder={meta.placeholder}
                              value={val}
                              onChange={(e) =>
                                setCustomerInfo((prev) => ({ ...prev, [meta.key]: e.target.value }))
                              }
                              className={`${inputCls} min-h-[76px]`}
                            />
                          ) : (
                            <input
                              type={meta.type}
                              required={meta.required}
                              placeholder={meta.placeholder}
                              value={val}
                              onChange={(e) =>
                                setCustomerInfo((prev) => ({ ...prev, [meta.key]: e.target.value }))
                              }
                              className={inputCls}
                            />
                          )}
                        </div>
                      );
                    })}
                    </div>
                  )}

                  {/* Dedicated Global System Field: WhatsApp Number */}
                  {(selectedService.whatsappContactEnabled ?? true) && (
                    <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-1.5">
                      <label
                        htmlFor="system-whatsapp-number"
                        className="flex items-center gap-1.5 text-xs font-bold text-[#111827]"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span>WhatsApp Number</span>
                        {selectedService.whatsappContactRequired ? (
                          <span className="text-rose-500">*</span>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-500">(Optional)</span>
                        )}
                      </label>
                      <input
                        id="system-whatsapp-number"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        required={Boolean(selectedService.whatsappContactRequired)}
                        placeholder="Enter your WhatsApp number"
                        value={customerInfo.whatsappNumber || ''}
                        onChange={(e) =>
                          setCustomerInfo((prev) => ({
                            ...prev,
                            whatsappNumber: e.target.value
                          }))
                        }
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-emerald-200 rounded-xl focus:border-emerald-500 focus:outline-hidden text-[#111827]"
                      />
                      <p className="text-[11px] text-slate-600">
                        Include your country code (e.g., +2348012345678) to receive application updates on WhatsApp.
                      </p>
                    </div>
                  )}

                  {/* Passport Photo / Signature optional uploads when applicable */}
                  {(showPassportUploader || showSignatureUploader) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E5E7EB]">
                      {showPassportUploader && (
                        <div className="p-4 rounded-2xl bg-[#EFF6FF]/50 border border-[#E5E7EB] space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#111827]">
                              Passport Photograph {isPassportRequired && <span className="text-rose-500">*</span>}
                            </span>
                            {customerInfo.passportPhotoDocId && (
                              <span className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                                <Check className="w-3 h-3" /> Saved
                              </span>
                            )}
                          </div>
                          {passportPreviewUrl && (
                            <div className="flex items-center gap-3 p-2 rounded-xl bg-white border border-sky-200">
                              <img
                                src={passportPreviewUrl}
                                alt="Passport photograph preview"
                                className="w-16 h-20 object-cover rounded-lg border border-[#E5E7EB] shrink-0"
                              />
                              <div className="text-[11px] text-slate-600 leading-relaxed">
                                <strong className="text-[#111827] block">Passport Preview</strong>
                                Ready for inclusion on your application record.
                              </div>
                            </div>
                          )}
                          <input
                            ref={passportInputRef}
                            type="file"
                            accept="image/jpeg,image/png"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadFile(file, 'passport_photo', 'passportPhoto');
                              e.target.value = '';
                            }}
                          />
                          <button
                            type="button"
                            disabled={uploadingKey === 'passport_photo'}
                            onClick={() => passportInputRef.current?.click()}
                            className="min-h-[40px] w-full px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#2563EB] text-xs font-semibold text-[#111827] inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            {uploadingKey === 'passport_photo' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                            )}
                            <span>
                              {customerInfo.passportPhotoDocId ? 'Replace Passport Photo' : 'Upload Passport Photo (JPG/PNG)'}
                            </span>
                          </button>
                        </div>
                      )}

                      {showSignatureUploader && (
                        <div className="p-4 rounded-2xl bg-[#EFF6FF]/50 border border-[#E5E7EB] space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#111827]">Signature Specimen</span>
                            {customerInfo.signatureDocId && (
                              <span className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                                <Check className="w-3 h-3" /> Saved
                              </span>
                            )}
                          </div>
                          <input
                            ref={signatureInputRef}
                            type="file"
                            accept="image/jpeg,image/png,application/pdf"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadFile(file, 'signature_specimen', 'signature');
                              e.target.value = '';
                            }}
                          />
                          <button
                            type="button"
                            disabled={uploadingKey === 'signature_specimen'}
                            onClick={() => signatureInputRef.current?.click()}
                            className="min-h-[40px] w-full px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#2563EB] text-xs font-semibold text-[#111827] inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            {uploadingKey === 'signature_specimen' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                            )}
                            <span>
                              {customerInfo.signatureDocId ? 'Replace Signature File' : 'Upload Signature Specimen'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingStep}
                      className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {savingStep && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Save &amp; Continue to Service Questions</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: DYNAMIC SERVICE-SPECIFIC REQUIREMENTS */}
              {wizardStep === 2 && (
                <form
                  onSubmit={validateAndContinueStep2}
                  className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-7 space-y-5"
                >
                  <div className="pb-3 border-b border-[#E5E7EB]">
                    <h2 className="text-lg font-extrabold text-[#111827]">
                      Step 2: {selectedService.title} Requirements
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Provide the exact details needed specifically for this service.
                    </p>
                  </div>

                  <div className="space-y-4">
                    {(selectedService.fields || []).map((fld) => {
                      const allFields = selectedService.fields || [];
                      const depCfg = getActiveDependentConfig(fld);
                      const isActive = !depCfg || isDependentFieldActive(fld, allFields, answersMap);
                      if (depCfg && depCfg.inactiveMode === 'hide' && !isActive) {
                        return null;
                      }
                      const parentLabel = depCfg
                        ? allFields.find((f) => f.fieldKey === depCfg.parentFieldKey)?.label
                        : null;
                      return (
                        <div key={fld.id}>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            {fld.label}{' '}
                            {fld.isRequired && isActive && <span className="text-rose-500">*</span>}
                            {parentLabel && isActive && (
                              <span className="ml-1.5 text-[10px] font-medium text-slate-500">
                                (filtered by {parentLabel})
                              </span>
                            )}
                          </label>
                          {renderDynamicInput(fld)}
                          {fld.helpText && (
                            <p className="text-[11px] text-slate-500 mt-1">{fld.helpText}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#E5E7EB]">
                    <button
                      type="button"
                      onClick={() => setWizardStep(1)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <button
                      type="submit"
                      className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>Continue to Document Upload</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: SECURE SUPPORTING DOCUMENT UPLOAD */}
              {wizardStep === 3 && (
                <div className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-7 space-y-5">
                  <div className="pb-3 border-b border-[#E5E7EB]">
                    <h2 className="text-lg font-extrabold text-[#111827]">
                      Step 3: Supporting Documents (JPG, PNG, or PDF · Max 5MB)
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Files are stored privately and accessible only to you and verified MenMex administrators.
                    </p>
                  </div>

                  <div className="space-y-3">
                    {selectedService.requiredDocumentTypes.map((docOpt) => {
                      const matching = uploadedDocs.filter((d) => d.documentCategory === docOpt.categoryKey);
                      const { isRequired, isConditional } = isDocSlotRequired(docOpt);
                      const inputId = `upload-${docOpt.categoryKey}`;
                      return (
                        <div
                          key={docOpt.categoryKey}
                          className={`p-4 rounded-2xl border space-y-2.5 ${
                            isRequired
                              ? 'bg-[#EFF6FF]/60 border-[#38BDF8]'
                              : 'bg-[#EFF6FF]/40 border-[#E5E7EB]'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs sm:text-sm font-bold text-[#111827]">
                                  {docOpt.label}
                                </span>
                                <span
                                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                                    isRequired
                                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                      : 'bg-white border border-[#E5E7EB] text-slate-500'
                                  }`}
                                >
                                  {isConditional
                                    ? 'Required for Replacement / Reissue'
                                    : isRequired
                                    ? 'Required'
                                    : 'Optional'}
                                </span>
                              </div>
                              {docOpt.description && (
                                <p className="text-xs text-slate-600 mt-0.5">{docOpt.description}</p>
                              )}
                            </div>

                            <div>
                              <input
                                id={inputId}
                                type="file"
                                accept="image/jpeg,image/png,application/pdf"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleUploadFile(f, docOpt.categoryKey);
                                  e.target.value = '';
                                }}
                              />
                              <label
                                htmlFor={inputId}
                                className="min-h-[40px] px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#2563EB] text-xs font-bold text-[#2563EB] inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                {uploadingKey === docOpt.categoryKey ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Upload className="w-3.5 h-3.5" />
                                )}
                                <span>Select File</span>
                              </label>
                            </div>
                          </div>

                          {matching.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              {matching.map((doc) => (
                                <div
                                  key={doc.id}
                                  className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-emerald-200 text-xs"
                                >
                                  <span className="truncate font-semibold text-[#111827]">
                                    {doc.originalFileName} ({Math.max(1, Math.round(doc.fileSize / 1024))} KB)
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleSecurePreviewDownload(doc, false)}
                                      className="text-[#2563EB] font-semibold hover:underline cursor-pointer"
                                    >
                                      Download
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteDocument(doc.id)}
                                      className="text-rose-600 hover:text-rose-700 cursor-pointer"
                                      aria-label="Remove uploaded document"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* General extra evidence upload */}
                    <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-slate-600">
                        <strong className="text-[#111827] block">Additional Supporting Document (Optional)</strong>
                        Any extra evidence, receipt, or official letter to help process your affidavit faster.
                      </div>
                      <div>
                        <input
                          id="upload-extra-evidence"
                          type="file"
                          accept="image/jpeg,image/png,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadFile(f, 'extra_evidence');
                            e.target.value = '';
                          }}
                        />
                        <label
                          htmlFor="upload-extra-evidence"
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#2563EB] text-xs font-bold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {uploadingKey === 'extra_evidence' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                          )}
                          <span>Attach Extra File</span>
                        </label>
                      </div>
                    </div>

                    {uploadedDocs
                      .filter(
                        (d) => !selectedService.requiredDocumentTypes.some((req) => req.categoryKey === d.documentCategory)
                      )
                      .map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between gap-2 bg-white px-3.5 py-2.5 rounded-xl border border-emerald-200 text-xs"
                        >
                          <span className="truncate font-semibold text-[#111827]">
                            [{doc.documentCategory}] {doc.originalFileName} ({Math.max(1, Math.round(doc.fileSize / 1024))} KB)
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteDocument(doc.id)}
                            className="text-rose-600 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#E5E7EB]">
                    <button
                      type="button"
                      onClick={() => setWizardStep(2)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorBanner(null);
                        for (const docOpt of selectedService.requiredDocumentTypes || []) {
                          const { isRequired, isConditional } = isDocSlotRequired(docOpt);
                          if (!isRequired) continue;
                          const found = uploadedDocs.some((d) => d.documentCategory === docOpt.categoryKey);
                          if (!found) {
                            setErrorBanner(
                              isConditional
                                ? `Please upload "${docOpt.label}" because you selected "${docOpt.requiredWhenEquals}".`
                                : `Please upload the required supporting document: ${docOpt.label}.`
                            );
                            return;
                          }
                        }
                        setWizardStep(4);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>Review Application</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 4: COMPLETE APPLICATION REVIEW & SUBMISSION */}
              {wizardStep === 4 && (
                <form
                  onSubmit={handleSubmitApplication}
                  className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-7 space-y-6"
                >
                  <div className="pb-3 border-b border-[#E5E7EB]">
                    <h2 className="text-lg font-extrabold text-[#111827]">
                      Step 4: Review &amp; Submit Application
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Verify every section carefully. You can edit any section before submitting.
                    </p>
                  </div>

                  {/* Section 1: Customer Info Review */}
                  <div className="rounded-2xl bg-[#EFF6FF]/40 border border-[#E5E7EB] p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                        Applicant Personal Information
                      </h3>
                      <button
                        type="button"
                        onClick={() => setWizardStep(1)}
                        className="text-xs font-bold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs flex-1">
                        {applicableCustomerFields.map((meta) => (
                          <div key={meta.key}>
                            <span className="text-slate-500">{meta.label}: </span>
                            <span className="font-semibold text-[#111827]">
                              {getProfileValue(customerInfo, meta.key) || '—'}
                            </span>
                          </div>
                        ))}
                        {(selectedService.whatsappContactEnabled ?? true) && (
                          <div>
                            <span className="text-slate-500">WhatsApp Number: </span>
                            <span className="font-semibold text-[#111827]">
                              {customerInfo.whatsappNumber
                                ? formatWhatsAppForStorage(customerInfo.whatsappNumber)
                                : '—'}
                            </span>
                          </div>
                        )}
                      </div>
                      {showPassportUploader && (
                        <div className="shrink-0 flex flex-col items-start sm:items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-500 uppercase">Passport Photo</span>
                          {passportPreviewUrl ? (
                            <img
                              src={passportPreviewUrl}
                              alt="Applicant passport"
                              className="w-20 h-24 object-cover rounded-xl border border-[#E5E7EB] bg-white"
                            />
                          ) : (
                            <span className="text-xs text-slate-500">
                              {customerInfo.passportPhotoDocId ? 'Attached' : 'Not uploaded'}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section 2: Affidavit Responses Review */}
                  <div className="rounded-2xl bg-[#EFF6FF]/40 border border-[#E5E7EB] p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                        {selectedService.title} — Details
                      </h3>
                      <button
                        type="button"
                        onClick={() => setWizardStep(2)}
                        className="text-xs font-bold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    </div>
                    <div className="space-y-2 text-xs">
                      {(selectedService.fields || []).map((fld) => {
                        const allFields = selectedService.fields || [];
                        const depCfg = getActiveDependentConfig(fld);
                        const isActive = !depCfg || isDependentFieldActive(fld, allFields, answersMap);
                        if (depCfg && depCfg.inactiveMode === 'hide' && !isActive) {
                          return null;
                        }
                        return (
                          <div key={fld.id} className="border-b border-sky-100 last:border-0 pb-1.5 last:pb-0">
                            <span className="text-slate-500 block">{fld.label}</span>
                            <span className="font-semibold text-[#111827] whitespace-pre-wrap">
                              {formatAnswerDisplay(fld, isActive ? answersMap[fld.fieldKey] || '' : '')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Section 3: Documents Review */}
                  <div className="rounded-2xl bg-[#EFF6FF]/40 border border-[#E5E7EB] p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                        Uploaded Documents ({uploadedDocs.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => setWizardStep(3)}
                        className="text-xs font-bold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    </div>
                    {uploadedDocs.length === 0 ? (
                      <p className="text-xs text-slate-500">No supporting documents attached.</p>
                    ) : (
                      <ul className="space-y-1.5 text-xs">
                        {uploadedDocs.map((doc) => (
                          <li key={doc.id} className="flex items-center justify-between text-[#111827]">
                            <span className="font-medium truncate">
                              • {doc.originalFileName} ({doc.documentCategory})
                            </span>
                            <span className="text-slate-500 font-mono-nums">
                              {Math.max(1, Math.round(doc.fileSize / 1024))} KB
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Compliance & Accuracy Declaration */}
                  <label className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50 border border-[#E5E7EB] cursor-pointer text-xs text-slate-700 leading-relaxed">
                    <input
                      type="checkbox"
                      checked={declarationConfirmed}
                      onChange={(e) => setDeclarationConfirmed(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#2563EB] shrink-0"
                    />
                    <span>
                      I confirm that all information and supporting documents submitted above are true, accurate, and complete to the best of my knowledge. I understand this submission is queued for administrative review and legal processing.
                    </span>
                  </label>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setWizardStep(3)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[48px] px-7 py-3 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                      <span>{editingAffidavitAppId ? 'Resubmit Affidavit Application' : 'Submit Application'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ================= MAIN UNIVERSAL SERVICES CATALOGUE =================
  return (
    <div className={embeddedInPortal ? 'space-y-5' : 'bg-white text-[#111827] py-6 sm:py-10 min-h-[75vh]'}>
      <div className={embeddedInPortal ? 'space-y-5' : 'max-w-5xl mx-auto px-4 sm:px-6 space-y-6'}>
        {!embeddedInPortal && (
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => goBack('document-category')}
              className="min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-[#111827] hover:text-[#2563EB] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Document Categories</span>
            </button>
            <span className="text-xs font-mono-nums font-semibold text-[#2563EB]">
              {services.length} Official Services
            </span>
          </div>
        )}

        {/* Header Banner */}
        <div className="rounded-3xl bg-gradient-to-br from-[#EFF6FF] via-[#EFF6FF]/70 to-white border border-[#E5E7EB] p-6 sm:p-8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] text-white flex items-center justify-center shrink-0">
                <FileCheck2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h1 className="text-xl sm:text-3xl font-extrabold text-[#111827] tracking-tight">
                  OFFICIAL DOCUMENT &amp; AFFIDAVIT SERVICES
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
                  Browse all {services.length} official configurable services. Fill your reusable customer profile once, answer only the requirements for your chosen service, upload supporting files securely, and track processing.
                </p>
              </div>
            </div>

            {studentUser && !embeddedInPortal && (
              <button
                type="button"
                onClick={() => setActiveTab('student-portal')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#2563EB] text-xs font-bold text-[#2563EB] cursor-pointer"
              >
                My Applications
              </button>
            )}
          </div>

          {/* Search, Category & Sub-Group Filter */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2">
            <div className="md:col-span-6 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search services (e.g., Change of Name, Age, PIN, Sponsorship)..."
                className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden text-[#111827]"
              />
            </div>
            <div className="md:col-span-3">
              <select
                value={docCategoryFilter}
                onChange={(e) => {
                  setDocCategoryFilter(e.target.value);
                  setCategoryFilter('All');
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm bg-white border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden text-[#111827]"
              >
                <option value="All">All Document Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm bg-white border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden text-[#111827]"
              >
                {categoryGroups.map((grp) => (
                  <option key={grp} value={grp}>
                    {grp === 'All' ? 'All Sub-Groups' : grp}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Catalogue Grid */}
        {loadingCatalog ? (
          <div className="py-14 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
            <span>Loading Official Services catalogue...</span>
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="rounded-3xl bg-[#EFF6FF]/40 border border-[#E5E7EB] p-8 text-center space-y-2">
            <p className="text-sm font-bold text-[#111827]">No matching service found.</p>
            <p className="text-xs text-slate-600">Try clearing your search filter or choosing &quot;All Document Categories&quot;.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
            {filteredServices.map((svc) => (
              <button
                type="button"
                key={svc.id}
                onClick={() => handleSelectAffidavit(svc)}
                className="w-full text-left rounded-2xl bg-gradient-to-br from-[#BAE6FD]/85 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] border-2 border-[#38BDF8] hover:border-[#2563EB] p-4 sm:p-5 flex flex-col justify-between gap-3.5 shadow-sm transition-all cursor-pointer group"
              >
                <div className="flex items-start gap-3.5">
                  <ServiceCardVisual
                    imageUrl={svc.imageUrl}
                    numberOrder={svc.numberOrder}
                    title={svc.title}
                  />
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1D4ED8] block">
                        {svc.categoryGroup}
                      </span>
                      <span className="text-[11px] font-mono-nums font-extrabold text-[#1D4ED8] bg-white border border-sky-200 px-2 py-0.5 rounded-md">
                        {svc.paymentRequired && svc.feeNgn > 0
                          ? `₦${Number(svc.feeNgn).toLocaleString()}`
                          : 'Free'}
                      </span>
                    </div>
                    <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8] leading-snug">
                      {svc.title}
                    </h2>
                    <p className="text-xs font-semibold text-[#1E293B] leading-relaxed line-clamp-2">
                      {svc.description}
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-sky-300/70 flex items-center justify-between text-xs">
                  <span className="text-[#1E293B] font-semibold font-mono-nums">
                    {(svc.fields || []).length} tailored questions · {svc.requiredDocumentTypes.length} doc slots
                  </span>
                  <span className="inline-flex items-center gap-1 font-extrabold text-[#1D4ED8]">
                    <span>Apply</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
