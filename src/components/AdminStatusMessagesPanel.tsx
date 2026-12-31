import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  MessageCircle,
  RotateCcw,
  Save,
  Send
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  DEFAULT_STATUS_MESSAGE_TEMPLATES,
  STATUS_MESSAGE_PLACEHOLDERS,
  renderStatusMessageTemplate,
  type StatusMessageCategory,
  type StatusMessageTemplate
} from '../types/statusMessages.ts';
import {
  buildWhatsAppChatUrl,
  formatWhatsAppForStorage,
  isValidWhatsAppNumber
} from '../utils/whatsapp.ts';

export const AdminStatusMessagesPanel: React.FC = () => {
  const { authFetch, adminUser } = useApp();
  const [templates, setTemplates] = useState<StatusMessageTemplate[]>(
    DEFAULT_STATUS_MESSAGE_TEMPLATES.map((t) => ({ ...t }))
  );
  const [activeCategory, setActiveCategory] = useState<StatusMessageCategory>('processing');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Direct Quick-Send tester / ad-hoc dispatcher
  const [quickName, setQuickName] = useState('');
  const [quickService, setQuickService] = useState('');
  const [quickRef, setQuickRef] = useState('');
  const [quickNote, setQuickNote] = useState('');
  const [quickWhatsApp, setQuickWhatsApp] = useState('');
  const [quickEmail, setQuickEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const actor = useMemo(() => {
    if (!adminUser) return undefined;
    const strictIsSuper = Boolean(
      adminUser.id === 'admin' ||
        (!adminUser.id && adminUser.isSuperAdmin === true && adminUser.adminRole === 'super_admin')
    );
    return {
      id: adminUser.id || (strictIsSuper ? 'admin' : ''),
      username: adminUser.username || '',
      name: adminUser.name,
      roleLabel: strictIsSuper
        ? 'Super Admin (Founder & CEO)'
        : adminUser.roleLabel || adminUser.role || 'Admin',
      adminCode: strictIsSuper
        ? adminUser.adminCode || 'SA-001'
        : adminUser.adminCode || '',
      isSuperAdmin: strictIsSuper
    };
  }, [adminUser]);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/status-messages', {}, 'admin');
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && Array.isArray(json.templates)) {
        setTemplates(json.templates);
      }
    } catch {
      setFeedback({ type: 'error', text: 'Could not load saved status message templates.' });
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.category === activeCategory) || templates[0],
    [templates, activeCategory]
  );

  const updateActiveField = (field: 'emailSubject' | 'messageBody', value: string) => {
    setTemplates((prev) =>
      prev.map((t) => (t.category === activeCategory ? { ...t, [field]: value } : t))
    );
  };

  const insertPlaceholder = (token: string) => {
    updateActiveField('messageBody', `${activeTemplate.messageBody}${activeTemplate.messageBody.endsWith(' ') || activeTemplate.messageBody.endsWith('\n') ? '' : ' '}${token}`);
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await authFetch(
        '/api/admin/status-messages',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ templates })
        },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({ type: 'error', text: json?.message || 'Unable to save templates.' });
        return;
      }
      if (Array.isArray(json.templates)) setTemplates(json.templates);
      setFeedback({ type: 'success', text: json.message || 'Status message templates saved.' });
    } catch {
      setFeedback({ type: 'error', text: 'Network error saving templates.' });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Reset all status message templates back to the default corporate wording?')) return;
    setResetting(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/status-messages/reset', { method: 'POST' }, 'admin');
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({ type: 'error', text: json?.message || 'Unable to reset templates.' });
        return;
      }
      if (Array.isArray(json.templates)) setTemplates(json.templates);
      setFeedback({ type: 'success', text: 'All status message templates restored to defaults.' });
    } catch {
      setFeedback({ type: 'error', text: 'Network error resetting templates.' });
    } finally {
      setResetting(false);
    }
  };

  const previewSubject = useMemo(
    () =>
      renderStatusMessageTemplate(activeTemplate.emailSubject, {
        customerName: quickName || 'Amina Bello',
        serviceTitle: quickService || 'Parent/Guardian Attestation Letter',
        referenceNumber: quickRef || 'MNX-2026-1042',
        status: activeTemplate.label,
        note: quickNote,
        actor
      }),
    [activeTemplate, quickName, quickService, quickRef, quickNote, actor]
  );

  const previewBody = useMemo(
    () =>
      renderStatusMessageTemplate(activeTemplate.messageBody, {
        customerName: quickName || 'Amina Bello',
        serviceTitle: quickService || 'Parent/Guardian Attestation Letter',
        referenceNumber: quickRef || 'MNX-2026-1042',
        status: activeTemplate.label,
        note: quickNote,
        actor
      }),
    [activeTemplate, quickName, quickService, quickRef, quickNote, actor]
  );

  const waHref = useMemo(() => {
    if (!quickWhatsApp.trim() || !isValidWhatsAppNumber(quickWhatsApp)) return null;
    return buildWhatsAppChatUrl(quickWhatsApp, previewBody);
  }, [quickWhatsApp, previewBody]);

  const handleSendDirectEmail = async () => {
    setFeedback(null);
    const to = quickEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      setFeedback({ type: 'error', text: 'Enter a valid recipient email address first.' });
      return;
    }
    setSendingEmail(true);
    try {
      const res = await authFetch(
        '/api/admin/status-messages/send-email',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to,
            subject: previewSubject,
            messageBody: previewBody,
            statusLabel: activeTemplate.label,
            serviceTitle: quickService || undefined,
            referenceNumber: quickRef || undefined,
            category: activeTemplate.category
          })
        },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({ type: 'error', text: json?.message || 'Could not send email.' });
        return;
      }
      setFeedback({ type: 'success', text: json.message || `Email sent to ${to}.` });
    } catch {
      setFeedback({ type: 'error', text: 'Network error sending email.' });
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#111827] flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-emerald-600" />
            <span>Status Messages (WhatsApp &amp; Email)</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Customize the exact message sent for each request status (New, Processing, Required Review, Approved, Completed, Rejected) and send directly to any applicant via WhatsApp or Email.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            disabled={resetting || loading}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {resetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save All Templates</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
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

      {/* Category Selector */}
      <div className="flex flex-wrap gap-2">
        {templates.map((tpl) => {
          const isActive = tpl.category === activeCategory;
          return (
            <button
              key={tpl.category}
              type="button"
              onClick={() => setActiveCategory(tpl.category)}
              className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-all ${
                isActive
                  ? `${tpl.badgeClass} ring-2 ring-[#2563EB]/30 shadow-xs`
                  : 'bg-white border-[#E5E7EB] text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${tpl.dotClass}`} />
              <span>{tpl.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-[#E5E7EB] p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
          <span>Loading templates...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Template Editor */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${activeTemplate.dotClass}`} />
                  <h3 className="text-base font-extrabold text-[#111827]">{activeTemplate.label} Message</h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{activeTemplate.description}</p>
              </div>
              {activeTemplate.updatedAt && (
                <span className="text-[10px] text-slate-400 shrink-0">
                  Updated {new Date(activeTemplate.updatedAt).toLocaleDateString()}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Email Subject Line</label>
              <input
                type="text"
                value={activeTemplate.emailSubject}
                onChange={(e) => updateActiveField('emailSubject', e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 border border-slate-300 rounded-xl text-xs focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                WhatsApp &amp; Email Message Template
              </label>
              <textarea
                rows={10}
                value={activeTemplate.messageBody}
                onChange={(e) => updateActiveField('messageBody', e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs leading-relaxed focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                Click a Placeholder to Insert
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_MESSAGE_PLACEHOLDERS.map((p) => (
                  <button
                    key={p.token}
                    type="button"
                    onClick={() => insertPlaceholder(p.token)}
                    title={p.description}
                    className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] hover:bg-blue-100 text-[#1E3A8A] border border-sky-200 text-[11px] font-mono font-semibold cursor-pointer"
                  >
                    {p.token}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Preview & Direct Send */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-extrabold text-[#111827] flex items-center gap-2">
                  <Send className="w-4 h-4 text-[#2563EB]" />
                  <span>Direct Send &amp; Live Preview</span>
                </h3>
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${activeTemplate.badgeClass}`}>
                  {activeTemplate.label}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <input
                  type="text"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  placeholder="Applicant Name"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
                <input
                  type="text"
                  value={quickRef}
                  onChange={(e) => setQuickRef(e.target.value)}
                  placeholder="Ref No. (e.g. MNX-2026-1042)"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
                <input
                  type="text"
                  value={quickService}
                  onChange={(e) => setQuickService(e.target.value)}
                  placeholder="Service Title"
                  className="w-full sm:col-span-2 px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
                <input
                  type="text"
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  placeholder="Optional custom note / reason"
                  className="w-full sm:col-span-2 px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-[11px] font-bold text-slate-500">
                  Subject: <span className="text-[#111827]">{previewSubject}</span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 leading-relaxed max-h-[240px] overflow-y-auto">
                  {previewBody}
                </pre>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Recipient WhatsApp Number</label>
                  <input
                    type="tel"
                    value={quickWhatsApp}
                    onChange={(e) => setQuickWhatsApp(e.target.value)}
                    placeholder="e.g. +2348012345678 or 08012345678"
                    className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl font-mono focus:border-emerald-600 focus:outline-hidden"
                  />
                  {quickWhatsApp.trim() && isValidWhatsAppNumber(quickWhatsApp) && (
                    <span className="text-[10px] text-emerald-700 mt-0.5 block">
                      Will open WhatsApp for: {formatWhatsAppForStorage(quickWhatsApp)}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Recipient Email Address</label>
                  <input
                    type="email"
                    value={quickEmail}
                    onChange={(e) => setQuickEmail(e.target.value)}
                    placeholder="applicant@example.com"
                    className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Send via WhatsApp</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-200 text-slate-500 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-not-allowed"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Enter WhatsApp No.</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSendDirectEmail}
                    disabled={sendingEmail || !quickEmail.trim()}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {sendingEmail ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Mail className="w-4 h-4 shrink-0" />
                    )}
                    <span>Send via Email</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
