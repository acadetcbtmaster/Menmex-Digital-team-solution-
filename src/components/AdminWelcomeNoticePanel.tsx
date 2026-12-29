import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bold,
  CheckCircle2,
  CornerDownLeft,
  Eye,
  Heading2,
  List,
  ListOrdered,
  Loader2,
  Megaphone,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type {
  WelcomeNoticeContent,
  WelcomeNoticeDisplayFrequency,
  WelcomeNoticeRecord,
  WelcomeNoticeSection,
  WelcomeNoticeSectionIcon,
  WelcomeNoticeSectionKind
} from '../types/welcomeNotice.ts';
import {
  DEFAULT_WELCOME_NOTICE_CONTENT,
  cloneWelcomeNoticeContent,
  createEmptyNoticeSection
} from '../utils/welcomeNotice.ts';
import { WelcomeNoticeOverlay } from './WelcomeNoticeOverlay.tsx';

const BUTTON_TEXT_PRESETS = [
  'GOT IT – CONTINUE',
  'CLOSE NOTICE',
  'CONTINUE TO DASHBOARD'
];

const FREQUENCY_OPTIONS: {
  value: WelcomeNoticeDisplayFrequency;
  title: string;
  description: string;
}[] = [
  {
    value: 'every_visit',
    title: 'Every Visit',
    description: 'Show the welcome notice every time a user opens the website.'
  },
  {
    value: 'once_per_device',
    title: 'Once Per Browser / Device',
    description: 'Show only once until the visitor clears their browser data.'
  },
  {
    value: 'once_per_version',
    title: 'Once Per Published Update',
    description: 'Show again to everyone whenever you publish a new update.'
  }
];

const SECTION_KIND_OPTIONS: { value: WelcomeNoticeSectionKind; label: string }[] = [
  { value: 'intro', label: 'Introduction' },
  { value: 'step', label: 'Instruction Step' },
  { value: 'general', label: 'General Section' },
  { value: 'important', label: 'Important Notice' },
  { value: 'closing', label: 'Closing Message' }
];

const ICON_OPTIONS: { value: WelcomeNoticeSectionIcon; label: string }[] = [
  { value: 'layers', label: 'Layers / Brand' },
  { value: 'user-plus', label: 'Sign Up / User' },
  { value: 'layout-dashboard', label: 'Dashboard' },
  { value: 'folder-open', label: 'Folder / Category' },
  { value: 'file-check', label: 'Document Check' },
  { value: 'credit-card', label: 'Payment / Request' },
  { value: 'alert-triangle', label: 'Important Alert' },
  { value: 'check-circle', label: 'Check / Closing' },
  { value: 'shield-check', label: 'Shield / Trust' },
  { value: 'info', label: 'Information' }
];

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Not yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not yet';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export const AdminWelcomeNoticePanel: React.FC = () => {
  const { authFetch } = useApp();

  const [record, setRecord] = useState<WelcomeNoticeRecord | null>(null);
  const [draft, setDraft] = useState<WelcomeNoticeContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [togglingLive, setTogglingLive] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.message === message ? null : curr));
    }, 5000);
  };

  const loadNotice = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/welcome-notice', { method: 'GET' }, 'admin');
      const json = await res.json();
      if (!res.ok || !json.success || !json.record) {
        throw new Error(json?.message || 'Unable to load welcome notice settings.');
      }
      setRecord(json.record);
      setDraft(cloneWelcomeNoticeContent(json.record.draft));
      setHasUnsavedChanges(false);
    } catch (err: any) {
      showFeedback('error', err?.message || 'Failed to load welcome notice settings.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadNotice();
  }, [loadNotice]);

  const updateDraft = (updater: (prev: WelcomeNoticeContent) => WelcomeNoticeContent) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      setHasUnsavedChanges(true);
      return next;
    });
  };

  const updateSection = (id: string, patch: Partial<WelcomeNoticeSection>) => {
    updateDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? { ...s, ...patch } : s))
    }));
  };

  const addSection = (kind: WelcomeNoticeSectionKind = 'general') => {
    const created = createEmptyNoticeSection(kind);
    updateDraft((prev) => ({
      ...prev,
      sections: [...prev.sections, created]
    }));
  };

  const removeSection = (id: string) => {
    updateDraft((prev) => {
      if (prev.sections.length <= 1) {
        showFeedback('error', 'At least one section is required in the welcome notice.');
        return prev;
      }
      return {
        ...prev,
        sections: prev.sections.filter((s) => s.id !== id)
      };
    });
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    updateDraft((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.sections.length) return prev;
      const next = [...prev.sections];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, sections: next };
    });
  };

  const applyFormatToSection = (
    sectionId: string,
    format: 'heading' | 'bold' | 'bullet' | 'numbered' | 'linebreak'
  ) => {
    const el = textareaRefs.current[sectionId];
    if (!draft) return;
    const sec = draft.sections.find((s) => s.id === sectionId);
    if (!sec) return;

    const current = sec.body;
    const start = el ? el.selectionStart : current.length;
    const end = el ? el.selectionEnd : current.length;
    const selected = current.slice(start, end);

    let insertion = '';
    let cursorOffset = 0;

    if (format === 'bold') {
      const inner = selected || 'bold text';
      insertion = `**${inner}**`;
      cursorOffset = selected ? insertion.length : 2 + inner.length;
    } else if (format === 'heading') {
      const prefix = start > 0 && current[start - 1] !== '\n' ? '\n' : '';
      const inner = selected || 'Subheading';
      insertion = `${prefix}## ${inner}\n`;
      cursorOffset = insertion.length;
    } else if (format === 'bullet') {
      const prefix = start > 0 && current[start - 1] !== '\n' ? '\n' : '';
      const lines = (selected || 'Item one\nItem two').split('\n').map((l) => `- ${l.replace(/^[-*•]\s*/, '')}`);
      insertion = `${prefix}${lines.join('\n')}`;
      cursorOffset = insertion.length;
    } else if (format === 'numbered') {
      const prefix = start > 0 && current[start - 1] !== '\n' ? '\n' : '';
      const lines = (selected || 'First step\nSecond step').split('\n').map((l, idx) => `${idx + 1}. ${l.replace(/^\d+[.)]\s*/, '')}`);
      insertion = `${prefix}${lines.join('\n')}`;
      cursorOffset = insertion.length;
    } else {
      insertion = '\n\n';
      cursorOffset = insertion.length;
    }

    const updatedBody = current.slice(0, start) + insertion + current.slice(end);
    updateSection(sectionId, { body: updatedBody });

    window.setTimeout(() => {
      const target = textareaRefs.current[sectionId];
      if (target) {
        target.focus();
        const nextPos = start + cursorOffset;
        target.setSelectionRange(nextPos, nextPos);
      }
    }, 0);
  };

  const handleToggleLiveEnabled = async () => {
    if (!record) return;
    const nextEnabled = !record.published.enabled;
    setTogglingLive(true);
    try {
      const res = await authFetch(
        '/api/admin/welcome-notice/enabled',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: nextEnabled })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success || !json.record) {
        throw new Error(json?.message || 'Failed to update notice status.');
      }
      setRecord(json.record);
      setDraft((prev) => (prev ? { ...prev, enabled: json.record.published.enabled } : cloneWelcomeNoticeContent(json.record.draft)));
      showFeedback('success', json.message || (nextEnabled ? 'Welcome notice enabled.' : 'Welcome notice disabled.'));
    } catch (err: any) {
      showFeedback('error', err?.message || 'Could not update notice status.');
    } finally {
      setTogglingLive(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    setSavingDraft(true);
    try {
      const res = await authFetch(
        '/api/admin/welcome-notice/draft',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: draft })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success || !json.record) {
        throw new Error(json?.message || 'Failed to save draft.');
      }
      setRecord(json.record);
      setDraft(cloneWelcomeNoticeContent(json.record.draft));
      setHasUnsavedChanges(false);
      showFeedback('success', 'Draft saved. Your currently published live notice was not changed.');
    } catch (err: any) {
      showFeedback('error', err?.message || 'Could not save draft.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublish = async () => {
    if (!draft) return;
    setPublishing(true);
    try {
      const res = await authFetch(
        '/api/admin/welcome-notice/publish',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: draft })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success || !json.record) {
        throw new Error(json?.message || 'Failed to publish notice.');
      }
      setRecord(json.record);
      setDraft(cloneWelcomeNoticeContent(json.record.draft));
      setHasUnsavedChanges(false);
      showFeedback('success', json.message || 'Welcome notice published live.');
    } catch (err: any) {
      showFeedback('error', err?.message || 'Could not publish notice.');
    } finally {
      setPublishing(false);
    }
  };

  const handleResetToPublished = () => {
    if (!record) return;
    setDraft(cloneWelcomeNoticeContent(record.published));
    setHasUnsavedChanges(true);
    showFeedback('success', 'Loaded currently published content into the editor. Save draft or publish when ready.');
  };

  const handleRestoreDefaults = () => {
    setDraft((prev) => ({
      ...cloneWelcomeNoticeContent(DEFAULT_WELCOME_NOTICE_CONTENT),
      enabled: prev ? prev.enabled : true
    }));
    setHasUnsavedChanges(true);
    showFeedback('success', 'Default welcome guide loaded into the draft editor. Click Publish Notice to make it live.');
  };

  if (loading || !draft || !record) {
    return (
      <div className="bg-white rounded-2xl border border-[#E5E7EB] p-10 flex items-center justify-center gap-3 text-slate-600 text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
        <span>Loading Welcome Notice Management...</span>
      </div>
    );
  }

  const isLiveEnabled = Boolean(record.published.enabled);
  const draftDiffersFromPublished =
    hasUnsavedChanges || JSON.stringify(draft) !== JSON.stringify(record.published);

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header & Live Status Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-700">
              <Megaphone className="w-4 h-4" />
              <span>Welcome Notice Management</span>
            </div>
            <h2 className="text-xl font-bold text-[#0B1F3A] tracking-tight">
              Full-Screen Welcome &amp; Instruction Notice
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Control the official notice displayed to visitors when they open Menmex Digital Solution.
            </p>
          </div>

          {/* Live Enable / Disable Toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={isLiveEnabled}
            disabled={togglingLive}
            onClick={handleToggleLiveEnabled}
            className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-3 transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
              isLiveEnabled
                ? 'bg-sky-50 border-sky-300 text-[#0B1F3A]'
                : 'bg-slate-50 border-slate-300 text-slate-700'
            }`}
          >
            <span>{isLiveEnabled ? 'Notice Enabled' : 'Notice Disabled'}</span>
            <span
              className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                isLiveEnabled ? 'bg-sky-600 justify-end' : 'bg-slate-400 justify-start'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
            </span>
          </button>
        </div>

        {/* Unboxed Status Summary Metadata */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600">
          <span className={isLiveEnabled ? 'font-semibold text-sky-700' : 'font-semibold text-slate-600'}>
            {isLiveEnabled ? 'Live for visitors' : 'Hidden from visitors'}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="font-mono-nums">Published version {record.publishedVersion}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Last published {formatDateTime(record.publishedAt)}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>Draft saved {formatDateTime(record.draftUpdatedAt)}</span>
          {draftDiffersFromPublished && (
            <>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-semibold text-amber-700">Unpublished changes in draft</span>
            </>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Heading, Brand & Button Controls */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
        <h3 className="text-sm font-bold text-[#0B1F3A]">Header, Title &amp; Continue Button</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-slate-700">Top Brand Heading</span>
            <input
              type="text"
              value={draft.brandName}
              maxLength={120}
              onChange={(e) => updateDraft((p) => ({ ...p, brandName: e.target.value }))}
              placeholder="MENMEX DIGITAL SOLUTION TEAM"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-sky-400 text-sm text-[#0F172A] outline-none"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-slate-700">Top Brand Tagline</span>
            <input
              type="text"
              value={draft.brandTagline}
              maxLength={180}
              onChange={(e) => updateDraft((p) => ({ ...p, brandTagline: e.target.value }))}
              placeholder="Your Trusted Platform for Digital Document Services"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-sky-400 text-sm text-[#0F172A] outline-none"
            />
          </label>

          <label className="space-y-1.5 block sm:col-span-2">
            <span className="text-xs font-semibold text-slate-700">Notice Title</span>
            <input
              type="text"
              value={draft.title}
              maxLength={180}
              onChange={(e) => updateDraft((p) => ({ ...p, title: e.target.value }))}
              placeholder="WELCOME TO MENMEX DIGITAL SOLUTION"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-sky-400 text-sm text-[#0F172A] outline-none"
            />
          </label>

          <label className="space-y-1.5 block sm:col-span-2">
            <span className="text-xs font-semibold text-slate-700">Notice Subtitle</span>
            <input
              type="text"
              value={draft.subtitle}
              maxLength={300}
              onChange={(e) => updateDraft((p) => ({ ...p, subtitle: e.target.value }))}
              placeholder="Your Trusted Platform for Digital Document Services."
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-sky-400 text-sm text-[#0F172A] outline-none"
            />
          </label>

          <div className="space-y-2 sm:col-span-2">
            <label className="space-y-1.5 block">
              <span className="text-xs font-semibold text-slate-700">Notice Button Text</span>
              <input
                type="text"
                value={draft.buttonText}
                maxLength={80}
                onChange={(e) => updateDraft((p) => ({ ...p, buttonText: e.target.value }))}
                placeholder="GOT IT – CONTINUE"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-sky-400 text-sm text-[#0F172A] outline-none"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500">Quick presets:</span>
              {BUTTON_TEXT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => updateDraft((p) => ({ ...p, buttonText: preset }))}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                    draft.buttonText === preset
                      ? 'bg-sky-50 border-sky-400 text-sky-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Display Frequency Settings */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#0B1F3A]">Display Frequency</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Choose how often visitors should see the published welcome notice.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {FREQUENCY_OPTIONS.map((opt) => {
            const active = draft.displayFrequency === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateDraft((p) => ({ ...p, displayFrequency: opt.value }))}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                  active
                    ? 'bg-sky-50/80 border-sky-400 text-[#0B1F3A]'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-sky-200 hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{opt.title}</span>
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      active ? 'border-sky-600' : 'border-slate-300'
                    }`}
                  >
                    {active && <span className="w-2 h-2 rounded-full bg-sky-600" />}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600">{opt.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-Section Content Editor */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0B1F3A]">Notice Content &amp; Sections</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Supports headings (##), bold text (**text**), bullet points (-), numbered steps (1.), and line breaks.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => addSection('step')}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Step</span>
            </button>
            <button
              type="button"
              onClick={() => addSection('general')}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Section</span>
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {draft.sections.map((section, idx) => (
            <div
              key={section.id}
              className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3.5"
            >
              {/* Section Row Header & Reorder Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                <div className="text-xs font-bold text-[#0B1F3A] font-mono-nums">
                  Section {idx + 1}
                  <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                  <span className="font-sans font-medium text-slate-500">
                    {SECTION_KIND_OPTIONS.find((k) => k.value === section.kind)?.label || 'General'}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSection(idx, -1)}
                    title="Move section up"
                    aria-label="Move section up"
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center cursor-pointer disabled:opacity-40"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draft.sections.length - 1}
                    onClick={() => moveSection(idx, 1)}
                    title="Move section down"
                    aria-label="Move section down"
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center cursor-pointer disabled:opacity-40"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSection(section.id)}
                    title="Remove section"
                    aria-label="Remove section"
                    className="w-8 h-8 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-slate-600">Section Type</span>
                  <select
                    value={section.kind}
                    onChange={(e) =>
                      updateSection(section.id, { kind: e.target.value as WelcomeNoticeSectionKind })
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-[#0F172A] outline-none focus:border-sky-400"
                  >
                    {SECTION_KIND_OPTIONS.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-slate-600">Icon</span>
                  <select
                    value={section.icon}
                    onChange={(e) =>
                      updateSection(section.id, { icon: e.target.value as WelcomeNoticeSectionIcon })
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-[#0F172A] outline-none focus:border-sky-400"
                  >
                    {ICON_OPTIONS.map((ic) => (
                      <option key={ic.value} value={ic.value}>
                        {ic.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-slate-600">Label (Optional)</span>
                  <input
                    type="text"
                    value={section.stepLabel || ''}
                    maxLength={60}
                    onChange={(e) => updateSection(section.id, { stepLabel: e.target.value })}
                    placeholder="e.g. Step 1"
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-[#0F172A] outline-none focus:border-sky-400"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-[11px] font-semibold text-slate-600">Section Heading</span>
                <input
                  type="text"
                  value={section.heading}
                  maxLength={180}
                  onChange={(e) => updateSection(section.id, { heading: e.target.value })}
                  placeholder="Section heading"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-[#0F172A] outline-none focus:border-sky-400"
                />
              </label>

              {/* Formatting Toolbar + Large Textarea */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">Content Editor</span>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => applyFormatToSection(section.id, 'heading')}
                      title="Insert heading"
                      className="px-2 py-1 rounded-md bg-white hover:bg-sky-50 border border-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Heading2 className="w-3.5 h-3.5" />
                      <span>Heading</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFormatToSection(section.id, 'bold')}
                      title="Bold text"
                      className="px-2 py-1 rounded-md bg-white hover:bg-sky-50 border border-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Bold className="w-3.5 h-3.5" />
                      <span>Bold</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFormatToSection(section.id, 'bullet')}
                      title="Insert bullet points"
                      className="px-2 py-1 rounded-md bg-white hover:bg-sky-50 border border-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <List className="w-3.5 h-3.5" />
                      <span>Bullets</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFormatToSection(section.id, 'numbered')}
                      title="Insert numbered list"
                      className="px-2 py-1 rounded-md bg-white hover:bg-sky-50 border border-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ListOrdered className="w-3.5 h-3.5" />
                      <span>Numbers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFormatToSection(section.id, 'linebreak')}
                      title="Insert blank line break"
                      className="px-2 py-1 rounded-md bg-white hover:bg-sky-50 border border-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CornerDownLeft className="w-3.5 h-3.5" />
                      <span>Break</span>
                    </button>
                  </div>
                </div>
                <textarea
                  ref={(el) => {
                    textareaRefs.current[section.id] = el;
                  }}
                  rows={5}
                  value={section.body}
                  maxLength={8000}
                  onChange={(e) => updateSection(section.id, { body: e.target.value })}
                  placeholder="Write your notice instructions here..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-[#0F172A] leading-relaxed outline-none focus:border-sky-400 resize-y min-h-[120px]"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Save, Preview & Publish Action Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-sky-50 border border-sky-300 text-[#0B1F3A] text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-4 h-4 text-sky-600" />
            <span>PREVIEW NOTICE</span>
          </button>

          <button
            type="button"
            disabled={savingDraft || publishing}
            onClick={handleSaveDraft}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {savingDraft ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{savingDraft ? 'Saving Draft...' : 'SAVE DRAFT'}</span>
          </button>

          <button
            type="button"
            disabled={publishing || savingDraft}
            onClick={handlePublish}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] hover:from-[#0369A1] hover:to-[#0284C7] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{publishing ? 'Publishing...' : 'PUBLISH NOTICE'}</span>
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs">
          <button
            type="button"
            onClick={handleResetToPublished}
            className="text-slate-600 hover:text-sky-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Load published version into draft</span>
          </button>
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="text-slate-600 hover:text-sky-700 font-semibold cursor-pointer"
          >
            Restore default Menmex guide into draft
          </button>
        </div>
      </div>

      {/* Live Preview Overlay */}
      {previewOpen && (
        <WelcomeNoticeOverlay
          notice={draft}
          publishedVersion={record.publishedVersion}
          isPreview={true}
          onDismiss={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
};
