import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Key,
  Loader2,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  ADMIN_PERMISSION_DEFINITIONS,
  ADMIN_ROLE_PRESETS,
  type AdminAccountPublic,
  type AdminPermission
} from '../types/adminAuth.ts';

export const AdminAccountsPanel: React.FC = () => {
  const { authFetch, adminUser, applyAdminSession } = useApp();
  const [accounts, setAccounts] = useState<AdminAccountPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adminCode, setAdminCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [roleLabel, setRoleLabel] = useState('Application Processor');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [permissions, setPermissions] = useState<AdminPermission[]>([
    'view_overview',
    'manage_applications',
    'manage_users'
  ]);

  // Super Admin one-time access code modal (never changes the staff member's own password)
  const [resetTarget, setResetTarget] = useState<AdminAccountPublic | null>(null);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [issuedExpiresAt, setIssuedExpiresAt] = useState<string | null>(null);
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [redeemingCode, setRedeemingCode] = useState(false);
  const [resetError, setResetError] = useState('');
  const [copiedIssued, setCopiedIssued] = useState(false);

  const openPasswordReset = (acc: AdminAccountPublic) => {
    setResetTarget(acc);
    setIssuedCode(null);
    setIssuedExpiresAt(null);
    setRedeemCodeInput('');
    setResetError('');
    setCopiedIssued(false);
  };

  const handleGenerateAccessCode = async () => {
    if (!resetTarget) return;
    setResetError('');
    setGeneratingCode(true);
    try {
      const res = await authFetch(
        `/api/admin/accounts/${encodeURIComponent(resetTarget.id)}/access-code`,
        { method: 'POST' },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.accessCode) {
        setIssuedCode(json.accessCode);
        setIssuedExpiresAt(json.expiresAt || null);
        setRedeemCodeInput(json.accessCode);
        setFeedback({ type: 'success', text: `One-time access code generated for ${resetTarget.fullName}. Their password was NOT changed.` });
      } else {
        setResetError(json?.message || 'Unable to generate access code.');
      }
    } catch {
      setResetError('Network error generating access code.');
    } finally {
      setGeneratingCode(false);
    }
  };

  const handleRedeemAccessCode = async () => {
    const clean = redeemCodeInput.trim();
    if (!clean) {
      setResetError('Enter the access code first.');
      return;
    }
    setResetError('');
    setRedeemingCode(true);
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
      if (res.ok && json?.success && json.user && json.targetType === 'sub_admin') {
        setResetTarget(null);
        applyAdminSession(json.user, json.token || null);
      } else {
        setResetError(json?.message || 'Could not sign in with that access code.');
      }
    } catch {
      setResetError('Network error redeeming access code.');
    } finally {
      setRedeemingCode(false);
    }
  };

  const handleCopyIssued = async () => {
    if (!issuedCode) return;
    try {
      await navigator.clipboard.writeText(issuedCode);
      setCopiedIssued(true);
      setTimeout(() => setCopiedIssued(false), 2000);
    } catch {
      setCopiedIssued(false);
    }
  };

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/accounts', {}, 'admin');
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && Array.isArray(json.accounts)) {
        setAccounts(json.accounts);
      } else if (res.status === 403) {
        setFeedback({ type: 'error', text: 'Only the Super Administrator can manage admin accounts.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Unable to load administrator accounts.' });
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const resetForm = () => {
    setEditingId(null);
    setAdminCode('');
    setFullName('');
    setEmail('');
    setUsername('');
    setRoleLabel('Application Processor');
    setPassword('');
    setShowPassword(false);
    setIsActive(true);
    setPermissions(['view_overview', 'manage_applications', 'manage_users']);
  };

  const openCreate = () => {
    resetForm();
    setFeedback(null);
    setFormOpen(true);
  };

  const openEdit = (acc: AdminAccountPublic) => {
    setEditingId(acc.id);
    setAdminCode(acc.adminCode || '');
    setFullName(acc.fullName);
    setEmail(acc.email);
    setUsername(acc.username);
    setRoleLabel(acc.roleLabel);
    setPassword('');
    setShowPassword(false);
    setIsActive(acc.isActive);
    setPermissions(acc.permissions);
    setFeedback(null);
    setFormOpen(true);
  };

  const togglePermission = (perm: AdminPermission) => {
    if (perm === 'view_overview') return; // always included
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const applyPreset = (presetId: string) => {
    const found = ADMIN_ROLE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setRoleLabel(found.label);
    setPermissions(found.permissions);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const url = editingId
        ? `/api/admin/accounts/${encodeURIComponent(editingId)}`
        : '/api/admin/accounts';
      const method = editingId ? 'PUT' : 'POST';
      const payload: Record<string, unknown> = {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        roleLabel: roleLabel.trim() || 'Administrator',
        permissions,
        isActive
      };
      if (adminCode.trim()) {
        payload.adminCode = adminCode.trim().toUpperCase();
      }
      if (!editingId) {
        payload.username = username.trim().toLowerCase();
        payload.password = password;
      } else if (password.trim()) {
        payload.password = password;
      }

      const res = await authFetch(
        url,
        {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({ type: 'error', text: json?.message || 'Unable to save administrator account.' });
        return;
      }
      setFeedback({ type: 'success', text: json.message || 'Administrator account saved.' });
      setFormOpen(false);
      resetForm();
      await loadAccounts();
    } catch {
      setFeedback({ type: 'error', text: 'Network error saving administrator account.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (acc: AdminAccountPublic) => {
    setFeedback(null);
    try {
      const res = await authFetch(
        `/api/admin/accounts/${encodeURIComponent(acc.id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: !acc.isActive })
        },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({ type: 'error', text: json?.message || 'Could not update status.' });
        return;
      }
      setFeedback({
        type: 'success',
        text: `${acc.fullName} is now ${!acc.isActive ? 'Active' : 'Deactivated'}.`
      });
      await loadAccounts();
    } catch {
      setFeedback({ type: 'error', text: 'Network error updating status.' });
    }
  };

  const handleDelete = async (acc: AdminAccountPublic) => {
    if (!window.confirm(`Delete administrator account "${acc.fullName}" (${acc.email})? They will lose access immediately.`)) {
      return;
    }
    setFeedback(null);
    try {
      const res = await authFetch(
        `/api/admin/accounts/${encodeURIComponent(acc.id)}`,
        { method: 'DELETE' },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({ type: 'error', text: json?.message || 'Could not delete account.' });
        return;
      }
      setFeedback({ type: 'success', text: `Deleted ${acc.fullName}.` });
      await loadAccounts();
    } catch {
      setFeedback({ type: 'error', text: 'Network error deleting account.' });
    }
  };

  const groups: Array<'Operations' | 'Catalogue & Finance' | 'Site & System'> = [
    'Operations',
    'Catalogue & Finance',
    'Site & System'
  ];

  const getPermLabel = (key: string) =>
    ADMIN_PERMISSION_DEFINITIONS.find((d) => d.key === key)?.label || key;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#111827] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#2563EB]" />
            <span>Admins &amp; Permission Levels</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Create additional administrator logins and choose exactly which sections each admin can access and control.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-95 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Admin</span>
        </button>
      </div>

      {/* Super Admin summary card */}
      <div className="bg-gradient-to-r from-[#EFF6FF] to-white rounded-2xl border border-sky-200 p-4 sm:p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-[#111827] flex flex-wrap items-center gap-1.5">
              <span>{adminUser?.name || 'Isaiah (MNX)'}</span>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#2563EB] text-white">
                Super Admin (Founder &amp; CEO)
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-white text-[#1E3A8A] border border-sky-300">
                Code: {adminUser?.adminCode || 'SA-001'}
              </span>
            </div>
            <p className="text-xs text-slate-600 truncate">
              Full unrestricted control over all sections, settings, and administrator accounts.
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-start gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Create / Edit Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border-2 border-[#2563EB]/30 p-6 space-y-5 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-[#111827]">
              {editingId ? 'Edit Administrator & Permissions' : 'Create Sub-Administrator Account'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Amina Bello"
                className="w-full min-h-[42px] px-3.5 py-2 border border-slate-300 rounded-xl focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Email Address (for login) *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (!editingId && !username) {
                    const suggested = e.target.value.split('@')[0]?.replace(/[^a-z0-9._-]/gi, '').toLowerCase();
                    if (suggested) setUsername(suggested);
                  }
                }}
                placeholder="staff@menmexnetwork.site"
                className="w-full min-h-[42px] px-3.5 py-2 border border-slate-300 rounded-xl focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Username (for login) *</label>
              <input
                type="text"
                required
                disabled={Boolean(editingId)}
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                placeholder="amina.bello"
                className="w-full min-h-[42px] px-3.5 py-2 border border-slate-300 rounded-xl font-mono focus:border-[#2563EB] focus:outline-hidden disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Role / Stage Title *</label>
              <input
                type="text"
                required
                value={roleLabel}
                onChange={(e) => setRoleLabel(e.target.value)}
                placeholder="e.g. Application Processor"
                className="w-full min-h-[42px] px-3.5 py-2 border border-slate-300 rounded-xl focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Unique Admin Code (optional — auto-assigned if blank)
              </label>
              <input
                type="text"
                value={adminCode}
                onChange={(e) => setAdminCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24))}
                placeholder="e.g. ADM-001"
                className="w-full min-h-[42px] px-3.5 py-2 border border-slate-300 rounded-xl font-mono uppercase focus:border-[#2563EB] focus:outline-hidden"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Shown in WhatsApp replies and request processing logs to identify this admin.
              </p>
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                {editingId ? 'New Password (leave blank to keep current password)' : 'Password (min 6 characters) *'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required={!editingId}
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={editingId ? 'Leave blank to keep unchanged' : 'Create a strong password'}
                  className="w-full min-h-[42px] px-3.5 py-2 pr-10 border border-slate-300 rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Quick Role Presets */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700">Quick Permission Level Presets</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {ADMIN_ROLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-[#EFF6FF] hover:border-[#2563EB]/40 text-left transition-colors cursor-pointer"
                >
                  <div className="text-xs font-bold text-[#111827]">{preset.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{preset.description}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Granular Permission Checkboxes */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="text-xs font-bold text-slate-800">
              Select Exact Permissions ({permissions.length} enabled)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {groups.map((group) => (
                <div key={group} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#2563EB]">
                    {group}
                  </div>
                  {ADMIN_PERMISSION_DEFINITIONS.filter((p) => p.group === group).map((def) => {
                    const checked = permissions.includes(def.key);
                    const locked = def.key === 'view_overview';
                    return (
                      <label
                        key={def.key}
                        className={`flex items-start gap-2.5 text-xs ${locked ? 'opacity-70' : 'cursor-pointer'}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={locked}
                          onChange={() => togglePermission(def.key)}
                          className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>
                          <span className="font-bold text-slate-900 block">{def.label}</span>
                          <span className="text-[11px] text-slate-500 leading-snug block">{def.description}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-emerald-600"
            />
            <span>Account is Active (uncheck to temporarily block sign-in)</span>
          </label>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingId ? 'Save Changes' : 'Create Admin Account'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Accounts List */}
      <div className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#111827]">
            Sub-Administrator Accounts ({accounts.length})
          </h3>
          {loading && <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />}
        </div>

        {!loading && accounts.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No additional admin accounts created yet. Click &ldquo;Create New Admin&rdquo; to invite a team member with limited permissions.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-sm text-[#111827]">{acc.fullName}</span>
                    {acc.adminCode && (
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white">
                        {acc.adminCode}
                      </span>
                    )}
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                      {acc.roleLabel}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                        acc.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {acc.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                    <span>Email: <strong className="font-mono">{acc.email}</strong></span>
                    <span>Username: <strong className="font-mono">{acc.username}</strong></span>
                    {acc.adminCode && (
                      <span>Code: <strong className="font-mono text-[#1E3A8A]">{acc.adminCode}</strong></span>
                    )}
                    {acc.lastLoginAt && (
                      <span>Last login: {new Date(acc.lastLoginAt).toLocaleString()}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {acc.permissions.map((perm) => (
                      <span
                        key={perm}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200"
                      >
                        {getPermLabel(perm)}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(acc)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-[#EFF6FF] text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openPasswordReset(acc)}
                    className="px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-bold text-sky-800 inline-flex items-center gap-1.5 cursor-pointer"
                    title="Generate a one-time access code without changing their password"
                  >
                    <Key className="w-3.5 h-3.5" />
                    <span>Access Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(acc)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      acc.isActive
                        ? 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800'
                        : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {acc.isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                    <span>{acc.isActive ? 'Disable' : 'Activate'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(acc)}
                    className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Super Admin: One-Time Staff Admin Access Code Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#E5E7EB] w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-base font-extrabold text-[#111827] flex items-center gap-2">
                <Key className="w-5 h-5 text-[#2563EB]" />
                <span>Admin Access Code</span>
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-1.5">
              <p>
                Account: <strong className="text-[#111827]">{resetTarget.fullName}</strong>{' '}
                <span className="font-mono text-slate-500">(@{resetTarget.username})</span>
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Generates a unique one-time login code (expires in 15 minutes) that <strong>only you (Super Admin)</strong> can use. {resetTarget.fullName}&apos;s own password will <strong>NOT</strong> be changed until they reset it themselves.
              </p>
            </div>

            {resetError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{resetError}</span>
              </div>
            )}

            {issuedCode ? (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    One-Time Code Generated
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-3 py-2 rounded-xl bg-white border border-emerald-200 font-mono text-sm font-bold text-[#111827] select-all tracking-wider">
                      {issuedCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyIssued()}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {copiedIssued ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedIssued ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  {issuedExpiresAt && (
                    <p className="text-[11px] text-emerald-800">
                      Expires at {new Date(issuedExpiresAt).toLocaleTimeString()} · Single-use only.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    disabled={redeemingCode}
                    className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRedeemAccessCode()}
                    disabled={redeemingCode}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {redeemingCode && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Open This Admin Account</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  disabled={generatingCode}
                  className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleGenerateAccessCode()}
                  disabled={generatingCode}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {generatingCode && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <Key className="w-3.5 h-3.5" />
                  <span>Generate Access Code</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
