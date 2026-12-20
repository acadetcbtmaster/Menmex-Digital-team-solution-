import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Eye,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { AutomationSettings } from '../types/index.ts';

interface EmailSetupStatus {
  provider: 'resend' | 'smtp' | 'none';
  liveSendingReady: boolean;
  activeFromAddress: string;
  replyToEmail: string | null;
  publicAppUrl: string;
  logoUrl: string;
  resetLinkExpiryMinutes: number;
  checklist: {
    RESEND_API_KEY: boolean;
    EMAIL_FROM: boolean;
    APP_URL: boolean;
    SMTP_HOST: boolean;
    SMTP_USER: boolean;
    SMTP_PASS: boolean;
    smtpReady: boolean;
  };
}

interface EmailSetupPanelProps {
  automationForm: AutomationSettings;
  onChangeAutomation: (next: AutomationSettings) => void;
  onSaveAutomation?: () => Promise<void> | void;
  isSaving?: boolean;
}

export const EmailSetupPanel: React.FC<EmailSetupPanelProps> = ({
  automationForm,
  onChangeAutomation
}) => {
  const { authFetch, data } = useApp();
  const [status, setStatus] = useState<EmailSetupStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');

  const [testTo, setTestTo] = useState(
    automationForm.notifyEmail || data?.settings?.contactDetails?.email || ''
  );
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/email-setup/status', {}, 'admin');
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        setStatus(json);
      }
    } catch {
      // keep existing status
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!testTo && automationForm.notifyEmail) {
      setTestTo(automationForm.notifyEmail);
    }
  }, [automationForm.notifyEmail, testTo]);

  const handleCopy = (label: string, value: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
      setCopiedKey(label);
      setTimeout(() => setCopiedKey((prev) => (prev === label ? null : prev)), 2000);
    }
  };

  const handleOpenPreview = async () => {
    setPreviewOpen(true);
    setPreviewLoading(true);
    try {
      const res = await authFetch(
        '/api/admin/email-setup/preview',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            resetLinkExpiryMinutes: automationForm.resetLinkExpiryMinutes || 30
          })
        },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && typeof json.html === 'string') {
        setPreviewHtml(json.html);
      } else {
        setPreviewHtml('');
      }
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSendTestReset = async () => {
    setTestFeedback(null);
    const target = testTo.trim();
    if (!target || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setTestFeedback({
        type: 'error',
        text: 'Please enter a valid email address to receive the test password-reset email.'
      });
      return;
    }
    setSendingTest(true);
    try {
      const res = await authFetch(
        '/api/admin/email-setup/test-reset',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: target })
        },
        'admin'
      );
      const json = await res.json().catch(() => null);
      if (json?.status === 'sent') {
        setTestFeedback({
          type: 'success',
          text: json.message || `Test branded email sent to ${target}. Check your inbox and spam folder.`
        });
      } else if (json?.status === 'logged') {
        setTestFeedback({
          type: 'info',
          text:
            json.message ||
            'Email generated and logged on the server. Add RESEND_API_KEY and EMAIL_FROM on Render to deliver it to live inboxes.'
        });
      } else {
        setTestFeedback({
          type: 'error',
          text: json?.message || 'Unable to send test email. Check your Render environment variables.'
        });
      }
    } catch {
      setTestFeedback({ type: 'error', text: 'Network error while sending test email.' });
    } finally {
      setSendingTest(false);
    }
  };

  const envItems = [
    {
      name: 'RESEND_API_KEY',
      ok: Boolean(status?.checklist?.RESEND_API_KEY),
      required: true,
      example: 're_xxxxxxxxxxxxxxxxx',
      desc: 'Your Resend API key from resend.com/api-keys (kept safely on the server).'
    },
    {
      name: 'EMAIL_FROM',
      ok: Boolean(status?.checklist?.EMAIL_FROM),
      required: true,
      example: 'MenMex Digital Solution Team <noreply@menmexnetwork.site>',
      desc: 'Must use your verified domain (menmexnetwork.site).'
    },
    {
      name: 'APP_URL',
      ok: Boolean(status?.checklist?.APP_URL),
      required: true,
      example: 'https://menmexnetwork.site',
      desc: 'Used to build password reset links, certificate links, and the email logo URL.'
    }
  ];

  const liveLogoSrc = '/api/brand/logo';

  return (
    <div className="bg-white rounded-2xl border border-[#DBEAFE] p-5 sm:p-7 space-y-6 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 bg-[#EFF6FF] text-[#2563EB] px-2.5 py-1 rounded-full text-[11px] font-bold border border-[#BFDBFE]">
            <KeyRound className="w-3.5 h-3.5" />
            <span>Forgotten Password &amp; Branded Email Setup</span>
          </div>
          <h3 className="text-lg font-extrabold text-[#0B1F3A] tracking-tight">
            Email Design, Logo &amp; Delivery Checklist
          </h3>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Every password reset, certificate release, delivery card, and admin alert now uses one fixed-width
            <strong> 600px MenMex branded email template</strong> with your website logo. Private API keys stay
            protected inside your server&apos;s Environment Variables on Render.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenPreview}
            className="min-h-[38px] px-3.5 py-2 bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Email Design</span>
          </button>
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading}
            className="min-h-[38px] px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Live Delivery Status Banner */}
      <div
        className={`p-4 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          status?.liveSendingReady
            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {status?.liveSendingReady ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5">
            <div className="font-bold">
              {loading
                ? 'Checking email delivery status...'
                : status?.liveSendingReady
                ? `Live email sending is active (${status.provider.toUpperCase()})`
                : 'Live email sending needs server setup on Render'}
            </div>
            <p className="text-[11px] opacity-90">
              {status?.liveSendingReady
                ? `Active sender: ${status.activeFromAddress}`
                : 'Add RESEND_API_KEY and EMAIL_FROM in Render → Your Service → Environment, then redeploy so forgotten-password emails deliver straight to registered customer inboxes.'}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
            status?.liveSendingReady
              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
              : 'bg-amber-100 text-amber-800 border border-amber-300'
          }`}
        >
          {status?.liveSendingReady ? 'Ready' : 'Setup Needed'}
        </span>
      </div>

      {/* Render Environment Checklist (read-only — NO secret input fields!) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A] uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
            <span>Where To Put Your API Key (Render Environment)</span>
          </div>
          <span className="text-[11px] text-slate-500">Secrets are never stored in the browser</span>
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          {envItems.map((item) => (
            <div
              key={item.name}
              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="text-xs font-bold text-[#0B1F3A] bg-white px-2 py-0.5 rounded border border-slate-200">
                    {item.name}
                  </code>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      item.ok
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {item.ok ? 'Configured' : 'Missing'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">{item.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(item.name, `${item.name}=${item.example}`)}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-center"
              >
                {copiedKey === item.name ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Example</span>
                  </>
                )}
              </button>
            </div>
          ))}
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Prefer Gmail / custom SMTP instead of Resend? Set{' '}
          <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">SMTP_HOST</code>,{' '}
          <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">SMTP_PORT</code> (587 or 465),{' '}
          <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">SMTP_USER</code>, and{' '}
          <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">SMTP_PASS</code> on Render — the app
          automatically falls back to SMTP whenever <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">RESEND_API_KEY</code> is empty.
          SMTP status:{' '}
          <strong className={status?.checklist?.smtpReady ? 'text-emerald-700' : 'text-slate-600'}>
            {status?.checklist?.smtpReady ? 'Configured' : 'Not set'}
          </strong>
          .
        </p>
      </div>

      {/* Editable Non-Secret Sender & Brand Settings (saved with the form below) */}
      <div className="pt-4 border-t border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-[#0B1F3A] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              <span>Sender Details &amp; Logo Branding (Saved Below)</span>
            </h4>
            <p className="text-[11px] text-slate-500">
              These non-secret settings control how your emails look and who they appear to come from. Click{' '}
              <strong>Save Automation Settings</strong> at the bottom to save changes.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
              Sender Display Name
            </label>
            <input
              type="text"
              value={automationForm.senderName || ''}
              onChange={(e) =>
                onChangeAutomation({ ...automationForm, senderName: e.target.value })
              }
              placeholder="MenMex Digital Solution Team"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
              Sender Email (Verified Domain)
            </label>
            <input
              type="email"
              value={automationForm.senderEmail || ''}
              onChange={(e) =>
                onChangeAutomation({ ...automationForm, senderEmail: e.target.value })
              }
              placeholder="noreply@menmexnetwork.site"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
              Reply-To Email (Where Customer Replies Go)
            </label>
            <input
              type="email"
              value={automationForm.replyToEmail || ''}
              onChange={(e) =>
                onChangeAutomation({ ...automationForm, replyToEmail: e.target.value })
              }
              placeholder="idrismohamed2521@gmail.com"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
              Public Website URL (For Links &amp; Logo)
            </label>
            <input
              type="url"
              value={automationForm.publicAppUrl || ''}
              onChange={(e) =>
                onChangeAutomation({ ...automationForm, publicAppUrl: e.target.value })
              }
              placeholder="https://menmexnetwork.site"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
              Password Reset Link Expiry (Minutes)
            </label>
            <input
              type="number"
              min={10}
              max={120}
              value={automationForm.resetLinkExpiryMinutes ?? 30}
              onChange={(e) =>
                onChangeAutomation({
                  ...automationForm,
                  resetLinkExpiryMinutes: Math.max(10, Math.min(120, Number(e.target.value) || 30))
                })
              }
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
            />
          </div>

          {/* Live Website Logo Used in Emails */}
          <div className="p-3 rounded-xl bg-[#EFF6FF]/60 border border-[#DBEAFE] flex items-center gap-3">
            <div className="w-16 h-12 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0 overflow-hidden">
              <img
                src={liveLogoSrc}
                alt="Website Email Logo"
                className="max-w-full max-h-full object-contain"
              />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-bold text-[#0B1F3A]">Email Header Logo (Active)</div>
              <p className="text-[11px] text-slate-600 leading-snug">
                Pulled automatically from your website logo. Update it anytime in <strong>Site Settings</strong>.
              </p>
            </div>
          </div>
        </div>

        {/* Inbox Circular Sender Avatar Tip (Gmail / Yahoo BIMI) */}
        <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] text-[#1E3A8A] leading-relaxed">
          <strong>Want your logo as the round sender picture inside Gmail &amp; Yahoo?</strong> Your logo already
          appears cleanly at the top of every email body. For the small round avatar next to the sender name in
          customer inboxes: (1) if sending from a Google/Gmail address, upload your MNX logo as that Google
          account&apos;s profile photo; (2) for <code className="bg-white/80 px-1 rounded">noreply@menmexnetwork.site</code>,
          publish a <strong>BIMI</strong> DNS record (<code className="bg-white/80 px-1 rounded">default._bimi.menmexnetwork.site</code>)
          pointing to a square SVG version of your logo alongside DMARC (<code className="bg-white/80 px-1 rounded">p=quarantine</code> or <code className="bg-white/80 px-1 rounded">p=reject</code>).
        </div>
      </div>

      {/* Send Test Branded Reset Email */}
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A]">
          <Mail className="w-4 h-4 text-[#2563EB]" />
          <span>Send Test Branded Password-Reset Email</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="email"
            value={testTo}
            onChange={(e) => setTestTo(e.target.value)}
            placeholder="your-email@gmail.com"
            className="flex-1 min-h-[42px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
          />
          <button
            type="button"
            onClick={handleSendTestReset}
            disabled={sendingTest}
            className="min-h-[42px] px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {sendingTest ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Sending Test...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Send Test Email</span>
              </>
            )}
          </button>
        </div>

        {testFeedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
              testFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : testFeedback.type === 'info'
                ? 'bg-sky-50 border-sky-200 text-sky-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {testFeedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            )}
            <span>{testFeedback.text}</span>
          </div>
        )}
      </div>

      {/* Sandboxed Email Design Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-[#0B1F3A] text-white">
              <div>
                <h4 className="text-sm font-bold">Branded Email Preview (Fixed 600px)</h4>
                <p className="text-[11px] text-blue-200">
                  Exact layout delivered to customers on Gmail, Outlook, Yahoo &amp; mobile
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 bg-[#EFF6FF] overflow-auto min-h-[480px]">
              {previewLoading ? (
                <div className="h-full flex items-center justify-center gap-2 text-xs text-slate-600 py-24">
                  <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
                  <span>Rendering branded template...</span>
                </div>
              ) : (
                <iframe
                  title="Branded Password Reset Email Preview"
                  sandbox=""
                  srcDoc={previewHtml}
                  className="w-full h-[640px] border-0 bg-[#EFF6FF]"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
