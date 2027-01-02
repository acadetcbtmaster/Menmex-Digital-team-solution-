import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  AttestationApplicationRecord,
  AttestationServiceConfig,
  RelationshipType,
  ServicePaymentRecord,
  ValidationReport
} from '../types/attestation.ts';
import type { AffidavitApplicationRecord, AffidavitPaymentRecord, AffidavitServiceRecord } from '../types/affidavit.ts';
import { AttestationDocumentPreview } from '../components/AttestationDocumentPreview.tsx';
import { DocumentServiceIcon } from '../components/DocumentServiceIcon.tsx';
import { ServiceCardVisual } from '../components/ServiceCardVisual.tsx';
import { DocumentPreviewModal, type PreviewDocumentState } from '../components/DocumentPreviewModal.tsx';
import { ThemeSwitcher } from '../components/ThemeSwitcher.tsx';
import { ensureTypedBlob, triggerBlobDownload } from '../utils/fileActions.ts';
import { AffidavitServicesView } from './AffidavitServicesView.tsx';
import { openPaystackInline } from '../utils/paystackInline.ts';
import {
  User,
  FileText,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Clock,
  Download,
  LogOut,
  Edit3,
  ArrowRight,
  ArrowLeft,
  Camera,
  Loader2,
  ShieldCheck,
  RefreshCw,
  Mail,
  Lock,
  Home,
  Layers,
  Bell,
  FilePlus2,
  FileCheck2,
  ChevronRight,
  GraduationCap,
  BookOpen,
  ExternalLink,
  Search,
  X,
  Eye,
  Copy,
  KeyRound,
  MessageSquare,
  Send,
  Upload,
  Menu,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';

declare global {
  interface Window {
    PaystackPop?: {
      setup: (options: Record<string, unknown>) => { openIframe: () => void };
    };
  }
}

function loadPaystackScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.PaystackPop) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[src="https://js.paystack.co/v1/inline.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.PaystackPop)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v1/inline.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.PaystackPop));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function compressProfileImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const maxDim = 600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(ev.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

type PortalSection = 'home' | 'services' | 'affidavit-services' | 'applications' | 'documents' | 'apply' | 'payments' | 'profile';

export const StudentPortalView: React.FC = () => {
  const {
    data,
    studentUser,
    studentLogin,
    studentRegister,
    studentLogout,
    refreshStudentProfile,
    adminLogin,
    pendingResetToken,
    setPendingResetToken,
    pendingVerifyEmailToken,
    setPendingVerifyEmailToken,
    authFetch,
    pendingPaymentRef,
    setPendingPaymentRef,
    setActiveTab,
    setSelectedServiceForEnquiry,
    documentCategories,
    documentServices,
    refreshDocumentCatalog,
    postLoginTab,
    setPostLoginTab,
    setSelectedAffidavitIdOrSlug,
    setEditingAffidavitAppId
  } = useApp();

  // Auth View State
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'admin' | 'forgot' | 'reset'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [adminIdentifier, setAdminIdentifier] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [authSuccessMsg, setAuthSuccessMsg] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [verificationNoticeToken, setVerificationNoticeToken] = useState<string | null>(null);

  // App-Style Dashboard Navigation State
  const [portalTab, setPortalTab] = useState<PortalSection>('home');
  const [servicesDrillMode, setServicesDrillMode] = useState<'main' | 'document-categories' | 'document-list'>('main');
  const [portalDocCategoryId, setPortalDocCategoryId] = useState<string>('cat-affidavits-attestations');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [selectedDetailApp, setSelectedDetailApp] = useState<AttestationApplicationRecord | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [servicesMenuExpanded, setServicesMenuExpanded] = useState(false);

  // Service & Gateway
  const [serviceConfig, setServiceConfig] = useState<AttestationServiceConfig | null>(null);
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [paystackPublicKey, setPaystackPublicKey] = useState('');

  // Student Data
  const [applications, setApplications] = useState<AttestationApplicationRecord[]>([]);
  const [affidavitApps, setAffidavitApps] = useState<AffidavitApplicationRecord[]>([]);
  const [affidavitServicesList, setAffidavitServicesList] = useState<AffidavitServiceRecord[]>([]);
  const [portalAffidavitSearch, setPortalAffidavitSearch] = useState('');
  const [portalAffidavitGroup, setPortalAffidavitGroup] = useState('All');
  const [affidavitPayments, setAffidavitPayments] = useState<AffidavitPaymentRecord[]>([]);
  const [selectedAffidavitDetail, setSelectedAffidavitDetail] = useState<AffidavitApplicationRecord | null>(null);
  const [payments, setPayments] = useState<ServicePaymentRecord[]>([]);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [portalBanner, setPortalBanner] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [affidavitDocPreview, setAffidavitDocPreview] = useState<PreviewDocumentState | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<
    Record<string, { content: string; comment: string; attachmentDocId?: string; attachmentName?: string }>
  >({});
  const [submittingNoteId, setSubmittingNoteId] = useState<string | null>(null);
  const [uploadingNoteFileId, setUploadingNoteFileId] = useState<string | null>(null);

  // Profile Edit State
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profilePhoto, setProfilePhoto] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Payment & Multi-Step Application Form Wizard State
  const [activeApp, setActiveApp] = useState<AttestationApplicationRecord | null>(null);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1); // 1=Section A, 2=Section B, 3=Section C, 4=Review
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [verifyingRefInput, setVerifyingRefInput] = useState('');

  // Form Fields (Sections A, B, C)
  const [institutionName, setInstitutionName] = useState('');
  const [recipientDesignation, setRecipientDesignation] = useState('The Registrar');
  const [institutionAddress, setInstitutionAddress] = useState('');
  const [institutionCity, setInstitutionCity] = useState('');
  const [institutionState, setInstitutionState] = useState('');
  const [studentFullName, setStudentFullName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [parentFullName, setParentFullName] = useState('');
  const [relationshipType, setRelationshipType] = useState<RelationshipType>('Biological Father');
  const [parentPhone, setParentPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [parentAddress, setParentAddress] = useState('');
  const [declarationConfirmed, setDeclarationConfirmed] = useState(false);
  const [validationResult, setValidationResult] = useState<ValidationReport | null>(null);
  const [submittingApp, setSubmittingApp] = useState(false);

  const loadServiceConfig = async () => {
    try {
      const res = await fetch('/api/attestation/service');
      const json = await res.json();
      if (json.success && json.service) {
        setServiceConfig(json.service);
        setGatewayConfigured(Boolean(json.gateway?.configured));
        setPaystackPublicKey(json.gateway?.publicKey || '');
      }
    } catch {
      // ignore
    }
  };

  const loadStudentWorkspace = async () => {
    if (!studentUser) return;
    setLoadingPortal(true);
    try {
      const [appsRes, payRes, affRes, affPayRes] = await Promise.all([
        authFetch('/api/student/applications'),
        authFetch('/api/student/payments'),
        authFetch('/api/affidavits/applications'),
        authFetch('/api/affidavits/payments')
      ]);
      const appsJson = await appsRes.json();
      const payJson = await payRes.json();
      const affJson = await affRes.json();
      const affPayJson = await affPayRes.json();
      if (appsJson.success) setApplications(appsJson.applications || []);
      if (payJson.success) setPayments(payJson.payments || []);
      if (affJson.success) setAffidavitApps(affJson.applications || []);
      if (affPayJson.success) setAffidavitPayments(affPayJson.payments || []);
    } catch {
      // ignore
    } finally {
      setLoadingPortal(false);
    }
  };

  useEffect(() => {
    loadServiceConfig();
    refreshDocumentCatalog();
    fetch('/api/affidavits/services')
      .then((res) => res.json())
      .then((json) => {
        if (json.success && Array.isArray(json.services)) {
          setAffidavitServicesList(json.services);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (studentUser) {
      setProfileName(studentUser.fullName);
      setProfilePhone(studentUser.phoneNumber);
      setProfilePhoto(studentUser.profilePhotoUrl || '');
      setStudentFullName((prev) => prev || studentUser.fullName);
      loadStudentWorkspace();
      if (postLoginTab === 'affidavit-services') {
        setPortalTab('affidavit-services');
        setPostLoginTab(null);
      }
    }
  }, [studentUser?.id]);

  // Verify Paystack callback ref automatically if user returned from Paystack checkout
  useEffect(() => {
    if (studentUser && pendingPaymentRef) {
      const ref = pendingPaymentRef;
      setPendingPaymentRef(null);
      verifyPaymentReference(ref);
    }
  }, [studentUser?.id, pendingPaymentRef]);

  // Open Reset Password screen automatically when arriving via email reset link
  useEffect(() => {
    if (pendingResetToken) {
      setAuthMode('reset');
      setAuthError('');
      setAuthSuccessMsg('');
    }
  }, [pendingResetToken]);

  // Automatically verify email address when arriving via verification email link
  useEffect(() => {
    if (!pendingVerifyEmailToken) return;
    const tok = pendingVerifyEmailToken;
    setPendingVerifyEmailToken(null);
    (async () => {
      try {
        const res = await fetch('/api/student/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: tok })
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) {
          setVerificationNoticeToken(null);
          setAuthSuccessMsg('Your email address has been verified successfully! You can now sign in.');
          setPortalBanner({ type: 'success', message: 'Your email address has been verified successfully.' });
          await refreshStudentProfile();
        } else {
          const msg = json?.message || 'This email verification link is invalid or has already been used.';
          setAuthError(msg);
          setPortalBanner({ type: 'error', message: msg });
        }
      } catch {
        setAuthError('Network error while verifying your email address. Please try again.');
      }
    })();
  }, [pendingVerifyEmailToken]);

  const populateFormFromApp = (app: AttestationApplicationRecord) => {
    setActiveApp(app);
    setInstitutionName(app.institutionName || '');
    setRecipientDesignation(app.recipientDesignation || 'The Registrar');
    setInstitutionAddress(app.institutionAddress || '');
    setInstitutionCity(app.institutionCity || '');
    setInstitutionState(app.institutionState || '');
    setStudentFullName(app.studentFullName || studentUser?.fullName || '');
    setRegistrationNumber(app.registrationNumber || '');
    setParentFullName(app.parentFullName || '');
    setRelationshipType(app.relationshipType || 'Biological Father');
    setParentPhone(app.parentPhone || '');
    setWhatsappNumber(app.whatsappNumber || '');
    setParentAddress(app.parentAddress || '');
    setDeclarationConfirmed(Boolean(app.declarationConfirmed));
    setValidationResult(app.validationReport || null);
    setWizardStep(1);
    setPortalTab('apply');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    const res = await studentLogin(loginEmail, loginPassword);
    setAuthLoading(false);
    if (!res.success) {
      setAuthError(res.message || 'Sign in failed.');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (regPassword !== regConfirmPassword) {
      setAuthError('Password and password confirmation do not match.');
      return;
    }
    setAuthLoading(true);
    const res = await studentRegister({
      fullName: regFullName,
      email: regEmail,
      phoneNumber: regPhone,
      password: regPassword,
      passwordConfirmation: regConfirmPassword
    });
    setAuthLoading(false);
    if (!res.success) {
      setAuthError(res.message || 'Account creation failed.');
    } else if (res.verificationToken) {
      setVerificationNoticeToken(res.verificationToken);
    }
  };

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccessMsg('');
    setAuthLoading(true);
    const res = await adminLogin(adminPassInput, adminIdentifier);
    setAuthLoading(false);
    if (res.success) {
      setAdminPassInput('');
      setActiveTab('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setAuthError(res.message || 'Incorrect administrator credentials.');
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccessMsg('');
    setAuthLoading(true);
    try {
      const res = await fetch('/api/student/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim() })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setAuthError(json?.message || 'Unable to process password reset request.');
      } else {
        setAuthSuccessMsg(
          json.message || 'If an account exists for that email address, we have sent a password reset link.'
        );
      }
    } catch {
      setAuthError('Network error sending password reset request. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccessMsg('');
    if (resetNewPassword.length < 6) {
      setAuthError('New password must be at least 6 characters.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setAuthError('New password and confirmation do not match.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/student/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: pendingResetToken || '',
          newPassword: resetNewPassword,
          confirmPassword: resetConfirmPassword
        })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setAuthError(json?.message || 'Reset link is invalid or expired.');
      } else {
        setAuthSuccessMsg(json.message || 'Password reset successfully. Please sign in now.');
        setResetNewPassword('');
        setResetConfirmPassword('');
        setPendingResetToken(null);
        setAuthMode('login');
      }
    } catch {
      setAuthError('Network error resetting password. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyEmailNow = async (token: string) => {
    const res = await authFetch('/api/student/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token })
    });
    const json = await res.json();
    if (json.success) {
      setVerificationNoticeToken(null);
      setPortalBanner({ type: 'success', message: 'Your email address is now verified.' });
      await refreshStudentProfile();
    } else {
      setPortalBanner({ type: 'error', message: json.message || 'Email verification failed.' });
    }
  };

  const handleResendVerificationEmail = async () => {
    try {
      const res = await authFetch('/api/student/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        setPortalBanner({ type: 'success', message: json.message || 'Verification email sent.' });
      } else {
        setPortalBanner({ type: 'error', message: json?.message || 'Could not send verification email right now.' });
      }
    } catch {
      setPortalBanner({ type: 'error', message: 'Network error while sending verification email.' });
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressProfileImage(file);
      setProfilePhoto(dataUrl);
    } catch {
      setPortalBanner({ type: 'error', message: 'Unable to process image file.' });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setPortalBanner(null);
    try {
      const res = await authFetch('/api/student/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: profileName,
          phoneNumber: profilePhone,
          profilePhotoUrl: profilePhoto
        })
      });
      const json = await res.json();
      if (json.success) {
        await refreshStudentProfile();
        setPortalBanner({ type: 'success', message: 'Personal profile updated and saved.' });
      } else {
        setPortalBanner({ type: 'error', message: json.message || 'Unable to update profile.' });
      }
    } catch {
      setPortalBanner({ type: 'error', message: 'Network error saving profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const verifyPaymentReference = async (reference: string) => {
    const cleanRef = reference.trim();
    if (!cleanRef) return;
    if (cleanRef.toUpperCase().startsWith('PAY-AFF-')) {
      await verifyAffidavitPaymentFromHistory(cleanRef);
      return;
    }

    setPaymentProcessing(true);
    setPortalBanner({ type: 'info', message: `Verifying payment reference ${cleanRef} with Paystack...` });
    try {
      const res = await authFetch('/api/attestation/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference: cleanRef })
      });
      const json = await res.json();
      if (res.ok && json.success && json.application) {
        await loadStudentWorkspace();
        setPortalBanner({
          type: 'success',
          message: 'Payment verified on server! Your Parent/Guardian Attestation form is now unlocked.'
        });
        populateFormFromApp(json.application);
      } else if (res.status === 202 || json.pending) {
        await loadStudentWorkspace();
        setPortalBanner({
          type: 'info',
          message:
            json.message ||
            `Payment ${cleanRef} is still pending confirmation on Paystack. Complete payment or click Re-Verify shortly.`
        });
      } else {
        await loadStudentWorkspace();
        setPortalBanner({
          type: 'error',
          message: json.message || 'Server could not verify payment. Please confirm payment completed on Paystack.'
        });
      }
    } catch {
      setPortalBanner({ type: 'error', message: 'Network error verifying payment.' });
    } finally {
      setPaymentProcessing(false);
    }
  };

  const verifyAffidavitPaymentFromHistory = async (reference: string) => {
    const cleanRef = reference.trim();
    if (!cleanRef) return;
    setPaymentProcessing(true);
    setPortalBanner({ type: 'info', message: `Verifying affidavit payment ${cleanRef} with Paystack...` });
    try {
      const res = await authFetch('/api/affidavits/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference: cleanRef })
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await loadStudentWorkspace();
        setPortalBanner({
          type: 'success',
          message: 'Affidavit payment verified! Open Affidavit Services to complete and submit your form.'
        });
      } else if (res.status === 202 || json.pending) {
        await loadStudentWorkspace();
        setPortalBanner({
          type: 'info',
          message:
            json.message ||
            `Affidavit payment ${cleanRef} is still pending confirmation on Paystack. Complete transfer or click Re-Verify shortly.`
        });
      } else {
        await loadStudentWorkspace();
        setPortalBanner({
          type: 'error',
          message: json.message || 'Server could not verify affidavit payment.'
        });
      }
    } catch {
      setPortalBanner({ type: 'error', message: 'Network error verifying affidavit payment.' });
    } finally {
      setPaymentProcessing(false);
    }
  };

  const handleInitiatePayment = async () => {
    setPaymentProcessing(true);
    setPortalBanner(null);
    try {
      const res = await authFetch('/api/attestation/payments/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setPortalBanner({
          type: 'error',
          message: json.message || 'Could not start payment session.'
        });
        setPaymentProcessing(false);
        return;
      }

      setVerifyingRefInput(json.reference);
      await loadStudentWorkspace();

      const pubKey = json.publicKey || paystackPublicKey;

      const opened = studentUser
        ? await openPaystackInline({
            accessCode: json.accessCode,
            publicKey: pubKey,
            email: studentUser.email,
            amountKobo: json.amountKobo,
            reference: json.reference,
            onSuccess: (ref) => {
              verifyPaymentReference(ref);
            },
            onClose: () => {
              setPaymentProcessing(false);
              setPortalBanner({
                type: 'info',
                message: `Payment window closed. Reference: ${json.reference}. If you completed payment, click "Verify Payment" below.`
              });
            }
          })
        : false;

      if (!opened) {
        setPaymentProcessing(false);
        if (json.authorizationUrl) {
          setPortalBanner({
            type: 'info',
            message: `Payment initialized (Reference: ${json.reference}). Complete payment in Paystack, then click "Verify Payment".`
          });
          window.open(json.authorizationUrl, '_blank', 'noopener,noreferrer');
        }
      }
    } catch {
      setPortalBanner({ type: 'error', message: 'Network error initializing Paystack payment.' });
      setPaymentProcessing(false);
    }
  };

  const handleSaveOrSubmitApplication = async (action: 'save_draft' | 'submit') => {
    if (!activeApp) return;
    setSubmittingApp(true);
    setPortalBanner(null);
    setValidationResult(null);
    try {
      const res = await authFetch(`/api/student/applications/${activeApp.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          institutionName,
          recipientDesignation,
          institutionAddress,
          institutionCity,
          institutionState,
          studentFullName,
          registrationNumber,
          parentFullName,
          relationshipType,
          parentPhone,
          whatsappNumber: whatsappNumber.trim(),
          parentAddress,
          declarationConfirmed
        })
      });
      const json = await res.json();
      if (json.validationReport) {
        setValidationResult(json.validationReport);
      }
      if (json.application) {
        setActiveApp(json.application);
      }
      await loadStudentWorkspace();

      if (res.ok && json.success) {
        setPortalBanner({
          type: 'success',
          message: json.message || (action === 'submit' ? 'Application submitted for review!' : 'Progress saved.')
        });
        if (action === 'submit') {
          setPortalTab('applications');
        }
      } else {
        setPortalBanner({
          type: 'error',
          message: json.message || 'Please review the highlighted fields and try again.'
        });
      }
    } catch {
      setPortalBanner({ type: 'error', message: 'Network error saving application.' });
    } finally {
      setSubmittingApp(false);
    }
  };

  const handleDownloadPdf = async (app: AttestationApplicationRecord) => {
    try {
      const res = await authFetch(`/api/attestation/applications/${app.id}/document`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: 'Unable to download PDF.' }));
        setPortalBanner({ type: 'error', message: err.message });
        return;
      }
      const blob = await res.blob();
      triggerBlobDownload(blob, `${app.referenceNumber}-Attestation.pdf`, 'application/pdf');
    } catch {
      setPortalBanner({ type: 'error', message: 'Error downloading PDF document.' });
    }
  };

  const handleCustomerAffidavitDocAccess = async (
    doc: { id: string; originalFileName: string; mimeType: string; fileSize?: number },
    preview = false
  ) => {
    try {
      const res = await authFetch(`/api/affidavits/documents/${doc.id}/download${preview ? '?inline=1' : ''}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: 'Unable to access released document.' }));
        setPortalBanner({ type: 'error', message: err.message || 'Unable to access released document.' });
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
        setAffidavitDocPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return { url, mime, name: fileName, size: blob.size || doc.fileSize };
        });
      } else {
        triggerBlobDownload(blob, fileName, mime);
      }
    } catch {
      setPortalBanner({ type: 'error', message: 'Network error downloading document.' });
    }
  };

  const handleUploadNoteAttachment = async (appId: string, noteId: string, file: File) => {
    const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setPortalBanner({ type: 'error', message: 'Only JPG, PNG, and PDF files are supported for attachments.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPortalBanner({ type: 'error', message: 'Attachment must be 5MB or smaller.' });
      return;
    }
    setUploadingNoteFileId(noteId);
    setPortalBanner(null);
    try {
      const fileBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const res = await authFetch('/api/affidavits/documents/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: appId,
          documentCategory: 'note_reply_attachment',
          fileName: file.name,
          fileBase64
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setPortalBanner({ type: 'error', message: json.message || 'Failed to upload attachment.' });
        return;
      }
      setNoteDrafts((prev) => ({
        ...prev,
        [noteId]: {
          content: prev[noteId]?.content ?? '',
          comment: prev[noteId]?.comment ?? '',
          attachmentDocId: json.document.id,
          attachmentName: json.document.originalFileName
        }
      }));
      setPortalBanner({ type: 'success', message: `Attached "${json.document.originalFileName}". Click Send Edited Note to submit.` });
    } catch {
      setPortalBanner({ type: 'error', message: 'Network error uploading attachment.' });
    } finally {
      setUploadingNoteFileId(null);
    }
  };

  const handleSubmitEditedNote = async (
    appId: string,
    note: { id: string; content: string; applicantEditedContent?: string; applicantNote?: string }
  ) => {
    const draft = noteDrafts[note.id];
    const editedContent = (draft?.content ?? note.applicantEditedContent ?? note.content).trim();
    const applicantNote = (draft?.comment ?? note.applicantNote ?? '').trim();
    const attachmentDocId = draft?.attachmentDocId || '';

    setSubmittingNoteId(note.id);
    setPortalBanner(null);
    try {
      const res = await authFetch(`/api/affidavits/applications/${appId}/notes/${note.id}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicantEditedContent: editedContent,
          applicantNote,
          attachmentDocId: attachmentDocId || undefined
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setPortalBanner({ type: 'error', message: json.message || 'Failed to send edited note back.' });
        return;
      }
      setSelectedAffidavitDetail(json.application);
      setAffidavitApps((prev) => prev.map((a) => (a.id === json.application.id ? json.application : a)));
      setNoteDrafts((prev) => {
        const copy = { ...prev };
        delete copy[note.id];
        return copy;
      });
      setPortalBanner({ type: 'success', message: 'Your edited note has been sent back to the administrator.' });
    } catch {
      setPortalBanner({ type: 'error', message: 'Network error sending edited note.' });
    } finally {
      setSubmittingNoteId(null);
    }
  };

  const getStatusMeta = (status: AttestationApplicationRecord['status']) => {
    switch (status) {
      case 'Document Ready':
      case 'Approved':
        return {
          label: 'Approved',
          badgeClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
          dotClass: 'bg-emerald-500'
        };
      case 'Correction Required':
        return {
          label: 'Correction Required',
          badgeClass: 'text-rose-700 bg-rose-50 border-rose-200',
          dotClass: 'bg-rose-500'
        };
      case 'Rejected':
        return {
          label: 'Rejected',
          badgeClass: 'text-rose-700 bg-rose-50 border-rose-200',
          dotClass: 'bg-rose-500'
        };
      case 'Submitted':
      case 'Processing':
      case 'Under Review':
        return {
          label: 'Processing',
          badgeClass: 'text-[#2563EB] bg-[#EFF6FF] border-[#38BDF8]/40',
          dotClass: 'bg-[#2563EB]'
        };
      case 'Payment Confirmed':
      case 'Form Incomplete':
        return {
          label: 'Pending',
          badgeClass: 'text-amber-700 bg-amber-50 border-amber-200',
          dotClass: 'bg-amber-500'
        };
      default:
        return {
          label: status || 'Pending',
          badgeClass: 'text-amber-700 bg-amber-50 border-amber-200',
          dotClass: 'bg-amber-500'
        };
    }
  };

  const switchSection = (sec: PortalSection) => {
    setPortalTab(sec);
    if (sec === 'services') {
      setServicesDrillMode('main');
    }
    setNotificationsOpen(false);
    setSelectedDetailApp(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ==================== UNAUTHENTICATED SCREEN ====================
  if (!studentUser) {
    return (
      <div className="bg-[#F4F6FA] dark:bg-[#080B1C] py-10 sm:py-16 px-4 sm:px-6 min-h-[78vh]">
        <div className="max-w-md mx-auto bg-white dark:bg-[#101B2B] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-[#EEF2FF] dark:bg-[#192943] border border-[#DDE2E9] dark:border-[#263A59] flex items-center justify-center mx-auto">
              {data?.settings?.logoUrl ? (
                <img src={data.settings.logoUrl} alt="MENMEX DIGITAL SOLUTION TEAM" className="w-8 h-8 object-contain" />
              ) : (
                <span className="font-semibold text-[#4161ED] text-lg">M</span>
              )}
            </div>
            <h1 className="text-2xl font-semibold text-[#172033] dark:text-[#D9E3F1] tracking-tight">
              {authMode === 'login'
                ? 'Sign In to Your Account'
                : authMode === 'register'
                ? 'Create an Account'
                : authMode === 'admin'
                ? 'Administrator Sign In'
                : authMode === 'forgot'
                ? 'Reset Your Password'
                : 'Set a New Password'}
            </h1>
            <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF]">
              {authMode === 'login'
                ? 'Sign in to access your MENMEX DIGITAL SOLUTION TEAM applications and documents.'
                : authMode === 'register'
                ? 'Create one account to apply for services and manage your documents with MENMEX DIGITAL SOLUTION TEAM.'
                : authMode === 'admin'
                ? 'Enter your administrator credentials to access the management console.'
                : authMode === 'forgot'
                ? 'Enter your registered email address to receive a password reset link.'
                : 'Enter a new password for your MENMEX DIGITAL SOLUTION TEAM account.'}
            </p>
          </div>

          {(authMode === 'login' || authMode === 'register' || authMode === 'admin') && (
            <div className="grid grid-cols-3 p-1 bg-[#F4F6FA] dark:bg-[#0D1626] rounded-lg text-xs sm:text-sm font-medium border border-[#DDE2E9] dark:border-[#1E2E46]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                  setAuthSuccessMsg('');
                }}
                className={`min-h-[40px] rounded-md transition-colors cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-[#4161ED] text-white shadow-xs'
                    : 'text-[#5B677D] dark:text-[#8FA3BF] hover:text-[#172033] dark:hover:text-[#D9E3F1]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                  setAuthSuccessMsg('');
                }}
                className={`min-h-[40px] rounded-md transition-colors cursor-pointer ${
                  authMode === 'register'
                    ? 'bg-[#4161ED] text-white shadow-xs'
                    : 'text-[#5B677D] dark:text-[#8FA3BF] hover:text-[#172033] dark:hover:text-[#D9E3F1]'
                }`}
              >
                Sign Up
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('admin');
                  setAuthError('');
                  setAuthSuccessMsg('');
                }}
                className={`min-h-[40px] rounded-md transition-colors cursor-pointer ${
                  authMode === 'admin'
                    ? 'bg-[#4161ED] text-white shadow-xs'
                    : 'text-[#5B677D] dark:text-[#8FA3BF] hover:text-[#172033] dark:hover:text-[#D9E3F1]'
                }`}
              >
                Administrator
              </button>
            </div>
          )}

          {authError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {authSuccessMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{authSuccessMsg}</span>
            </div>
          )}

          {authMode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="w-full min-h-[46px] px-4 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[#111827]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(loginEmail);
                      setAuthError('');
                      setAuthSuccessMsg('');
                      setAuthMode('forgot');
                    }}
                    className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full min-h-[46px] px-4 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full min-h-[48px] py-3 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 hover:opacity-95 transition-opacity"
              >
                {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Sign In</span>
              </button>
            </form>
          ) : authMode === 'admin' ? (
            <form onSubmit={handleAdminLoginSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                  Email or Username <span className="text-slate-400 font-normal">(optional for Super Admin)</span>
                </label>
                <input
                  type="text"
                  value={adminIdentifier}
                  onChange={(e) => setAdminIdentifier(e.target.value)}
                  placeholder="e.g. staff@menmexnetwork.site"
                  className="w-full min-h-[46px] px-4 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                  Administrator Password
                </label>
                <div className="relative">
                  <input
                    type={showAdminPass ? 'text' : 'password'}
                    required
                    value={adminPassInput}
                    onChange={(e) => setAdminPassInput(e.target.value)}
                    placeholder="Enter administrator password"
                    className="w-full min-h-[46px] px-4 py-2.5 pr-11 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPass(!showAdminPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                    aria-label={showAdminPass ? 'Hide password' : 'Show password'}
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full min-h-[48px] py-3 bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
              >
                {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                <span>Open Admin Console</span>
              </button>
              <p className="text-[11px] text-slate-500 text-center">
                Sub-administrators sign in with the email/username and password created by the Super Admin.
              </p>
            </form>
          ) : authMode === 'forgot' ? (
            <form onSubmit={handleForgotPasswordSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                  Registered Email Address
                </label>
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="your-email@example.com"
                  className="w-full min-h-[46px] px-4 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full min-h-[48px] py-3 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 hover:opacity-95 transition-opacity"
              >
                {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                <span>Send Reset Link</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className="w-full text-xs font-semibold text-slate-600 hover:text-[#2563EB] cursor-pointer py-1"
              >
                ← Back to Sign In
              </button>
            </form>
          ) : authMode === 'reset' ? (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                  New Password (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full min-h-[46px] px-4 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={resetConfirmPassword}
                  onChange={(e) => setResetConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full min-h-[46px] px-4 py-2.5 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full min-h-[48px] py-3 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 hover:opacity-95 transition-opacity"
              >
                {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                <span>Save New Password</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingResetToken(null);
                  setAuthMode('login');
                  setAuthError('');
                }}
                className="w-full text-xs font-semibold text-slate-600 hover:text-[#2563EB] cursor-pointer py-1"
              >
                ← Cancel and return to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  placeholder="e.g. Ezeh Blessing Chioma"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="e.g. 08012345678"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm font-mono-nums focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Password (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regConfirmPassword}
                  onChange={(e) => setRegConfirmPassword(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-sm focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full min-h-[48px] py-3 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 hover:opacity-95 transition-opacity"
              >
                {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Create Account</span>
              </button>
            </form>
          )}

          <div className="pt-3 border-t border-[#E5E7EB] text-center">
            <button
              type="button"
              onClick={() => setActiveTab('attestation')}
              className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              Read Parent/Guardian Attestation Requirements →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== AUTHENTICATED STUDENT APP DASHBOARD ====================
  const unlockedDraft = applications.find(
    (a) => a.status === 'Payment Confirmed' || a.status === 'Form Incomplete'
  );
  const approvedDocuments = applications.filter(
    (a) => a.status === 'Approved' || a.status === 'Document Ready'
  );

  // Build real interactive notifications from student account & applications
  const notifications = [
    ...(!studentUser.emailVerified && verificationNoticeToken
      ? [
          {
            id: 'verify-email',
            title: 'Verify Your Email Address',
            detail: 'Click to verify your email for account notifications.',
            tone: 'amber' as const,
            action: () => handleVerifyEmailNow(verificationNoticeToken)
          }
        ]
      : []),
    ...applications
      .filter((a) => a.status === 'Correction Required')
      .map((a) => ({
        id: `corr-${a.id}`,
        title: `Correction Required (${a.referenceNumber})`,
        detail: a.correctionNote || 'Please update your form details and resubmit.',
        tone: 'rose' as const,
        action: () => populateFormFromApp(a)
      })),
    ...approvedDocuments.map((a) => ({
      id: `doc-${a.id}`,
      title: `Document Ready (${a.referenceNumber})`,
      detail: 'Your Parent/Guardian Attestation PDF is approved for download.',
      tone: 'emerald' as const,
      action: () => switchSection('documents')
    })),
    ...applications
      .filter((a) => a.status === 'Submitted' || a.status === 'Processing' || a.status === 'Under Review')
      .map((a) => ({
        id: `proc-${a.id}`,
        title: `Under Review (${a.referenceNumber})`,
        detail: 'Administrator verification in progress (~5 mins est.).',
        tone: 'blue' as const,
        action: () => switchSection('applications')
      }))
  ];

  const openAllServiceCategories = () => {
    setPortalAffidavitSearch('');
    setPortalAffidavitGroup('All');
    switchSection('services');
    setServicesDrillMode('document-categories');
  };

  const startOrContinueAttestation = () => {
    if (unlockedDraft) {
      populateFormFromApp(unlockedDraft);
    } else {
      setActiveApp(null);
      setWizardStep(1);
      switchSection('apply');
    }
  };

  const sidebarNavItems: { id: PortalSection; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
    { id: 'home', label: 'Dashboard', icon: Home },
    { id: 'services', label: 'Services', icon: Layers },
    { id: 'applications', label: 'My Applications', icon: FileText },
    { id: 'documents', label: 'My Documents', icon: FileCheck2 },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'profile', label: 'Profile', icon: User }
  ];

  const firstName = studentUser.fullName.split(' ')[0] || studentUser.fullName;

  return (
    <div className="app-shell-root min-h-screen bg-[#F4F6FA] dark:bg-[#080B1C] text-[#172033] dark:text-[#D9E3F1] flex flex-col transition-colors duration-200">
      {/* INSTITUTIONAL PORTAL HEADER */}
      <header className="portal-header sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="lg:hidden min-w-[40px] min-h-[40px] rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Open portal navigation"
          >
            <Menu className="w-5 h-5" strokeWidth={1.75} />
          </button>

          {/* Desktop Sidebar Collapse Toggle */}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            className="hidden lg:inline-flex min-w-[38px] min-h-[38px] rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer shrink-0 transition-colors"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-[18px] h-[18px]" strokeWidth={1.75} />
            ) : (
              <PanelLeftClose className="w-[18px] h-[18px]" strokeWidth={1.75} />
            )}
          </button>

          <button
            type="button"
            onClick={() => switchSection('home')}
            className="flex items-center gap-2.5 cursor-pointer text-left min-w-0"
          >
            {data?.settings?.logoUrl ? (
              <img
                src={data.settings.logoUrl}
                alt="MENMEX DIGITAL SOLUTION TEAM Logo"
                className="w-9 h-9 rounded-lg object-contain bg-white p-1 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-white/15 border border-white/25 text-white font-semibold flex items-center justify-center text-sm shrink-0">
                M
              </div>
            )}
            <div className="leading-tight min-w-0">
              <div className="text-[15px] font-semibold text-white truncate">
                MenMex Portal
              </div>
              <div className="text-[11px] text-white/75 truncate hidden sm:block">
                Student &amp; Client Services
              </div>
            </div>
          </button>
        </div>

        {/* Right: Public Site + Theme Toggle + Notifications + Avatar */}
        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="hidden sm:inline-flex min-h-[38px] px-3 py-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-sm font-medium text-white items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ExternalLink className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden md:inline">Public Site</span>
          </button>

          <ThemeSwitcher compact onHeader />

          {/* Notification Icon */}
          <button
            type="button"
            onClick={() => setNotificationsOpen((prev) => !prev)}
            className="relative min-w-[38px] min-h-[38px] rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer transition-colors"
            aria-label="Notifications"
          >
            <Bell className="w-[18px] h-[18px]" strokeWidth={1.75} />
            {notifications.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-300 ring-2 ring-[#2448B8]" />
            )}
          </button>

          {/* Student Profile Avatar */}
          <button
            type="button"
            onClick={() => switchSection('profile')}
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center cursor-pointer"
            aria-label="Open Student Profile"
          >
            {studentUser.profilePhotoUrl ? (
              <img
                src={studentUser.profilePhotoUrl}
                alt={studentUser.fullName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border-2 border-white/50"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-white text-[#4161ED] font-semibold text-sm flex items-center justify-center">
                {studentUser.fullName.charAt(0).toUpperCase()}
              </div>
            )}
          </button>

          {/* Notifications Dropdown */}
          {notificationsOpen && (
            <div className="absolute right-0 top-13 w-80 sm:w-96 bg-white dark:bg-[#101B2B] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] shadow-xl z-40 overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E2E7EF] dark:border-[#1E2E46] flex items-center justify-between bg-[#F4F6FA] dark:bg-[#0D1626]">
                <span className="text-sm font-semibold text-[#172033] dark:text-[#D9E3F1]">
                  Notifications ({notifications.length})
                </span>
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(false)}
                  className="p-1 text-[#5B677D] dark:text-[#8FA3BF] hover:text-[#172033] dark:hover:text-[#D9E3F1] cursor-pointer"
                  aria-label="Close notifications"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E7EF] dark:divide-[#1E2E46]">
                {notifications.length === 0 ? (
                  <div className="p-5 text-center text-sm text-[#5B677D] dark:text-[#8FA3BF]">
                    You are all caught up. Application and document alerts appear here.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      type="button"
                      key={n.id}
                      onClick={() => {
                        setNotificationsOpen(false);
                        n.action();
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-[#F4F6FA] dark:hover:bg-[#192943] transition-colors cursor-pointer space-y-0.5"
                    >
                      <div className="text-sm font-semibold text-[#172033] dark:text-[#D9E3F1]">{n.title}</div>
                      <div className="text-xs text-[#5B677D] dark:text-[#8FA3BF] leading-snug">{n.detail}</div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* MOBILE SLIDE-IN SIDEBAR DRAWER */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 ${
          mobileDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!mobileDrawerOpen}
      >
        <div
          className="absolute inset-0 bg-[#080B1C]/60 backdrop-blur-[2px]"
          onClick={() => setMobileDrawerOpen(false)}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Student portal navigation"
          className={`portal-sidebar-keep absolute top-0 left-0 bottom-0 w-72 max-w-[85vw] bg-white dark:bg-[#0C1424] border-r border-[#E2E7EF] dark:border-[#1E2E46] shadow-xl flex flex-col transition-transform duration-200 ease-out ${
            mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="h-16 px-4 portal-header flex items-center justify-between shrink-0">
            <span className="text-[15px] font-semibold text-white truncate">
              {studentUser.fullName}
            </span>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="min-w-[38px] min-h-[38px] rounded-lg hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto p-3 space-y-1">
            {sidebarNavItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                portalTab === item.id || (portalTab === 'apply' && item.id === 'applications');
              const isServices = item.id === 'services';
              return (
                <div key={item.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (isServices) {
                        setServicesMenuExpanded((prev) => !prev);
                      } else {
                        switchSection(item.id);
                        setMobileDrawerOpen(false);
                      }
                    }}
                    className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg text-[15px] font-medium flex items-center gap-3 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#4161ED] text-white'
                        : 'text-[#172033] dark:text-[#D9E3F1] hover:bg-[#F4F6FA] dark:hover:bg-[#192943]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
                    <span className="flex-1 text-left truncate">{item.label}</span>
                    {isServices && (
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                          servicesMenuExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    )}
                  </button>
                  {isServices && servicesMenuExpanded && (
                    <div className="pl-9 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPortalTab('services');
                          setServicesDrillMode('document-categories');
                          setMobileDrawerOpen(false);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="w-full min-h-[40px] px-3 py-2 rounded-lg text-sm font-medium text-left text-[#5B677D] dark:text-[#8FA3BF] hover:bg-[#F4F6FA] dark:hover:bg-[#192943] hover:text-[#172033] dark:hover:text-[#D9E3F1] cursor-pointer"
                      >
                        Document Categories
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPortalTab('affidavit-services');
                          setMobileDrawerOpen(false);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="w-full min-h-[40px] px-3 py-2 rounded-lg text-sm font-medium text-left text-[#5B677D] dark:text-[#8FA3BF] hover:bg-[#F4F6FA] dark:hover:bg-[#192943] hover:text-[#172033] dark:hover:text-[#D9E3F1] cursor-pointer"
                      >
                        Affidavit Services
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          startOrContinueAttestation();
                          setMobileDrawerOpen(false);
                        }}
                        className="w-full min-h-[40px] px-3 py-2 rounded-lg text-sm font-medium text-left text-[#5B677D] dark:text-[#8FA3BF] hover:bg-[#F4F6FA] dark:hover:bg-[#192943] hover:text-[#172033] dark:hover:text-[#D9E3F1] cursor-pointer"
                      >
                        Attestation Letter
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
          <div className="p-3 border-t border-[#E2E7EF] dark:border-[#1E2E46] space-y-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                openAllServiceCategories();
                setMobileDrawerOpen(false);
              }}
              className="w-full min-h-[44px] px-4 rounded-lg bg-[#4161ED] hover:bg-[#3451D1] text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <FilePlus2 className="w-[18px] h-[18px]" strokeWidth={1.75} />
              <span>New Application</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                studentLogout();
              }}
              className="w-full min-h-[42px] px-4 rounded-lg border border-[#DDE2E9] dark:border-[#1E2E46] text-[#5B677D] dark:text-[#8FA3BF] hover:text-rose-600 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-[18px] h-[18px]" strokeWidth={1.75} />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>
      </div>

      {/* BODY: COLLAPSIBLE DESKTOP SIDEBAR + MAIN WORKSPACE */}
      <div className="flex-1 flex w-full">
        <aside
          className={`portal-sidebar-keep hidden lg:flex shrink-0 flex-col bg-white dark:bg-[#0C1424] border-r border-[#E2E7EF] dark:border-[#1E2E46] py-4 justify-between transition-[width] duration-200 ease-out sticky top-16 h-[calc(100vh-4rem)] ${
            sidebarCollapsed ? 'w-[76px] px-2.5' : 'w-64 px-3.5'
          }`}
        >
          <nav className="space-y-1 overflow-y-auto">
            {sidebarNavItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                portalTab === item.id || (portalTab === 'apply' && item.id === 'applications');
              const isServices = item.id === 'services';
              return (
                <div key={item.id} className="space-y-1">
                  <button
                    type="button"
                    title={sidebarCollapsed ? item.label : undefined}
                    onClick={() => {
                      if (isServices && !sidebarCollapsed) {
                        setServicesMenuExpanded((prev) => !prev);
                      } else {
                        switchSection(item.id);
                      }
                    }}
                    className={`w-full min-h-[44px] rounded-lg text-[15px] font-medium flex items-center transition-colors cursor-pointer ${
                      sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
                    } ${
                      isActive
                        ? 'bg-[#4161ED] text-white'
                        : 'text-[#5B677D] dark:text-[#8FA3BF] hover:bg-[#F4F6FA] dark:hover:bg-[#192943] hover:text-[#172033] dark:hover:text-[#D9E3F1]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
                    {!sidebarCollapsed && (
                      <>
                        <span className="flex-1 text-left truncate">{item.label}</span>
                        {isServices && (
                          <ChevronDown
                            className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                              servicesMenuExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        )}
                      </>
                    )}
                  </button>

                  {!sidebarCollapsed && isServices && servicesMenuExpanded && (
                    <div className="pl-9 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPortalTab('services');
                          setServicesDrillMode('document-categories');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-lg text-sm font-medium text-left text-[#5B677D] dark:text-[#8FA3BF] hover:bg-[#F4F6FA] dark:hover:bg-[#192943] hover:text-[#172033] dark:hover:text-[#D9E3F1] cursor-pointer"
                      >
                        Document Categories
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPortalTab('affidavit-services');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`w-full min-h-[38px] px-3 py-1.5 rounded-lg text-sm font-medium text-left cursor-pointer ${
                          portalTab === 'affidavit-services'
                            ? 'text-[#4161ED] bg-[#EEF2FF] dark:bg-[#192943]'
                            : 'text-[#5B677D] dark:text-[#8FA3BF] hover:bg-[#F4F6FA] dark:hover:bg-[#192943] hover:text-[#172033] dark:hover:text-[#D9E3F1]'
                        }`}
                      >
                        Affidavit Services
                      </button>
                      <button
                        type="button"
                        onClick={startOrContinueAttestation}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-lg text-sm font-medium text-left text-[#5B677D] dark:text-[#8FA3BF] hover:bg-[#F4F6FA] dark:hover:bg-[#192943] hover:text-[#172033] dark:hover:text-[#D9E3F1] cursor-pointer"
                      >
                        Attestation Letter
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-[#E2E7EF] dark:border-[#1E2E46] space-y-2">
            <button
              type="button"
              title={sidebarCollapsed ? 'New Application' : undefined}
              onClick={openAllServiceCategories}
              className={`w-full min-h-[44px] rounded-lg bg-[#4161ED] hover:bg-[#3451D1] text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                sidebarCollapsed ? 'px-2' : 'px-3.5'
              }`}
            >
              <FilePlus2 className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
              {!sidebarCollapsed && <span className="truncate">New Application</span>}
            </button>
            <button
              type="button"
              title={sidebarCollapsed ? 'Sign Out' : undefined}
              onClick={studentLogout}
              className={`w-full min-h-[42px] rounded-lg border border-[#DDE2E9] dark:border-[#1E2E46] text-[#5B677D] dark:text-[#8FA3BF] hover:text-rose-600 hover:border-rose-300 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                sidebarCollapsed ? 'px-2' : 'px-3.5'
              }`}
            >
              <LogOut className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
              {!sidebarCollapsed && <span>Sign Out</span>}
            </button>
          </div>
        </aside>

        {/* Main Content Canvas (padded bottom for fixed mobile bottom nav) */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 space-y-6 max-w-6xl mx-auto w-full">
          {/* Email verification notice bar */}
          {!studentUser.emailVerified && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-amber-900">
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Email verification pending:</strong> Verify your email address ({studentUser.email}) to ensure smooth delivery of alerts and certificates.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResendVerificationEmail}
                  className="min-h-[38px] px-3.5 py-1.5 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 font-medium rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Resend Email
                </button>
                {verificationNoticeToken && (
                  <button
                    type="button"
                    onClick={() => handleVerifyEmailNow(verificationNoticeToken)}
                    className="min-h-[38px] px-4 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-medium rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Verify Now
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Contextual Toast / Banner */}
          {portalBanner && (
            <div
              className={`p-4 rounded-xl border text-sm flex items-start justify-between gap-3 ${
                portalBanner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : portalBanner.type === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-[#EEF2FF] dark:bg-[#192943] border-[#DDE2E9] dark:border-[#263A59] text-[#172033] dark:text-[#D9E3F1]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {portalBanner.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#4161ED]" />
                )}
                <span>{portalBanner.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setPortalBanner(null)}
                className="text-[#5B677D] dark:text-[#8FA3BF] hover:text-[#172033] dark:hover:text-[#D9E3F1] cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ================= 1. DASHBOARD HOME ================= */}
          {portalTab === 'home' && (
            <div className="space-y-6">
              {/* Welcome Card + 3 Quick Action Cards */}
              <section className="rounded-xl bg-white dark:bg-[#101B2B] border border-[#E2E7EF] dark:border-[#1E2E46] p-5 sm:p-7 space-y-6">
                <div>
                  <p className="text-sm font-medium text-[#5B677D] dark:text-[#8FA3BF]">Welcome back</p>
                  <h1 className="text-2xl sm:text-[28px] font-semibold text-[#172033] dark:text-[#D9E3F1] tracking-tight mt-0.5">
                    {studentUser.fullName}
                  </h1>
                  <p className="text-[15px] text-[#5B677D] dark:text-[#8FA3BF] mt-1">
                    Manage your applications, documents, payments, and account profile from one place.
                  </p>
                </div>

                {/* 3 Quick Action Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                  <button
                    type="button"
                    onClick={openAllServiceCategories}
                    className="bg-[#F4F6FA] dark:bg-[#192943] hover:border-[#4161ED] border border-[#DDE2E9] dark:border-[#263A59] rounded-xl p-4 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#4161ED] text-white flex items-center justify-center shrink-0">
                      <FilePlus2 className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[15px] font-semibold text-[#172033] dark:text-[#D9E3F1] block truncate">
                        New Application
                      </span>
                      <span className="text-xs text-[#5B677D] dark:text-[#8FA3BF] block truncate">
                        Start a request
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => switchSection('applications')}
                    className="bg-[#F4F6FA] dark:bg-[#192943] hover:border-[#4161ED] border border-[#DDE2E9] dark:border-[#263A59] rounded-xl p-4 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#EEF2FF] dark:bg-[#4161ED]/20 text-[#4161ED] dark:text-[#7C96FA] flex items-center justify-center shrink-0">
                      <Layers className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[15px] font-semibold text-[#172033] dark:text-[#D9E3F1] block truncate">
                        My Applications
                      </span>
                      <span className="text-xs text-[#5B677D] dark:text-[#8FA3BF] block truncate font-mono-nums">
                        {applications.length + affidavitApps.length} submitted
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => switchSection('documents')}
                    className="bg-[#F4F6FA] dark:bg-[#192943] hover:border-[#4161ED] border border-[#DDE2E9] dark:border-[#263A59] rounded-xl p-4 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#EEF2FF] dark:bg-[#4161ED]/20 text-[#4161ED] dark:text-[#7C96FA] flex items-center justify-center shrink-0">
                      <Download className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[15px] font-semibold text-[#172033] dark:text-[#D9E3F1] block truncate">
                        My Documents
                      </span>
                      <span className="text-xs text-[#5B677D] dark:text-[#8FA3BF] block truncate font-mono-nums">
                        {approvedDocuments.length} ready
                      </span>
                    </div>
                  </button>
                </div>
              </section>

              {/* Our Services List */}
              <section className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#172033] dark:text-[#D9E3F1]">
                    Our Services
                  </h2>
                  <button
                    type="button"
                    onClick={() => switchSection('services')}
                    className="text-sm font-medium text-[#4161ED] hover:underline cursor-pointer"
                  >
                    View All
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {/* First Service: Document Services */}
                  <button
                    type="button"
                    onClick={() => {
                      setPortalTab('services');
                      setServicesDrillMode('document-categories');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="w-full text-left bg-white dark:bg-[#101B2B] hover:border-[#4161ED] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-4 sm:p-5 flex items-center justify-between gap-4 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] text-[#4161ED] dark:text-[#7C96FA] flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-[#172033] dark:text-[#D9E3F1] group-hover:text-[#4161ED] transition-colors">
                          Document Services
                        </h3>
                        <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF] mt-0.5 line-clamp-1">
                          Explore affidavits, attestation letters &amp; verified student documents.
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#5B677D] dark:text-[#8FA3BF] group-hover:text-[#4161ED] shrink-0" />
                  </button>

                  {/* Admission Support */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedServiceForEnquiry('Online Consultancy');
                      setActiveTab('consultancy');
                    }}
                    className="w-full text-left bg-white dark:bg-[#101B2B] hover:border-[#4161ED] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-4 sm:p-5 flex items-center justify-between gap-4 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] text-[#4161ED] dark:text-[#7C96FA] flex items-center justify-center shrink-0">
                        <GraduationCap className="w-5 h-5" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-[#172033] dark:text-[#D9E3F1] group-hover:text-[#4161ED] transition-colors">
                          Admission Support
                        </h3>
                        <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF] mt-0.5 line-clamp-1">
                          Guidance, JAMB/screening support and consultancy tickets.
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#5B677D] dark:text-[#8FA3BF] group-hover:text-[#4161ED] shrink-0" />
                  </button>

                  {/* Educational Information & Resources */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('education')}
                    className="w-full text-left bg-white dark:bg-[#101B2B] hover:border-[#4161ED] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-4 sm:p-5 flex items-center justify-between gap-4 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] text-[#4161ED] dark:text-[#7C96FA] flex items-center justify-center shrink-0">
                        <BookOpen className="w-5 h-5" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-[#172033] dark:text-[#D9E3F1] group-hover:text-[#4161ED] transition-colors">
                          Educational Information &amp; Updates
                        </h3>
                        <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF] mt-0.5 line-clamp-1">
                          Read verified JAMB, scholarship and academic bulletins.
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#5B677D] dark:text-[#8FA3BF] group-hover:text-[#4161ED] shrink-0" />
                  </button>
                </div>
              </section>

              {/* Recent Applications Snapshot */}
              {applications.length > 0 && (
                <section className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#172033] dark:text-[#D9E3F1]">
                      Recent Applications
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchSection('applications')}
                      className="text-sm font-medium text-[#4161ED] hover:underline cursor-pointer"
                    >
                      View All ({applications.length})
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {applications.slice(0, 2).map((app) => {
                      const meta = getStatusMeta(app.status);
                      return (
                        <div
                          key={app.id}
                          className="bg-white dark:bg-[#101B2B] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-4 sm:p-5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="text-xs font-mono-nums font-medium text-[#4161ED] dark:text-[#7C96FA]">
                              {app.referenceNumber}
                            </div>
                            <div className="text-[15px] font-semibold text-[#172033] dark:text-[#D9E3F1] truncate">
                              {app.institutionName || 'Parent/Guardian Attestation'}
                            </div>
                            <div className="text-xs text-[#5B677D] dark:text-[#8FA3BF] font-mono-nums">
                              {new Date(app.submittedAt || app.createdAt).toLocaleDateString()}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-2 shrink-0">
                            <span
                              className={`px-2.5 py-1 rounded-md border text-xs font-medium ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDetailApp(app);
                                setPortalTab('applications');
                              }}
                              className="text-xs font-medium text-[#4161ED] dark:text-[#7C96FA] hover:underline cursor-pointer"
                            >
                              View Details
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ================= 2. SERVICES CATALOG (MODULAR DRILL-DOWN) ================= */}
          {portalTab === 'services' && servicesDrillMode === 'main' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-[#111827]">Services</h1>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Access MENMEX DIGITAL SOLUTION TEAM document services and advisory departments below.
                </p>
              </div>

              {/* Document Services Category Card Only */}
              <button
                type="button"
                onClick={() => {
                  setServicesDrillMode('document-categories');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full text-left rounded-3xl bg-gradient-to-br from-[#BAE6FD]/90 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] border-2 border-[#38BDF8] hover:border-[#2563EB] p-5 sm:p-6 flex items-center justify-between gap-4 shadow-sm transition-all cursor-pointer group"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                      Service Category
                    </span>
                    <h2 className="text-base sm:text-lg font-bold text-[#0F172A] group-hover:text-[#1D4ED8]">
                      Document Services
                    </h2>
                    <p className="text-xs font-normal text-[#1E293B] max-w-xl">
                      Browse available document categories and begin an online application.
                    </p>
                  </div>
                </div>

                <div className="w-10 h-10 rounded-full bg-white border-2 border-[#38BDF8] text-[#1D4ED8] flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                  <ChevronRight className="w-5 h-5" />
                </div>
              </button>

              {/* MENMEX DIGITAL SOLUTION TEAM Departments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {(data.services || []).map((svc) => (
                  <button
                    type="button"
                    key={svc.id}
                    onClick={() => {
                      setSelectedServiceForEnquiry(svc.title);
                      setActiveTab('consultancy');
                    }}
                    className="text-left bg-gradient-to-br from-[#BAE6FD]/85 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] rounded-2xl border-2 border-[#38BDF8] hover:border-[#2563EB] p-4 flex items-center justify-between gap-3 shadow-sm transition-all cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-extrabold text-[#1D4ED8]">
                        Dept {svc.departmentCode}
                      </span>
                      <h3 className="text-sm font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8] truncate">
                        {svc.title}
                      </h3>
                      <p className="text-xs font-semibold text-[#1E293B] mt-0.5 line-clamp-1">
                        {svc.tagline || svc.description}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {portalTab === 'services' && servicesDrillMode === 'document-categories' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setServicesDrillMode('main')}
                  className="min-h-[42px] inline-flex items-center gap-2 text-sm font-semibold text-[#111827] hover:text-[#2563EB] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Our Services</span>
                </button>
                <span className="text-xs font-medium text-slate-500">Categories</span>
              </div>

              <div className="rounded-3xl bg-gradient-to-br from-[#EFF6FF] to-white border border-[#E5E7EB] p-5 sm:p-6 space-y-1.5">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#111827] tracking-tight">
                  DOCUMENT SERVICES
                </h1>
                <p className="text-xs sm:text-sm text-slate-600">
                  Explore and access the documents you need, all in one place.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {documentCategories.map((cat) => {
                  const catDynamic = affidavitServicesList.filter(
                    (s) => (s.categoryId || 'cat-affidavits-attestations') === cat.id
                  );
                  const dynSlugs = new Set(catDynamic.map((d) => d.slug.toLowerCase()));
                  const catDocs = documentServices.filter(
                    (s) => (s.categoryId || 'cat-affidavits-attestations') === cat.id
                  );
                  const baseAvailable = catDocs.filter(
                    (s) =>
                      (s.availabilityStatus || 'available') === 'available' &&
                      s.isActive &&
                      !dynSlugs.has(s.slug.toLowerCase())
                  ).length;
                  const availableCount = baseAvailable + catDynamic.length;
                  const totalCatCount =
                    catDocs.filter((s) => !dynSlugs.has(s.slug.toLowerCase())).length + catDynamic.length;

                  return (
                    <button
                      type="button"
                      key={cat.id}
                      onClick={() => {
                        setPortalDocCategoryId(cat.id);
                        setPortalAffidavitGroup('All');
                        setPortalAffidavitSearch('');
                        setServicesDrillMode('document-list');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-left bg-gradient-to-br from-[#BAE6FD]/90 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] rounded-2xl border-2 border-[#38BDF8] hover:border-[#2563EB] p-5 flex flex-col justify-between gap-4 shadow-sm transition-all cursor-pointer group"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-xs">
                          <DocumentServiceIcon name={cat.iconName} className="w-6 h-6" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8]">
                              {cat.title}
                            </h2>
                            {availableCount > 0 && (
                              <span className="text-[10px] font-bold uppercase text-emerald-700 bg-white border border-emerald-300 px-2 py-0.5 rounded-md">
                                {availableCount} Available
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-[#1E293B] leading-relaxed">
                            {cat.description}
                          </p>
                        </div>
                      </div>
                      <div className="pt-3 border-t border-sky-300/70 flex items-center justify-between text-xs font-extrabold text-[#1D4ED8]">
                        <span className="font-mono-nums">
                          {availableCount} Available · {totalCatCount} Total
                        </span>
                        <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= 2B. EMBEDDED UNIVERSAL DOCUMENT & AFFIDAVIT SERVICES ================= */}
          {portalTab === 'affidavit-services' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => {
                    setPortalTab('services');
                    setServicesDrillMode('document-list');
                  }}
                  className="min-h-[40px] inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#111827] hover:text-[#2563EB] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Document Category</span>
                </button>
                <span className="text-xs font-mono-nums font-semibold text-[#2563EB]">
                  {affidavitServicesList.length} Official Services
                </span>
              </div>
              <AffidavitServicesView
                embeddedInPortal
                onFinishedPortal={() => {
                  loadStudentWorkspace();
                  setPortalTab('applications');
                }}
              />
            </div>
          )}

          {portalTab === 'services' && servicesDrillMode === 'document-list' && (
            <div className="space-y-5">
              {(() => {
                const activeCategory =
                  documentCategories.find((c) => c.id === portalDocCategoryId) || documentCategories[0];
                const activeCatId = activeCategory?.id || 'cat-affidavits-attestations';
                const catDynamicServices = affidavitServicesList.filter(
                  (s) => (s.categoryId || 'cat-affidavits-attestations') === activeCatId
                );
                const dynSlugs = new Set(catDynamicServices.map((s) => s.slug.toLowerCase()));
                const docsInCat = documentServices.filter(
                  (s) =>
                    (s.categoryId || 'cat-affidavits-attestations') === activeCatId &&
                    !dynSlugs.has(s.slug.toLowerCase())
                );
                const affidavitGroups = [
                  'All',
                  ...Array.from(new Set(catDynamicServices.map((s) => s.categoryGroup))).filter(Boolean)
                ];
                const q = portalAffidavitSearch.trim().toLowerCase();
                const filteredPortalAffidavits = catDynamicServices.filter((svc) => {
                  const matchGrp = portalAffidavitGroup === 'All' || svc.categoryGroup === portalAffidavitGroup;
                  const matchSearch =
                    !q ||
                    svc.title.toLowerCase().includes(q) ||
                    svc.description.toLowerCase().includes(q) ||
                    svc.categoryGroup.toLowerCase().includes(q) ||
                    String(svc.numberOrder) === q;
                  return matchGrp && matchSearch;
                });

                return (
                  <>
                    <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                      <button
                        type="button"
                        onClick={() => setServicesDrillMode('document-categories')}
                        className="min-h-[42px] inline-flex items-center gap-2 text-sm font-semibold text-[#111827] hover:text-[#2563EB] cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Document Services</span>
                      </button>
                      <span className="text-xs font-medium text-slate-500">Documents</span>
                    </div>

                    <div className="rounded-3xl bg-gradient-to-br from-[#EFF6FF] to-white border border-[#E5E7EB] p-5 sm:p-6 flex items-start gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] text-white flex items-center justify-center shrink-0">
                        <DocumentServiceIcon name={activeCategory?.iconName} className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <h1 className="text-lg sm:text-2xl font-extrabold text-[#111827] tracking-tight">
                          {activeCategory?.title || 'AFFIDAVITS & ATTESTATIONS'}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-600">
                          {activeCategory?.description ||
                            'Access official document, affidavit and digital services in one place.'}
                        </p>
                      </div>
                    </div>

                    {/* Core Attestation & Special Catalog Services */}
                    {docsInCat.length > 0 && (
                      <div className="space-y-3">
                        {docsInCat.map((svc) => {
                          const status = svc.availabilityStatus || 'available';
                          const isAvail = status === 'available' && svc.isActive;

                          if (isAvail) {
                            return (
                              <button
                                type="button"
                                key={svc.id}
                                onClick={() => {
                                  if (svc.slug === 'parent-guardian-attestation') {
                                    startOrContinueAttestation();
                                  } else {
                                    setPortalBanner({
                                      type: 'info',
                                      message: `${svc.title} is marked available. Contact support or use Consultancy if a dedicated form is not yet active.`
                                    });
                                  }
                                }}
                                className="w-full text-left bg-gradient-to-br from-[#BAE6FD]/90 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] rounded-2xl border-2 border-[#38BDF8] hover:border-[#2563EB] p-4 sm:p-5 flex items-center justify-between gap-4 shadow-sm transition-all cursor-pointer group"
                              >
                                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-xs">
                                    <DocumentServiceIcon name={svc.iconName} className="w-6 h-6" />
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8]">
                                        {svc.title}
                                      </h3>
                                      <span className="text-[11px] font-bold uppercase text-emerald-700 bg-white border border-emerald-300 px-2 py-0.5 rounded-md">
                                        Available
                                      </span>
                                    </div>
                                    <p className="text-xs font-semibold text-[#1E293B] line-clamp-2">{svc.description}</p>
                                    <div className="text-xs font-extrabold text-[#1D4ED8] font-mono-nums">
                                      Fee: ₦{Number(svc.feeNgn ?? 5000).toLocaleString()} · ≈ {svc.estimatedMinutes || 5} mins
                                    </div>
                                  </div>
                                </div>
                                <ChevronRight className="w-5 h-5 text-[#1D4ED8] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                              </button>
                            );
                          }

                          const label = status === 'unavailable' ? 'Unavailable' : 'Coming Soon';
                          return (
                            <div
                              key={svc.id}
                              aria-disabled="true"
                              className="w-full text-left bg-[#E0F2FE]/55 rounded-2xl border-2 border-[#7DD3FC]/70 p-4 sm:p-5 flex items-center justify-between gap-4 opacity-90"
                            >
                              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                                <div className="w-12 h-12 rounded-2xl bg-white border border-sky-200 text-[#0284C7] flex items-center justify-center shrink-0">
                                  <DocumentServiceIcon name={svc.iconName} className="w-6 h-6" />
                                </div>
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">{svc.title}</h3>
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D4ED8] bg-white border border-sky-200 px-2 py-0.5 rounded-md">
                                      <Clock className="w-3 h-3 text-[#2563EB]" />
                                      <span>{label}</span>
                                    </span>
                                  </div>
                                  <p className="text-xs font-semibold text-[#1E293B] line-clamp-2">{svc.description}</p>
                                </div>
                              </div>
                              <Lock className="w-4 h-4 text-[#0284C7] shrink-0" />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Dynamic Services inside this Category */}
                    <div className="pt-4 border-t border-[#E5E7EB] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-sm sm:text-base font-extrabold text-[#111827] uppercase tracking-wider">
                            Available Application Services ({catDynamicServices.length})
                          </h2>
                          <p className="text-xs text-slate-600">
                            Select any service below to complete its tailored form with saved profile reuse.
                          </p>
                        </div>
                        <span className="text-xs font-mono-nums font-bold text-[#2563EB]">
                          Showing {filteredPortalAffidavits.length} of {catDynamicServices.length}
                        </span>
                      </div>

                      {catDynamicServices.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                          <div className="md:col-span-8 relative">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="search"
                              value={portalAffidavitSearch}
                              onChange={(e) => setPortalAffidavitSearch(e.target.value)}
                              placeholder="Search services in this category..."
                              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-xs sm:text-sm bg-white border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden text-[#111827]"
                            />
                          </div>
                          <div className="md:col-span-4">
                            <select
                              value={portalAffidavitGroup}
                              onChange={(e) => setPortalAffidavitGroup(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-white border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden text-[#111827]"
                            >
                              {affidavitGroups.map((grp) => (
                                <option key={grp} value={grp}>
                                  {grp === 'All' ? 'All Sub-Groups' : grp}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}

                      {filteredPortalAffidavits.length === 0 ? (
                        docsInCat.length === 0 ? (
                          <div className="rounded-2xl bg-[#EFF6FF]/40 border border-[#E5E7EB] p-6 text-center text-xs text-slate-600">
                            {catDynamicServices.length === 0
                              ? 'No application services are currently published inside this category.'
                              : 'No matching service found. Try clearing your search filter.'}
                          </div>
                        ) : null
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {filteredPortalAffidavits.map((svc) => (
                            <button
                              type="button"
                              key={svc.id}
                              onClick={() => {
                                setSelectedAffidavitIdOrSlug(svc.id);
                                setPortalTab('affidavit-services');
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="w-full text-left rounded-2xl bg-gradient-to-br from-[#BAE6FD]/85 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] border-2 border-[#38BDF8] hover:border-[#2563EB] p-4 flex flex-col justify-between gap-3 shadow-sm transition-all cursor-pointer group"
                            >
                              <div className="flex items-start gap-3">
                                <ServiceCardVisual
                                  imageUrl={svc.imageUrl}
                                  numberOrder={svc.numberOrder}
                                  title={svc.title}
                                  sizeClass="w-11 h-11 sm:w-12 sm:h-12"
                                  textClass="text-xs sm:text-sm"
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
                                  <h3 className="text-sm font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8] leading-snug">
                                    {svc.title}
                                  </h3>
                                  <p className="text-xs font-semibold text-[#1E293B] leading-relaxed line-clamp-2">
                                    {svc.description}
                                  </p>
                                </div>
                              </div>

                              <div className="pt-2 border-t border-sky-300/70 flex items-center justify-between text-xs">
                                <span className="text-[#1E293B] font-semibold font-mono-nums">
                                  {(svc.fields || []).length} questions · {svc.requiredDocumentTypes.length} doc slots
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
                  </>
                );
              })()}
            </div>
          )}

          {/* ================= 3. MY APPLICATIONS ================= */}
          {portalTab === 'applications' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-extrabold text-[#111827]">My Applications</h1>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Track status, resolve corrections, and view submission details.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={loadStudentWorkspace}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:bg-[#EFF6FF] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingPortal ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={openAllServiceCategories}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>New Application</span>
                  </button>
                </div>
              </div>

              {/* Unified Applications & Payment Status Table (Pending, Paid/Open Form, Submitted) */}
              {!selectedDetailApp && !selectedAffidavitDetail && (() => {
                type UnifiedCustomerRow = {
                  id: string;
                  kind: 'attestation' | 'affidavit';
                  serviceTitle: string;
                  reference: string;
                  paymentStatus: 'pending' | 'verified' | 'failed';
                  formStatus: string;
                  actionType: 'open_form' | 'verify' | 'view_att' | 'view_aff' | 'download_att';
                  date: string;
                  serviceId?: string;
                  appRef?: any;
                };

                const linkedAttPaymentIds = new Set(applications.map((a) => a.paymentId).filter(Boolean));
                const linkedAffPaymentIds = new Set(affidavitApps.map((a) => a.paymentId).filter(Boolean));

                const rows: UnifiedCustomerRow[] = [
                  // 1. Standalone Attestation payments (Pending OR Paid & Form Still Open)
                  ...payments
                    .filter((p) => !linkedAttPaymentIds.has(p.id))
                    .map((p): UnifiedCustomerRow => ({
                      id: `att-pay-${p.id}`,
                      kind: 'attestation',
                      serviceTitle: 'Parent/Guardian Attestation Letter',
                      reference: p.reference,
                      paymentStatus: p.status === 'verified' ? 'verified' : p.status === 'failed' ? 'failed' : 'pending',
                      formStatus: p.status === 'verified' ? 'Form Still Open — Fill Now' : p.status === 'failed' ? 'Payment Failed' : 'Payment Pending',
                      actionType: p.status === 'verified' ? 'open_form' : 'verify',
                      date: p.createdAt
                    })),
                  // 2. Standalone Universal Service / Affidavit payments (Pending OR Paid & Form Still Open)
                  ...affidavitPayments
                    .filter((p) => !p.applicationId && !linkedAffPaymentIds.has(p.id))
                    .map((p): UnifiedCustomerRow => ({
                      id: `aff-pay-${p.id}`,
                      kind: 'affidavit',
                      serviceTitle: p.affidavitTitle || 'Document / Affidavit Service',
                      reference: p.reference,
                      paymentStatus: p.status === 'verified' ? 'verified' : p.status === 'failed' ? 'failed' : 'pending',
                      formStatus: p.status === 'verified' ? 'Form Still Open — Fill Now' : p.status === 'failed' ? 'Payment Failed' : 'Payment Pending',
                      actionType: p.status === 'verified' ? 'open_form' : 'verify',
                      date: p.createdAt,
                      serviceId: p.affidavitServiceId
                    })),
                  // 3. Attestation applications
                  ...applications.map((app): UnifiedCustomerRow => {
                    const isOpen = app.status === 'Payment Confirmed' || app.status === 'Form Incomplete' || app.status === 'Correction Required';
                    const isReady = app.status === 'Approved' || app.status === 'Document Ready';
                    return {
                      id: `att-app-${app.id}`,
                      kind: 'attestation',
                      serviceTitle: 'Parent/Guardian Attestation Letter',
                      reference: app.referenceNumber,
                      paymentStatus: 'verified',
                      formStatus: isOpen ? 'Form Open — Complete Now' : app.status,
                      actionType: isReady ? 'download_att' : 'view_att',
                      date: app.submittedAt || app.createdAt,
                      appRef: app
                    };
                  }),
                  // 4. Universal Service / Affidavit applications
                  ...affidavitApps.map((app): UnifiedCustomerRow => ({
                    id: `aff-app-${app.id}`,
                    kind: 'affidavit',
                    serviceTitle: app.affidavitTitleSnapshot,
                    reference: app.referenceNumber,
                    paymentStatus: 'verified',
                    formStatus: app.status,
                    actionType: 'view_aff',
                    date: app.submittedAt || app.createdAt,
                    appRef: app
                  }))
                ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

                if (rows.length === 0) return null;

                return (
                  <div className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden shadow-xs">
                    <div className="px-5 py-3.5 border-b border-[#E5E7EB] bg-[#EFF6FF]/60 flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-extrabold text-[#111827]">
                          All Applications &amp; Payment Status ({rows.length})
                        </h2>
                        <p className="text-[11px] text-slate-600">
                          Paid forms stay open right here until you finish submitting — no need to search for the service again.
                        </p>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-[#E5E7EB] text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                            <th className="py-2.5 px-4">Service</th>
                            <th className="py-2.5 px-4">Reference</th>
                            <th className="py-2.5 px-4">Payment</th>
                            <th className="py-2.5 px-4">Form / Status</th>
                            <th className="py-2.5 px-4">Date</th>
                            <th className="py-2.5 px-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E7EB]">
                          {rows.map((row) => (
                            <tr key={row.id} className="hover:bg-[#EFF6FF]/30 transition-colors">
                              <td className="py-3 px-4 font-bold text-[#111827] max-w-[200px] truncate">
                                {row.serviceTitle}
                              </td>
                              <td className="py-3 px-4 font-mono-nums text-slate-700 whitespace-nowrap">
                                {row.reference}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                    row.paymentStatus === 'verified'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : row.paymentStatus === 'failed'
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  {row.paymentStatus === 'verified' ? 'Successful' : row.paymentStatus === 'failed' ? 'Failed' : 'Pending'}
                                </span>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                    row.formStatus.includes('Open')
                                      ? 'bg-sky-50 text-[#2563EB] border-sky-200'
                                      : row.formStatus.includes('Pending')
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-slate-50 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {row.formStatus}
                                </span>
                              </td>
                              <td className="py-3 px-4 font-mono-nums text-slate-500 whitespace-nowrap">
                                {new Date(row.date).toLocaleDateString()}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {row.actionType === 'open_form' ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (row.kind === 'affidavit' && row.serviceId) {
                                        setSelectedAffidavitIdOrSlug(row.serviceId);
                                        setPortalTab('affidavit-services');
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                      } else {
                                        startOrContinueAttestation();
                                      }
                                    }}
                                    className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>Open Form &amp; Fill</span>
                                  </button>
                                ) : row.actionType === 'verify' ? (
                                  <button
                                    type="button"
                                    disabled={paymentProcessing}
                                    onClick={() =>
                                      row.kind === 'affidavit'
                                        ? verifyAffidavitPaymentFromHistory(row.reference)
                                        : verifyPaymentReference(row.reference)
                                    }
                                    className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                                  >
                                    Verify Payment
                                  </button>
                                ) : row.actionType === 'download_att' ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadPdf(row.appRef)}
                                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>Download PDF</span>
                                  </button>
                                ) : row.actionType === 'view_att' ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedDetailApp(row.appRef)}
                                    className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#EFF6FF] text-[#111827] font-semibold text-[11px] cursor-pointer"
                                  >
                                    View / Open
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedAffidavitDetail(row.appRef)}
                                    className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#EFF6FF] text-[#111827] font-semibold text-[11px] cursor-pointer"
                                  >
                                    View Details
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {selectedDetailApp ? (
                /* Application Details Sub-view */
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-5">
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
                    <button
                      type="button"
                      onClick={() => setSelectedDetailApp(null)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back to Applications</span>
                    </button>
                    <span
                      className={`px-3 py-1 rounded-full border text-xs font-semibold ${
                        getStatusMeta(selectedDetailApp.status).badgeClass
                      }`}
                    >
                      {getStatusMeta(selectedDetailApp.status).label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div className="p-3.5 rounded-xl bg-[#EFF6FF]/60 border border-[#E5E7EB]">
                      <span className="text-slate-500 block">Reference Number</span>
                      <span className="font-mono-nums font-bold text-[#111827] text-sm mt-0.5 block">
                        {selectedDetailApp.referenceNumber}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#EFF6FF]/60 border border-[#E5E7EB]">
                      <span className="text-slate-500 block">Payment Reference</span>
                      <span className="font-mono-nums font-bold text-[#111827] text-sm mt-0.5 block">
                        {selectedDetailApp.paymentReference || 'Verified'}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#EFF6FF]/60 border border-[#E5E7EB]">
                      <span className="text-slate-500 block">Date</span>
                      <span className="font-mono-nums font-bold text-[#111827] text-sm mt-0.5 block">
                        {new Date(selectedDetailApp.submittedAt || selectedDetailApp.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs border-t border-[#E5E7EB] pt-4">
                    <div className="space-y-1">
                      <span className="font-bold text-[#2563EB] uppercase block">Institution</span>
                      <p className="font-semibold text-[#111827]">{selectedDetailApp.institutionName || '—'}</p>
                      <p className="text-slate-600">{selectedDetailApp.recipientDesignation || 'The Registrar'}</p>
                      <p className="text-slate-600">
                        {selectedDetailApp.institutionAddress}, {selectedDetailApp.institutionCity}, {selectedDetailApp.institutionState}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <span className="font-bold text-[#2563EB] uppercase block">Student</span>
                      <p className="font-semibold text-[#111827]">{selectedDetailApp.studentFullName || '—'}</p>
                      <p className="font-mono-nums text-slate-600">Reg: {selectedDetailApp.registrationNumber || '—'}</p>
                    </div>
                    <div className="space-y-1">
                      <span className="font-bold text-[#2563EB] uppercase block">Parent / Guardian</span>
                      <p className="font-semibold text-[#111827]">{selectedDetailApp.parentFullName || '—'}</p>
                      <p className="text-slate-600">{selectedDetailApp.relationshipType || '—'}</p>
                      <p className="font-mono-nums text-slate-600">{selectedDetailApp.parentPhone || '—'}</p>
                      {selectedDetailApp.whatsappNumber && (
                        <p className="font-mono-nums text-emerald-700 font-semibold">
                          WhatsApp: {selectedDetailApp.whatsappNumber}
                        </p>
                      )}
                    </div>
                  </div>

                  {selectedDetailApp.correctionNote && (
                    <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                      <strong className="block mb-0.5">Administrator Correction Note:</strong>
                      {selectedDetailApp.correctionNote}
                    </div>
                  )}

                  {selectedDetailApp.rejectionReason && (
                    <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                      <strong className="block mb-0.5">Rejection Reason:</strong>
                      {selectedDetailApp.rejectionReason}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3 pt-2 border-t border-[#E5E7EB]">
                    {(selectedDetailApp.status === 'Payment Confirmed' ||
                      selectedDetailApp.status === 'Form Incomplete' ||
                      selectedDetailApp.status === 'Correction Required') && (
                      <button
                        type="button"
                        onClick={() => populateFormFromApp(selectedDetailApp)}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                        <span>
                          {selectedDetailApp.status === 'Correction Required'
                            ? 'Edit & Resubmit Application'
                            : 'Complete Application'}
                        </span>
                      </button>
                    )}

                    {(selectedDetailApp.status === 'Approved' ||
                      selectedDetailApp.status === 'Document Ready') && (
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(selectedDetailApp)}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download Official PDF</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : applications.length === 0 ? (
                <div className="bg-white rounded-3xl border border-[#E5E7EB] p-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div className="text-base font-bold text-[#111827]">No applications yet</div>
                  <p className="text-xs text-slate-600 max-w-sm mx-auto">
                    Browse all available document and service categories to begin your application.
                  </p>
                  <button
                    type="button"
                    onClick={openAllServiceCategories}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>Start New Application</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {applications.map((app) => {
                    const meta = getStatusMeta(app.status);
                    const canEdit =
                      app.status === 'Payment Confirmed' ||
                      app.status === 'Form Incomplete' ||
                      app.status === 'Correction Required';
                    const canDownload = app.status === 'Approved' || app.status === 'Document Ready';

                    return (
                      <div
                        key={app.id}
                        className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#111827]">
                                Parent/Guardian Attestation Letter
                              </span>
                              <span className="font-mono-nums text-xs font-bold text-[#2563EB] bg-[#EFF6FF] px-2 py-0.5 rounded-md">
                                {app.referenceNumber}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600 truncate">
                              {app.institutionName || 'Institution details pending'} ·{' '}
                              <span className="font-mono-nums">
                                {new Date(app.submittedAt || app.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                          </div>

                          <span
                            className={`self-start sm:self-center px-3 py-1 rounded-full border text-xs font-semibold whitespace-nowrap ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>

                        {app.status === 'Correction Required' && app.correctionNote && (
                          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                            <strong>Correction Needed:</strong> {app.correctionNote}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#E5E7EB]">
                          <button
                            type="button"
                            onClick={() => setSelectedDetailApp(app)}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#EFF6FF] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span>View Details</span>
                          </button>

                          <div className="flex flex-wrap gap-2">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => populateFormFromApp(app)}
                                className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>
                                  {app.status === 'Correction Required'
                                    ? 'Update & Resubmit'
                                    : 'Complete Form'}
                                </span>
                              </button>
                            )}

                            {canDownload && (
                              <button
                                type="button"
                                onClick={() => handleDownloadPdf(app)}
                                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Download PDF</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Customer Universal Service & Affidavit Applications Section */}
              <div className="pt-4 border-t border-[#E5E7EB] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#111827]">
                      My Service &amp; Affidavit Applications ({affidavitApps.length})
                    </h2>
                    <p className="text-xs text-slate-600">
                      Track submitted services across all stages, edit correction requests, view digital deliveries, and download official PDFs.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalTab('affidavit-services');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#EFF6FF] hover:bg-blue-100/70 text-[#2563EB] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Browse Services</span>
                  </button>
                </div>

                {selectedAffidavitDetail ? (
                  <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-5">
                    <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3.5">
                      <button
                        type="button"
                        onClick={() => setSelectedAffidavitDetail(null)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Back to Applications</span>
                      </button>
                      <span className="px-3 py-1 rounded-full border border-sky-200 bg-[#EFF6FF] text-[#2563EB] text-xs font-bold">
                        {selectedAffidavitDetail.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-[#EFF6FF]/60 border border-[#E5E7EB]">
                        <span className="text-slate-500 block">Reference</span>
                        <span className="font-mono-nums font-bold text-[#111827]">{selectedAffidavitDetail.referenceNumber}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-[#EFF6FF]/60 border border-[#E5E7EB]">
                        <span className="text-slate-500 block">Service Title</span>
                        <span className="font-bold text-[#111827]">{selectedAffidavitDetail.affidavitTitleSnapshot}</span>
                        {selectedAffidavitDetail.categoryNameSnapshot && (
                          <span className="text-[11px] text-slate-500 block">{selectedAffidavitDetail.categoryNameSnapshot}</span>
                        )}
                      </div>
                      <div className="p-3 rounded-xl bg-[#EFF6FF]/60 border border-[#E5E7EB]">
                        <span className="text-slate-500 block">Submitted</span>
                        <span className="font-mono-nums font-bold text-[#111827]">
                          {new Date(selectedAffidavitDetail.submittedAt || selectedAffidavitDetail.createdAt).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Approved Manual Processing & Digital Delivery Card Output */}
                    {selectedAffidavitDetail.status === 'Completed' &&
                      selectedAffidavitDetail.manualDelivery?.isApproved && (
                        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#EFF6FF] via-white to-sky-50 border-2 border-[#38BDF8] space-y-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-[#0369A1] font-extrabold uppercase tracking-wider">
                              <ShieldCheck className="w-4 h-4" />
                              <span>Official MENMEX DIGITAL SOLUTION TEAM Delivery Card</span>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                              Approved &amp; Verified{selectedAffidavitDetail.manualDelivery.version ? ` · v${selectedAffidavitDetail.manualDelivery.version}` : ''}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {Object.entries(selectedAffidavitDetail.manualDelivery.deliveryData || {})
                              .filter(([, val]) => String(val ?? '').trim() !== '')
                              .map(([key, val]) => {
                                const displayLabel = key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
                                const strVal = String(val);
                                const isLink = /^https?:\/\//i.test(strVal);
                                return (
                                  <div
                                    key={key}
                                    className="p-3 rounded-xl bg-white border border-sky-200 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <span className="text-[10px] text-slate-500 uppercase font-bold block">
                                        {displayLabel}
                                      </span>
                                      {isLink ? (
                                        <a
                                          href={strVal}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="font-bold text-[#2563EB] hover:underline inline-flex items-center gap-1 truncate"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                          <span className="truncate">{strVal}</span>
                                        </a>
                                      ) : (
                                        <span className="font-mono-nums font-extrabold text-sm text-[#0F172A] break-all">
                                          {strVal}
                                        </span>
                                      )}
                                    </div>
                                    {!isLink && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          navigator.clipboard?.writeText(strVal);
                                          setPortalBanner({
                                            type: 'success',
                                            message: `${displayLabel} copied to clipboard.`
                                          });
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                                      >
                                        <Copy className="w-3 h-3" />
                                        <span>Copy</span>
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                          </div>

                          {selectedAffidavitDetail.manualDelivery.instructions && (
                            <div className="p-3 rounded-xl bg-white border border-sky-100 text-slate-700">
                              <strong className="text-[#0F172A] block mb-0.5">Usage Instructions:</strong>
                              <span className="whitespace-pre-wrap">{selectedAffidavitDetail.manualDelivery.instructions}</span>
                            </div>
                          )}

                          {selectedAffidavitDetail.manualDelivery.emailStatus === 'sent' &&
                            selectedAffidavitDetail.manualDelivery.emailRecipient && (
                              <p className="text-[11px] text-emerald-700 font-semibold">
                                Delivered via email to {selectedAffidavitDetail.manualDelivery.emailRecipient}
                                {selectedAffidavitDetail.manualDelivery.emailSentAt
                                  ? ` on ${new Date(selectedAffidavitDetail.manualDelivery.emailSentAt).toLocaleString()}`
                                  : ''}.
                              </p>
                            )}
                        </div>
                      )}

                    {/* Legacy / Direct Digital Product / Credential Fulfilment Output */}
                    {selectedAffidavitDetail.fulfilmentPayload &&
                      selectedAffidavitDetail.fulfilmentPayload.method !== 'manual_digital_delivery' &&
                      (selectedAffidavitDetail.fulfilmentPayload.pin ||
                        selectedAffidavitDetail.fulfilmentPayload.serialNumber ||
                        selectedAffidavitDetail.fulfilmentPayload.token ||
                        selectedAffidavitDetail.fulfilmentPayload.accessLink ||
                        selectedAffidavitDetail.fulfilmentPayload.instructions) && (
                        <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-[#EFF6FF] border-2 border-emerald-300 space-y-2.5 text-xs">
                          <div className="flex items-center gap-2 text-emerald-800 font-extrabold uppercase tracking-wider">
                            <KeyRound className="w-4 h-4" />
                            <span>Digital Product &amp; Credentials Delivered</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {selectedAffidavitDetail.fulfilmentPayload.pin && (
                              <div className="p-2.5 rounded-xl bg-white border border-emerald-200 flex items-center justify-between gap-2">
                                <div>
                                  <span className="text-[10px] text-slate-500 uppercase block">PIN / Code</span>
                                  <span className="font-mono-nums font-extrabold text-sm text-[#111827]">
                                    {selectedAffidavitDetail.fulfilmentPayload.pin}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(selectedAffidavitDetail.fulfilmentPayload?.pin || '');
                                    setPortalBanner({ type: 'success', message: 'PIN copied to clipboard.' });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </button>
                              </div>
                            )}
                            {selectedAffidavitDetail.fulfilmentPayload.serialNumber && (
                              <div className="p-2.5 rounded-xl bg-white border border-emerald-200 flex items-center justify-between gap-2">
                                <div>
                                  <span className="text-[10px] text-slate-500 uppercase block">Serial Number</span>
                                  <span className="font-mono-nums font-extrabold text-sm text-[#111827]">
                                    {selectedAffidavitDetail.fulfilmentPayload.serialNumber}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(selectedAffidavitDetail.fulfilmentPayload?.serialNumber || '');
                                    setPortalBanner({ type: 'success', message: 'Serial number copied to clipboard.' });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </button>
                              </div>
                            )}
                            {selectedAffidavitDetail.fulfilmentPayload.token && (
                              <div className="p-2.5 rounded-xl bg-white border border-emerald-200 flex items-center justify-between gap-2">
                                <div>
                                  <span className="text-[10px] text-slate-500 uppercase block">Access Token</span>
                                  <span className="font-mono-nums font-extrabold text-sm text-[#111827]">
                                    {selectedAffidavitDetail.fulfilmentPayload.token}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(selectedAffidavitDetail.fulfilmentPayload?.token || '');
                                    setPortalBanner({ type: 'success', message: 'Token copied to clipboard.' });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </button>
                              </div>
                            )}
                            {selectedAffidavitDetail.fulfilmentPayload.accessLink &&
                              /^https?:\/\//i.test(selectedAffidavitDetail.fulfilmentPayload.accessLink) && (
                                <div className="p-2.5 rounded-xl bg-white border border-emerald-200 flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <span className="text-[10px] text-slate-500 uppercase block">Portal Link</span>
                                    <a
                                      href={selectedAffidavitDetail.fulfilmentPayload.accessLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-bold text-[#2563EB] hover:underline inline-flex items-center gap-1 truncate"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                      <span>Open Access Link</span>
                                    </a>
                                  </div>
                                </div>
                              )}
                          </div>
                          {selectedAffidavitDetail.fulfilmentPayload.instructions && (
                            <p className="text-slate-700 bg-white/80 p-2.5 rounded-xl border border-emerald-100">
                              <strong className="text-[#111827]">Instructions: </strong>
                              {selectedAffidavitDetail.fulfilmentPayload.instructions}
                            </p>
                          )}
                        </div>
                      )}

                    {selectedAffidavitDetail.correctionNote && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                        <strong className="block mb-0.5">Administrator Note:</strong>
                        {selectedAffidavitDetail.correctionNote}
                      </div>
                    )}

                    {selectedAffidavitDetail.rejectionReason && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                        <strong className="block mb-0.5">Rejection Reason:</strong>
                        {selectedAffidavitDetail.rejectionReason}
                      </div>
                    )}

                    {/* TWO-WAY EDITABLE NOTES SENT BY ADMINISTRATOR */}
                    {(selectedAffidavitDetail.noteExchanges || []).length > 0 && (
                      <div className="space-y-3 text-xs rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
                        <h3 className="font-bold text-indigo-900 uppercase tracking-wider flex items-center gap-1.5">
                          <MessageSquare className="w-4 h-4" />
                          <span>Notes &amp; Editable Information from Administrator</span>
                        </h3>
                        {(selectedAffidavitDetail.noteExchanges || []).map((note) => {
                          const draft = noteDrafts[note.id];
                          const currentText =
                            draft?.content ?? note.applicantEditedContent ?? note.content;
                          const currentComment = draft?.comment ?? note.applicantNote ?? '';
                          const attachedDoc = note.applicantAttachmentDocId
                            ? (selectedAffidavitDetail.documents || []).find(
                                (d) => d.id === note.applicantAttachmentDocId
                              ) || null
                            : null;
                          const canReply = note.editableByApplicant && note.status !== 'acknowledged';
                          return (
                            <div
                              key={note.id}
                              className={`bg-white rounded-2xl border p-3.5 space-y-2.5 ${
                                note.status === 'sent_to_applicant' && note.editableByApplicant
                                  ? 'border-amber-300'
                                  : note.status === 'returned_by_applicant'
                                  ? 'border-emerald-300'
                                  : 'border-[#E5E7EB]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <strong className="text-[#111827]">
                                  {note.title || 'Note from Administrator'}
                                </strong>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    note.status === 'returned_by_applicant'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : note.status === 'acknowledged'
                                      ? 'bg-slate-100 text-slate-700'
                                      : note.editableByApplicant
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-sky-100 text-sky-800'
                                  }`}
                                >
                                  {note.status === 'returned_by_applicant'
                                    ? 'Sent Back to Admin'
                                    : note.status === 'acknowledged'
                                    ? 'Reviewed by Admin'
                                    : note.editableByApplicant
                                    ? 'Action Needed: Edit & Send Back'
                                    : 'Information Only'}
                                </span>
                              </div>

                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 whitespace-pre-wrap">
                                <span className="text-[10px] font-bold uppercase text-slate-500 block mb-0.5">
                                  Sent by {note.sentByName} · {new Date(note.sentAt).toLocaleString()}
                                </span>
                                {note.content}
                              </div>

                              {canReply ? (
                                <div className="space-y-2.5 pt-1">
                                  <div>
                                    <label className="block font-semibold text-[#111827] mb-1">
                                      Edit Note Text Below &amp; Resend Back
                                    </label>
                                    <textarea
                                      rows={3}
                                      value={currentText}
                                      onChange={(e) =>
                                        setNoteDrafts((prev) => ({
                                          ...prev,
                                          [note.id]: {
                                            ...prev[note.id],
                                            content: e.target.value,
                                            comment: prev[note.id]?.comment ?? note.applicantNote ?? ''
                                          }
                                        }))
                                      }
                                      className="w-full p-2.5 bg-white border border-indigo-200 rounded-xl focus:border-indigo-500 focus:outline-hidden"
                                    />
                                  </div>
                                  <div>
                                    <label className="block font-semibold text-slate-600 mb-1">
                                      Optional Extra Comment / Clarification
                                    </label>
                                    <input
                                      type="text"
                                      value={currentComment}
                                      onChange={(e) =>
                                        setNoteDrafts((prev) => ({
                                          ...prev,
                                          [note.id]: {
                                            ...prev[note.id],
                                            content:
                                              prev[note.id]?.content ??
                                              note.applicantEditedContent ??
                                              note.content,
                                            comment: e.target.value
                                          }
                                        }))
                                      }
                                      placeholder="Add any extra explanation for the administrator..."
                                      className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-[#E5E7EB] rounded-xl focus:border-indigo-500 focus:outline-hidden"
                                    />
                                  </div>
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <label className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#111827] font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                                        {uploadingNoteFileId === note.id ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Upload className="w-3.5 h-3.5" />
                                        )}
                                        <span>
                                          {draft?.attachmentName
                                            ? `Attached: ${draft.attachmentName}`
                                            : attachedDoc
                                            ? `Replace: ${attachedDoc.originalFileName}`
                                            : 'Attach File (Optional)'}
                                        </span>
                                        <input
                                          type="file"
                                          accept="image/jpeg,image/png,application/pdf"
                                          className="hidden"
                                          onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) void handleUploadNoteAttachment(selectedAffidavitDetail.id, note.id, f);
                                            e.target.value = '';
                                          }}
                                        />
                                      </label>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={submittingNoteId === note.id}
                                      onClick={() => handleSubmitEditedNote(selectedAffidavitDetail.id, note)}
                                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                    >
                                      {submittingNoteId === note.id ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Send className="w-3.5 h-3.5" />
                                      )}
                                      <span>
                                        {note.status === 'returned_by_applicant'
                                          ? 'Update & Resend Note'
                                          : 'Send Edited Note Back'}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                note.applicantEditedContent && (
                                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#111827] whitespace-pre-wrap">
                                    <span className="text-[10px] font-bold uppercase text-emerald-800 block mb-0.5">
                                      Your Reply Sent Back
                                    </span>
                                    {note.applicantEditedContent}
                                    {note.applicantNote && (
                                      <p className="mt-1 text-[11px] text-emerald-900">
                                        <strong>Comment:</strong> {note.applicantNote}
                                      </p>
                                    )}
                                  </div>
                                )
                              )}

                              {attachedDoc && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                                  <span className="text-slate-600 truncate">
                                    Attached file: <strong>{attachedDoc.originalFileName}</strong>
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleCustomerAffidavitDocAccess(attachedDoc, true)}
                                      className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-semibold cursor-pointer"
                                    >
                                      Preview
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleCustomerAffidavitDocAccess(attachedDoc, false)}
                                      className="px-2.5 py-1 rounded-lg bg-[#2563EB] text-white font-semibold cursor-pointer"
                                    >
                                      Save
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="space-y-2 text-xs">
                      <h3 className="font-bold text-[#2563EB] uppercase">Submitted Responses</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {(selectedAffidavitDetail.answers || []).map((ans) => {
                          let displayVal = ans.fieldValue || '—';
                          if (displayVal.startsWith('[') && displayVal.endsWith(']')) {
                            try {
                              const parsed = JSON.parse(displayVal);
                              if (Array.isArray(parsed)) displayVal = parsed.join(', ') || '—';
                            } catch {
                              // keep raw
                            }
                          }
                          const matchedFile = (selectedAffidavitDetail.documents || []).find(
                            (d) => d.id === ans.fieldValue
                          );
                          if (matchedFile) {
                            displayVal = matchedFile.originalFileName;
                          }
                          return (
                            <div key={ans.id} className="p-3 rounded-xl bg-slate-50 border border-[#E5E7EB]">
                              <span className="text-slate-500 block">{ans.fieldLabel}</span>
                              <span className="font-semibold text-[#111827] whitespace-pre-wrap">{displayVal}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {selectedAffidavitDetail.statusHistory && selectedAffidavitDetail.statusHistory.length > 0 && (
                      <div className="space-y-2 text-xs border-t border-[#E5E7EB] pt-3">
                        <h3 className="font-bold text-slate-500 uppercase">Status Timeline</h3>
                        <ul className="space-y-1.5">
                          {selectedAffidavitDetail.statusHistory.map((h) => (
                            <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                              <span>
                                <strong className="text-[#111827]">{h.status}</strong> — {h.note}
                              </span>
                              <span className="font-mono-nums text-[11px]">{new Date(h.createdAt).toLocaleString()}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {selectedAffidavitDetail.status === 'Completed' && selectedAffidavitDetail.finalDocument && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-[#EFF6FF] border-2 border-emerald-300 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-emerald-800 font-extrabold uppercase tracking-wider">
                            <FileCheck2 className="w-4 h-4" />
                            <span>
                              {selectedAffidavitDetail.affidavitServiceId === 'svc-nin-information-summary' ||
                              selectedAffidavitDetail.fulfilmentMethodSnapshot === 'automatic_pdf'
                                ? /nin information summary/i.test(selectedAffidavitDetail.affidavitTitleSnapshot || '')
                                  ? 'NIN Information Summary PDF Approved & Ready'
                                  : 'Official Document Approved & Released'
                                : /nimc|nin slip/i.test(selectedAffidavitDetail.affidavitTitleSnapshot || '')
                                ? 'Genuine NIMC-Issued Slip Released'
                                : 'Official Document Approved & Released'}
                            </span>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                            Completed
                          </span>
                        </div>
                        <div className="p-3 rounded-xl bg-white border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="font-bold text-[#111827] block truncate">
                              {selectedAffidavitDetail.finalDocument.originalFileName}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {Math.max(1, Math.round(selectedAffidavitDetail.finalDocument.fileSize / 1024))} KB · Released{' '}
                              {new Date(selectedAffidavitDetail.fulfilledAt || selectedAffidavitDetail.finalDocument.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCustomerAffidavitDocAccess(selectedAffidavitDetail.finalDocument!, true)}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EFF6FF] border border-sky-200 text-[#0369A1] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCustomerAffidavitDocAccess(selectedAffidavitDetail.finalDocument!, false)}
                              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                {selectedAffidavitDetail.affidavitServiceId === 'svc-nin-information-summary' ||
                                /nin information summary/i.test(selectedAffidavitDetail.affidavitTitleSnapshot || '')
                                  ? 'Download Summary PDF'
                                  : selectedAffidavitDetail.fulfilmentMethodSnapshot !== 'automatic_pdf' &&
                                    /nimc|nin slip/i.test(selectedAffidavitDetail.affidavitTitleSnapshot || '')
                                  ? 'Download NIMC NIN Slip'
                                  : 'Download Document'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2.5 pt-2 border-t border-[#E5E7EB]">
                      {(selectedAffidavitDetail.status === 'Correction Required' ||
                        selectedAffidavitDetail.status === 'Requires Correction' ||
                        selectedAffidavitDetail.status === 'Awaiting Supporting Documents' ||
                        selectedAffidavitDetail.status === 'Awaiting Additional Information') && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAffidavitAppId(selectedAffidavitDetail.id);
                            setSelectedAffidavitDetail(null);
                            setPortalTab('affidavit-services');
                          }}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit &amp; Resubmit Application</span>
                        </button>
                      )}
                      {selectedAffidavitDetail.finalDocument && (
                        <button
                          type="button"
                          onClick={() => handleCustomerAffidavitDocAccess(selectedAffidavitDetail.finalDocument!, false)}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {selectedAffidavitDetail.fulfilmentMethodSnapshot === 'manual_digital_delivery'
                              ? 'Download Official Delivery Card (PDF)'
                              : /nimc|nin slip/i.test(selectedAffidavitDetail.affidavitTitleSnapshot || '')
                              ? 'Download NIMC NIN Slip'
                              : /certificate/i.test(selectedAffidavitDetail.affidavitTitleSnapshot || '')
                              ? 'Download Certificate'
                              : 'Download Official PDF / Document'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : affidavitApps.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 text-center text-xs text-slate-600">
                    No dynamic service applications submitted yet. Click <strong>Browse Services</strong> above to get started.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {affidavitApps.map((app) => {
                      const hasApprovedManual = Boolean(
                        app.status === 'Completed' && app.manualDelivery?.isApproved
                      );
                      const hasDigital = Boolean(
                        hasApprovedManual ||
                          (app.fulfilmentPayload &&
                            (app.fulfilmentPayload.pin ||
                              app.fulfilmentPayload.serialNumber ||
                              app.fulfilmentPayload.token ||
                              app.fulfilmentPayload.accessLink))
                      );
                      const canFix =
                        app.status === 'Correction Required' ||
                        app.status === 'Requires Correction' ||
                        app.status === 'Awaiting Supporting Documents' ||
                        app.status === 'Awaiting Additional Information';
                      return (
                        <div key={app.id} className="bg-white rounded-2xl border border-[#E5E7EB] p-4 sm:p-5 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-[#111827]">{app.affidavitTitleSnapshot}</span>
                                <span className="font-mono-nums text-xs font-bold text-[#2563EB] bg-[#EFF6FF] px-2 py-0.5 rounded-md">
                                  {app.referenceNumber}
                                </span>
                                  {hasDigital && (
                                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      Credentials Ready
                                    </span>
                                  )}
                                  {app.status === 'Completed' && app.finalDocument && (app.affidavitServiceId === 'svc-nin-information-summary' || /nin information summary/i.test(app.affidavitTitleSnapshot || '')) && (
                                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      Summary PDF Ready
                                    </span>
                                  )}
                                  {app.status === 'Completed' && app.finalDocument && app.fulfilmentMethodSnapshot !== 'automatic_pdf' && /nimc|nin slip/i.test(app.affidavitTitleSnapshot || '') && (
                                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      NIMC Slip Ready
                                    </span>
                                  )}
                                  {(app.noteExchanges || []).some((n) => n.editableByApplicant && n.status === 'sent_to_applicant') && (
                                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200">
                                      Editable Note Waiting
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500 font-mono-nums mt-0.5">
                                  {app.categoryNameSnapshot ? `${app.categoryNameSnapshot} · ` : ''}
                                  Submitted {new Date(app.submittedAt || app.createdAt).toLocaleDateString()}
                                </div>
                              </div>
                              <span className="self-start sm:self-center px-3 py-1 rounded-full border border-sky-200 bg-[#EFF6FF] text-[#2563EB] text-xs font-semibold">
                                {app.status}
                              </span>
                            </div>
                            {canFix && app.correctionNote && (
                              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                                <strong>Action Needed:</strong> {app.correctionNote}
                              </div>
                            )}
                            {(app.noteExchanges || []).some((n) => n.editableByApplicant && n.status === 'sent_to_applicant') && (
                              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                                <span>
                                  <strong>Administrator sent a note for you to edit and send back.</strong>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSelectedAffidavitDetail(app)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  Open &amp; Edit Note
                                </button>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB]">
                              <button
                                type="button"
                                onClick={() => setSelectedAffidavitDetail(app)}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#EFF6FF] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                                <span>{hasDigital ? 'View PIN / Details' : 'View Details'}</span>
                              </button>
                              <div className="flex flex-wrap gap-2">
                                {canFix && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingAffidavitAppId(app.id);
                                      setPortalTab('affidavit-services');
                                    }}
                                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Fix &amp; Resubmit</span>
                                  </button>
                                )}
                                {app.finalDocument && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleCustomerAffidavitDocAccess(app.finalDocument!, true)}
                                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EFF6FF] border border-sky-200 hover:bg-sky-100 text-[#0369A1] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Preview</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleCustomerAffidavitDocAccess(app.finalDocument!, false)}
                                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>
                                        {/nimc|nin slip/i.test(app.affidavitTitleSnapshot || '')
                                          ? 'Download NIMC NIN Slip'
                                          : /certificate/i.test(app.affidavitTitleSnapshot || '')
                                          ? 'Download Certificate'
                                          : 'Download PDF / File'}
                                      </span>
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 4. MY DOCUMENTS & DIGITAL DELIVERIES ================= */}
          {portalTab === 'documents' && (() => {
            const digitalDeliveredApps = affidavitApps.filter((a) =>
              Boolean(
                (a.status === 'Completed' && a.manualDelivery?.isApproved) ||
                  (a.fulfilmentPayload &&
                    a.fulfilmentPayload.method !== 'manual_digital_delivery' &&
                    (a.fulfilmentPayload.pin ||
                      a.fulfilmentPayload.serialNumber ||
                      a.fulfilmentPayload.token ||
                      a.fulfilmentPayload.accessLink))
              )
            );
            const processedDocApps = affidavitApps.filter((a) => Boolean(a.finalDocument));
            const uploadedDocItems = affidavitApps.flatMap((app) =>
              (app.documents || [])
                .filter((doc) => doc.id !== app.finalDocument?.id)
                .map((doc) => ({ app, doc }))
            );

            return (
              <div className="space-y-5">
                <div>
                  <h1 className="text-xl font-extrabold text-[#111827]">My Documents &amp; Fulfilment</h1>
                  <p className="text-xs sm:text-sm text-slate-600">
                    All your available completed documents, digital deliveries, and previously uploaded supporting files.
                  </p>
                </div>

                {approvedDocuments.length === 0 &&
                processedDocApps.length === 0 &&
                digitalDeliveredApps.length === 0 &&
                uploadedDocItems.length === 0 ? (
                  <div className="bg-white rounded-3xl border border-[#E5E7EB] p-8 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto">
                      <FileCheck2 className="w-6 h-6" />
                    </div>
                    <div className="text-base font-bold text-[#111827]">No approved documents ready yet</div>
                    <p className="text-xs text-slate-600 max-w-md mx-auto">
                      Once your submitted Parent/Guardian Attestation or service application is verified and completed, your downloadable PDF or digital credentials will appear here.
                    </p>
                    <button
                      type="button"
                      onClick={() => switchSection('applications')}
                      className="min-h-[42px] px-5 py-2 rounded-xl bg-[#EFF6FF] text-[#2563EB] text-xs font-bold cursor-pointer"
                    >
                      Check Application Status
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {approvedDocuments.map((app) => (
                      <div
                        key={app.id}
                        className="bg-white rounded-2xl border border-[#E5E7EB] p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5">
                          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                            <FileCheck2 className="w-6 h-6" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="text-xs font-mono-nums font-bold text-[#2563EB]">
                              {app.referenceNumber} {app.latestDocument ? `· v${app.latestDocument.version}` : ''}
                            </div>
                            <h3 className="text-sm font-bold text-[#111827] truncate">
                              Parent/Guardian Attestation Letter
                            </h3>
                            <p className="text-xs text-slate-600 truncate">{app.institutionName}</p>
                            <p className="text-[11px] text-slate-500">Student: {app.studentFullName}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(app)}
                          className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>Download Official A4 PDF</span>
                        </button>
                      </div>
                    ))}

                    {processedDocApps.map((app) => (
                      <div
                        key={app.id}
                        className="bg-white rounded-2xl border border-[#E5E7EB] p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5">
                          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                            <FileCheck2 className="w-6 h-6" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="text-xs font-mono-nums font-bold text-[#2563EB]">
                              {app.referenceNumber} · {app.status}
                            </div>
                            <h3 className="text-sm font-bold text-[#111827] truncate">
                              {app.affidavitTitleSnapshot}
                            </h3>
                            <p className="text-xs text-slate-600 truncate">
                              {app.finalDocument?.originalFileName}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleCustomerAffidavitDocAccess(app.finalDocument!, true)}
                            className="min-h-[44px] py-2.5 px-4 rounded-xl bg-[#EFF6FF] border border-sky-200 hover:bg-sky-100 text-[#0369A1] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCustomerAffidavitDocAccess(app.finalDocument!, false)}
                            className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                            <span>
                              {app.affidavitServiceId === 'svc-nin-information-summary' ||
                              /nin information summary/i.test(app.affidavitTitleSnapshot || '')
                                ? 'Download Summary PDF'
                                : app.fulfilmentMethodSnapshot !== 'automatic_pdf' &&
                                  /nimc|nin slip/i.test(app.affidavitTitleSnapshot || '')
                                ? 'Download NIMC NIN Slip'
                                : /certificate/i.test(app.affidavitTitleSnapshot || '')
                                ? 'Download Certificate'
                                : 'Download Official Document'}
                            </span>
                          </button>
                        </div>
                      </div>
                    ))}

                    {digitalDeliveredApps.map((app) => {
                      const kvPairs =
                        app.manualDelivery?.isApproved && app.manualDelivery.deliveryData
                          ? Object.entries(app.manualDelivery.deliveryData)
                              .filter(([, v]) => String(v ?? '').trim() !== '')
                              .slice(0, 4)
                          : [
                              app.fulfilmentPayload?.pin ? ['PIN', app.fulfilmentPayload.pin] : null,
                              app.fulfilmentPayload?.serialNumber ? ['Serial', app.fulfilmentPayload.serialNumber] : null,
                              app.fulfilmentPayload?.token ? ['Token', app.fulfilmentPayload.token] : null
                            ].filter((x): x is [string, string] => Boolean(x));
                      return (
                        <div
                          key={`dig-${app.id}`}
                          className="bg-gradient-to-br from-emerald-50 to-white rounded-2xl border-2 border-emerald-200 p-5 flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                              <KeyRound className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="text-xs font-mono-nums font-bold text-[#2563EB]">
                                {app.referenceNumber} · Digital Delivery
                              </div>
                              <h3 className="text-sm font-bold text-[#111827] truncate">
                                {app.affidavitTitleSnapshot}
                              </h3>
                              <div className="text-xs font-mono-nums text-[#111827] space-y-0.5 pt-1">
                                {kvPairs.map(([k, v]) => (
                                  <div key={k} className="truncate">
                                    <span className="capitalize">{k.replace(/_/g, ' ')}:</span>{' '}
                                    <strong>{String(v)}</strong>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAffidavitDetail(app);
                              setPortalTab('applications');
                            }}
                            className="w-full min-h-[42px] py-2 px-4 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-emerald-50"
                          >
                            <Eye className="w-4 h-4" />
                            <span>Open Full Credentials</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {uploadedDocItems.length > 0 && (
                  <div className="pt-4 border-t border-[#E5E7EB] space-y-3">
                    <div>
                      <h2 className="text-base font-extrabold text-[#111827]">
                        My Previously Uploaded Documents ({uploadedDocItems.length})
                      </h2>
                      <p className="text-xs text-slate-600">
                        Supporting documents you uploaded across your submitted applications.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {uploadedDocItems.map(({ app, doc }) => (
                        <div
                          key={doc.id}
                          className="bg-white rounded-2xl border border-[#E5E7EB] p-4 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-[11px] font-mono-nums font-bold text-[#2563EB] truncate">
                              {app.referenceNumber} · {doc.documentCategory || 'Uploaded File'}
                            </div>
                            <div className="text-xs font-bold text-[#111827] truncate">
                              {doc.originalFileName}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {app.affidavitTitleSnapshot}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCustomerAffidavitDocAccess(doc, true)}
                              className="px-2.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:bg-[#EFF6FF] text-[#2563EB] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCustomerAffidavitDocAccess(doc, false)}
                              className="px-3 py-2 rounded-xl bg-[#EFF6FF] hover:bg-blue-100/70 text-[#2563EB] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* ================= 5. PAYMENT & STEP-BY-STEP APPLICATION WIZARD ================= */}
          {portalTab === 'apply' && (
            <div className="space-y-6 max-w-3xl mx-auto">
              {!activeApp ? (
                /* STEP 1: PAYSTACK PAYMENT CHECKOUT */
                <div className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-8 space-y-6">
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
                    <div>
                      <span className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
                        Step 1 of 4 · Payment Verification
                      </span>
                      <h1 className="text-xl font-extrabold text-[#111827] mt-0.5">
                        Unlock Attestation Form
                      </h1>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchSection('home')}
                      className="text-xs font-semibold text-slate-500 hover:text-[#111827] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600">
                    Complete the official processing fee via Paystack. The application form unlocks automatically once payment is verified on our server.
                  </p>

                  <div className="p-5 rounded-2xl bg-[#EFF6FF] border border-[#E5E7EB] flex items-center justify-between">
                    <div>
                      <span className="text-xs text-slate-600 block">Processing Fee</span>
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#2563EB] font-mono-nums">
                        ₦{(serviceConfig?.feeNgn ?? 5000).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-right text-xs text-slate-600">
                      <span className="block font-bold text-[#111827]">Paystack Secured</span>
                      <span>Card · Bank Transfer · USSD</span>
                    </div>
                  </div>

                  {!gatewayConfigured && (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                      <strong>Paystack API Keys Needed on Server:</strong>
                      <p>
                        Configure <code className="font-mono-nums">PAYSTACK_SECRET_KEY</code> and{' '}
                        <code className="font-mono-nums">PAYSTACK_PUBLIC_KEY</code> in your server environment to accept payments.
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={paymentProcessing || !serviceConfig?.isActive}
                    onClick={handleInitiatePayment}
                    className="w-full min-h-[48px] py-3 px-6 rounded-2xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {paymentProcessing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                    <span>Pay ₦{(serviceConfig?.feeNgn ?? 5000).toLocaleString()} & Unlock Form</span>
                  </button>

                  {/* Manual Payment Verification Fallback */}
                  <div className="pt-4 border-t border-[#E5E7EB] space-y-2.5">
                    <span className="text-xs font-semibold text-[#111827] block">
                      Already paid? Verify Reference:
                    </span>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={verifyingRefInput}
                        onChange={(e) => setVerifyingRefInput(e.target.value)}
                        placeholder="PAY-ATT-2026-..."
                        className="flex-1 min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl text-xs font-mono-nums focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={paymentProcessing || !verifyingRefInput.trim()}
                        onClick={() => verifyPaymentReference(verifyingRefInput.trim())}
                        className="min-h-[44px] px-5 py-2 bg-[#111827] hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        Verify Payment
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* UNLOCKED MULTI-STEP FORM WIZARD */
                <div className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-8 space-y-6">
                  {/* Top Header & Progress Indicator */}
                  <div className="space-y-4 border-b border-[#E5E7EB] pb-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono-nums font-bold text-[#2563EB]">
                          {activeApp.referenceNumber} · Payment Verified
                        </span>
                        <h1 className="text-lg sm:text-xl font-extrabold text-[#111827]">
                          Parent/Guardian Attestation Form
                        </h1>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveOrSubmitApplication('save_draft')}
                        disabled={submittingApp}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EFF6FF] text-[#2563EB] text-xs font-bold cursor-pointer self-start"
                      >
                        Save Progress
                      </button>
                    </div>

                    {/* Stepper Tabs */}
                    <div className="grid grid-cols-4 gap-2 text-[11px] sm:text-xs font-semibold">
                      {[
                        { step: 1 as const, label: '1. Institution' },
                        { step: 2 as const, label: '2. Student' },
                        { step: 3 as const, label: '3. Parent' },
                        { step: 4 as const, label: '4. Review' }
                      ].map((item) => {
                        const isCurrent = wizardStep === item.step;
                        const isDone = wizardStep > item.step;
                        return (
                          <button
                            type="button"
                            key={item.step}
                            onClick={() => setWizardStep(item.step)}
                            className={`py-2 px-2 rounded-xl border text-center transition-colors cursor-pointer truncate ${
                              isCurrent
                                ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white border-transparent'
                                : isDone
                                  ? 'bg-[#EFF6FF] text-[#2563EB] border-[#38BDF8]/40'
                                  : 'bg-white text-slate-500 border-[#E5E7EB]'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {activeApp.status === 'Correction Required' && activeApp.correctionNote && (
                    <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                      <strong>Requested Corrections:</strong> {activeApp.correctionNote}
                    </div>
                  )}

                  {validationResult && !validationResult.isValid && (
                    <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5 text-xs text-rose-800">
                      <strong className="block">Please fix the following checks:</strong>
                      <ul className="space-y-1">
                        {validationResult.checks
                          .filter((c) => !c.passed)
                          .map((c) => (
                            <li key={c.field}>• {c.message}</li>
                          ))}
                      </ul>
                    </div>
                  )}

                  {/* STEP 1: SECTION A - INSTITUTION DETAILS */}
                  {wizardStep === 1 && (
                    <div className="space-y-4">
                      <div>
                        <h2 className="text-base font-bold text-[#111827]">
                          Section A: Institution Details
                        </h2>
                        <p className="text-xs text-slate-500">
                          Enter the recipient university, polytechnic, or college information.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            Institution Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={institutionName}
                            onChange={(e) => setInstitutionName(e.target.value)}
                            placeholder="e.g. Federal University of Lokoja"
                            className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            Recipient Designation *
                          </label>
                          <input
                            type="text"
                            required
                            value={recipientDesignation}
                            onChange={(e) => setRecipientDesignation(e.target.value)}
                            placeholder="e.g. The Registrar"
                            className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            Institution Address / P.M.B *
                          </label>
                          <input
                            type="text"
                            required
                            value={institutionAddress}
                            onChange={(e) => setInstitutionAddress(e.target.value)}
                            placeholder="e.g. P.M.B. 1154, Adankolo Campus"
                            className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            City *
                          </label>
                          <input
                            type="text"
                            required
                            value={institutionCity}
                            onChange={(e) => setInstitutionCity(e.target.value)}
                            placeholder="e.g. Lokoja"
                            className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            State *
                          </label>
                          <input
                            type="text"
                            required
                            value={institutionState}
                            onChange={(e) => setInstitutionState(e.target.value)}
                            placeholder="e.g. Kogi State"
                            className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end pt-3 border-t border-[#E5E7EB]">
                        <button
                          type="button"
                          onClick={() => setWizardStep(2)}
                          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                        >
                          <span>Next: Student Details</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 2: SECTION B - STUDENT DETAILS */}
                  {wizardStep === 2 && (
                    <div className="space-y-4">
                      <div>
                        <h2 className="text-base font-bold text-[#111827]">
                          Section B: Student Details
                        </h2>
                        <p className="text-xs text-slate-500">
                          Confirm your full name and enter your official registration number.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                        <div>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            Student&apos;s Full Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={studentFullName}
                            onChange={(e) => setStudentFullName(e.target.value)}
                            placeholder="e.g. Ezeh Blessing Chioma"
                            className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            Registration Number *
                          </label>
                          <input
                            type="text"
                            required
                            value={registrationNumber}
                            onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())}
                            placeholder="e.g. 202660791556EB"
                            className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl font-mono-nums uppercase focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-[#E5E7EB]">
                        <button
                          type="button"
                          onClick={() => setWizardStep(1)}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#E5E7EB] text-sm font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" />
                          <span>Back</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWizardStep(3)}
                          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                        >
                          <span>Next: Parent/Guardian</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 3: SECTION C - PARENT/GUARDIAN DETAILS */}
                  {wizardStep === 3 && (
                    <div className="space-y-4">
                      <div>
                        <h2 className="text-base font-bold text-[#111827]">
                          Section C: Parent/Guardian Details
                        </h2>
                        <p className="text-xs text-slate-500">
                          Details of the parent or legal guardian making the attestation.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                        <div>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            Parent/Guardian Full Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={parentFullName}
                            onChange={(e) => setParentFullName(e.target.value)}
                            placeholder="e.g. Ezeh Chukwuebuka Daniel"
                            className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            Relationship to Student *
                          </label>
                          <select
                            value={relationshipType}
                            onChange={(e) => setRelationshipType(e.target.value as RelationshipType)}
                            className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          >
                            <option value="Biological Father">Biological Father</option>
                            <option value="Biological Mother">Biological Mother</option>
                            <option value="Guardian">Guardian</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            Parent/Guardian Phone Number *
                          </label>
                          <input
                            type="tel"
                            required
                            value={parentPhone}
                            onChange={(e) => setParentPhone(e.target.value)}
                            placeholder="e.g. 07012345678"
                            className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl font-mono-nums focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#111827] mb-1">
                            Residential Address *
                          </label>
                          <input
                            type="text"
                            required
                            value={parentAddress}
                            onChange={(e) => setParentAddress(e.target.value)}
                            placeholder="e.g. 12 Unity Street, Lokoja, Kogi State."
                            className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                          />
                        </div>
                        {serviceConfig?.whatsappContactEnabled !== false && (
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-[#111827] mb-1">
                              WhatsApp Number{serviceConfig?.whatsappContactRequired ? ' *' : ' (Optional)'}
                            </label>
                            <input
                              type="tel"
                              inputMode="tel"
                              required={Boolean(serviceConfig?.whatsappContactRequired)}
                              value={whatsappNumber}
                              onChange={(e) => setWhatsappNumber(e.target.value)}
                              placeholder="Enter your WhatsApp number"
                              className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl font-mono-nums focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                            />
                            <p className="text-[11px] text-slate-500 mt-1">
                              Include country code where applicable (e.g. +2348012345678) so our team can send WhatsApp updates.
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-[#E5E7EB]">
                        <button
                          type="button"
                          onClick={() => setWizardStep(2)}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#E5E7EB] text-sm font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" />
                          <span>Back</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWizardStep(4);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                        >
                          <span>Review Letter & Submit</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 4: COMPLETE REVIEW & OFFICIAL A4 PREVIEW */}
                  {wizardStep === 4 && (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
                        <div className="p-4 rounded-2xl bg-[#EFF6FF]/60 border border-[#E5E7EB] space-y-1">
                          <span className="font-bold text-[#2563EB] uppercase block">Institution</span>
                          <p className="font-semibold text-[#111827]">{institutionName || '—'}</p>
                          <p className="text-slate-600">{recipientDesignation || '—'}</p>
                          <p className="text-slate-600">{institutionAddress || '—'}</p>
                          <p className="text-slate-600">{institutionCity}, {institutionState}</p>
                        </div>

                        <div className="p-4 rounded-2xl bg-[#EFF6FF]/60 border border-[#E5E7EB] space-y-1">
                          <span className="font-bold text-[#2563EB] uppercase block">Student</span>
                          <p className="font-semibold text-[#111827]">{studentFullName || '—'}</p>
                          <p className="font-mono-nums font-bold text-[#111827]">{registrationNumber || '—'}</p>
                        </div>

                        <div className="p-4 rounded-2xl bg-[#EFF6FF]/60 border border-[#E5E7EB] space-y-1">
                          <span className="font-bold text-[#2563EB] uppercase block">Parent / Guardian</span>
                          <p className="font-semibold text-[#111827]">{parentFullName || '—'}</p>
                          <p className="text-slate-600">{relationshipType}</p>
                          <p className="font-mono-nums text-slate-600">{parentPhone || '—'}</p>
                          {serviceConfig?.whatsappContactEnabled !== false && (
                            <p className="font-mono-nums text-emerald-700 font-semibold">
                              WhatsApp: {whatsappNumber.trim() || 'Not provided'}
                            </p>
                          )}
                          <p className="text-slate-600">{parentAddress || '—'}</p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <span className="text-xs font-bold text-[#111827] block">
                          Official Letter Preview
                        </span>
                        <AttestationDocumentPreview
                          institutionName={institutionName}
                          recipientDesignation={recipientDesignation}
                          institutionAddress={institutionAddress}
                          institutionCity={institutionCity}
                          institutionState={institutionState}
                          studentFullName={studentFullName}
                          registrationNumber={registrationNumber}
                          parentFullName={parentFullName}
                          relationshipType={relationshipType}
                          parentPhone={parentPhone}
                          parentAddress={parentAddress}
                          issueDate={activeApp.submittedAt ? new Date(activeApp.submittedAt) : new Date()}
                          referenceNumber={activeApp.referenceNumber}
                        />
                      </div>

                      <label className="flex items-start gap-3 p-4 rounded-2xl bg-[#EFF6FF] border border-[#38BDF8]/40 cursor-pointer text-xs sm:text-sm text-[#111827]">
                        <input
                          type="checkbox"
                          checked={declarationConfirmed}
                          onChange={(e) => setDeclarationConfirmed(e.target.checked)}
                          className="mt-1 w-4 h-4 accent-[#2563EB] shrink-0"
                        />
                        <span>
                          I hereby confirm that all information entered is true, accurate, and complete, and that the named parent/guardian will attest to this official letter.
                        </span>
                      </label>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => setWizardStep(1)}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#E5E7EB] text-xs font-bold text-[#111827] cursor-pointer"
                        >
                          ← Edit Form
                        </button>
                        <button
                          type="button"
                          disabled={submittingApp || !declarationConfirmed}
                          onClick={() => handleSaveOrSubmitApplication('submit')}
                          className="min-h-[48px] px-7 py-3 rounded-2xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          {submittingApp ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-4 h-4" />
                          )}
                          <span>Submit Application</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================= 6. PAYMENT HISTORY ================= */}
          {portalTab === 'payments' && (() => {
            const combinedPayments = [
              ...payments.map((p) => ({
                id: p.id,
                kind: 'attestation' as const,
                serviceTitle: 'Parent/Guardian Attestation',
                reference: p.reference,
                gateway: p.gateway,
                amountNgn: p.amountNgn,
                status: p.status,
                createdAt: p.createdAt
              })),
              ...affidavitPayments.map((p) => ({
                id: p.id,
                kind: 'affidavit' as const,
                serviceTitle: p.affidavitTitle || 'Affidavit Service',
                reference: p.reference,
                gateway: p.gateway,
                amountNgn: p.amountNgn,
                status: p.status,
                createdAt: p.createdAt
              }))
            ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

            return (
              <div className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-6 space-y-4">
                <div>
                  <h1 className="text-xl font-extrabold text-[#111827]">Payment History</h1>
                  <p className="text-xs text-slate-600">
                    Server-verified Paystack payments for Attestation and Affidavit services linked to your account.
                  </p>
                </div>

                {combinedPayments.length === 0 ? (
                  <div className="p-8 text-center bg-[#EFF6FF]/50 rounded-2xl border border-[#E5E7EB] text-xs text-slate-600">
                    No payment records found on your account yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#E5E7EB] text-slate-500 bg-[#EFF6FF]/60 font-semibold">
                          <th className="py-3 px-3">Service</th>
                          <th className="py-3 px-3">Reference</th>
                          <th className="py-3 px-3">Gateway</th>
                          <th className="py-3 px-3 text-right">Amount</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-3">Date</th>
                          <th className="py-3 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB] font-mono-nums">
                        {combinedPayments.map((p) => (
                          <tr key={p.id} className="hover:bg-[#EFF6FF]/30">
                            <td className="py-3 px-3 font-sans font-semibold text-[#111827]">
                              {p.serviceTitle}
                            </td>
                            <td className="py-3 px-3 font-bold text-[#111827]">{p.reference}</td>
                            <td className="py-3 px-3 capitalize font-sans">{p.gateway}</td>
                            <td className="py-3 px-3 text-right font-bold text-[#111827]">
                              ₦{p.amountNgn.toLocaleString()}
                            </td>
                            <td className="py-3 px-3 font-sans">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                  p.status === 'verified'
                                    ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                                    : p.status === 'failed'
                                      ? 'text-rose-700 bg-rose-50 border-rose-200'
                                      : 'text-amber-700 bg-amber-50 border-amber-200'
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-500">
                              {new Date(p.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-3 px-3 text-right font-sans">
                              {(p.status === 'pending' || p.status === 'failed') && (
                                <button
                                  type="button"
                                  disabled={paymentProcessing}
                                  onClick={() =>
                                    p.kind === 'affidavit'
                                      ? verifyAffidavitPaymentFromHistory(p.reference)
                                      : verifyPaymentReference(p.reference)
                                  }
                                  className="px-3 py-1 bg-[#2563EB] hover:bg-blue-700 text-white rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {p.status === 'pending' ? 'Verify' : 'Re-Verify'}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}

          {/* ================= 7. PERSONAL PROFILE ================= */}
          {portalTab === 'profile' && (
            <div className="max-w-2xl space-y-5">
              <div className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-8 space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-xl font-bold text-[#111827]">Account Profile</h1>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Saved details reused across your MENMEX DIGITAL SOLUTION TEAM applications.
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                      studentUser.emailVerified
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {studentUser.emailVerified ? 'Verified' : 'Pending'}
                  </span>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-5 text-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-[#EFF6FF]/60 border border-[#E5E7EB]">
                    {profilePhoto ? (
                      <img
                        src={profilePhoto}
                        alt="Profile Avatar"
                        referrerPolicy="no-referrer"
                        className="w-18 h-18 rounded-full object-cover border-2 border-[#38BDF8] shrink-0"
                      />
                    ) : (
                      <div className="w-18 h-18 rounded-full bg-white border border-[#E5E7EB] flex items-center justify-center text-[#2563EB] font-bold text-xl shrink-0">
                        {profileName.charAt(0).toUpperCase() || 'S'}
                      </div>
                    )}

                    <div className="space-y-2">
                      <span className="text-xs font-bold text-[#111827] block">
                        Profile Photo
                      </span>
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/png, image/jpeg, image/webp"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          className="min-h-[40px] px-4 py-2 bg-[#111827] hover:bg-slate-800 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Change Photo</span>
                        </button>
                        {profilePhoto && (
                          <button
                            type="button"
                            onClick={() => setProfilePhoto('')}
                            className="min-h-[40px] px-3.5 py-2 bg-white border border-[#E5E7EB] text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111827] mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111827] mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      disabled
                      value={studentUser.email}
                      className="w-full min-h-[44px] px-3.5 py-2 bg-slate-100 border border-[#E5E7EB] rounded-xl text-slate-500 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#111827] mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      required
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 bg-[#EFF6FF]/35 border border-[#E5E7EB] rounded-xl font-mono-nums focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Save Changes</span>
                  </button>
                </form>
              </div>

              {/* Mobile Quick Links for Payments & Sign Out */}
              <div className="bg-white rounded-2xl border border-[#E5E7EB] divide-y divide-[#E5E7EB] overflow-hidden">
                <button
                  type="button"
                  onClick={() => switchSection('payments')}
                  className="w-full px-5 py-4 flex items-center justify-between text-sm font-semibold text-[#111827] hover:bg-[#EFF6FF]/40 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <CreditCard className="w-4 h-4 text-[#2563EB]" />
                    <span>Payment History ({payments.length + affidavitPayments.length})</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="w-full px-5 py-4 flex items-center justify-between text-sm font-semibold text-[#111827] hover:bg-[#EFF6FF]/40 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <ExternalLink className="w-4 h-4 text-[#2563EB]" />
                    <span>Return to Public Website</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={studentLogout}
                  className="w-full px-5 py-4 flex items-center justify-between text-sm font-semibold text-rose-600 hover:bg-rose-50/50 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </span>
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MOBILE FIXED BOTTOM NAVIGATION BAR (4 Core Items) */}
      <nav
        aria-label="Student mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white dark:bg-[#0C1424] border-t border-[#E2E7EF] dark:border-[#1E2E46] px-2 grid grid-cols-4 items-center"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'services', label: 'Services', icon: Layers },
            { id: 'applications', label: 'Applications', icon: FileText },
            { id: 'profile', label: 'Profile', icon: User }
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive =
            portalTab === tab.id ||
            (tab.id === 'applications' && (portalTab === 'apply' || portalTab === 'documents'));
          return (
            <button
              type="button"
              key={tab.id}
              onClick={() => switchSection(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#4161ED] dark:text-[#7C96FA]'
                  : 'text-[#5B677D] dark:text-[#8FA3BF] hover:text-[#172033] dark:hover:text-[#D9E3F1]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={1.75} />
              <span className="text-[11px] font-medium">{tab.label}</span>
            </button>
          );
        })}
      </nav>
      {/* CUSTOMER DOCUMENT PREVIEW MODAL (PDF Canvas + Image Zoom + Text + Download) */}
      <DocumentPreviewModal
        preview={affidavitDocPreview}
        onClose={() => setAffidavitDocPreview(null)}
      />
    </div>
  );
};
