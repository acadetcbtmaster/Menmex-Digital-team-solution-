import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Mail,
  MessageCircle
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  DEFAULT_STATUS_MESSAGE_TEMPLATES,
  renderStatusMessageTemplate,
  resolveStatusMessageCategory,
  type StatusMessageCategory,
  type StatusMessageTemplate
} from '../types/statusMessages.ts';
import {
  buildWhatsAppChatUrl,
  formatWhatsAppForStorage,
  isValidWhatsAppNumber
} from '../utils/whatsapp.ts';

interface StatusMessageQuickSendProps {
  customerName: string;
  serviceTitle: string;
  referenceNumber: string;
  currentStatus: string;
  whatsappNumber?: string | null;
  customerEmail?: string | null;
  defaultNote?: string | null;
}

// Lightweight in-memory cache so opening multiple applications stays instant
let cachedTemplates: StatusMessageTemplate[] | null = null;

export const StatusMessageQuickSend: React.FC<StatusMessageQuickSendProps> = ({
  customerName,
  serviceTitle,
  referenceNumber,
  currentStatus,
  whatsappNumber,
  customerEmail,
  defaultNote
}) => {
  const { authFetch, adminUser } = useApp();
  const [templates, setTemplates] = useState<StatusMessageTemplate[]>(
    cachedTemplates || DEFAULT_STATUS_MESSAGE_TEMPLATES
  );
  const [selectedCategory, setSelectedCategory] = useState<StatusMessageCategory>(() =>
    resolveStatusMessageCategory(currentStatus)
  );
  const [note, setNote] = useState(defaultNote || '');
  const [expanded, setExpanded] = useState(false);
  const [customBody, setCustomBody] = useState('');
  const [hasManualEdit, setHasManualEdit] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setSelectedCategory(resolveStatusMessageCategory(currentStatus));
    setHasManualEdit(false);
  }, [currentStatus, referenceNumber]);

  useEffect(() => {
    setNote(defaultNote || '');
  }, [defaultNote, referenceNumber]);

  useEffect(() => {
    let mounted = true;
    authFetch('/api/admin/status-messages', {}, 'admin')
      .then((res) => res.json())
      .then((json) => {
        if (mounted && json?.success && Array.isArray(json.templates)) {
          cachedTemplates = json.templates;
          setTemplates(json.templates);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [authFetch]);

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

  const activeTemplate = useMemo(
    () => templates.find((t) => t.category === selectedCategory) || templates[0],
    [templates, selectedCategory]
  );

  const autoSubject = useMemo(
    () =>
      renderStatusMessageTemplate(activeTemplate.emailSubject, {
        customerName,
        serviceTitle,
        referenceNumber,
        status: activeTemplate.label,
        note,
        actor
      }),
    [activeTemplate, customerName, serviceTitle, referenceNumber, note, actor]
  );

  const autoBody = useMemo(
    () =>
      renderStatusMessageTemplate(activeTemplate.messageBody, {
        customerName,
        serviceTitle,
        referenceNumber,
        status: activeTemplate.label,
        note,
        actor
      }),
    [activeTemplate, customerName, serviceTitle, referenceNumber, note, actor]
  );

  const effectiveBody = hasManualEdit ? customBody : autoBody;

  const rawWa = String(whatsappNumber || '').trim();
  const waValid = Boolean(rawWa && isValidWhatsAppNumber(rawWa));
  const waFormatted = waValid ? formatWhatsAppForStorage(rawWa) : '';
  const waHref = waValid ? buildWhatsAppChatUrl(rawWa, effectiveBody) : null;

  const cleanEmail = String(customerEmail || '').trim();
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);

  const handleSelectCategory = (cat: StatusMessageCategory) => {
    setSelectedCategory(cat);
    setHasManualEdit(false);
    setEmailFeedback(null);
  };

  const handleSendEmail = async () => {
    if (!emailValid) return;
    setSendingEmail(true);
    setEmailFeedback(null);
    try {
      const res = await authFetch(
        '/api/admin/status-messages/send-email',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: cleanEmail,
            subject: autoSubject,
            messageBody: effectiveBody,
            statusLabel: activeTemplate.label,
            serviceTitle,
            referenceNumber,
            category: activeTemplate.category
          })
        },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setEmailFeedback({ type: 'error', text: json?.message || 'Unable to send email.' });
        return;
      }
      setEmailFeedback({ type: 'success', text: json.message || `Email sent to ${cleanEmail}.` });
    } catch {
      setEmailFeedback({ type: 'error', text: 'Network error sending email.' });
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 sm:p-4 space-y-3">
      {/* Header Row: Contact info + primary buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
              Send Status Message
            </span>
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${activeTemplate.badgeClass}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${activeTemplate.dotClass}`} />
              {activeTemplate.label}
            </span>
          </div>
          <div className="text-xs text-slate-700 flex flex-wrap gap-x-3 gap-y-0.5">
            <span>
              WhatsApp:{' '}
              <strong className="font-mono text-[#111827]">
                {waValid ? waFormatted : 'Not provided'}
              </strong>
            </span>
            <span>
              Email:{' '}
              <strong className="font-mono text-[#111827]">
                {emailValid ? cleanEmail : 'Not provided'}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Send WhatsApp</span>
            </a>
          )}
          {emailValid && (
            <button
              type="button"
              onClick={handleSendEmail}
              disabled={sendingEmail}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {sendingEmail ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Mail className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Send Email</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!expanded && !hasManualEdit) setCustomBody(autoBody);
              setExpanded((prev) => !prev);
            }}
            className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{expanded ? 'Hide' : 'Edit Message'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-1.5">
        {templates.map((tpl) => {
          const active = tpl.category === selectedCategory;
          return (
            <button
              key={tpl.category}
              type="button"
              onClick={() => handleSelectCategory(tpl.category)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                active
                  ? `${tpl.badgeClass} ring-1 ring-[#2563EB]/30`
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${tpl.dotClass}`} />
              <span>{tpl.label}</span>
            </button>
          );
        })}
      </div>

      {emailFeedback && (
        <div
          className={`p-2.5 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
            emailFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {emailFeedback.type === 'success' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          )}
          <span>{emailFeedback.text}</span>
        </div>
      )}

      {/* Expandable Editable Message Body */}
      {expanded && (
        <div className="space-y-2.5 pt-2 border-t border-slate-200 text-xs">
          <div>
            <label className="block font-bold text-slate-600 mb-1">Optional Note / Reason</label>
            <input
              type="text"
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setHasManualEdit(false);
              }}
              placeholder="e.g. Please upload a clearer passport photograph..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:border-[#2563EB] focus:outline-hidden"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-600">Message Preview (editable before sending)</label>
              {hasManualEdit && (
                <button
                  type="button"
                  onClick={() => setHasManualEdit(false)}
                  className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Reset to template
                </button>
              )}
            </div>
            <textarea
              rows={6}
              value={effectiveBody}
              onChange={(e) => {
                setCustomBody(e.target.value);
                setHasManualEdit(true);
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white leading-relaxed focus:border-[#2563EB] focus:outline-hidden"
            />
          </div>
        </div>
      )}
    </div>
  );
};
