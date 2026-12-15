import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  AttestationApplicationRecord,
  AttestationServiceConfig,
  RelationshipType,
  ServicePaymentRecord,
  ValidationReport
} from '../types/attestation.ts';
import { AttestationDocumentPreview } from '../components/AttestationDocumentPreview.tsx';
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
  Lock
} from 'lucide-react';

declare global {
  interface Window {
    PaystackPop?: {
      setup: (options: Record<string, unknown>) => { openIframe: () => void };
    };
  }
}

function loadPaystackScript(): Promise<boolean> {
  return new Promise(resolve => {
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
    reader.onload = ev => {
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

export const StudentPortalView: React.FC = () => {
  const {
    studentUser,
    studentLogin,
    studentRegister,
    studentLogout,
    refreshStudentProfile,
    authFetch,
    pendingPaymentRef,
    setPendingPaymentRef,
    setActiveTab
  } = useApp();

  // Auth View State
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [verificationNoticeToken, setVerificationNoticeToken] = useState<string | null>(null);

  // Portal Navigation State
  const [portalTab, setPortalTab] = useState<'applications' | 'apply' | 'profile' | 'payments'>('applications');

  // Service & Gateway
  const [serviceConfig, setServiceConfig] = useState<AttestationServiceConfig | null>(null);
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [paystackPublicKey, setPaystackPublicKey] = useState('');

  // Student Data
  const [applications, setApplications] = useState<AttestationApplicationRecord[]>([]);
  const [payments, setPayments] = useState<ServicePaymentRecord[]>([]);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [portalBanner, setPortalBanner] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Profile Edit State
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profilePhoto, setProfilePhoto] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Payment & Application Form Wizard State
  const [activeApp, setActiveApp] = useState<AttestationApplicationRecord | null>(null);
  const [formStep, setFormStep] = useState<'form' | 'review'>('form');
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
      const [appsRes, payRes] = await Promise.all([
        authFetch('/api/student/applications'),
        authFetch('/api/student/payments')
      ]);
      const appsJson = await appsRes.json();
      const payJson = await payRes.json();
      if (appsJson.success) setApplications(appsJson.applications || []);
      if (payJson.success) setPayments(payJson.payments || []);
    } catch {
      // ignore
    } finally {
      setLoadingPortal(false);
    }
  };

  useEffect(() => {
    loadServiceConfig();
  }, []);

  useEffect(() => {
    if (studentUser) {
      setProfileName(studentUser.fullName);
      setProfilePhone(studentUser.phoneNumber);
      setProfilePhoto(studentUser.profilePhotoUrl || '');
      setStudentFullName(prev => prev || studentUser.fullName);
      loadStudentWorkspace();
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
    setParentAddress(app.parentAddress || '');
    setDeclarationConfirmed(Boolean(app.declarationConfirmed));
    setValidationResult(app.validationReport || null);
    setFormStep('form');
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
    setPaymentProcessing(true);
    setPortalBanner({ type: 'info', message: `Verifying payment reference ${reference} with Paystack...` });
    try {
      const res = await authFetch('/api/attestation/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference })
      });
      const json = await res.json();
      if (json.success && json.application) {
        await loadStudentWorkspace();
        setPortalBanner({
          type: 'success',
          message: 'Payment verified on server! Your Parent/Guardian Attestation form is now unlocked.'
        });
        populateFormFromApp(json.application);
      } else {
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
      const scriptReady = pubKey ? await loadPaystackScript() : false;

      if (scriptReady && window.PaystackPop && pubKey && studentUser) {
        const handler = window.PaystackPop.setup({
          key: pubKey,
          email: studentUser.email,
          amount: json.amountKobo,
          ref: json.reference,
          currency: 'NGN',
          callback: () => {
            verifyPaymentReference(json.reference);
          },
          onClose: () => {
            setPaymentProcessing(false);
            setPortalBanner({
              type: 'info',
              message: `Payment window closed. Reference: ${json.reference}. If you completed payment, click "Verify Payment" below.`
            });
          }
        });
        handler.openIframe();
      } else if (json.authorizationUrl) {
        setPaymentProcessing(false);
        setPortalBanner({
          type: 'info',
          message: `Payment initialized (Reference: ${json.reference}). Complete payment in the Paystack checkout window, then click "Verify Payment".`
        });
        window.open(json.authorizationUrl, '_blank', 'noopener,noreferrer');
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
          message: json.message || (action === 'submit' ? 'Application submitted!' : 'Draft saved.')
        });
        if (action === 'submit') {
          setPortalTab('applications');
        }
      } else {
        setPortalBanner({
          type: 'error',
          message: json.message || 'Please check the form fields and try again.'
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
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${app.referenceNumber}-Attestation.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setPortalBanner({ type: 'error', message: 'Error downloading PDF document.' });
    }
  };

  const getStatusStyle = (status: AttestationApplicationRecord['status']) => {
    switch (status) {
      case 'Document Ready':
      case 'Approved':
        return 'text-emerald-700 bg-emerald-50 border-emerald-200';
      case 'Correction Required':
        return 'text-amber-800 bg-amber-50 border-amber-200';
      case 'Rejected':
        return 'text-rose-700 bg-rose-50 border-rose-200';
      case 'Payment Confirmed':
      case 'Form Incomplete':
        return 'text-sky-700 bg-sky-50 border-sky-200';
      default:
        return 'text-slate-700 bg-slate-100 border-slate-200';
    }
  };

  // ==================== UNAUTHENTICATED SCREEN ====================
  if (!studentUser) {
    return (
      <div className="bg-slate-50 py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md mx-auto bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-[#0B1B3D] text-white p-6 space-y-1">
            <h1 className="text-xl font-bold tracking-tight">Student Account Portal</h1>
            <p className="text-xs text-slate-300">
              Sign in once to apply for Parent/Guardian Attestation, track status, and download documents.
            </p>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`py-2.5 rounded-md transition-colors cursor-pointer ${
                  authMode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
                className={`py-2.5 rounded-md transition-colors cursor-pointer ${
                  authMode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Create Account
              </button>
            </div>

            {authError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            {authMode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={e => setLoginEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-hidden focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={e => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-hidden focus:border-sky-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full min-h-[44px] py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Sign In to Student Portal</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={regFullName}
                    onChange={e => setRegFullName(e.target.value)}
                    placeholder="e.g. Ezeh Blessing Chioma"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-hidden focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={e => setRegEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-hidden focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={regPhone}
                    onChange={e => setRegPhone(e.target.value)}
                    placeholder="e.g. 08012345678"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-hidden focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password (minimum 6 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={e => setRegPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-hidden focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regConfirmPassword}
                    onChange={e => setRegConfirmPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:outline-hidden focus:border-sky-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full min-h-[44px] py-2.5 bg-[#0B1B3D] hover:bg-slate-800 text-white font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Create Student Account</span>
                </button>
              </form>
            )}

            <div className="pt-3 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => setActiveTab('attestation')}
                className="text-xs font-semibold text-sky-600 hover:text-sky-700 cursor-pointer"
              >
                View Parent/Guardian Attestation Service Details
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== AUTHENTICATED STUDENT DASHBOARD ====================
  const unlockedDraft = applications.find(
    a => a.status === 'Payment Confirmed' || a.status === 'Form Incomplete'
  );

  return (
    <div className="bg-slate-50 min-h-[75vh] py-8 sm:py-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Profile Strip */}
        <div className="bg-[#0B1B3D] text-white rounded-xl p-5 sm:p-7 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {studentUser.profilePhotoUrl ? (
              <img
                src={studentUser.profilePhotoUrl}
                alt={studentUser.fullName}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-full object-cover border-2 border-sky-400 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-sky-500/20 border border-sky-400/50 flex items-center justify-center text-sky-300 font-bold text-lg shrink-0">
                {studentUser.fullName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold truncate">{studentUser.fullName}</h1>
              <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                <span className="truncate">{studentUser.email}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{studentUser.phoneNumber}</span>
                <span aria-hidden="true">·</span>
                <span className={studentUser.emailVerified ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                  {studentUser.emailVerified ? 'Email Verified' : 'Verification Pending'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (unlockedDraft) {
                  populateFormFromApp(unlockedDraft);
                } else {
                  setActiveApp(null);
                  setPortalTab('apply');
                }
              }}
              className="min-h-[42px] px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {unlockedDraft ? 'Continue Application' : 'New Attestation'}
            </button>
            <button
              type="button"
              onClick={studentLogout}
              className="min-h-[42px] px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Email Verification Action Bar if needed */}
        {!studentUser.emailVerified && verificationNoticeToken && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-start gap-2.5">
              <Mail className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Verify your email address:</strong> Confirm your account email to secure document notifications.
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleVerifyEmailNow(verificationNoticeToken)}
              className="px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg cursor-pointer whitespace-nowrap"
            >
              Verify Email Now
            </button>
          </div>
        )}

        {/* Banner Messages */}
        {portalBanner && (
          <div
            className={`p-4 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
              portalBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : portalBanner.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-sky-50 border-sky-200 text-sky-900'
            }`}
          >
            {portalBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{portalBanner.message}</span>
          </div>
        )}

        {/* Segmented Sub-Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setPortalTab('applications')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              portalTab === 'applications' ? 'bg-[#0B1B3D] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>My Applications ({applications.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!activeApp && unlockedDraft) populateFormFromApp(unlockedDraft);
              else setPortalTab('apply');
            }}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              portalTab === 'apply' ? 'bg-[#0B1B3D] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Edit3 className="w-4 h-4" />
            <span>Attestation Form</span>
          </button>

          <button
            type="button"
            onClick={() => setPortalTab('payments')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              portalTab === 'payments' ? 'bg-[#0B1B3D] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Payment History ({payments.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setPortalTab('profile')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              portalTab === 'profile' ? 'bg-[#0B1B3D] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Personal Profile</span>
          </button>
        </div>

        {/* ================= TAB 1: APPLICATIONS & TRACKING ================= */}
        {portalTab === 'applications' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Application Tracking</h2>
                <p className="text-xs text-slate-500">
                  Track automatic validation, administrator review (~5 minutes estimated), and download approved A4 PDFs.
                </p>
              </div>
              <button
                type="button"
                onClick={loadStudentWorkspace}
                className="min-h-[40px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer self-start"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingPortal ? 'animate-spin' : ''}`} />
                <span>Refresh Status</span>
              </button>
            </div>

            {applications.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-sm font-bold text-slate-800">No attestation applications yet</div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Start your Parent/Guardian Attestation application by completing the processing fee payment.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveApp(null);
                    setPortalTab('apply');
                  }}
                  className="min-h-[44px] px-5 py-2.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-2"
                >
                  <span>Start New Attestation</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {applications.map(app => {
                  const canEdit =
                    app.status === 'Payment Confirmed' ||
                    app.status === 'Form Incomplete' ||
                    app.status === 'Correction Required';
                  const canDownload = app.status === 'Approved' || app.status === 'Document Ready';

                  return (
                    <div
                      key={app.id}
                      className="rounded-xl border border-slate-200 p-5 space-y-4 hover:border-slate-300 transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                              {app.referenceNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {app.submittedAt
                                ? `Submitted ${new Date(app.submittedAt).toLocaleString()}`
                                : `Created ${new Date(app.createdAt).toLocaleString()}`}
                            </span>
                          </div>
                          <div className="text-sm font-bold text-slate-800">
                            {app.institutionName || 'Institution details pending'}
                            {app.studentFullName ? ` — ${app.studentFullName}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span
                            className={`px-3 py-1 rounded-md border text-xs font-bold whitespace-nowrap ${getStatusStyle(
                              app.status
                            )}`}
                          >
                            {app.status}
                          </span>
                        </div>
                      </div>

                      {/* Contextual Guidance */}
                      {(app.status === 'Submitted' ||
                        app.status === 'Processing' ||
                        app.status === 'Under Review') && (
                        <div className="p-3.5 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-start gap-2.5">
                          <Clock className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                          <div>
                            <strong>Estimated processing time: ~5 minutes.</strong> Your application passed
                            automatic validation and is currently awaiting administrator review and approval
                            before PDF generation.
                          </div>
                        </div>
                      )}

                      {app.status === 'Correction Required' && app.correctionNote && (
                        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                          <strong className="block">Administrator Correction Instructions:</strong>
                          <p>{app.correctionNote}</p>
                        </div>
                      )}

                      {app.status === 'Rejected' && app.rejectionReason && (
                        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                          <strong className="block">Rejection Reason:</strong>
                          <p>{app.rejectionReason}</p>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                        <div className="text-xs text-slate-500">
                          Payment: <span className="font-mono font-semibold">{app.paymentReference || 'Verified'}</span>
                          {app.latestDocument && (
                            <>
                              {' '}
                              · Document <span className="font-mono">v{app.latestDocument.version}</span>
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => populateFormFromApp(app)}
                              className="min-h-[40px] px-4 py-2 bg-[#0B1B3D] hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>
                                {app.status === 'Correction Required'
                                  ? 'Update & Resubmit'
                                  : 'Complete Application'}
                              </span>
                            </button>
                          )}

                          {canDownload && (
                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(app)}
                              className="min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download Official PDF</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: PAYMENT & APPLICATION FORM ================= */}
        {portalTab === 'apply' && (
          <div className="space-y-6">
            {!activeApp ? (
              /* STEP 1: PAYMENT REQUIRED TO UNLOCK FORM */
              <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 max-w-2xl mx-auto space-y-6">
                <div className="space-y-2">
                  <h2 className="text-xl font-bold text-slate-900">
                    Step 1: Processing Fee Payment
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    The Parent/Guardian Attestation application form unlocks immediately after Paystack server-side payment verification.
                  </p>
                </div>

                <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-500 block">Official Processing Fee</span>
                    <span className="text-2xl font-extrabold text-[#0B1B3D] tabular-nums">
                      ₦{(serviceConfig?.feeNgn ?? 5000).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    <span className="block font-semibold text-slate-700">Paystack Nigeria</span>
                    <span>Card · Bank Transfer · USSD</span>
                  </div>
                </div>

                {!gatewayConfigured && (
                  <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                    <strong>Paystack API Keys Needed on Server:</strong>
                    <p>
                      The administrator must configure <code className="font-mono">PAYSTACK_SECRET_KEY</code> and{' '}
                      <code className="font-mono">PAYSTACK_PUBLIC_KEY</code> in the Render environment to process live or test Paystack payments.
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={paymentProcessing || !serviceConfig?.isActive}
                  onClick={handleInitiatePayment}
                  className="w-full min-h-[46px] py-3 px-6 bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {paymentProcessing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  <span>Pay ₦{(serviceConfig?.feeNgn ?? 5000).toLocaleString()} & Unlock Form</span>
                </button>

                {/* Manual Re-verify Pending Reference if user returned from tab */}
                <div className="pt-4 border-t border-slate-200 space-y-2.5">
                  <span className="text-xs font-semibold text-slate-700 block">
                    Already completed payment? Verify Reference:
                  </span>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={verifyingRefInput}
                      onChange={e => setVerifyingRefInput(e.target.value)}
                      placeholder="PAY-ATT-2026-..."
                      className="flex-1 min-h-[42px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={paymentProcessing || !verifyingRefInput.trim()}
                      onClick={() => verifyPaymentReference(verifyingRefInput.trim())}
                      className="min-h-[42px] px-4 py-2 bg-[#0B1B3D] hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      Verify Payment
                    </button>
                  </div>
                </div>
              </div>
            ) : formStep === 'form' ? (
              /* STEP 2: UNLOCKED 3-SECTION APPLICATION FORM */
              <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-mono text-sky-700 font-semibold">
                      Application Reference: {activeApp.referenceNumber} · Payment Verified
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                      Parent/Guardian Attestation Application Form
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSaveOrSubmitApplication('save_draft')}
                    disabled={submittingApp}
                    className="min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg cursor-pointer self-start"
                  >
                    Save Draft
                  </button>
                </div>

                {activeApp.status === 'Correction Required' && activeApp.correctionNote && (
                  <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <strong>Requested Corrections:</strong> {activeApp.correctionNote}
                  </div>
                )}

                {validationResult && !validationResult.isValid && (
                  <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 space-y-2 text-xs text-rose-800">
                    <strong className="block">Automatic Validation Checks:</strong>
                    <ul className="space-y-1">
                      {validationResult.checks
                        .filter(c => !c.passed)
                        .map(c => (
                          <li key={c.field}>• {c.message}</li>
                        ))}
                    </ul>
                  </div>
                )}

                {/* SECTION A: INSTITUTION DETAILS */}
                <section className="space-y-4">
                  <div className="pb-2 border-b border-slate-100">
                    <h3 className="text-sm font-bold text-[#0B1B3D] uppercase tracking-wide">
                      Section A: Institution Details
                    </h3>
                    <p className="text-xs text-slate-500">
                      Enter the recipient university, polytechnic, college, or institution details.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Institution Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={institutionName}
                        onChange={e => setInstitutionName(e.target.value)}
                        placeholder="e.g. Federal University of Lokoja"
                        className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-sky-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Recipient Designation *
                      </label>
                      <input
                        type="text"
                        required
                        value={recipientDesignation}
                        onChange={e => setRecipientDesignation(e.target.value)}
                        placeholder="e.g. The Registrar"
                        className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-sky-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Institution Street Address / P.M.B *
                      </label>
                      <input
                        type="text"
                        required
                        value={institutionAddress}
                        onChange={e => setInstitutionAddress(e.target.value)}
                        placeholder="e.g. P.M.B. 1154, Adankolo Campus"
                        className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-sky-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        City *
                      </label>
                      <input
                        type="text"
                        required
                        value={institutionCity}
                        onChange={e => setInstitutionCity(e.target.value)}
                        placeholder="e.g. Lokoja"
                        className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-sky-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        State *
                      </label>
                      <input
                        type="text"
                        required
                        value={institutionState}
                        onChange={e => setInstitutionState(e.target.value)}
                        placeholder="e.g. Kogi State"
                        className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-sky-600 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </section>

                {/* SECTION B: STUDENT DETAILS */}
                <section className="space-y-4">
                  <div className="pb-2 border-b border-slate-100">
                    <h3 className="text-sm font-bold text-[#0B1B3D] uppercase tracking-wide">
                      Section B: Student Details
                    </h3>
                    <p className="text-xs text-slate-500">
                      Confirm your full name (pre-filled from your profile) and registration number.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Student&apos;s Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={studentFullName}
                        onChange={e => setStudentFullName(e.target.value)}
                        placeholder="e.g. Ezeh Blessing Chioma"
                        className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-sky-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Registration Number *
                      </label>
                      <input
                        type="text"
                        required
                        value={registrationNumber}
                        onChange={e => setRegistrationNumber(e.target.value.toUpperCase())}
                        placeholder="e.g. 202660791556EB"
                        className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono uppercase focus:bg-white focus:border-sky-600 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </section>

                {/* SECTION C: PARENT/GUARDIAN DETAILS */}
                <section className="space-y-4">
                  <div className="pb-2 border-b border-slate-100">
                    <h3 className="text-sm font-bold text-[#0B1B3D] uppercase tracking-wide">
                      Section C: Parent/Guardian Details
                    </h3>
                    <p className="text-xs text-slate-500">
                      Details of the parent or legal guardian making the attestation.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Parent/Guardian Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={parentFullName}
                        onChange={e => setParentFullName(e.target.value)}
                        placeholder="e.g. Ezeh Chukwuebuka Daniel"
                        className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-sky-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Relationship to Student *
                      </label>
                      <select
                        value={relationshipType}
                        onChange={e => setRelationshipType(e.target.value as RelationshipType)}
                        className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-sky-600 focus:outline-hidden"
                      >
                        <option value="Biological Father">Biological Father</option>
                        <option value="Biological Mother">Biological Mother</option>
                        <option value="Guardian">Guardian</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Parent/Guardian Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={parentPhone}
                        onChange={e => setParentPhone(e.target.value)}
                        placeholder="e.g. 07012345678"
                        className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono focus:bg-white focus:border-sky-600 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Parent/Guardian Residential Address *
                      </label>
                      <input
                        type="text"
                        required
                        value={parentAddress}
                        onChange={e => setParentAddress(e.target.value)}
                        placeholder="e.g. 12 Unity Street, Lokoja, Kogi State."
                        className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-sky-600 focus:outline-hidden"
                      />
                    </div>
                  </div>
                </section>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => handleSaveOrSubmitApplication('save_draft')}
                    disabled={submittingApp}
                    className="min-h-[44px] px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg cursor-pointer"
                  >
                    Save Progress
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFormStep('review');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="min-h-[44px] px-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold rounded-lg cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    <span>Review Before Submission</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              /* STEP 3: COMPLETE REVIEW & DECLARATION */
              <div className="space-y-6">
                <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-6">
                  <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900">
                        Review Your Application Details
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Verify all names, registration number, institution address, and parent wording carefully before submitting.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFormStep('form')}
                      className="min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Edit Form</span>
                    </button>
                  </div>

                  {/* Summary Table */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                      <span className="font-bold text-slate-900 block uppercase">Institution</span>
                      <div><span className="text-slate-500">Name:</span> {institutionName || '—'}</div>
                      <div><span className="text-slate-500">Recipient:</span> {recipientDesignation || '—'}</div>
                      <div><span className="text-slate-500">Address:</span> {institutionAddress || '—'}</div>
                      <div><span className="text-slate-500">City / State:</span> {institutionCity}, {institutionState}</div>
                    </div>

                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                      <span className="font-bold text-slate-900 block uppercase">Student</span>
                      <div><span className="text-slate-500">Full Name:</span> {studentFullName || '—'}</div>
                      <div><span className="text-slate-500">Reg. Number:</span> <span className="font-mono font-bold">{registrationNumber || '—'}</span></div>
                    </div>

                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                      <span className="font-bold text-slate-900 block uppercase">Parent / Guardian</span>
                      <div><span className="text-slate-500">Full Name:</span> {parentFullName || '—'}</div>
                      <div><span className="text-slate-500">Relationship:</span> {relationshipType}</div>
                      <div><span className="text-slate-500">Phone:</span> <span className="font-mono">{parentPhone || '—'}</span></div>
                      <div><span className="text-slate-500">Address:</span> {parentAddress || '—'}</div>
                    </div>
                  </div>

                  {/* Document Layout Preview */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-700 block">
                      Official A4 Attestation Letter Preview:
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
                      referenceNumber={activeApp.referenceNumber}
                    />
                  </div>

                  {/* Mandatory Confirmation Declaration */}
                  <label className="flex items-start gap-3 p-4 rounded-xl bg-sky-50 border border-sky-200 cursor-pointer text-xs sm:text-sm text-slate-800">
                    <input
                      type="checkbox"
                      checked={declarationConfirmed}
                      onChange={e => setDeclarationConfirmed(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-sky-600 shrink-0"
                    />
                    <span>
                      I hereby confirm that all information supplied in this application is true, accurate, and complete, and that my parent/guardian named above will personally attest to and physically sign the generated letter.
                    </span>
                  </label>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setFormStep('form')}
                      className="min-h-[44px] px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg cursor-pointer"
                    >
                      Back to Edit
                    </button>
                    <button
                      type="button"
                      disabled={submittingApp || !declarationConfirmed}
                      onClick={() => handleSaveOrSubmitApplication('submit')}
                      className="min-h-[46px] px-7 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-lg cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {submittingApp ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                      <span>Submit Attestation Application</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 3: PAYMENT HISTORY ================= */}
        {portalTab === 'payments' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Payment History</h2>
              <p className="text-xs text-slate-500">
                All server-verified Paystack transactions linked to your student account.
              </p>
            </div>

            {payments.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500">
                No payment records found on your account yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 bg-slate-50 font-semibold">
                      <th className="py-3 px-3">Payment Reference</th>
                      <th className="py-3 px-3">Gateway</th>
                      <th className="py-3 px-3 text-right">Amount</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {payments.map(p => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-mono font-bold text-slate-900">{p.reference}</td>
                        <td className="py-3 px-3 capitalize">{p.gateway}</td>
                        <td className="py-3 px-3 text-right font-bold">
                          ₦{p.amountNgn.toLocaleString()}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                              p.status === 'verified'
                                ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                                : p.status === 'failed'
                                ? 'text-rose-700 bg-rose-50 border-rose-200'
                                : 'text-amber-800 bg-amber-50 border-amber-200'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-500">
                          {new Date(p.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {p.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => verifyPaymentReference(p.reference)}
                              className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold cursor-pointer"
                            >
                              Verify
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
        )}

        {/* ================= TAB 4: PERSONAL PROFILE ================= */}
        {portalTab === 'profile' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 max-w-2xl space-y-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Personal Profile</h2>
              <p className="text-xs text-slate-500">
                Your profile details are reusable across all Menmex Digital Solution team network services.
              </p>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-5 text-sm">
              {/* Profile Photo Upload */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                {profilePhoto ? (
                  <img
                    src={profilePhoto}
                    alt="Profile Avatar"
                    referrerPolicy="no-referrer"
                    className="w-18 h-18 rounded-full object-cover border-2 border-sky-500 shrink-0"
                  />
                ) : (
                  <div className="w-18 h-18 rounded-full bg-slate-200 flex items-center justify-center text-slate-500 font-bold text-xl shrink-0">
                    {profileName.charAt(0).toUpperCase() || 'S'}
                  </div>
                )}

                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-800 block">
                    Profile Photograph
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
                      className="min-h-[38px] px-3.5 py-1.5 bg-[#0B1B3D] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Upload / Change Photo</span>
                    </button>
                    {profilePhoto && (
                      <button
                        type="button"
                        onClick={() => setProfilePhoto('')}
                        className="min-h-[38px] px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={e => setProfileName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-sky-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address (Account Identifier)
                </label>
                <input
                  type="email"
                  disabled
                  value={studentUser.email}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-500 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={profilePhone}
                  onChange={e => setProfilePhone(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono focus:bg-white focus:border-sky-600 focus:outline-hidden"
                />
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[44px] px-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold rounded-lg cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
              >
                {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Profile Changes</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
