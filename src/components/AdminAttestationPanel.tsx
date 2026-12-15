import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  ApplicationAuditLogRecord,
  ApplicationReviewRecord,
  AttestationApplicationRecord,
  AttestationServiceConfig,
  GeneratedDocumentRecord,
  ServicePaymentRecord,
  UserProfileRecord
} from '../types/attestation.ts';
import { AttestationDocumentPreview } from './AttestationDocumentPreview.tsx';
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
  Edit3
} from 'lucide-react';

type AdminSubView = 'applications' | 'payments' | 'users' | 'service';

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
  switch (status) {
    case 'Document Ready':
    case 'Approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Under Review':
    case 'Processing':
    case 'Submitted':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'Correction Required':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Rejected':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export const AdminAttestationPanel: React.FC = () => {
  const { authFetch } = useApp();

  const [subView, setSubView] = useState<AdminSubView>('applications');
  const [applications, setApplications] = useState<AttestationApplicationRecord[]>([]);
  const [payments, setPayments] = useState<ServicePaymentRecord[]>([]);
  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [serviceConfig, setServiceConfig] = useState<AttestationServiceConfig | null>(null);

  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Application filtering & detail inspection
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedApp, setSelectedApp] = useState<AttestationApplicationRecord | null>(null);
  const [appReviews, setAppReviews] = useState<ApplicationReviewRecord[]>([]);
  const [appDocuments, setAppDocuments] = useState<GeneratedDocumentRecord[]>([]);
  const [appLogs, setAppLogs] = useState<ApplicationAuditLogRecord[]>([]);
  const [inspectMode, setInspectMode] = useState<'details' | 'letter' | 'pdf'>('details');
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Admin decision state
  const [decisionNotes, setDecisionNotes] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);

  // Service settings form
  const [feeInput, setFeeInput] = useState('5000');
  const [estMinutesInput, setEstMinutesInput] = useState('5');
  const [serviceActiveInput, setServiceActiveInput] = useState(true);
  const [serviceDescInput, setServiceDescInput] = useState('');
  const [serviceProcInput, setServiceProcInput] = useState('');
  const [savingService, setSavingService] = useState(false);

  const showToast = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 6000);
  };

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (statusFilter !== 'All') params.set('status', statusFilter);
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
  }, [authFetch, searchQuery, statusFilter]);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/attestation/payments', {}, 'admin');
      const json = await res.json();
      if (json.success && Array.isArray(json.payments)) {
        setPayments(json.payments);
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
      }
    } catch {
      showToast('error', 'Failed to load registered student accounts.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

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
      }
    } catch {
      // Ignore silent load error
    }
  }, []);

  useEffect(() => {
    loadServiceConfig();
  }, [loadServiceConfig]);

  useEffect(() => {
    if (subView === 'applications') loadApplications();
    else if (subView === 'payments') loadPayments();
    else if (subView === 'users') loadUsers();
    else if (subView === 'service') loadServiceConfig();
  }, [subView, loadApplications, loadPayments, loadUsers, loadServiceConfig]);

  // Clean up Blob URL when switching PDF preview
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
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${app.referenceNumber}-Parent-Guardian-Attestation.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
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
          body: JSON.stringify({ notes: decisionNotes.trim() })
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
    if (isNaN(feeVal) || feeVal < 0) {
      showToast('error', 'Enter a valid NGN fee amount.');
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
            processingInfo: serviceProcInput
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

  const totalCount = applications.length;
  const awaitingCount = applications.filter(a => a.status === 'Under Review' || a.status === 'Submitted').length;
  const approvedCount = applications.filter(a => a.status === 'Document Ready' || a.status === 'Approved').length;
  const attentionCount = applications.filter(a => a.status === 'Correction Required' || a.status === 'Rejected').length;

  return (
    <div className="space-y-6">
      {/* Header & Sub-navigation */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 block">
            Parent/Guardian Attestation Module
          </span>
          <h2 className="text-xl font-bold text-slate-900 mt-0.5">
            Attestation Applications, Approvals & Fee Control
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Estimated 5-minute SLA is advisory only — administrator approval is required to generate and unlock official PDFs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setSelectedApp(null);
              setSubView('applications');
            }}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subView === 'applications'
                ? 'bg-[#0B1B3D] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Applications</span>
          </button>

          <button
            onClick={() => {
              setSelectedApp(null);
              setSubView('payments');
            }}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subView === 'payments'
                ? 'bg-[#0B1B3D] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Payments</span>
          </button>

          <button
            onClick={() => {
              setSelectedApp(null);
              setSubView('users');
            }}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subView === 'users'
                ? 'bg-[#0B1B3D] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Registered Users</span>
          </button>

          <button
            onClick={() => {
              setSelectedApp(null);
              setSubView('service');
            }}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subView === 'service'
                ? 'bg-[#0B1B3D] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Fee & Settings (₦{(serviceConfig?.feeNgn ?? 5000).toLocaleString()})</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-3 text-xs sm:text-sm ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span className="font-medium">{banner.text}</span>
        </div>
      )}

      {/* ==================== SUBVIEW: APPLICATIONS ==================== */}
      {subView === 'applications' && !selectedApp && (
        <div className="space-y-5">
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Applications
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{totalCount}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-700">
                Awaiting Approval
              </div>
              <div className="text-2xl font-extrabold text-sky-700 mt-1 tabular-nums">{awaitingCount}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                Approved & PDF Ready
              </div>
              <div className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{approvedCount}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                Correction / Rejected
              </div>
              <div className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">{attentionCount}</div>
            </div>
          </div>

          {/* Search & Status Filters */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search by student name or ATT-2026-000001..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <button
                onClick={loadApplications}
                disabled={loading}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh Queue</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {STATUS_FILTERS.map(status => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                    statusFilter === status
                      ? 'bg-[#0B1B3D] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {/* Applications Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {loading && applications.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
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
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 font-bold">Reference</th>
                      <th className="py-3 px-4 font-bold">Student</th>
                      <th className="py-3 px-4 font-bold">Institution</th>
                      <th className="py-3 px-4 font-bold">Payment</th>
                      <th className="py-3 px-4 font-bold">Status</th>
                      <th className="py-3 px-4 font-bold">Submitted</th>
                      <th className="py-3 px-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {applications.map(app => (
                      <tr key={app.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {app.referenceNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">
                            {app.studentFullName || 'Pending Entry'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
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
                            <span className="text-slate-500 ml-1 tabular-nums">
                              (₦{app.paymentAmountNgn.toLocaleString()})
                            </span>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${getStatusBadgeClasses(
                              app.status
                            )}`}
                          >
                            {app.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap tabular-nums">
                          {app.submittedAt ? new Date(app.submittedAt).toLocaleString() : 'Draft'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            onClick={() => openApplicationDetail(app)}
                            className="px-3 py-1.5 bg-[#0B1B3D] hover:bg-slate-800 text-white rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                          {(app.status === 'Approved' || app.status === 'Document Ready') && (
                            <button
                              onClick={() => handleDownloadOfficialPdf(app)}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="Download Official PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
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
        </div>
      )}

      {/* ==================== APPLICATION DETAIL INSPECTION ==================== */}
      {subView === 'applications' && selectedApp && (
        <div className="space-y-6">
          {/* Top Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedApp(null)}
                className="p-2 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                aria-label="Back to applications list"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono font-bold text-base text-slate-900">
                    {selectedApp.referenceNumber}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded border text-xs font-semibold ${getStatusBadgeClasses(
                      selectedApp.status
                    )}`}
                  >
                    {selectedApp.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Account: {selectedApp.studentFullName} ({selectedApp.studentEmail || '—'}) · Payment Ref: {selectedApp.paymentReference || 'Verified'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setInspectMode('details')}
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                  inspectMode === 'details' ? 'bg-[#0B1B3D] text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                Submitted Data
              </button>
              <button
                onClick={() => setInspectMode('letter')}
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                  inspectMode === 'letter' ? 'bg-[#0B1B3D] text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                Letter Visual Preview
              </button>
              <button
                onClick={() => loadServerPdfPreview(selectedApp.id)}
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                  inspectMode === 'pdf' ? 'bg-[#0B1B3D] text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                Exact Server A4 PDF
              </button>
              {(selectedApp.status === 'Approved' || selectedApp.status === 'Document Ready') && (
                <button
                  onClick={() => handleDownloadOfficialPdf(selectedApp)}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Official PDF</span>
                </button>
              )}
            </div>
          </div>

          {loadingDetail && (
            <div className="p-4 bg-white rounded-xl border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Synchronizing review logs and document versions...</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Inspection Pane */}
            <div className="lg:col-span-8 space-y-5">
              {inspectMode === 'details' && (
                <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6 text-xs sm:text-sm">
                  {/* Payment & Validation */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200">
                      <div className="text-[11px] font-bold uppercase text-emerald-800">
                        Payment Verification
                      </div>
                      <div className="font-bold text-slate-900 mt-1">
                        {selectedApp.paymentStatus === 'verified' ? 'Confirmed via Paystack' : selectedApp.paymentStatus}
                      </div>
                      <div className="text-xs text-slate-600 font-mono mt-0.5">
                        Ref: {selectedApp.paymentReference || '—'} · ₦{(selectedApp.paymentAmountNgn || 0).toLocaleString()}
                      </div>
                    </div>

                    <div
                      className={`p-4 rounded-lg border ${
                        selectedApp.validationReport?.isValid
                          ? 'bg-sky-50 border-sky-200'
                          : 'bg-amber-50 border-amber-200'
                      }`}
                    >
                      <div className="text-[11px] font-bold uppercase text-slate-700">
                        Automatic Validation Check
                      </div>
                      <div className="font-bold text-slate-900 mt-1">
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

                  {/* Section A/B/C */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-100">
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Section A: Institution Details
                      </h3>
                      <div>
                        <span className="text-slate-500 block text-xs">Institution Name</span>
                        <span className="font-semibold text-slate-900">{selectedApp.institutionName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Recipient Designation</span>
                        <span className="font-semibold text-slate-900">{selectedApp.recipientDesignation || '—'}</span>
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
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Section B: Student Details
                      </h3>
                      <div>
                        <span className="text-slate-500 block text-xs">Student Full Name</span>
                        <span className="font-semibold text-slate-900">{selectedApp.studentFullName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Registration Number</span>
                        <span className="font-mono font-bold text-slate-900">{selectedApp.registrationNumber || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Account Phone / Email</span>
                        <span className="text-slate-800">
                          {selectedApp.studentPhone || '—'} · {selectedApp.studentEmail || '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Section C: Parent / Guardian Details
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="text-slate-500 block text-xs">Parent/Guardian Full Name</span>
                        <span className="font-semibold text-slate-900">{selectedApp.parentFullName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Relationship to Student</span>
                        <span className="font-semibold text-slate-900">{selectedApp.relationshipType}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Parent Phone Number</span>
                        <span className="font-mono font-semibold text-slate-900">{selectedApp.parentPhone || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-xs">Residential Address</span>
                        <span className="text-slate-800">{selectedApp.parentAddress || '—'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Validation Checklist Details */}
                  {selectedApp.validationReport?.checks && (
                    <div className="pt-4 border-t border-slate-100 space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Detailed Validation Checks
                      </h3>
                      <div className="space-y-1.5">
                        {selectedApp.validationReport.checks.map((chk, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2 text-xs p-2 rounded bg-slate-50 border border-slate-200/80"
                          >
                            {chk.passed ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <span className="font-semibold text-slate-900">{chk.label}: </span>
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
                  issueDate={selectedApp.approvedAt ? new Date(selectedApp.approvedAt) : new Date()}
                  referenceNumber={selectedApp.referenceNumber}
                />
              )}

              {inspectMode === 'pdf' && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Live Server A4 PDF Output Preview
                    </span>
                    {previewPdfUrl && (
                      <a
                        href={previewPdfUrl}
                        download={`${selectedApp.referenceNumber}-PREVIEW.pdf`}
                        className="text-xs font-semibold text-sky-700 hover:underline flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Preview Copy</span>
                      </a>
                    )}
                  </div>
                  {previewPdfUrl ? (
                    <iframe
                      title="Attestation PDF Preview"
                      src={previewPdfUrl}
                      className="w-full h-[760px] border border-slate-200 rounded-lg"
                    />
                  ) : (
                    <div className="h-96 flex items-center justify-center text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      <span>Rendering A4 PDF preview...</span>
                    </div>
                  )}
                </div>
              )}

              {/* Decision & Audit History */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Administrator Decisions & Document Versions
                </h3>

                {appDocuments.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-slate-600 block">
                      Generated Official PDFs
                    </span>
                    {appDocuments.map(doc => (
                      <div
                        key={doc.id}
                        className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-emerald-950 font-mono">{doc.fileName}</div>
                          <div className="text-emerald-800 text-[11px]">
                            Version {doc.version} · Ref {doc.documentReference} · Issued by {doc.generatedBy} on{' '}
                            {new Date(doc.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <button
                          onClick={() => handleDownloadOfficialPdf(selectedApp)}
                          className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-semibold cursor-pointer"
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
                    {appReviews.map(rev => (
                      <div key={rev.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                        <div className="flex items-center justify-between font-semibold text-slate-900">
                          <span className="uppercase">{rev.action.replace('_', ' ')}</span>
                          <span className="text-slate-500 font-normal tabular-nums">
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
                  <details className="pt-2 border-t border-slate-100">
                    <summary className="text-xs font-semibold text-slate-600 cursor-pointer">
                      System Audit Log ({appLogs.length} events)
                    </summary>
                    <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto text-[11px] text-slate-600">
                      {appLogs.map(log => (
                        <div key={log.id} className="flex items-center justify-between py-1 border-b border-slate-100">
                          <span className="font-mono">{log.action}</span>
                          <span className="tabular-nums">{new Date(log.createdAt).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            </div>

            {/* Right Decision Control Panel */}
            <div className="lg:col-span-4 space-y-4">
              {/* Approve */}
              <div className="bg-white rounded-xl border border-emerald-200 p-5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Approve & Generate PDF</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Confirming approval generates the signed A4 Navy-and-Times PDF and unlocks download on the student's portal.
                </p>
                <textarea
                  rows={2}
                  value={decisionNotes}
                  onChange={e => setDecisionNotes(e.target.value)}
                  placeholder="Optional approval note..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:outline-none focus:border-emerald-500"
                />
                <button
                  onClick={handleApproveApplication}
                  disabled={submittingDecision}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-md transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  {submittingDecision ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>
                    {selectedApp.status === 'Document Ready' ? 'Re-Approve & Regenerate PDF' : 'Approve & Generate Official PDF'}
                  </span>
                </button>
              </div>

              {/* Request Correction */}
              <div className="bg-white rounded-xl border border-amber-200 p-5 space-y-3">
                <div className="flex items-center gap-2 text-amber-800 font-bold text-sm">
                  <Edit3 className="w-4 h-4" />
                  <span>Request Corrections</span>
                </div>
                <textarea
                  rows={2}
                  value={correctionReason}
                  onChange={e => setCorrectionReason(e.target.value)}
                  placeholder="Specify exact details the student needs to correct..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:outline-none focus:border-amber-500"
                />
                <button
                  onClick={handleRequestCorrection}
                  disabled={submittingDecision}
                  className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  Return to Student for Correction
                </button>
              </div>

              {/* Reject */}
              <div className="bg-white rounded-xl border border-rose-200 p-5 space-y-3">
                <div className="flex items-center gap-2 text-rose-800 font-bold text-sm">
                  <XCircle className="w-4 h-4" />
                  <span>Reject Application</span>
                </div>
                <textarea
                  rows={2}
                  value={rejectionReason}
                  onChange={e => setRejectionReason(e.target.value)}
                  placeholder="State clear reason for rejection..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:outline-none focus:border-rose-500"
                />
                <button
                  onClick={handleRejectApplication}
                  disabled={submittingDecision}
                  className="w-full py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  Reject Application
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUBVIEW: PAYMENTS ==================== */}
      {subView === 'payments' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Server-Verified Payment Records</h3>
              <p className="text-xs text-slate-500">All Paystack transactions tracked in PostgreSQL.</p>
            </div>
            <button
              onClick={loadPayments}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
          {payments.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">No payment transactions recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                    <th className="py-3 px-4 font-bold">Payment Reference</th>
                    <th className="py-3 px-4 font-bold">Student</th>
                    <th className="py-3 px-4 font-bold">Amount</th>
                    <th className="py-3 px-4 font-bold">Gateway</th>
                    <th className="py-3 px-4 font-bold">Status</th>
                    <th className="py-3 px-4 font-bold">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map(p => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.reference}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.userFullName || 'Student'}</div>
                        <div className="text-[11px] text-slate-500">{p.userEmail || p.userId}</div>
                      </td>
                      <td className="py-3 px-4 font-bold tabular-nums">₦{p.amountNgn.toLocaleString()}</td>
                      <td className="py-3 px-4 uppercase">{p.gateway}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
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
                      <td className="py-3 px-4 text-slate-500 tabular-nums">
                        {new Date(p.verifiedAt || p.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== SUBVIEW: USERS ==================== */}
      {subView === 'users' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Registered Student Accounts</h3>
              <p className="text-xs text-slate-500">All students registered for online documentation services.</p>
            </div>
            <button
              onClick={loadUsers}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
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
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                    <th className="py-3 px-4 font-bold">Student</th>
                    <th className="py-3 px-4 font-bold">Email</th>
                    <th className="py-3 px-4 font-bold">Phone</th>
                    <th className="py-3 px-4 font-bold">Email Status</th>
                    <th className="py-3 px-4 font-bold">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map(u => (
                    <tr key={u.id}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          {u.profilePhotoUrl ? (
                            <img
                              src={u.profilePhotoUrl}
                              alt={u.fullName}
                              className="w-8 h-8 rounded-full object-cover border border-slate-200"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-slate-600">
                              {u.fullName.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <span className="font-semibold text-slate-900">{u.fullName}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{u.email}</td>
                      <td className="py-3 px-4 font-mono text-slate-700">{u.phoneNumber}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                            u.emailVerified
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {u.emailVerified ? 'Verified' : 'Unverified'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 tabular-nums">
                        {new Date(u.createdAt).toLocaleDateString()}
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
        <form onSubmit={handleSaveServiceConfig} className="bg-white rounded-xl border border-slate-200 p-6 max-w-2xl space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">Attestation Processing Fee & SLA</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes take effect immediately on the public service page and Paystack checkout initialization.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Processing Fee (NGN)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                required
                value={feeInput}
                onChange={e => setFeeInput(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-bold bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-sky-500 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Estimated Processing (Minutes)
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min={1}
                  max={120}
                  required
                  value={estMinutesInput}
                  onChange={e => setEstMinutesInput(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-sky-500 tabular-nums"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Service Description
            </label>
            <textarea
              rows={3}
              value={serviceDescInput}
              onChange={e => setServiceDescInput(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Processing Information
            </label>
            <textarea
              rows={2}
              value={serviceProcInput}
              onChange={e => setServiceProcInput(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-sky-500"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={serviceActiveInput}
              onChange={e => setServiceActiveInput(e.target.checked)}
              className="w-4 h-4 accent-[#0B1B3D]"
            />
            <span>Service is active and accepting student payments</span>
          </label>

          <button
            type="submit"
            disabled={savingService}
            className="px-5 py-2.5 bg-[#0B1B3D] hover:bg-slate-800 text-white font-bold text-xs rounded-md transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-2"
          >
            {savingService ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>Save Service Configuration</span>
          </button>
        </form>
      )}
    </div>
  );
};
