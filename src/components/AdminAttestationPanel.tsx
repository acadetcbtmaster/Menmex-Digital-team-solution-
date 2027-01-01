import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  ApplicationAuditLogRecord,
  ApplicationReviewRecord,
  AttestationApplicationRecord,
  AttestationServiceConfig,
  GeneratedDocumentRecord,
  UserProfileRecord
} from '../types/attestation.ts';
import { AttestationDocumentPreview } from './AttestationDocumentPreview.tsx';
import { PdfCanvasViewer } from './DocumentPreviewModal.tsx';
import { downloadFromObjectUrl, triggerBlobDownload } from '../utils/fileActions.ts';
import {
  buildApplicationReceivedWhatsAppMessage,
  buildWhatsAppChatUrl,
  formatWhatsAppForStorage,
  isValidWhatsAppNumber
} from '../utils/whatsapp.ts';
import {
  getAttributionSummary,
  getRequestStatusBadgeClasses,
  getRequestStatusStyle
} from '../utils/statusStyles.ts';
import { StatusMessageQuickSend } from './StatusMessageQuickSend.tsx';
import {
  Search,
  FileText,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Download,
  RefreshCw,
  CreditCard,
  Users,
  Settings,
  Eye,
  Clock,
  Loader2,
  ArrowLeft,
  ShieldCheck,
  Edit3,
  FileCheck2,
  Trash2,
  CheckCheck,
  Info,
  X,
  MessageCircle,
  Mail,
  Key,
  Copy,
  Check,
  Save
} from 'lucide-react';

export type AdminAttestationSubView = 'applications' | 'payments' | 'users' | 'service' | 'documents';

interface UnifiedAdminPayment {
  id: string;
  kind: 'attestation' | 'affidavit';
  reference: string;
  serviceId: string;
  serviceTitle: string;
  userId: string;
  userFullName: string;
  userEmail: string;
  amountKobo: number;
  amountNgn: number;
  currency: string;
  gateway: string;
  status: 'pending' | 'verified' | 'failed';
  gatewayResponse: Record<string, unknown> | null;
  verifiedAt: string | null;
  createdAt: string;
  applicationId: string | null;
  applicationRef: string | null;
  applicationStatus: string | null;
}

interface AdminPaymentSummary {
  totalCount: number;
  verifiedCount: number;
  pendingCount: number;
  failedCount: number;
  totalVerifiedNgn: number;
}

interface AdminAttestationPanelProps {
  controlledSubView?: AdminAttestationSubView;
  hideInternalNav?: boolean;
  onUsersCountChange?: (count: number) => void;
}

const STATUS_FILTERS = [
  'All',
  'Under Review',
  'Payment Confirmed',
  'Form Incomplete',
  'Correction Required',
  'Document Ready',
  'Approved',
  'Rejected'
];

function getStatusBadgeClasses(status: string): string {
  return getRequestStatusBadgeClasses(status);
}

export const AdminAttestationPanel: React.FC<AdminAttestationPanelProps> = ({
  controlledSubView,
  hideInternalNav = false,
  onUsersCountChange
}) => {
  const { authFetch, adminUser, applyStudentSession, setActiveTab } = useApp();

  const [internalSubView, setInternalSubView] = useState<AdminAttestationSubView>('applications');
  const subView = controlledSubView ?? internalSubView;

  const [applications, setApplications] = useState<AttestationApplicationRecord[]>([]);
  const [payments, setPayments] = useState<UnifiedAdminPayment[]>([]);
  const [paymentSummary, setPaymentSummary] = useState<AdminPaymentSummary>({
    totalCount: 0,
    verifiedCount: 0,
    pendingCount: 0,
    failedCount: 0,
    totalVerifiedNgn: 0
  });
  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [serviceConfig, setServiceConfig] = useState<AttestationServiceConfig | null>(null);

  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Payment Console filter & action state
  const [payKindFilter, setPayKindFilter] = useState<'all' | 'attestation' | 'affidavit'>('all');
  const [payStatusFilter, setPayStatusFilter] = useState<'all' | 'pending' | 'verified' | 'failed'>('all');
  const [paySearch, setPaySearch] = useState('');
  const [verifyingPaymentId, setVerifyingPaymentId] = useState<string | null>(null);
  const [manualVerifyTarget, setManualVerifyTarget] = useState<UnifiedAdminPayment | null>(null);
  const [manualVerifyNote, setManualVerifyNote] = useState('');
  const [submittingPaymentAction, setSubmittingPaymentAction] = useState(false);
  const [deletePaymentTarget, setDeletePaymentTarget] = useState<UnifiedAdminPayment | null>(null);
  const [deleteCascadeApp, setDeleteCascadeApp] = useState(false);
  const [deleteUserTarget, setDeleteUserTarget] = useState<UserProfileRecord | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  // Edit / inspect user registration details & Super Admin password reset
  const isSuperAdmin = Boolean(
    adminUser &&
      (adminUser.id === 'admin' ||
        (!adminUser.id && adminUser.isSuperAdmin === true && adminUser.adminRole === 'super_admin'))
  );
  const [editUserTarget, setEditUserTarget] = useState<UserProfileRecord | null>(null);
  const [editUserForm, setEditUserForm] = useState({
    fullName: '',
    email: '',
    phoneNumber: '',
    emailVerified: false
  });
  const [savingUserEdit, setSavingUserEdit] = useState(false);
  const [editUserError, setEditUserError] = useState('');

  const [resetUserTarget, setResetUserTarget] = useState<UserProfileRecord | null>(null);
  const [generatingUserCode, setGeneratingUserCode] = useState(false);
  const [issuedUserCode, setIssuedUserCode] = useState<string | null>(null);
  const [issuedUserExpiresAt, setIssuedUserExpiresAt] = useState<string | null>(null);
  const [redeemUserCodeInput, setRedeemUserCodeInput] = useState('');
  const [redeemingUserCode, setRedeemingUserCode] = useState(false);
  const [resetUserError, setResetUserError] = useState('');
  const [copiedUserPassword, setCopiedUserPassword] = useState(false);

  // Application filtering, deletion & detail inspection
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedApp, setSelectedApp] = useState<AttestationApplicationRecord | null>(null);
  const [deleteAppTarget, setDeleteAppTarget] = useState<AttestationApplicationRecord | null>(null);
  const [deletingApp, setDeletingApp] = useState(false);
  const [appReviews, setAppReviews] = useState<ApplicationReviewRecord[]>([]);
  const [appDocuments, setAppDocuments] = useState<GeneratedDocumentRecord[]>([]);
  const [appLogs, setAppLogs] = useState<ApplicationAuditLogRecord[]>([]);
  const [inspectMode, setInspectMode] = useState<'details' | 'letter' | 'pdf'>('details');
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Admin decision state
  const [decisionNotes, setDecisionNotes] = useState('');
  const [sendEmailOnApprove, setSendEmailOnApprove] = useState(true);
  const [correctionReason, setCorrectionReason] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);

  // Service settings form
  const [feeInput, setFeeInput] = useState('5000');
  const [estMinutesInput, setEstMinutesInput] = useState('5');
  const [serviceActiveInput, setServiceActiveInput] = useState(true);
  const [serviceDescInput, setServiceDescInput] = useState('');
  const [serviceProcInput, setServiceProcInput] = useState('');
  const [waEnabledInput, setWaEnabledInput] = useState(true);
  const [waRequiredInput, setWaRequiredInput] = useState(false);
  const [autoApproveEnabledInput, setAutoApproveEnabledInput] = useState(false);
  const [autoApproveDelayInput, setAutoApproveDelayInput] = useState('2');
  const [savingService, setSavingService] = useState(false);

  const showToast = (type: 'success' | 'error' | 'info', text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 6500);
  };

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim() && subView === 'applications') params.set('search', searchQuery.trim());
      if (statusFilter !== 'All' && subView === 'applications') params.set('status', statusFilter);
      const res = await authFetch(`/api/admin/attestation/applications?${params.toString()}`, {}, 'admin');
      const json = await res.json();
      if (json.success && Array.isArray(json.applications)) {
        setApplications(json.applications);
      } else if (!res.ok) {
        showToast('error', json.message || 'Unable to load applications.');
      }
    } catch {
      showToast('error', 'Failed to fetch attestation applications.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, searchQuery, statusFilter, subView]);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/payments', {}, 'admin');
      const json = await res.json();
      if (json.success && Array.isArray(json.payments)) {
        setPayments(json.payments);
        if (json.summary) {
          setPaymentSummary(json.summary);
        }
      } else if (!res.ok) {
        showToast('error', json.message || 'Failed to load payment records.');
      }
    } catch {
      showToast('error', 'Failed to load payment records.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/attestation/users', {}, 'admin');
      const json = await res.json();
      if (json.success && Array.isArray(json.users)) {
        setUsers(json.users);
        onUsersCountChange?.(json.users.length);
      }
    } catch {
      showToast('error', 'Failed to load registered student accounts.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, onUsersCountChange]);

  const loadServiceConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/attestation/service');
      const json = await res.json();
      if (json.success && json.service) {
        const svc: AttestationServiceConfig = json.service;
        setServiceConfig(svc);
        setFeeInput(String(svc.feeNgn));
        setEstMinutesInput(String(svc.estimatedMinutes));
        setServiceActiveInput(Boolean(svc.isActive));
        setServiceDescInput(svc.description || '');
        setServiceProcInput(svc.processingInfo || '');
        setWaEnabledInput(svc.whatsappContactEnabled ?? true);
        setWaRequiredInput(Boolean(svc.whatsappContactRequired));
        setAutoApproveEnabledInput(Boolean(svc.autoApproveEnabled));
        setAutoApproveDelayInput(String(svc.autoApproveDelayMinutes ?? 2));
      }
    } catch {
      // Ignore silent load error
    }
  }, []);

  useEffect(() => {
    loadServiceConfig();
  }, [loadServiceConfig]);

  useEffect(() => {
    setSelectedApp(null);
    if (subView === 'applications' || subView === 'documents') loadApplications();
    else if (subView === 'payments') loadPayments();
    else if (subView === 'users') loadUsers();
    else if (subView === 'service') loadServiceConfig();
  }, [subView, loadApplications, loadPayments, loadUsers, loadServiceConfig]);

  useEffect(() => {
    return () => {
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
    };
  }, [previewPdfUrl]);

  const openApplicationDetail = async (app: AttestationApplicationRecord) => {
    setSelectedApp(app);
    setInspectMode('details');
    setDecisionNotes('');
    setCorrectionReason('');
    setRejectionReason('');
    if (previewPdfUrl) {
      URL.revokeObjectURL(previewPdfUrl);
      setPreviewPdfUrl(null);
    }
    setLoadingDetail(true);
    try {
      const res = await authFetch(`/api/admin/attestation/applications/${app.id}`, {}, 'admin');
      const json = await res.json();
      if (json.success) {
        setSelectedApp(json.application);
        setAppReviews(json.reviews || []);
        setAppDocuments(json.documents || []);
        setAppLogs(json.auditLogs || []);
      }
    } catch {
      showToast('error', 'Unable to load full application details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const loadServerPdfPreview = async (appId: string) => {
    setInspectMode('pdf');
    try {
      const res = await authFetch(`/api/admin/attestation/applications/${appId}/preview-pdf`, {}, 'admin');
      if (!res.ok) {
        showToast('error', 'Failed to generate server PDF preview.');
        return;
      }
      const blob = await res.blob();
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
      setPreviewPdfUrl(URL.createObjectURL(blob));
    } catch {
      showToast('error', 'Network error rendering PDF preview.');
    }
  };

  const handleDownloadOfficialPdf = async (app: AttestationApplicationRecord) => {
    try {
      const res = await authFetch(`/api/attestation/applications/${app.id}/document`, {}, 'admin');
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        showToast('error', json.message || 'Official PDF is not available yet.');
        return;
      }
      const blob = await res.blob();
      triggerBlobDownload(blob, `${app.referenceNumber}-Parent-Guardian-Attestation.pdf`, 'application/pdf');
    } catch {
      showToast('error', 'Unable to download official PDF.');
    }
  };

  const handleApproveApplication = async () => {
    if (!selectedApp) return;
    setSubmittingDecision(true);
    try {
      const res = await authFetch(
        `/api/admin/attestation/applications/${selectedApp.id}/approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes: decisionNotes.trim(), sendEmail: sendEmailOnApprove })
        },
        'admin'
      );
      const json = await res.json();
      if (json.success && json.application) {
        showToast('success', json.message || 'Application approved and official PDF generated.');
        await openApplicationDetail(json.application);
        await loadApplications();
      } else {
        showToast('error', json.message || 'Approval failed.');
      }
    } catch {
      showToast('error', 'Failed to approve application.');
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handleRequestCorrection = async () => {
    if (!selectedApp) return;
    if (!correctionReason.trim()) {
      showToast('error', 'Please enter correction instructions for the student.');
      return;
    }
    setSubmittingDecision(true);
    try {
      const res = await authFetch(
        `/api/admin/attestation/applications/${selectedApp.id}/request-correction`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: correctionReason.trim() })
        },
        'admin'
      );
      const json = await res.json();
      if (json.success && json.application) {
        showToast('success', json.message || 'Correction request sent.');
        await openApplicationDetail(json.application);
        await loadApplications();
      } else {
        showToast('error', json.message || 'Failed to request correction.');
      }
    } catch {
      showToast('error', 'Failed to request correction.');
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handleRejectApplication = async () => {
    if (!selectedApp) return;
    if (!rejectionReason.trim()) {
      showToast('error', 'Please enter a rejection reason.');
      return;
    }
    setSubmittingDecision(true);
    try {
      const res = await authFetch(
        `/api/admin/attestation/applications/${selectedApp.id}/reject`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: rejectionReason.trim() })
        },
        'admin'
      );
      const json = await res.json();
      if (json.success && json.application) {
        showToast('success', json.message || 'Application rejected.');
        await openApplicationDetail(json.application);
        await loadApplications();
      } else {
        showToast('error', json.message || 'Rejection failed.');
      }
    } catch {
      showToast('error', 'Failed to reject application.');
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handleSaveServiceConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const feeVal = Number(feeInput);
    const estVal = Number(estMinutesInput);
    const autoDelayVal = Number(autoApproveDelayInput);
    if (isNaN(feeVal) || feeVal < 0) {
      showToast('error', 'Enter a valid NGN fee amount.');
      return;
    }
    if (isNaN(autoDelayVal) || autoDelayVal < 0 || autoDelayVal > 1440) {
      showToast('error', 'Auto-delivery delay must be between 0 and 1440 minutes.');
      return;
    }
    setSavingService(true);
    try {
      const res = await authFetch(
        '/api/admin/attestation/service',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            feeNgn: feeVal,
            estimatedMinutes: !isNaN(estVal) && estVal >= 1 ? estVal : 5,
            isActive: serviceActiveInput,
            description: serviceDescInput,
            processingInfo: serviceProcInput,
            whatsappContactEnabled: waEnabledInput,
            whatsappContactRequired: waEnabledInput ? waRequiredInput : false,
            autoApproveEnabled: autoApproveEnabledInput,
            autoApproveDelayMinutes: Math.round(autoDelayVal)
          })
        },
        'admin'
      );
      const json = await res.json();
      if (json.success && json.service) {
        setServiceConfig(json.service);
        showToast('success', 'Attestation service fee and settings updated immediately.');
      } else {
        showToast('error', json.message || 'Failed to update service configuration.');
      }
    } catch {
      showToast('error', 'Network error saving service configuration.');
    } finally {
      setSavingService(false);
    }
  };

  const handleVerifyPaymentWithPaystack = async (payment: UnifiedAdminPayment) => {
    setVerifyingPaymentId(payment.id);
    try {
      const res = await authFetch(
        `/api/admin/payments/${payment.kind}/${payment.id}/verify-gateway`,
        { method: 'POST' },
        'admin'
      );
      const json = await res.json();
      if (res.ok && json.success) {
        showToast('success', json.message || `Payment ${payment.reference} verified cleanly.`);
        await Promise.all([loadPayments(), loadApplications()]);
      } else if (res.status === 202 || json.pending) {
        showToast('info', json.message || `Transaction ${payment.reference} is still pending confirmation on Paystack.`);
        await loadPayments();
      } else {
        showToast('error', json.message || 'Paystack could not confirm this payment.');
        await loadPayments();
      }
    } catch {
      showToast('error', 'Network error contacting Paystack verification endpoint.');
    } finally {
      setVerifyingPaymentId(null);
    }
  };

  const handleConfirmManualPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualVerifyTarget) return;
    setSubmittingPaymentAction(true);
    try {
      const res = await authFetch(
        `/api/admin/payments/${manualVerifyTarget.kind}/${manualVerifyTarget.id}/manual-verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ note: manualVerifyNote.trim() })
        },
        'admin'
      );
      const json = await res.json();
      if (res.ok && json.success) {
        showToast('success', json.message || `Payment ${manualVerifyTarget.reference} manually verified.`);
        setManualVerifyTarget(null);
        setManualVerifyNote('');
        await Promise.all([loadPayments(), loadApplications()]);
      } else {
        showToast('error', json.message || 'Failed to manually verify payment.');
      }
    } catch {
      showToast('error', 'Network error verifying payment manually.');
    } finally {
      setSubmittingPaymentAction(false);
    }
  };

  const handleDeleteUnverifiedPayment = async () => {
    if (!deletePaymentTarget) return;
    setSubmittingPaymentAction(true);
    try {
      const qs = deleteCascadeApp ? '?cascade=true' : '';
      const res = await authFetch(
        `/api/admin/payments/${deletePaymentTarget.kind}/${deletePaymentTarget.id}${qs}`,
        { method: 'DELETE' },
        'admin'
      );
      const json = await res.json();
      if (res.ok && json.success) {
        showToast('success', json.message || 'Payment record deleted.');
        setDeletePaymentTarget(null);
        setDeleteCascadeApp(false);
        await loadPayments();
        await loadApplications();
      } else if (res.status === 409 && json.code === 'LINKED' && !deleteCascadeApp) {
        setDeleteCascadeApp(true);
        showToast('error', json.message || 'Linked to an application. Tick the option below to delete both.');
      } else {
        showToast('error', json.message || 'Unable to delete payment record.');
      }
    } catch {
      showToast('error', 'Network error deleting payment record.');
    } finally {
      setSubmittingPaymentAction(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteUserTarget) return;
    setDeletingUser(true);
    try {
      const res = await authFetch(
        `/api/admin/attestation/users/${deleteUserTarget.id}`,
        { method: 'DELETE' },
        'admin'
      );
      const json = await res.json();
      if (res.ok && json.success) {
        showToast('success', json.message || 'User account deleted.');
        setDeleteUserTarget(null);
        await loadUsers();
      } else {
        showToast('error', json.message || 'Unable to delete user account.');
      }
    } catch {
      showToast('error', 'Network error deleting user account.');
    } finally {
      setDeletingUser(false);
    }
  };

  const openEditUser = (u: UserProfileRecord) => {
    setEditUserTarget(u);
    setEditUserForm({
      fullName: u.fullName || '',
      email: u.email || '',
      phoneNumber: u.phoneNumber || '',
      emailVerified: Boolean(u.emailVerified)
    });
    setEditUserError('');
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUserTarget) return;
    setEditUserError('');
    setSavingUserEdit(true);
    try {
      const res = await authFetch(
        `/api/admin/attestation/users/${encodeURIComponent(editUserTarget.id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: editUserForm.fullName.trim(),
            email: editUserForm.email.trim(),
            phoneNumber: editUserForm.phoneNumber.trim(),
            emailVerified: editUserForm.emailVerified
          })
        },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.user) {
        showToast('success', json.message || 'User account updated.');
        setEditUserTarget(null);
        await loadUsers();
      } else {
        setEditUserError(json?.message || 'Unable to update user account.');
      }
    } catch {
      setEditUserError('Network error updating user account.');
    } finally {
      setSavingUserEdit(false);
    }
  };

  const openResetUserPassword = (u: UserProfileRecord) => {
    setResetUserTarget(u);
    setIssuedUserCode(null);
    setIssuedUserExpiresAt(null);
    setRedeemUserCodeInput('');
    setResetUserError('');
    setCopiedUserPassword(false);
  };

  const handleGenerateUserAccessCode = async () => {
    if (!resetUserTarget) return;
    setResetUserError('');
    setGeneratingUserCode(true);
    try {
      const res = await authFetch(
        `/api/admin/attestation/users/${encodeURIComponent(resetUserTarget.id)}/access-code`,
        { method: 'POST' },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.accessCode) {
        setIssuedUserCode(json.accessCode);
        setIssuedUserExpiresAt(json.expiresAt || null);
        setRedeemUserCodeInput(json.accessCode);
        showToast('success', `One-time access code generated for ${resetUserTarget.fullName}. Their password was NOT changed.`);
      } else {
        setResetUserError(json?.message || 'Unable to generate access code.');
      }
    } catch {
      setResetUserError('Network error generating access code.');
    } finally {
      setGeneratingUserCode(false);
    }
  };

  const handleRedeemUserAccessCode = async () => {
    const clean = redeemUserCodeInput.trim();
    if (!clean) {
      setResetUserError('Enter the access code first.');
      return;
    }
    setResetUserError('');
    setRedeemingUserCode(true);
    try {
      const res = await authFetch(
        '/api/admin/access-code/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: clean })
        },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.user && json.targetType === 'user') {
        setResetUserTarget(null);
        applyStudentSession(json.user, json.token || null);
        setActiveTab('student-portal');
      } else {
        setResetUserError(json?.message || 'Could not sign in with that access code.');
      }
    } catch {
      setResetUserError('Network error redeeming access code.');
    } finally {
      setRedeemingUserCode(false);
    }
  };

  const handleCopyUserPassword = async () => {
    if (!issuedUserCode) return;
    try {
      await navigator.clipboard.writeText(issuedUserCode);
      setCopiedUserPassword(true);
      setTimeout(() => setCopiedUserPassword(false), 2000);
    } catch {
      setCopiedUserPassword(false);
    }
  };

  const handleDeleteApplication = async () => {
    if (!deleteAppTarget) return;
    setDeletingApp(true);
    try {
      const res = await authFetch(
        `/api/admin/attestation/applications/${deleteAppTarget.id}`,
        { method: 'DELETE' },
        'admin'
      );
      const json = await res.json();
      if (res.ok && json.success) {
        showToast('success', json.message || 'Attestation application deleted.');
        if (selectedApp?.id === deleteAppTarget.id) {
          setSelectedApp(null);
        }
        setDeleteAppTarget(null);
        await loadApplications();
      } else {
        showToast('error', json.message || 'Failed to delete attestation application.');
      }
    } catch {
      showToast('error', 'Network error deleting attestation application.');
    } finally {
      setDeletingApp(false);
    }
  };

  const totalCount = applications.length;
  const awaitingCount = applications.filter((a) => a.status === 'Under Review' || a.status === 'Submitted').length;
  const approvedCount = applications.filter((a) => a.status === 'Document Ready' || a.status === 'Approved').length;
  const attentionCount = applications.filter((a) => a.status === 'Correction Required' || a.status === 'Rejected').length;
  const approvedApps = applications.filter((a) => a.status === 'Document Ready' || a.status === 'Approved');

  return (
    <div className="space-y-5">
      {!hideInternalNav && (
        <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] block">
              Parent/Guardian Attestation Module
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#111827] mt-0.5">
              Attestation Applications, Approvals & Fee Control
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'applications', label: 'Applications', icon: FileText },
                { id: 'documents', label: 'Documents', icon: FileCheck2 },
                { id: 'payments', label: 'Payments', icon: CreditCard },
                { id: 'users', label: 'Registered Users', icon: Users },
                {
                  id: 'service',
                  label: `Fee & Settings (₦${(serviceConfig?.feeNgn ?? 5000).toLocaleString()})`,
                  icon: Settings
                }
              ] as const
            ).map((btn) => {
              const Icon = btn.icon;
              return (
                <button
                  type="button"
                  key={btn.id}
                  onClick={() => {
                    setSelectedApp(null);
                    setInternalSubView(btn.id);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    subView === btn.id
                      ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                      : 'bg-[#EFF6FF] text-[#111827] hover:bg-blue-100/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {banner && (
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3 text-xs sm:text-sm ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : banner.type === 'info'
                ? 'bg-[#EFF6FF] border-sky-200 text-[#1D4ED8]'
                : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : banner.type === 'info' ? (
            <Info className="w-5 h-5 text-[#2563EB] shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span className="font-medium">{banner.text}</span>
        </div>
      )}

      {/* ==================== SUBVIEW: APPLICATIONS ==================== */}
      {subView === 'applications' && !selectedApp && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Applications
              </div>
              <div className="text-2xl font-extrabold text-[#111827] mt-1 font-mono-nums">{totalCount}</div>
            </div>
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
                Awaiting Approval
              </div>
              <div className="text-2xl font-extrabold text-[#2563EB] mt-1 font-mono-nums">{awaitingCount}</div>
            </div>
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                Approved & PDF Ready
              </div>
              <div className="text-2xl font-extrabold text-emerald-700 mt-1 font-mono-nums">{approvedCount}</div>
            </div>
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                Correction / Rejected
              </div>
              <div className="text-2xl font-extrabold text-amber-700 mt-1 font-mono-nums">{attentionCount}</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by student name or ATT-2026-..."
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2563EB]"
                />
              </div>

              <button
                type="button"
                onClick={loadApplications}
                disabled={loading}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#111827] bg-[#EFF6FF] hover:bg-blue-100/70 rounded-xl flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#2563EB] ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh Queue</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {STATUS_FILTERS.map((status) => (
                <button
                  type="button"
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    statusFilter === status
                      ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-[#EFF6FF]'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden">
            {loading && applications.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                <span>Loading attestation applications...</span>
              </div>
            ) : applications.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-sm">
                No Parent/Guardian Attestation applications match the current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#EFF6FF]/60 border-b border-[#E5E7EB] text-slate-600 uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 font-bold">Reference</th>
                      <th className="py-3 px-4 font-bold">Student</th>
                      <th className="py-3 px-4 font-bold">Institution</th>
                      <th className="py-3 px-4 font-bold">Payment</th>
                      <th className="py-3 px-4 font-bold">Status</th>
                      <th className="py-3 px-4 font-bold">Submitted</th>
                      <th className="py-3 px-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {applications.map((app) => (
                      <tr key={app.id} className="hover:bg-[#EFF6FF]/30 transition-colors">
                        <td className="py-3 px-4 font-mono-nums font-bold text-[#2563EB] whitespace-nowrap">
                          {app.referenceNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#111827]">
                            {app.studentFullName || 'Pending Entry'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-nums">
                            {app.registrationNumber || app.studentEmail || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700 max-w-[220px] truncate">
                          {app.institutionName || 'Not entered yet'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-semibold text-emerald-700">
                            {app.paymentStatus === 'verified' ? 'Verified' : app.paymentStatus || 'Verified'}
                          </span>
                          {app.paymentAmountNgn ? (
                            <span className="text-slate-500 ml-1 font-mono-nums">
                              (₦{app.paymentAmountNgn.toLocaleString()})
                            </span>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${getStatusBadgeClasses(
                              app.status
                            )}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${getRequestStatusStyle(app.status).dotClass}`} />
                            {app.status}
                          </span>
                          {(() => {
                            const attr = getAttributionSummary(app);
                            return attr.hasAny ? (
                              <div className="text-[10px] font-medium text-slate-600 mt-1 max-w-[220px] truncate" title={attr.compactText}>
                                {attr.compactText}
                              </div>
                            ) : null;
                          })()}
                        </td>
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap font-mono-nums">
                          {app.submittedAt ? new Date(app.submittedAt).toLocaleString() : 'Draft'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => openApplicationDetail(app)}
                            className="px-3 py-1.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                          {(app.status === 'Approved' || app.status === 'Document Ready') && (
                            <button
                              type="button"
                              onClick={() => handleDownloadOfficialPdf(app)}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="Download Official PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteAppTarget(app)}
                            className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Delete Attestation Application"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== APPLICATION DETAIL INSPECTION ==================== */}
      {(subView === 'applications' || subView === 'documents') && selectedApp && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="p-2 rounded-xl border border-[#E5E7EB] hover:bg-[#EFF6FF] text-[#111827] cursor-pointer"
                aria-label="Back to applications list"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono-nums font-bold text-base text-[#111827]">
                    {selectedApp.referenceNumber}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${getStatusBadgeClasses(
                      selectedApp.status
                    )}`}
                  >
                    {selectedApp.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Account: {selectedApp.studentFullName} ({selectedApp.studentEmail || '—'}) · Payment Ref: {selectedApp.paymentReference || 'Verified'}
                </p>
                {(() => {
                  const attr = getAttributionSummary(selectedApp);
                  if (!attr.hasAny) return null;
                  return (
                    <div className="mt-2 inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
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
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setInspectMode('details')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  inspectMode === 'details'
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                    : 'bg-[#EFF6FF] text-[#111827]'
                }`}
              >
                Submitted Data
              </button>
              <button
                type="button"
                onClick={() => setInspectMode('letter')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  inspectMode === 'letter'
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                    : 'bg-[#EFF6FF] text-[#111827]'
                }`}
              >
                Letter Preview
              </button>
              <button
                type="button"
                onClick={() => loadServerPdfPreview(selectedApp.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  inspectMode === 'pdf'
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                    : 'bg-[#EFF6FF] text-[#111827]'
                }`}
              >
                Exact Server A4 PDF
              </button>
              {(selectedApp.status === 'Approved' || selectedApp.status === 'Document Ready') && (
                <button
                  type="button"
                  onClick={() => handleDownloadOfficialPdf(selectedApp)}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setDeleteAppTarget(selectedApp)}
                className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>

          {loadingDetail && (
            <div className="p-4 bg-white rounded-2xl border border-[#E5E7EB] text-xs text-slate-500 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
              <span>Synchronizing review logs and document versions...</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-5">
              {inspectMode === 'details' && (
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-6 text-xs sm:text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                      <div className="text-[11px] font-bold uppercase text-emerald-800">
                        Payment Verification
                      </div>
                      <div className="font-bold text-[#111827] mt-1">
                        {selectedApp.paymentStatus === 'verified' ? 'Confirmed via Paystack' : selectedApp.paymentStatus}
                      </div>
                      <div className="text-xs text-slate-600 font-mono-nums mt-0.5">
                        Ref: {selectedApp.paymentReference || '—'} · ₦{(selectedApp.paymentAmountNgn || 0).toLocaleString()}
                      </div>
                    </div>

                    <div
                      className={`p-4 rounded-xl border ${
                        selectedApp.validationReport?.isValid
                          ? 'bg-[#EFF6FF] border-[#38BDF8]/40'
                          : 'bg-amber-50 border-amber-200'
                      }`}
                    >
                      <div className="text-[11px] font-bold uppercase text-slate-700">
                        Automatic Validation Check
                      </div>
                      <div className="font-bold text-[#111827] mt-1">
                        {selectedApp.validationReport
                          ? selectedApp.validationReport.isValid
                            ? 'All Validation Checks Passed'
                            : 'Validation Attention Required'
                          : 'Not Submitted Yet'}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {selectedApp.validationReport?.summary || 'Waiting for student submission.'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-[#E5E7EB]">
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                        Section A: Institution Details
                      </h3>
                      <div>
                        <span className="text-slate-500 block text-xs">Institution Name</span>
                        <span className="font-semibold text-[#111827]">{selectedApp.institutionName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Recipient Designation</span>
                        <span className="font-semibold text-[#111827]">{selectedApp.recipientDesignation || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Address, City & State</span>
                        <span className="text-slate-800">
                          {[selectedApp.institutionAddress, selectedApp.institutionCity, selectedApp.institutionState]
                            .filter(Boolean)
                            .join(', ') || '—'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                        Section B: Student Details
                      </h3>
                      <div>
                        <span className="text-slate-500 block text-xs">Student Full Name</span>
                        <span className="font-semibold text-[#111827]">{selectedApp.studentFullName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Registration Number</span>
                        <span className="font-mono-nums font-bold text-[#111827]">{selectedApp.registrationNumber || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Account Phone / Email</span>
                        <span className="text-slate-800">
                          {selectedApp.studentPhone || '—'} · {selectedApp.studentEmail || '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#E5E7EB] space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                      Section C: Parent / Guardian Details
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="text-slate-500 block text-xs">Parent/Guardian Full Name</span>
                        <span className="font-semibold text-[#111827]">{selectedApp.parentFullName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Relationship to Student</span>
                        <span className="font-semibold text-[#111827]">{selectedApp.relationshipType}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Parent Phone Number</span>
                        <span className="font-mono-nums font-semibold text-[#111827]">{selectedApp.parentPhone || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Residential Address</span>
                        <span className="text-slate-800">{selectedApp.parentAddress || '—'}</span>
                      </div>
                    </div>

                    {/* Categorized Status Message & Direct WhatsApp / Email Sender */}
                    <div className="mt-3">
                      <StatusMessageQuickSend
                        customerName={selectedApp.studentFullName || selectedApp.parentFullName}
                        serviceTitle="Parent/Guardian Attestation Letter"
                        referenceNumber={selectedApp.referenceNumber}
                        currentStatus={selectedApp.status}
                        whatsappNumber={selectedApp.whatsappNumber}
                        customerEmail={selectedApp.studentEmail}
                        defaultNote={selectedApp.correctionNote || selectedApp.rejectionReason || ''}
                      />
                    </div>

                    {/* Auto-Approval & Email Delivery Status */}
                    {(selectedApp.autoApproveDueAt || selectedApp.autoApproved || selectedApp.autoEmailStatus) && (
                      <div className="mt-3 p-3.5 rounded-xl bg-[#EFF6FF] border border-sky-200 flex items-start gap-2.5 text-xs text-slate-700">
                        <Mail className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <div className="font-bold text-[#111827]">
                            {selectedApp.autoApproved
                              ? 'Automatically Approved & Delivered'
                              : selectedApp.autoApproveDueAt
                              ? 'Scheduled for Auto-Approval & Email Delivery'
                              : 'Email Delivery Status'}
                          </div>
                          {selectedApp.autoApproveDueAt && !selectedApp.autoApproved && (
                            <p>
                              Scheduled time:{' '}
                              <span className="font-mono-nums font-semibold">
                                {new Date(selectedApp.autoApproveDueAt).toLocaleString()}
                              </span>{' '}
                              (runs automatically even if you are offline).
                            </p>
                          )}
                          {selectedApp.autoEmailStatus && (
                            <p>
                              Email status:{' '}
                              <span className="font-semibold capitalize">{selectedApp.autoEmailStatus}</span>
                              {selectedApp.autoEmailRecipient ? ` · ${selectedApp.autoEmailRecipient}` : ''}
                              {selectedApp.autoEmailSentAt
                                ? ` · ${new Date(selectedApp.autoEmailSentAt).toLocaleString()}`
                                : ''}
                              {selectedApp.autoEmailError ? ` (${selectedApp.autoEmailError})` : ''}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {selectedApp.validationReport?.checks && (
                    <div className="pt-4 border-t border-[#E5E7EB] space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Detailed Validation Checks
                      </h3>
                      <div className="space-y-1.5">
                        {selectedApp.validationReport.checks.map((chk, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2 text-xs p-2.5 rounded-xl bg-[#EFF6FF]/40 border border-[#E5E7EB]"
                          >
                            {chk.passed ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <span className="font-semibold text-[#111827]">{chk.label}: </span>
                              <span className="text-slate-600">{chk.message}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {inspectMode === 'letter' && (
                <AttestationDocumentPreview
                  institutionName={selectedApp.institutionName}
                  recipientDesignation={selectedApp.recipientDesignation}
                  institutionAddress={selectedApp.institutionAddress}
                  institutionCity={selectedApp.institutionCity}
                  institutionState={selectedApp.institutionState}
                  studentFullName={selectedApp.studentFullName}
                  registrationNumber={selectedApp.registrationNumber}
                  parentFullName={selectedApp.parentFullName}
                  relationshipType={selectedApp.relationshipType}
                  parentPhone={selectedApp.parentPhone}
                  parentAddress={selectedApp.parentAddress}
                  issueDate={selectedApp.submittedAt ? new Date(selectedApp.submittedAt) : new Date(selectedApp.createdAt || Date.now())}
                  referenceNumber={selectedApp.referenceNumber}
                />
              )}

              {inspectMode === 'pdf' && (
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#111827]">
                      Live Server A4 PDF Output Preview
                    </span>
                    {previewPdfUrl && (
                      <button
                        type="button"
                        onClick={() => downloadFromObjectUrl(previewPdfUrl, `${selectedApp.referenceNumber}-PREVIEW.pdf`)}
                        className="text-xs font-semibold text-[#2563EB] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Preview Copy</span>
                      </button>
                    )}
                  </div>
                  {previewPdfUrl ? (
                    <PdfCanvasViewer
                      url={previewPdfUrl}
                      name={`${selectedApp.referenceNumber}-PREVIEW.pdf`}
                      maxHeightClass="max-h-[720px]"
                    />
                  ) : (
                    <div className="h-96 flex items-center justify-center text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#2563EB]" />
                      <span>Rendering A4 PDF preview...</span>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#111827]">
                  Administrator Decisions & Document Versions
                </h3>

                {appDocuments.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-slate-600 block">
                      Generated Official PDFs
                    </span>
                    {appDocuments.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-emerald-950 font-mono-nums">{doc.fileName}</div>
                          <div className="text-emerald-800 text-[11px]">
                            Version {doc.version} · Ref {doc.documentReference} · Issued by {doc.generatedBy} on{' '}
                            {new Date(doc.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadOfficialPdf(selectedApp)}
                          className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-semibold cursor-pointer"
                        >
                          Download
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {appReviews.length > 0 ? (
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-slate-600 block">Review Trail</span>
                    {appReviews.map((rev) => (
                      <div key={rev.id} className="p-3 rounded-xl bg-[#EFF6FF]/40 border border-[#E5E7EB] text-xs">
                        <div className="flex items-center justify-between font-semibold text-[#111827]">
                          <span className="uppercase">{rev.action.replace('_', ' ')}</span>
                          <span className="text-slate-500 font-normal font-mono-nums">
                            {new Date(rev.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-slate-700 mt-1">{rev.notes || rev.reason}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">Reviewer: {rev.reviewerName}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No administrator decisions recorded yet.</p>
                )}

                {appLogs.length > 0 && (
                  <details className="pt-2 border-t border-[#E5E7EB]">
                    <summary className="text-xs font-semibold text-slate-600 cursor-pointer">
                      System Audit Log ({appLogs.length} events)
                    </summary>
                    <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto text-[11px] text-slate-600">
                      {appLogs.map((log) => (
                        <div key={log.id} className="flex items-center justify-between py-1 border-b border-[#E5E7EB]">
                          <span className="font-mono-nums">{log.action}</span>
                          <span className="font-mono-nums">{new Date(log.createdAt).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Approve & Generate PDF</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Confirming approval generates the official A4 PDF and unlocks download in the student dashboard.
                </p>
                <textarea
                  rows={2}
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  placeholder="Optional approval note..."
                  className="w-full px-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-hidden focus:border-emerald-500"
                />
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendEmailOnApprove}
                    onChange={(e) => setSendEmailOnApprove(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>Also send approved PDF to applicant email</span>
                </label>
                <button
                  type="button"
                  onClick={handleApproveApplication}
                  disabled={submittingDecision}
                  className="w-full min-h-[42px] py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  {submittingDecision ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>
                    {selectedApp.status === 'Document Ready' ? 'Re-Approve & Regenerate PDF' : 'Approve & Generate Official PDF'}
                  </span>
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-amber-200 p-5 space-y-3">
                <div className="flex items-center gap-2 text-amber-800 font-bold text-sm">
                  <Edit3 className="w-4 h-4" />
                  <span>Request Corrections</span>
                </div>
                <textarea
                  rows={2}
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="Specify exact details the student needs to correct..."
                  className="w-full px-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-hidden focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={handleRequestCorrection}
                  disabled={submittingDecision}
                  className="w-full min-h-[40px] py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  Return to Student for Correction
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-rose-200 p-5 space-y-3">
                <div className="flex items-center gap-2 text-rose-800 font-bold text-sm">
                  <XCircle className="w-4 h-4" />
                  <span>Reject Application</span>
                </div>
                <textarea
                  rows={2}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="State clear reason for rejection..."
                  className="w-full px-3 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-hidden focus:border-rose-500"
                />
                <button
                  type="button"
                  onClick={handleRejectApplication}
                  disabled={submittingDecision}
                  className="w-full min-h-[40px] py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  Reject Application
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUBVIEW: DOCUMENTS ==================== */}
      {subView === 'documents' && !selectedApp && (
        <div className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden">
          <div className="p-5 border-b border-[#E5E7EB] flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#111827]">Approved & Generated Documents</h3>
              <p className="text-xs text-slate-500">All approved Parent/Guardian Attestation A4 PDF files.</p>
            </div>
            <button
              type="button"
              onClick={loadApplications}
              className="px-3.5 py-2 bg-[#EFF6FF] hover:bg-blue-100/70 text-[#2563EB] rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
          {approvedApps.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">No approved PDF documents generated yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#EFF6FF]/60 border-b border-[#E5E7EB] text-slate-600 uppercase text-[11px]">
                    <th className="py-3 px-4 font-bold">Application Ref</th>
                    <th className="py-3 px-4 font-bold">Student</th>
                    <th className="py-3 px-4 font-bold">Institution</th>
                    <th className="py-3 px-4 font-bold">Version</th>
                    <th className="py-3 px-4 font-bold">Issued</th>
                    <th className="py-3 px-4 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {approvedApps.map((app) => (
                    <tr key={app.id} className="hover:bg-[#EFF6FF]/30">
                      <td className="py-3 px-4 font-mono-nums font-bold text-[#2563EB]">{app.referenceNumber}</td>
                      <td className="py-3 px-4 font-semibold text-[#111827]">{app.studentFullName}</td>
                      <td className="py-3 px-4 text-slate-700">{app.institutionName}</td>
                      <td className="py-3 px-4 font-mono-nums">v{app.latestDocument?.version || 1}</td>
                      <td className="py-3 px-4 text-slate-500 font-mono-nums">
                        {app.approvedAt ? new Date(app.approvedAt).toLocaleString() : '—'}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => openApplicationDetail(app)}
                          className="px-3 py-1.5 bg-[#EFF6FF] text-[#2563EB] rounded-xl font-semibold cursor-pointer"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadOfficialPdf(app)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== SUBVIEW: PAYMENTS VERIFICATION CONSOLE ==================== */}
      {subView === 'payments' && (() => {
        const q = paySearch.trim().toLowerCase();
        const filteredPayments = payments.filter((p) => {
          if (payKindFilter !== 'all' && p.kind !== payKindFilter) return false;
          if (payStatusFilter !== 'all' && p.status !== payStatusFilter) return false;
          if (q) {
            const hay = `${p.reference} ${p.userFullName} ${p.userEmail} ${p.serviceTitle} ${p.applicationRef || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Total Verified Volume
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-[#111827] mt-1 font-mono-nums">
                  ₦{(paymentSummary.totalVerifiedNgn || 0).toLocaleString()}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Verified Payments
                </div>
                <div className="text-2xl font-extrabold text-emerald-700 mt-1 font-mono-nums">
                  {paymentSummary.verifiedCount}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                  Pending Verification
                </div>
                <div className="text-2xl font-extrabold text-amber-700 mt-1 font-mono-nums">
                  {paymentSummary.pendingCount}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
                  Failed / Unsettled
                </div>
                <div className="text-2xl font-extrabold text-rose-700 mt-1 font-mono-nums">
                  {paymentSummary.failedCount}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={paySearch}
                    onChange={(e) => setPaySearch(e.target.value)}
                    placeholder="Search reference, student, email, or service..."
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2563EB]"
                  />
                </div>
                <button
                  type="button"
                  onClick={loadPayments}
                  disabled={loading}
                  className="min-h-[40px] px-4 py-2 bg-[#EFF6FF] hover:bg-blue-100/70 text-[#2563EB] rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh Transactions</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All Services' },
                      { id: 'attestation', label: 'Attestation' },
                      { id: 'affidavit', label: 'Affidavits' }
                    ] as const
                  ).map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setPayKindFilter(item.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                        payKindFilter === item.id
                          ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-[#EFF6FF]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'pending', 'verified', 'failed'] as const).map((status) => (
                    <button
                      type="button"
                      key={status}
                      onClick={() => setPayStatusFilter(status)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer transition-colors ${
                        payStatusFilter === status
                          ? 'bg-[#111827] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-[#EFF6FF]'
                      }`}
                    >
                      {status === 'all' ? 'All Statuses' : status}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden">
              {filteredPayments.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  No payment transactions match your current filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#EFF6FF]/60 border-b border-[#E5E7EB] text-slate-600 uppercase text-[11px]">
                        <th className="py-3 px-4 font-bold">Reference & Service</th>
                        <th className="py-3 px-4 font-bold">Student</th>
                        <th className="py-3 px-4 font-bold">Amount</th>
                        <th className="py-3 px-4 font-bold">Verification Method</th>
                        <th className="py-3 px-4 font-bold">Status</th>
                        <th className="py-3 px-4 font-bold">Date</th>
                        <th className="py-3 px-4 font-bold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {filteredPayments.map((p) => {
                        const verificationMethod =
                          p.gatewayResponse && typeof p.gatewayResponse.verificationMethod === 'string'
                            ? p.gatewayResponse.verificationMethod
                            : null;
                        const channel =
                          p.gatewayResponse && typeof p.gatewayResponse.channel === 'string'
                            ? p.gatewayResponse.channel
                            : null;
                        const gatewayStatus =
                          p.gatewayResponse && typeof p.gatewayResponse.status === 'string'
                            ? p.gatewayResponse.status
                            : null;
                        const isVerifying = verifyingPaymentId === p.id;

                        return (
                          <tr key={`${p.kind}-${p.id}`} className="hover:bg-[#EFF6FF]/30">
                            <td className="py-3 px-4">
                              <div className="font-mono-nums font-bold text-[#111827]">{p.reference}</div>
                              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                    p.kind === 'attestation'
                                      ? 'bg-[#EFF6FF] text-[#2563EB] border-[#38BDF8]/40'
                                      : 'bg-sky-50 text-sky-800 border-sky-200'
                                  }`}
                                >
                                  {p.kind}
                                </span>
                                <span className="text-[11px] text-slate-600 truncate max-w-[190px]" title={p.serviceTitle}>
                                  {p.serviceTitle}
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-[#111827]">{p.userFullName || 'Student'}</div>
                              <div className="text-[11px] text-slate-500">{p.userEmail || p.userId}</div>
                            </td>
                            <td className="py-3 px-4 font-bold font-mono-nums whitespace-nowrap">
                              ₦{p.amountNgn.toLocaleString()}
                            </td>
                            <td className="py-3 px-4 text-[11px] text-slate-600">
                              <div className="font-semibold text-[#111827] uppercase">
                                {verificationMethod === 'manual_admin'
                                  ? 'Manual Admin Confirm'
                                  : verificationMethod === 'paystack_api'
                                    ? 'Paystack API'
                                    : p.gateway}
                              </div>
                              {channel && <div className="capitalize text-slate-500">Channel: {channel}</div>}
                              {gatewayStatus && p.status !== 'verified' && (
                                <div className="capitalize text-amber-700">Gateway: {gatewayStatus}</div>
                              )}
                              {p.applicationRef && (
                                <div className="font-mono-nums text-[#2563EB] font-semibold">
                                  App: {p.applicationRef}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold capitalize ${
                                  p.status === 'verified'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : p.status === 'failed'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-500 font-mono-nums whitespace-nowrap">
                              {new Date(p.verifiedAt || p.createdAt).toLocaleString()}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {p.status !== 'verified' ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isVerifying}
                                    onClick={() => handleVerifyPaymentWithPaystack(p)}
                                    className="px-2.5 py-1.5 bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] border border-sky-200 rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                    title="Re-query Paystack API for transaction status"
                                  >
                                    {isVerifying ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <RefreshCw className="w-3.5 h-3.5" />
                                    )}
                                    <span>Verify Paystack</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setManualVerifyTarget(p);
                                      setManualVerifyNote('');
                                    }}
                                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    title="Confirm payment manually and unlock student form"
                                  >
                                    <CheckCheck className="w-3.5 h-3.5" />
                                    <span>Confirm</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteCascadeApp(false);
                                      setDeletePaymentTarget(p);
                                    }}
                                    className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl cursor-pointer"
                                    title="Delete transaction record"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-2">
                                  <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Form Unlocked</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteCascadeApp(false);
                                      setDeletePaymentTarget(p);
                                    }}
                                    className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl cursor-pointer"
                                    title="Delete old transaction record"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ==================== SUBVIEW: USERS ==================== */}
      {subView === 'users' && (
        <div className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden">
          <div className="p-5 border-b border-[#E5E7EB] flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#111827]">
                Registered Student Accounts ({users.length.toLocaleString()})
              </h3>
              <p className="text-xs text-slate-500">All students registered for online documentation services.</p>
            </div>
            <button
              type="button"
              onClick={loadUsers}
              className="px-3.5 py-2 bg-[#EFF6FF] hover:bg-blue-100/70 text-[#2563EB] rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
          {users.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">No student accounts registered yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#EFF6FF]/60 border-b border-[#E5E7EB] text-slate-600 uppercase text-[11px]">
                    <th className="py-3 px-4 font-bold">Student</th>
                    <th className="py-3 px-4 font-bold">Email</th>
                    <th className="py-3 px-4 font-bold">Phone</th>
                    <th className="py-3 px-4 font-bold">Email Status</th>
                    <th className="py-3 px-4 font-bold">Joined</th>
                    <th className="py-3 px-4 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#EFF6FF]/30">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          {u.profilePhotoUrl ? (
                            <img
                              src={u.profilePhotoUrl}
                              alt={u.fullName}
                              className="w-8 h-8 rounded-full object-cover border border-[#E5E7EB]"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-[#EFF6FF] border border-[#38BDF8]/40 flex items-center justify-center font-bold text-[#2563EB]">
                              {u.fullName.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <span className="font-semibold text-[#111827]">{u.fullName}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{u.email}</td>
                      <td className="py-3 px-4 font-mono-nums text-slate-700">{u.phoneNumber}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                            u.emailVerified
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {u.emailVerified ? 'Verified' : 'Unverified'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono-nums">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {u.role !== 'admin' && (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditUser(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] border border-blue-200 font-semibold cursor-pointer"
                              title="View and edit registration details"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => openResetUserPassword(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 font-semibold cursor-pointer"
                                title="Super Admin: Generate one-time login code (user's password stays unchanged)"
                              >
                                <Key className="w-3.5 h-3.5" />
                                <span>Access Code</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteUserTarget(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold cursor-pointer"
                              title="Delete old user account"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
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

      {/* ==================== SUBVIEW: SERVICE FEE & CONFIG ==================== */}
      {subView === 'service' && (
        <form onSubmit={handleSaveServiceConfig} className="bg-white rounded-2xl border border-[#E5E7EB] p-6 max-w-2xl space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#111827]">Attestation Processing Fee & SLA</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes take effect immediately on the public service page and Paystack checkout initialization.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#111827] uppercase tracking-wider mb-1.5">
                Processing Fee (NGN)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                required
                value={feeInput}
                onChange={(e) => setFeeInput(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-bold bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2563EB] font-mono-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#111827] uppercase tracking-wider mb-1.5">
                Estimated Processing (Minutes)
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-[#2563EB] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min={1}
                  max={120}
                  required
                  value={estMinutesInput}
                  onChange={(e) => setEstMinutesInput(e.target.value)}
                  className="w-full min-h-[44px] pl-9 pr-3 py-2.5 text-sm bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2563EB] font-mono-nums"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#111827] uppercase tracking-wider mb-1.5">
              Service Description
            </label>
            <textarea
              rows={3}
              value={serviceDescInput}
              onChange={(e) => setServiceDescInput(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#111827] uppercase tracking-wider mb-1.5">
              Processing Information
            </label>
            <textarea
              rows={2}
              value={serviceProcInput}
              onChange={(e) => setServiceProcInput(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2563EB]"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[#111827] cursor-pointer">
            <input
              type="checkbox"
              checked={serviceActiveInput}
              onChange={(e) => setServiceActiveInput(e.target.checked)}
              className="w-4 h-4 accent-[#2563EB]"
            />
            <span>Service is active and accepting student payments</span>
          </label>

          {/* WhatsApp Contact System Field Settings */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                  <MessageCircle className="w-4 h-4 text-emerald-600" />
                  <span>WhatsApp Contact Field</span>
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Collect applicants&apos; WhatsApp number on the Parent/Guardian Attestation form and enable one-click WhatsApp responses.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={waEnabledInput}
                onClick={() => setWaEnabledInput((v) => !v)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 shrink-0 cursor-pointer transition-colors ${
                  waEnabledInput
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white border-slate-300 text-slate-700'
                }`}
              >
                <span>{waEnabledInput ? 'ON' : 'OFF'}</span>
              </button>
            </div>
            {waEnabledInput && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-200/70">
                <span className="text-[11px] font-semibold text-slate-700">Field Requirement:</span>
                <button
                  type="button"
                  onClick={() => setWaRequiredInput(false)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    !waRequiredInput
                      ? 'bg-white border-emerald-500 text-emerald-800'
                      : 'bg-white/60 border-slate-200 text-slate-600'
                  }`}
                >
                  Optional
                </button>
                <button
                  type="button"
                  onClick={() => setWaRequiredInput(true)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    waRequiredInput
                      ? 'bg-white border-emerald-500 text-emerald-800'
                      : 'bg-white/60 border-slate-200 text-slate-600'
                  }`}
                >
                  Required
                </button>
              </div>
            )}
          </div>

          {/* Automatic Approval & Email Delivery Settings */}
          <div className="rounded-2xl border border-sky-200 bg-[#EFF6FF]/60 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#0B1F3A] flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-[#2563EB]" />
                  <span>Auto-Approve &amp; Deliver PDF to Email</span>
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  When enabled, paid &amp; validated Parent Attestation applications automatically approve, generate the official PDF, and email it after the delay below—even when you are offline.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoApproveEnabledInput}
                onClick={() => setAutoApproveEnabledInput((v) => !v)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 shrink-0 cursor-pointer transition-colors ${
                  autoApproveEnabledInput
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-white border-slate-300 text-slate-700'
                }`}
              >
                <span>{autoApproveEnabledInput ? 'ON' : 'OFF'}</span>
              </button>
            </div>
            {autoApproveEnabledInput && (
              <div className="space-y-2.5 pt-2 border-t border-sky-200/80">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-700">
                    Deliver Automatically After (Minutes)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    step={1}
                    value={autoApproveDelayInput}
                    onChange={(e) => setAutoApproveDelayInput(e.target.value)}
                    className="w-full sm:w-40 min-h-[40px] px-3 py-2 text-sm font-bold bg-white border border-sky-200 rounded-xl focus:outline-hidden focus:border-[#2563EB] font-mono-nums"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 mr-1">Quick presets:</span>
                  {[1, 2, 5, 10, 30].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setAutoApproveDelayInput(String(mins))}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer font-mono-nums ${
                        String(mins) === String(autoApproveDelayInput)
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-white border-sky-200 text-slate-700 hover:bg-sky-50'
                      }`}
                    >
                      {mins} {mins === 1 ? 'min' : 'mins'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={savingService}
            className="min-h-[44px] px-6 py-2.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold text-xs rounded-xl transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-50 inline-flex items-center gap-2"
          >
            {savingService ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>Save Service Configuration</span>
          </button>
        </form>
      )}

      {/* ==================== MODAL: MANUAL PAYMENT CONFIRMATION ==================== */}
      {manualVerifyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmManualPayment}
            className="bg-white rounded-3xl border border-[#E5E7EB] w-full max-w-md p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-base font-extrabold text-[#111827] flex items-center gap-2">
                <CheckCheck className="w-5 h-5 text-emerald-600" />
                <span>Confirm Payment Manually</span>
              </h3>
              <button
                type="button"
                onClick={() => setManualVerifyTarget(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#EFF6FF] border border-sky-200 text-xs space-y-1">
              <div className="font-mono-nums font-bold text-[#111827]">{manualVerifyTarget.reference}</div>
              <div className="text-slate-700">
                <strong>Student:</strong> {manualVerifyTarget.userFullName} ({manualVerifyTarget.userEmail})
              </div>
              <div className="text-slate-700">
                <strong>Service:</strong> {manualVerifyTarget.serviceTitle} ·{' '}
                <strong className="font-mono-nums">₦{manualVerifyTarget.amountNgn.toLocaleString()}</strong>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Confirming marks this payment as <strong>Verified</strong> in the database and unlocks the{' '}
              {manualVerifyTarget.kind === 'attestation' ? 'Parent/Guardian Attestation' : 'Affidavit'} form for the student immediately.
            </p>

            <div>
              <label className="block text-xs font-bold text-[#111827] mb-1.5">
                Verification Note / Receipt Ref (Optional)
              </label>
              <input
                type="text"
                value={manualVerifyNote}
                onChange={(e) => setManualVerifyNote(e.target.value)}
                placeholder="e.g., Confirmed bank transfer settlement alert"
                className="w-full min-h-[42px] px-3.5 py-2 text-xs bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualVerifyTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingPaymentAction}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submittingPaymentAction && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm & Unlock Form</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL: DELETE PAYMENT / TRANSACTION ==================== */}
      {deletePaymentTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E5E7EB] w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-base font-extrabold text-[#111827] flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-600" />
                <span>Delete Transaction?</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setDeletePaymentTarget(null);
                  setDeleteCascadeApp(false);
                }}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Permanently delete transaction reference <strong className="font-mono-nums text-[#111827]">{deletePaymentTarget.reference}</strong>{' '}
              ({deletePaymentTarget.status}) for {deletePaymentTarget.userFullName || 'customer'}? This cannot be undone.
            </p>

            {deletePaymentTarget.kind === 'attestation' && deletePaymentTarget.applicationId && (
              <label className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteCascadeApp}
                  onChange={(e) => setDeleteCascadeApp(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400 text-rose-600"
                />
                <span>
                  This attestation payment is linked to an application. Check here to also delete the linked attestation application.
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDeletePaymentTarget(null);
                  setDeleteCascadeApp(false);
                }}
                disabled={submittingPaymentAction}
                className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteUnverifiedPayment}
                disabled={submittingPaymentAction}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submittingPaymentAction && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Transaction</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: EDIT / VIEW USER REGISTRATION DETAILS ==================== */}
      {editUserTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUserEdit}
            className="bg-white rounded-3xl border border-[#E5E7EB] w-full max-w-lg p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <div className="flex items-center gap-3 min-w-0">
                {editUserTarget.profilePhotoUrl ? (
                  <img
                    src={editUserTarget.profilePhotoUrl}
                    alt={editUserTarget.fullName}
                    className="w-10 h-10 rounded-full object-cover border border-[#E5E7EB] shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[#EFF6FF] border border-[#38BDF8]/40 flex items-center justify-center font-bold text-[#2563EB] shrink-0">
                    {editUserTarget.fullName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-[#111827] truncate">
                    User Account Details
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono truncate">ID: {editUserTarget.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditUserTarget(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-[11px]">
              <div>
                <div className="text-slate-500 font-semibold">Registered On</div>
                <div className="text-[#111827] font-mono font-bold mt-0.5">
                  {new Date(editUserTarget.createdAt).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-500 font-semibold">Last Updated</div>
                <div className="text-[#111827] font-mono font-bold mt-0.5">
                  {new Date(editUserTarget.updatedAt).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-500 font-semibold">Account Role</div>
                <div className="text-[#111827] font-bold mt-0.5 capitalize">{editUserTarget.role}</div>
              </div>
              <div>
                <div className="text-slate-500 font-semibold">Password Status</div>
                <div className="text-emerald-700 font-bold mt-0.5">Encrypted (One-Way)</div>
              </div>
            </div>

            {editUserError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editUserError}</span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#111827] mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={editUserForm.fullName}
                  onChange={(e) => setEditUserForm((prev) => ({ ...prev, fullName: e.target.value }))}
                  className="w-full min-h-[42px] px-3.5 py-2 border border-slate-300 rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-[#111827] mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  value={editUserForm.email}
                  onChange={(e) => setEditUserForm((prev) => ({ ...prev, email: e.target.value }))}
                  className="w-full min-h-[42px] px-3.5 py-2 border border-slate-300 rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-[#111827] mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={editUserForm.phoneNumber}
                  onChange={(e) => setEditUserForm((prev) => ({ ...prev, phoneNumber: e.target.value }))}
                  className="w-full min-h-[42px] px-3.5 py-2 border border-slate-300 rounded-xl font-mono focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editUserForm.emailVerified}
                  onChange={(e) => setEditUserForm((prev) => ({ ...prev, emailVerified: e.target.checked }))}
                  className="w-4 h-4 accent-[#2563EB]"
                />
                <span className="font-semibold text-[#111827]">Email address marked as verified</span>
              </label>
            </div>

            {isSuperAdmin && (
              <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-3">
                <div className="text-[11px] text-sky-900">
                  <div className="font-bold">Super Admin One-Time Access Code</div>
                  <p className="text-sky-700">Open this user&apos;s account without changing their password.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const target = editUserTarget;
                    setEditUserTarget(null);
                    openResetUserPassword(target);
                  }}
                  className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Access Code</span>
                </button>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => setEditUserTarget(null)}
                disabled={savingUserEdit}
                className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingUserEdit}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {savingUserEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Changes</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL: SUPER ADMIN ONE-TIME USER ACCESS CODE ==================== */}
      {resetUserTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E5E7EB] w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-base font-extrabold text-[#111827] flex items-center gap-2">
                <Key className="w-5 h-5 text-[#2563EB]" />
                <span>Admin Access Code</span>
              </h3>
              <button
                type="button"
                onClick={() => setResetUserTarget(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-1.5">
              <p>
                User: <strong className="text-[#111827]">{resetUserTarget.fullName}</strong>{' '}
                <span className="text-slate-500">({resetUserTarget.email})</span>
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Generates a unique one-time login code (expires in 15 minutes) that <strong>only you (Super Admin)</strong> can use. {resetUserTarget.fullName}&apos;s own password will <strong>NOT</strong> change until they reset it themselves.
              </p>
            </div>

            {resetUserError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{resetUserError}</span>
              </div>
            )}

            {issuedUserCode ? (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    One-Time Code Generated
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-3 py-2 rounded-xl bg-white border border-emerald-200 font-mono text-sm font-bold text-[#111827] select-all tracking-wider">
                      {issuedUserCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyUserPassword()}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {copiedUserPassword ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedUserPassword ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  {issuedUserExpiresAt && (
                    <p className="text-[11px] text-emerald-800">
                      Expires at {new Date(issuedUserExpiresAt).toLocaleTimeString()} · Single-use only. Your Admin session stays active.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setResetUserTarget(null)}
                    disabled={redeemingUserCode}
                    className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRedeemUserAccessCode()}
                    disabled={redeemingUserCode}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {redeemingUserCode && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Open User Account</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setResetUserTarget(null)}
                  disabled={generatingUserCode}
                  className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleGenerateUserAccessCode()}
                  disabled={generatingUserCode}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {generatingUserCode && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <Key className="w-3.5 h-3.5" />
                  <span>Generate Access Code</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL: DELETE USER ACCOUNT ==================== */}
      {deleteUserTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E5E7EB] w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-base font-extrabold text-[#111827] flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-600" />
                <span>Delete User Account?</span>
              </h3>
              <button
                type="button"
                onClick={() => setDeleteUserTarget(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Permanently delete <strong className="text-[#111827]">{deleteUserTarget.fullName}</strong> ({deleteUserTarget.email}) and all their linked applications, documents, and payment records? This cannot be undone.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteUserTarget(null)}
                disabled={deletingUser}
                className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                disabled={deletingUser}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deletingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete User</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: DELETE ATTESTATION APPLICATION ==================== */}
      {deleteAppTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E5E7EB] w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-base font-extrabold text-[#111827] flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-600" />
                <span>Delete Attestation Application?</span>
              </h3>
              <button
                type="button"
                onClick={() => setDeleteAppTarget(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Are you sure you want to permanently remove attestation application{' '}
              <strong className="font-mono-nums text-[#111827]">{deleteAppTarget.referenceNumber}</strong>
              {deleteAppTarget.studentFullName ? ` for ${deleteAppTarget.studentFullName}` : ''}? This also clears its generated PDF copies and review history.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteAppTarget(null)}
                disabled={deletingApp}
                className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteApplication}
                disabled={deletingApp}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deletingApp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Application</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
