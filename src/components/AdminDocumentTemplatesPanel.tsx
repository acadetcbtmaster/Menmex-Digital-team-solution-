import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import type { DocumentTemplateRecord, TemplateBodyBlock } from '../types/affidavit.ts';
import { DocumentPreviewModal, type PreviewDocumentState } from './DocumentPreviewModal.tsx';
import { ensureTypedBlob, triggerBlobDownload } from '../utils/fileActions.ts';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X
} from 'lucide-react';

const PLACEHOLDER_CHIPS: { token: string; label: string }[] = [
  { token: '{{full_name}}', label: 'Full Name' },
  { token: '{{first_name}}', label: 'First Name' },
  { token: '{{middle_name}}', label: 'Middle Name' },
  { token: '{{surname}}', label: 'Surname' },
  { token: '{{submission_date}}', label: 'Submission Date' },
  { token: '{{submission_date_ordinal}}', label: 'Submission Date (Ordinal)' },
  { token: '{{reference_number}}', label: 'Reference No.' },
  { token: '{{date_of_birth}}', label: 'Date of Birth' },
  { token: '{{gender}}', label: 'Gender' },
  { token: '{{marital_status}}', label: 'Marital Status' },
  { token: '{{occupation}}', label: 'Occupation' },
  { token: '{{phone_number}}', label: 'Phone' },
  { token: '{{email}}', label: 'Email' },
  { token: '{{residential_address}}', label: 'Address' },
  { token: '{{nationality}}', label: 'Nationality' },
  { token: '{{state_of_origin}}', label: 'State of Origin' },
  { token: '{{lga}}', label: 'LGA' },
  { token: '{{town_of_origin}}', label: 'Town of Origin' },
  { token: '{{id_type}}', label: 'ID Type' },
  { token: '{{id_number}}', label: 'ID Number' }
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

function makeEmptyTemplate(): DocumentTemplateRecord {
  return {
    id: 'new',
    name: '',
    description: '',
    headerBannerText: 'IN THE HIGH COURT / MENMEX DIGITAL DOCUMENTATION',
    subHeaderText: 'Official Statutory & Administrative Document',
    recipientBlock: '',
    documentTitle: 'STATUTORY DECLARATION / OFFICIAL AFFIDAVIT',
    bodyBlocks: [
      {
        id: `blk-${Date.now()}-1`,
        text: 'I, {{full_name}}, of {{residential_address}}, do hereby solemnly and sincerely declare as follows:',
        align: 'justify',
        bold: false,
        marginBottom: 10
      },
      {
        id: `blk-${Date.now()}-2`,
        text: '1. That all information provided in application reference {{reference_number}} submitted on {{submission_date}} is true and correct.',
        align: 'justify',
        bold: false,
        marginBottom: 10
      },
      {
        id: `blk-${Date.now()}-3`,
        text: 'AND I make this solemn declaration conscientiously believing the same to be true, dated this {{submission_date_ordinal}}.',
        align: 'justify',
        bold: false,
        marginBottom: 12
      }
    ],
    footerSignatureText: '_________________________\nDEPONENT\nDated: {{submission_date}}',
    fontFamily: 'Times',
    titleFontSize: 15,
    bodyFontSize: 11,
    lineGap: 4,
    marginTop: 56,
    marginRight: 56,
    marginBottom: 56,
    marginLeft: 56,
    showReferenceHeader: true,
    showSubmissionDate: true,
    fieldMappings: {},
    sampleFileName: null,
    sampleFileMime: null,
    sampleFilePath: null,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

export const AdminDocumentTemplatesPanel: React.FC = () => {
  const { authFetch } = useApp();
  const [templates, setTemplates] = useState<DocumentTemplateRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [editing, setEditing] = useState<DocumentTemplateRecord | null>(null);
  const [activeBlockIdx, setActiveBlockIdx] = useState<number>(0);
  const [mappingRows, setMappingRows] = useState<{ placeholder: string; sourceKey: string }[]>([]);
  const [uploadingSample, setUploadingSample] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<PreviewDocumentState | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DocumentTemplateRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/document-templates', {}, 'admin');
      const json = await res.json();
      if (json.success && Array.isArray(json.templates)) {
        setTemplates(json.templates);
      }
    } catch {
      showToast('error', 'Failed to load document templates.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const openEditor = (tpl: DocumentTemplateRecord) => {
    setEditing({
      ...tpl,
      bodyBlocks: (tpl.bodyBlocks || []).map((b) => ({ ...b }))
    });
    setActiveBlockIdx(0);
    setMappingRows(
      Object.entries(tpl.fieldMappings || {}).map(([placeholder, sourceKey]) => ({
        placeholder,
        sourceKey
      }))
    );
  };

  const buildMappingsObject = () => {
    const obj: Record<string, string> = {};
    for (const row of mappingRows) {
      const k = row.placeholder.replace(/[{}]/g, '').trim();
      const v = row.sourceKey.trim();
      if (k && v) obj[k] = v;
    }
    return obj;
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.name.trim().length < 2) {
      showToast('error', 'Template name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...editing,
        fieldMappings: buildMappingsObject()
      };
      const isNew = editing.id === 'new';
      const url = isNew ? '/api/admin/document-templates' : `/api/admin/document-templates/${editing.id}`;
      const res = await authFetch(
        url,
        {
          method: isNew ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast('error', json.message || 'Unable to save template.');
        return;
      }
      showToast('success', `Saved template "${json.template?.name || editing.name}".`);
      setEditing(null);
      await loadTemplates();
    } catch {
      showToast('error', 'Network error saving template.');
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewPdf = async (tpl?: DocumentTemplateRecord) => {
    const target = tpl || editing;
    if (!target) return;
    setGeneratingPreview(true);
    try {
      const payload =
        tpl && tpl.id !== 'new'
          ? { templateId: tpl.id }
          : {
              ...target,
              fieldMappings: editing ? buildMappingsObject() : target.fieldMappings
            };
      const res = await authFetch(
        '/api/admin/document-templates/preview-pdf',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        },
        'admin'
      );
      if (!res.ok) {
        showToast('error', 'Failed to generate preview PDF.');
        return;
      }
      const rawBlob = await res.blob();
      const baseName = `${(tpl?.name || editing?.name || 'Template').replace(/[^a-zA-Z0-9._ -]/g, '_')}_Preview.pdf`;
      const { blob, mime } = await ensureTypedBlob(rawBlob, 'application/pdf', baseName);
      const url = URL.createObjectURL(blob);
      setPreviewDoc((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { url, mime, name: baseName, size: blob.size };
      });
    } catch {
      showToast('error', 'Network error generating PDF preview.');
    } finally {
      setGeneratingPreview(false);
    }
  };

  const handleAccessSampleFile = async (tpl: DocumentTemplateRecord, preview = true) => {
    try {
      const res = await authFetch(
        `/api/admin/document-templates/${tpl.id}/sample-download`,
        {},
        'admin'
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        showToast('error', json.message || 'Unable to load sample file.');
        return;
      }
      const rawBlob = await res.blob();
      const fileName = tpl.sampleFileName || `${tpl.name}_sample.pdf`;
      const { blob, mime } = await ensureTypedBlob(
        rawBlob,
        res.headers.get('content-type') || tpl.sampleFileMime,
        fileName
      );
      if (preview) {
        const url = URL.createObjectURL(blob);
        setPreviewDoc((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return { url, mime, name: fileName, size: blob.size };
        });
      } else {
        triggerBlobDownload(blob, fileName, mime);
      }
    } catch {
      showToast('error', 'Network error accessing sample file.');
    }
  };

  const handleDuplicate = async (tpl: DocumentTemplateRecord) => {
    try {
      const res = await authFetch(`/api/admin/document-templates/${tpl.id}/duplicate`, { method: 'POST' }, 'admin');
      const json = await res.json();
      if (json.success) {
        showToast('success', `Duplicated "${tpl.name}".`);
        await loadTemplates();
      }
    } catch {
      showToast('error', 'Failed to duplicate template.');
    }
  };

  const handleUploadSample = async (file: File) => {
    if (!editing || editing.id === 'new') {
      showToast('error', 'Save the template first before attaching a reference sample file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('error', 'Sample file must be 5MB or smaller.');
      return;
    }
    setUploadingSample(true);
    try {
      const fileBase64 = await readFileAsBase64(file);
      const res = await authFetch(
        `/api/admin/document-templates/${editing.id}/sample-upload`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: file.name, fileBase64 })
        },
        'admin'
      );
      const json = await res.json();
      if (json.success && json.template) {
        setEditing(json.template);
        showToast('success', `Attached reference sample "${file.name}".`);
        await loadTemplates();
      } else {
        showToast('error', json.message || 'Sample upload failed.');
      }
    } catch {
      showToast('error', 'Network error uploading sample file.');
    } finally {
      setUploadingSample(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await authFetch(`/api/admin/document-templates/${deleteTarget.id}`, { method: 'DELETE' }, 'admin');
      const json = await res.json();
      if (res.ok && json.success) {
        showToast('success', json.message || 'Template deleted.');
        setDeleteTarget(null);
        await loadTemplates();
      } else {
        showToast('error', json.message || 'Cannot delete template.');
        setDeleteTarget(null);
      }
    } catch {
      showToast('error', 'Network error deleting template.');
    } finally {
      setDeleting(false);
    }
  };

  const insertTokenIntoActiveBlock = (token: string) => {
    if (!editing) return;
    const blocks = [...editing.bodyBlocks];
    if (blocks.length === 0) {
      blocks.push({
        id: `blk-${Date.now()}`,
        text: token,
        align: 'justify',
        bold: false,
        marginBottom: 10
      });
      setEditing({ ...editing, bodyBlocks: blocks });
      setActiveBlockIdx(0);
      return;
    }
    const targetIdx = Math.min(activeBlockIdx, blocks.length - 1);
    const current = blocks[targetIdx];
    blocks[targetIdx] = {
      ...current,
      text: current.text ? `${current.text}${current.text.endsWith(' ') ? '' : ' '}${token}` : token
    };
    setEditing({ ...editing, bodyBlocks: blocks });
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    if (!editing) return;
    const target = idx + dir;
    if (target < 0 || target >= editing.bodyBlocks.length) return;
    const blocks = [...editing.bodyBlocks];
    [blocks[idx], blocks[target]] = [blocks[target], blocks[idx]];
    setEditing({ ...editing, bodyBlocks: blocks });
    setActiveBlockIdx(target);
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-2 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {editing ? (
        <form
          onSubmit={handleSaveTemplate}
          className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-7 space-y-6 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="font-bold text-[#2563EB] hover:underline cursor-pointer"
            >
              ← Back to Document Templates
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={generatingPreview}
                onClick={() => handlePreviewPdf()}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#EFF6FF] border border-sky-200 text-[#2563EB] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {generatingPreview ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                <span>Live A4 PDF Preview</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#111827] mb-1">Template Name *</label>
              <input
                type="text"
                required
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g. Statutory Declaration of Age A4"
                className="w-full min-h-[42px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl font-semibold focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-bold text-[#111827] mb-1">Description</label>
              <input
                type="text"
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="Used for automated A4 affidavit PDF generation..."
                className="w-full min-h-[42px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-bold text-[#111827] mb-1">Header Banner Text</label>
              <input
                type="text"
                value={editing.headerBannerText}
                onChange={(e) => setEditing({ ...editing, headerBannerText: e.target.value })}
                placeholder="e.g. MENMEX DIGITAL SOLUTION TEAM"
                className="w-full min-h-[40px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-bold text-[#111827] mb-1">Sub-Header Line</label>
              <input
                type="text"
                value={editing.subHeaderText}
                onChange={(e) => setEditing({ ...editing, subHeaderText: e.target.value })}
                placeholder="e.g. Statutory & Educational Document Services"
                className="w-full min-h-[40px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-[#111827] mb-1">Document Main Title (Centered & Bold on PDF)</label>
              <input
                type="text"
                value={editing.documentTitle}
                onChange={(e) => setEditing({ ...editing, documentTitle: e.target.value })}
                placeholder="e.g. STATUTORY DECLARATION OF AGE"
                className="w-full min-h-[42px] px-3 py-2 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl font-bold focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-[#111827] mb-1">
                Recipient Address Block (Optional — e.g. To The Registrar, Admissions Office...)
              </label>
              <textarea
                rows={2}
                value={editing.recipientBlock}
                onChange={(e) => setEditing({ ...editing, recipientBlock: e.target.value })}
                placeholder="Leave blank if this document does not need an addressee block."
                className="w-full p-3 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
              />
            </div>
          </div>

          {/* Typography & Page Settings */}
          <div className="p-4 rounded-2xl bg-[#EFF6FF]/40 border border-[#E5E7EB] space-y-3">
            <h4 className="font-bold text-[#111827] uppercase tracking-wider">Typography & A4 Page Layout</h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Font</label>
                <select
                  value={editing.fontFamily}
                  onChange={(e) =>
                    setEditing({ ...editing, fontFamily: e.target.value === 'Helvetica' ? 'Helvetica' : 'Times' })
                  }
                  className="w-full px-2.5 py-2 bg-white border border-[#E5E7EB] rounded-xl font-semibold"
                >
                  <option value="Times">Times Serif</option>
                  <option value="Helvetica">Helvetica Sans</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Title pt</label>
                <input
                  type="number"
                  min={10}
                  max={28}
                  value={editing.titleFontSize}
                  onChange={(e) => setEditing({ ...editing, titleFontSize: Number(e.target.value || 15) })}
                  className="w-full px-2.5 py-2 bg-white border border-[#E5E7EB] rounded-xl font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Body pt</label>
                <input
                  type="number"
                  min={8}
                  max={18}
                  value={editing.bodyFontSize}
                  onChange={(e) => setEditing({ ...editing, bodyFontSize: Number(e.target.value || 11) })}
                  className="w-full px-2.5 py-2 bg-white border border-[#E5E7EB] rounded-xl font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Line Gap</label>
                <input
                  type="number"
                  min={0}
                  max={16}
                  value={editing.lineGap}
                  onChange={(e) => setEditing({ ...editing, lineGap: Number(e.target.value || 4) })}
                  className="w-full px-2.5 py-2 bg-white border border-[#E5E7EB] rounded-xl font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Top Margin</label>
                <input
                  type="number"
                  min={24}
                  max={120}
                  value={editing.marginTop}
                  onChange={(e) => setEditing({ ...editing, marginTop: Number(e.target.value || 56) })}
                  className="w-full px-2.5 py-2 bg-white border border-[#E5E7EB] rounded-xl font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Bottom</label>
                <input
                  type="number"
                  min={24}
                  max={120}
                  value={editing.marginBottom}
                  onChange={(e) => setEditing({ ...editing, marginBottom: Number(e.target.value || 56) })}
                  className="w-full px-2.5 py-2 bg-white border border-[#E5E7EB] rounded-xl font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Left</label>
                <input
                  type="number"
                  min={24}
                  max={120}
                  value={editing.marginLeft}
                  onChange={(e) => setEditing({ ...editing, marginLeft: Number(e.target.value || 56) })}
                  className="w-full px-2.5 py-2 bg-white border border-[#E5E7EB] rounded-xl font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Right</label>
                <input
                  type="number"
                  min={24}
                  max={120}
                  value={editing.marginRight}
                  onChange={(e) => setEditing({ ...editing, marginRight: Number(e.target.value || 56) })}
                  className="w-full px-2.5 py-2 bg-white border border-[#E5E7EB] rounded-xl font-mono-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 pt-1">
              <label className="inline-flex items-center gap-2 font-semibold text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.showReferenceHeader}
                  onChange={(e) => setEditing({ ...editing, showReferenceHeader: e.target.checked })}
                  className="accent-[#2563EB]"
                />
                <span>Show Application Reference Number</span>
              </label>
              <label className="inline-flex items-center gap-2 font-semibold text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.showSubmissionDate}
                  onChange={(e) => setEditing({ ...editing, showSubmissionDate: e.target.checked })}
                  className="accent-[#2563EB]"
                />
                <span>Show Customer Submission Date</span>
              </label>
              <label className="inline-flex items-center gap-2 font-semibold text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.isActive}
                  onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                  className="accent-[#2563EB]"
                />
                <span>Active Template</span>
              </label>
            </div>
          </div>

          {/* Clickable Placeholder Helper */}
          <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#111827]">
                Click any placeholder to insert into Block #{activeBlockIdx + 1} (or type any custom field key as{' '}
                <code className="font-mono text-[#2563EB]">{'{{field_key}}'}</code>):
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PLACEHOLDER_CHIPS.map((chip) => (
                <button
                  key={chip.token}
                  type="button"
                  onClick={() => insertTokenIntoActiveBlock(chip.token)}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 border border-sky-200 text-[11px] font-semibold text-[#2563EB] cursor-pointer"
                >
                  {chip.label} <span className="font-mono text-slate-400">{chip.token}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Body Paragraphs */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-[#111827] uppercase tracking-wider">
                Document Body Paragraphs ({editing.bodyBlocks.length})
              </h4>
              <button
                type="button"
                onClick={() => {
                  const nextIdx = editing.bodyBlocks.length;
                  setEditing({
                    ...editing,
                    bodyBlocks: [
                      ...editing.bodyBlocks,
                      {
                        id: `blk-${Date.now()}-${nextIdx + 1}`,
                        text: '',
                        align: 'justify',
                        bold: false,
                        marginBottom: 10
                      }
                    ]
                  });
                  setActiveBlockIdx(nextIdx);
                }}
                className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] border border-sky-200 text-[#2563EB] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Paragraph Block</span>
              </button>
            </div>

            <div className="space-y-3">
              {editing.bodyBlocks.map((blk, idx) => (
                <div
                  key={blk.id}
                  onClick={() => setActiveBlockIdx(idx)}
                  className={`p-3.5 rounded-2xl border space-y-2.5 transition-colors ${
                    activeBlockIdx === idx ? 'border-[#2563EB] bg-[#EFF6FF]/40' : 'border-[#E5E7EB] bg-slate-50/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#2563EB]">Paragraph Block #{idx + 1}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={blk.align || 'justify'}
                        onChange={(e) => {
                          const copy = [...editing.bodyBlocks];
                          copy[idx] = { ...blk, align: e.target.value as TemplateBodyBlock['align'] };
                          setEditing({ ...editing, bodyBlocks: copy });
                        }}
                        className="px-2 py-1 bg-white border border-[#E5E7EB] rounded-lg text-[11px] font-semibold"
                      >
                        <option value="justify">Justify</option>
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>

                      <label className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-[#E5E7EB] rounded-lg text-[11px] font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(blk.bold)}
                          onChange={(e) => {
                            const copy = [...editing.bodyBlocks];
                            copy[idx] = { ...blk, bold: e.target.checked };
                            setEditing({ ...editing, bodyBlocks: copy });
                          }}
                          className="accent-[#2563EB]"
                        />
                        <span>Bold</span>
                      </label>

                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveBlock(idx, -1);
                        }}
                        className="p-1 rounded-lg bg-white border border-[#E5E7EB] disabled:opacity-40 cursor-pointer"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === editing.bodyBlocks.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveBlock(idx, 1);
                        }}
                        className="p-1 rounded-lg bg-white border border-[#E5E7EB] disabled:opacity-40 cursor-pointer"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditing({
                            ...editing,
                            bodyBlocks: editing.bodyBlocks.filter((_, i) => i !== idx)
                          });
                        }}
                        className="p-1 rounded-lg bg-white border border-rose-200 text-rose-600 cursor-pointer"
                        title="Remove Block"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    value={blk.text}
                    onFocus={() => setActiveBlockIdx(idx)}
                    onChange={(e) => {
                      const copy = [...editing.bodyBlocks];
                      copy[idx] = { ...blk, text: e.target.value };
                      setEditing({ ...editing, bodyBlocks: copy });
                    }}
                    placeholder="Type paragraph copy and insert {{placeholders}}..."
                    className="w-full p-2.5 bg-white border border-[#E5E7EB] rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Footer Signature Text */}
          <div>
            <label className="block font-bold text-[#111827] mb-1">Footer / Signature Block Text</label>
            <textarea
              rows={2}
              value={editing.footerSignatureText}
              onChange={(e) => setEditing({ ...editing, footerSignatureText: e.target.value })}
              placeholder="e.g. DEPONENT SIGNATURE\nSworn on {{submission_date}}"
              className="w-full p-3 bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
            />
          </div>

          {/* Placeholder Field Mappings */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-[#E5E7EB] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-[#111827] uppercase tracking-wider">
                  Custom Placeholder Mappings (Optional)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Map a template variable name (e.g. <code className="font-mono">declarant_dob</code>) to any customer profile key or service question <code className="font-mono">fieldKey</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMappingRows((prev) => [...prev, { placeholder: '', sourceKey: '' }])}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#E5E7EB] text-[#2563EB] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Mapping</span>
              </button>
            </div>
            {mappingRows.length > 0 && (
              <div className="space-y-2">
                {mappingRows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={row.placeholder}
                      onChange={(e) => {
                        const copy = [...mappingRows];
                        copy[idx] = { ...row, placeholder: e.target.value };
                        setMappingRows(copy);
                      }}
                      placeholder="Template variable (e.g. birth_date)"
                      className="col-span-5 px-2.5 py-2 bg-white border border-[#E5E7EB] rounded-lg font-mono"
                    />
                    <span className="col-span-1 text-center text-slate-400 font-bold">→</span>
                    <input
                      type="text"
                      value={row.sourceKey}
                      onChange={(e) => {
                        const copy = [...mappingRows];
                        copy[idx] = { ...row, sourceKey: e.target.value };
                        setMappingRows(copy);
                      }}
                      placeholder="Service fieldKey or customer key (e.g. declared_dob)"
                      className="col-span-5 px-2.5 py-2 bg-white border border-[#E5E7EB] rounded-lg font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setMappingRows(mappingRows.filter((_, i) => i !== idx))}
                      className="col-span-1 flex justify-center text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Reference Sample File Upload */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
            <div>
              <strong className="text-[#111827] block">Reference Sample File (Optional)</strong>
              <span className="text-[11px] text-slate-500">
                {editing.sampleFileName
                  ? `Uploaded sample: ${editing.sampleFileName}`
                  : editing.id === 'new'
                  ? 'Save template first to upload an example PDF/image layout.'
                  : 'Upload an example PDF, JPG, or PNG layout for staff reference.'}
              </span>
            </div>
            {editing.id !== 'new' && (
              <div className="flex items-center gap-2">
                {editing.sampleFileName && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAccessSampleFile(editing, true)}
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#E5E7EB] text-[#2563EB] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview Sample</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAccessSampleFile(editing, false)}
                      className="px-3 py-1.5 rounded-xl bg-[#2563EB] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  </>
                )}
                <label className="px-3.5 py-1.5 rounded-xl bg-[#EFF6FF] border border-sky-200 text-[#2563EB] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  {uploadingSample ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>Upload Sample</span>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadSample(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-6 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Document Template</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold text-[#111827]">Document Templates & A4 PDF Designer</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Build reusable A4 PDF templates populated with customer profile data, dynamic question answers, and the customer&apos;s actual submission date.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadTemplates}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#EFF6FF] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => openEditor(makeEmptyTemplate())}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New PDF Template</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
              <span>Loading document templates...</span>
            </div>
          ) : templates.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#E5E7EB] p-8 text-center space-y-3">
              <FileText className="w-8 h-8 text-[#2563EB] mx-auto" />
              <h3 className="text-sm font-bold text-[#111827]">No Document Templates Created Yet</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Create a reusable template for declarations, affidavits, clearances, or certificates, then assign it to any service using Automatic PDF Generation.
              </p>
              <button
                type="button"
                onClick={() => openEditor(makeEmptyTemplate())}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Template</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="bg-white rounded-2xl border border-[#E5E7EB] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-[#111827]">{tpl.name}</h3>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          tpl.isActive
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-[#E5E7EB]'
                        }`}
                      >
                        {tpl.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{tpl.description || tpl.documentTitle}</p>
                    <p className="text-[11px] text-slate-500 font-mono-nums">
                      Font: {tpl.fontFamily} ({tpl.bodyFontSize}pt) · {(tpl.bodyBlocks || []).length} paragraph block(s)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E5E7EB]">
                    <button
                      type="button"
                      onClick={() => openEditor(tpl)}
                      className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePreviewPdf(tpl)}
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-xs font-semibold text-[#111827] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Preview PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(tpl)}
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-xs font-semibold text-[#111827] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                      <span>Duplicate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(tpl)}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* LIVE PDF PREVIEW MODAL */}
      <DocumentPreviewModal
        preview={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />

      {/* DELETE CONFIRM MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E5E7EB] shadow-xl space-y-4">
            <h3 className="text-base font-bold text-[#111827]">Delete Document Template?</h3>
            <p className="text-xs text-slate-600">
              Are you sure you want to delete <strong>{deleteTarget.name}</strong>? Templates currently assigned to active services cannot be deleted until detached.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Template</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
