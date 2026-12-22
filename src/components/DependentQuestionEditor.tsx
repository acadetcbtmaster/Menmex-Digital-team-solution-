import React, { useMemo, useState } from 'react';
import { Link2, Plus, Trash2, AlertTriangle, ChevronDown, ChevronUp, GitBranch } from 'lucide-react';
import type { AffidavitFieldConfig, DependentFieldConfig } from '../types/affidavit.ts';
import {
  formatOptionsMapAsBulkText,
  getAllProducedOptions,
  getDependencyChainLabels,
  isOptionFieldType,
  parseBulkTextToOptionsMap,
  wouldCreateCycle
} from '../utils/dependentFields.ts';

interface DependentQuestionEditorProps {
  field: AffidavitFieldConfig;
  fieldIndex: number;
  allFields: AffidavitFieldConfig[];
  onChange: (nextField: AffidavitFieldConfig) => void;
}

export const DependentQuestionEditor: React.FC<DependentQuestionEditorProps> = ({
  field,
  fieldIndex,
  allFields,
  onChange
}) => {
  const [newParentKeyInput, setNewParentKeyInput] = useState('');
  const [showBulkEditor, setShowBulkEditor] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkAppliedMsg, setBulkAppliedMsg] = useState<string | null>(null);

  const depConfig: DependentFieldConfig = useMemo(() => {
    const existing = field.validationRules?.dependentConfig;
    return {
      enabled: Boolean(existing?.enabled),
      parentFieldKey: existing?.parentFieldKey || '',
      inactiveMode: existing?.inactiveMode === 'hide' ? 'hide' : 'disable',
      optionsByParentValue: existing?.optionsByParentValue ? { ...existing.optionsByParentValue } : {},
      showForParentValues: Array.isArray(existing?.showForParentValues) ? [...existing.showForParentValues] : []
    };
  }, [field.validationRules?.dependentConfig]);

  const eligibleParents = useMemo(() => {
    return allFields
      .map((f, idx) => ({ field: f, index: idx }))
      .filter(({ field: candidate }) => {
        if (candidate.id === field.id) return false;
        if (candidate.fieldKey === field.fieldKey) return false;
        if (wouldCreateCycle(allFields, field.fieldKey, candidate.fieldKey)) return false;
        return true;
      });
  }, [allFields, field.id, field.fieldKey]);

  const selectedParentInfo = useMemo(() => {
    if (!depConfig.parentFieldKey) return null;
    const idx = allFields.findIndex((f) => f.fieldKey === depConfig.parentFieldKey);
    if (idx === -1) return null;
    return { field: allFields[idx], index: idx };
  }, [allFields, depConfig.parentFieldKey]);

  const isOptionChild = isOptionFieldType(field.fieldType);

  const parentProducedOptions = useMemo(() => {
    if (!selectedParentInfo) return [];
    return getAllProducedOptions(selectedParentInfo.field);
  }, [selectedParentInfo]);

  const allMappedParentKeys = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const push = (val: string) => {
      const clean = val.trim();
      if (!clean) return;
      const low = clean.toLowerCase();
      if (seen.has(low)) return;
      seen.add(low);
      list.push(clean);
    };
    for (const opt of parentProducedOptions) push(opt);
    for (const k of Object.keys(depConfig.optionsByParentValue || {})) push(k);
    return list;
  }, [parentProducedOptions, depConfig.optionsByParentValue]);

  const updateDependent = (patch: Partial<DependentFieldConfig>) => {
    const nextDep: DependentFieldConfig = {
      ...depConfig,
      ...patch
    };
    onChange({
      ...field,
      validationRules: {
        ...(field.validationRules || {}),
        dependentConfig: nextDep
      }
    });
  };

  const handleToggleEnabled = () => {
    const nextEnabled = !depConfig.enabled;
    const defaultParent =
      nextEnabled && !depConfig.parentFieldKey
        ? eligibleParents.find((p) => p.index < fieldIndex)?.field.fieldKey || eligibleParents[0]?.field.fieldKey || ''
        : depConfig.parentFieldKey;
    updateDependent({
      enabled: nextEnabled,
      parentFieldKey: defaultParent
    });
  };

  const getMappedArrayForParentKey = (parentKey: string): string[] => {
    const map = depConfig.optionsByParentValue || {};
    if (map[parentKey]) return map[parentKey];
    const matchEntry = Object.entries(map).find(([k]) => k.toLowerCase() === parentKey.toLowerCase());
    return matchEntry ? matchEntry[1] : [];
  };

  const setMappedOptionsForParentKey = (parentKey: string, rawCsv: string) => {
    const nextMap: Record<string, string[]> = { ...(depConfig.optionsByParentValue || {}) };
    // Remove case-insensitive duplicate key before setting
    for (const existingKey of Object.keys(nextMap)) {
      if (existingKey !== parentKey && existingKey.toLowerCase() === parentKey.toLowerCase()) {
        delete nextMap[existingKey];
      }
    }
    const items = rawCsv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    nextMap[parentKey] = items;
    updateDependent({ optionsByParentValue: nextMap });
  };

  const removeMappedParentKey = (parentKey: string) => {
    const nextMap: Record<string, string[]> = { ...(depConfig.optionsByParentValue || {}) };
    for (const existingKey of Object.keys(nextMap)) {
      if (existingKey.toLowerCase() === parentKey.toLowerCase()) {
        delete nextMap[existingKey];
      }
    }
    updateDependent({ optionsByParentValue: nextMap });
  };

  const handleAddCustomParentKey = () => {
    const clean = newParentKeyInput.trim();
    if (!clean) return;
    const nextMap: Record<string, string[]> = { ...(depConfig.optionsByParentValue || {}) };
    if (!Object.keys(nextMap).some((k) => k.toLowerCase() === clean.toLowerCase())) {
      nextMap[clean] = [];
      updateDependent({ optionsByParentValue: nextMap });
    }
    setNewParentKeyInput('');
  };

  const handleOpenBulk = () => {
    if (!showBulkEditor) {
      setBulkText(formatOptionsMapAsBulkText(depConfig.optionsByParentValue));
      setBulkAppliedMsg(null);
    }
    setShowBulkEditor((prev) => !prev);
  };

  const handleApplyBulk = () => {
    const parsed = parseBulkTextToOptionsMap(bulkText);
    const count = Object.keys(parsed).length;
    updateDependent({ optionsByParentValue: parsed });
    setBulkAppliedMsg(
      count > 0
        ? `Applied mappings for ${count} parent value${count === 1 ? '' : 's'}.`
        : 'No valid lines found. Use format: Parent Value: Option A, Option B'
    );
  };

  const chainLabels = depConfig.enabled && selectedParentInfo ? getDependencyChainLabels(field, allFields) : [];

  return (
    <div className="pt-2 border-t border-[#E5E7EB]/80 space-y-3">
      {/* Header & ON/OFF Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              depConfig.enabled ? 'bg-[#2563EB] text-white' : 'bg-slate-200 text-slate-600'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#111827] leading-tight">Link to Another Question</div>
            <div className="text-[11px] text-slate-500">
              Show or filter this question based on another question&apos;s answer (multi-level supported).
            </div>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={depConfig.enabled}
          aria-label={`Link "${field.label}" to another question`}
          onClick={handleToggleEnabled}
          className={`min-h-[34px] px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer shrink-0 ${
            depConfig.enabled
              ? 'bg-[#2563EB] text-white border-[#2563EB]'
              : 'bg-white text-slate-600 border-[#E5E7EB] hover:border-slate-300'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${depConfig.enabled ? 'bg-white' : 'bg-slate-400'}`}
          />
          <span>{depConfig.enabled ? 'ON' : 'OFF'}</span>
        </button>
      </div>

      {/* Expanded Settings when ON */}
      {depConfig.enabled && (
        <div className="p-3.5 rounded-xl bg-white border border-sky-200/80 space-y-3">
          {eligibleParents.length === 0 ? (
            <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5 flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Add at least one other question in this service before linking.</span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Parent Question (controls this field)
                  </label>
                  <select
                    value={depConfig.parentFieldKey}
                    onChange={(e) => updateDependent({ parentFieldKey: e.target.value })}
                    className="w-full min-h-[38px] px-2.5 py-1.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs font-semibold text-[#111827] focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  >
                    <option value="">Select parent question...</option>
                    {eligibleParents.map(({ field: p, index: pIdx }) => (
                      <option key={p.id} value={p.fieldKey}>
                        #{pIdx + 1} · {p.label} ({p.fieldType})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Before Parent Is Selected
                  </label>
                  <select
                    value={depConfig.inactiveMode || 'disable'}
                    onChange={(e) =>
                      updateDependent({
                        inactiveMode: e.target.value === 'hide' ? 'hide' : 'disable'
                      })
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-xs font-semibold text-[#111827] focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  >
                    <option value="disable">Show disabled (Recommended)</option>
                    <option value="hide">Hide completely until selected</option>
                  </select>
                </div>
              </div>

              {selectedParentInfo && selectedParentInfo.index > fieldIndex && (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Tip: Parent question &ldquo;{selectedParentInfo.field.label}&rdquo; is currently placed below this
                    question. Consider moving it above for a smoother user flow.
                  </span>
                </div>
              )}

              {depConfig.parentFieldKey && !selectedParentInfo && (
                <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    The selected parent question key (<code className="font-mono">{depConfig.parentFieldKey}</code>) no
                    longer exists. Please choose another parent question.
                  </span>
                </div>
              )}

              {chainLabels.length >= 2 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-[#EFF6FF] text-[#1D4ED8] border border-sky-200 rounded-lg px-2.5 py-1.5 font-semibold">
                  <GitBranch className="w-3.5 h-3.5 shrink-0" />
                  <span>Chain:</span>
                  <span>{chainLabels.join(' → ')}</span>
                </div>
              )}

              {/* Option-based child field: configure choices per parent value */}
              {selectedParentInfo && isOptionChild && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold text-[#111827]">
                        Available Options per &ldquo;{selectedParentInfo.field.label}&rdquo; Selection
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Enter comma-separated choices for each parent value. Changes reset this field automatically.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenBulk}
                      className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-sky-200 text-[#2563EB] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{showBulkEditor ? 'Close Bulk Editor' : 'Bulk Paste Mapping'}</span>
                      {showBulkEditor ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>

                  {showBulkEditor && (
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-[#E5E7EB] space-y-2">
                      <label className="text-[11px] text-slate-600 block">
                        One parent value per line using <code className="font-mono">Parent Value: Option 1, Option 2, Option 3</code>
                      </label>
                      <textarea
                        rows={5}
                        value={bulkText}
                        onChange={(e) => setBulkText(e.target.value)}
                        placeholder={'Enugu: Igbo-Etiti, Nsukka, Enugu North\nLagos: Ikeja, Alimosho, Eti-Osa'}
                        className="w-full px-2.5 py-2 bg-white border border-[#E5E7EB] rounded-lg text-[11px] font-mono focus:border-[#2563EB] focus:outline-hidden"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-emerald-700">{bulkAppliedMsg || ''}</span>
                        <button
                          type="button"
                          onClick={handleApplyBulk}
                          className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Apply Bulk Mapping
                        </button>
                      </div>
                    </div>
                  )}

                  {allMappedParentKeys.length === 0 ? (
                    <div className="text-[11px] text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-lg p-2.5">
                      No parent values detected yet. Add choices to &ldquo;{selectedParentInfo.field.label}&rdquo; or add a
                      parent value manually below.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {allMappedParentKeys.map((parentVal) => {
                        const isFromParent = parentProducedOptions.some(
                          (o) => o.toLowerCase() === parentVal.toLowerCase()
                        );
                        const mappedCsv = getMappedArrayForParentKey(parentVal).join(', ');
                        return (
                          <div
                            key={parentVal}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center bg-slate-50 border border-[#E5E7EB] rounded-lg p-2"
                          >
                            <div className="sm:col-span-4 flex items-center justify-between gap-1 min-w-0">
                              <span
                                className="text-[11px] font-bold text-[#111827] truncate"
                                title={parentVal}
                              >
                                {parentVal}
                              </span>
                              {!isFromParent && (
                                <button
                                  type="button"
                                  onClick={() => removeMappedParentKey(parentVal)}
                                  className="text-rose-500 hover:text-rose-700 p-0.5 cursor-pointer shrink-0"
                                  title="Remove custom parent value"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                            <div className="sm:col-span-8">
                              <input
                                type="text"
                                value={mappedCsv}
                                onChange={(e) => setMappedOptionsForParentKey(parentVal, e.target.value)}
                                placeholder={`Options when "${parentVal}" is selected (comma separated)`}
                                className="w-full px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-md text-[11px] focus:border-[#2563EB] focus:outline-hidden"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Add custom parent value */}
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={newParentKeyInput}
                      onChange={(e) => setNewParentKeyInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomParentKey();
                        }
                      }}
                      placeholder="Add another parent value (e.g., for text or nested parent)..."
                      className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-[11px] focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomParentKey}
                      className="min-h-[34px] px-3 py-1.5 rounded-lg bg-white border border-sky-200 text-[#2563EB] text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Parent Value</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Non-option child field: optional parent value filter */}
              {selectedParentInfo && !isOptionChild && (
                <div className="space-y-1.5 pt-1">
                  <label className="text-[11px] font-semibold text-slate-600 block">
                    Only activate for specific &ldquo;{selectedParentInfo.field.label}&rdquo; value(s) (optional, comma separated)
                  </label>
                  <input
                    type="text"
                    value={(depConfig.showForParentValues || []).join(', ')}
                    onChange={(e) =>
                      updateDependent({
                        showForParentValues: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                      })
                    }
                    placeholder="Leave blank to activate whenever parent has any selection"
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-[#E5E7EB] rounded-lg text-[11px] focus:bg-white focus:border-[#2563EB] focus:outline-hidden"
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
