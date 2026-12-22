import type { AffidavitFieldConfig, DependentFieldConfig } from '../types/affidavit.ts';

const OPTION_FIELD_TYPES = new Set(['select', 'radio', 'checkbox_group']);

export function isOptionFieldType(fieldType: string): boolean {
  return OPTION_FIELD_TYPES.has(fieldType);
}

export function sanitizeOptionsList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of values) {
    const clean = String(item ?? '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function sanitizeDependentConfig(raw: unknown): DependentFieldConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const enabled = Boolean(obj.enabled);
  const parentFieldKey = String(obj.parentFieldKey ?? '').trim();
  const inactiveMode: 'disable' | 'hide' = obj.inactiveMode === 'hide' ? 'hide' : 'disable';

  const optionsByParentValue: Record<string, string[]> = {};
  if (obj.optionsByParentValue && typeof obj.optionsByParentValue === 'object' && !Array.isArray(obj.optionsByParentValue)) {
    for (const [k, v] of Object.entries(obj.optionsByParentValue as Record<string, unknown>)) {
      const cleanKey = String(k).trim();
      if (!cleanKey) continue;
      const cleanOpts = sanitizeOptionsList(v);
      optionsByParentValue[cleanKey] = cleanOpts;
    }
  }

  const showForParentValues = sanitizeOptionsList(obj.showForParentValues);

  if (!enabled && !parentFieldKey && Object.keys(optionsByParentValue).length === 0 && showForParentValues.length === 0) {
    return undefined;
  }

  return {
    enabled,
    parentFieldKey,
    inactiveMode,
    optionsByParentValue,
    ...(showForParentValues.length > 0 ? { showForParentValues } : {})
  };
}

export function getActiveDependentConfig(field: AffidavitFieldConfig): DependentFieldConfig | null {
  const cfg = field.validationRules?.dependentConfig;
  if (!cfg || !cfg.enabled) return null;
  const parentKey = String(cfg.parentFieldKey || '').trim();
  if (!parentKey || parentKey === field.fieldKey) return null;
  return cfg;
}

export function getAllProducedOptions(field: AffidavitFieldConfig): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (val: string) => {
    const clean = String(val || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  };

  if (field.fieldType === 'yes_no') {
    push('Yes');
    push('No');
    return out;
  }

  for (const opt of field.options || []) {
    push(opt);
  }

  const depMap = field.validationRules?.dependentConfig?.optionsByParentValue;
  if (depMap && typeof depMap === 'object') {
    for (const list of Object.values(depMap)) {
      if (Array.isArray(list)) {
        for (const opt of list) push(opt);
      }
    }
  }

  return out;
}

export function getFieldMap(fields: AffidavitFieldConfig[]): Map<string, AffidavitFieldConfig> {
  const map = new Map<string, AffidavitFieldConfig>();
  for (const f of fields || []) {
    if (f && f.fieldKey) {
      map.set(f.fieldKey, f);
    }
  }
  return map;
}

export function wouldCreateCycle(
  fields: AffidavitFieldConfig[],
  childFieldKey: string,
  candidateParentKey: string
): boolean {
  if (!childFieldKey || !candidateParentKey) return false;
  if (childFieldKey === candidateParentKey) return true;
  const byKey = getFieldMap(fields);
  const visited = new Set<string>([childFieldKey]);
  let current: string | undefined = candidateParentKey;
  while (current) {
    if (visited.has(current)) return true;
    visited.add(current);
    const node = byKey.get(current);
    const nextCfg = node ? getActiveDependentConfig(node) : null;
    current = nextCfg?.parentFieldKey;
  }
  return false;
}

export function getDependencyChainLabels(
  field: AffidavitFieldConfig,
  fields: AffidavitFieldConfig[]
): string[] {
  const byKey = getFieldMap(fields);
  const chain: string[] = [field.label || field.fieldKey];
  const visited = new Set<string>([field.fieldKey]);
  let currentCfg = getActiveDependentConfig(field);
  while (currentCfg) {
    const pKey = currentCfg.parentFieldKey;
    if (visited.has(pKey)) break;
    visited.add(pKey);
    const parent = byKey.get(pKey);
    if (!parent) break;
    chain.unshift(parent.label || parent.fieldKey);
    currentCfg = getActiveDependentConfig(parent);
  }
  return chain;
}

export function collectDescendantKeys(
  fields: AffidavitFieldConfig[],
  parentFieldKey: string
): string[] {
  if (!parentFieldKey) return [];
  const childrenByParent = new Map<string, string[]>();
  for (const fld of fields || []) {
    const cfg = getActiveDependentConfig(fld);
    if (!cfg) continue;
    const list = childrenByParent.get(cfg.parentFieldKey) || [];
    list.push(fld.fieldKey);
    childrenByParent.set(cfg.parentFieldKey, list);
  }

  const visited = new Set<string>([parentFieldKey]);
  const queue: string[] = [...(childrenByParent.get(parentFieldKey) || [])];
  const descendants: string[] = [];

  while (queue.length > 0) {
    const key = queue.shift()!;
    if (visited.has(key)) continue;
    visited.add(key);
    descendants.push(key);
    for (const child of childrenByParent.get(key) || []) {
      if (!visited.has(child)) queue.push(child);
    }
  }
  return descendants;
}

function parseAnswerValues(parentField: AffidavitFieldConfig | undefined, rawVal: string): string[] {
  const trimmed = String(rawVal || '').trim();
  if (!trimmed) return [];
  if (parentField?.fieldType === 'checkbox_group') {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v || '').trim()).filter(Boolean);
      }
    } catch {
      return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  return [trimmed];
}

function lookupOptionsForParentValues(
  map: Record<string, string[]>,
  parentValues: string[]
): string[] {
  const entries = Object.entries(map);
  if (entries.length === 0 || parentValues.length === 0) return [];
  const normalizedMap = new Map<string, string[]>();
  for (const [k, v] of entries) {
    normalizedMap.set(k.trim().toLowerCase(), sanitizeOptionsList(v));
  }

  const seen = new Set<string>();
  const out: string[] = [];
  for (const pv of parentValues) {
    const matched = normalizedMap.get(pv.trim().toLowerCase());
    if (!matched) continue;
    for (const opt of matched) {
      const low = opt.toLowerCase();
      if (seen.has(low)) continue;
      seen.add(low);
      out.push(opt);
    }
  }
  return out;
}

export function hasConfiguredOptionMappings(cfg: DependentFieldConfig | null): boolean {
  if (!cfg || !cfg.optionsByParentValue) return false;
  return Object.keys(cfg.optionsByParentValue).some(
    (k) => k.trim() && Array.isArray(cfg.optionsByParentValue?.[k]) && cfg.optionsByParentValue[k].length > 0
  );
}

export function isDependentFieldActive(
  field: AffidavitFieldConfig,
  allFields: AffidavitFieldConfig[],
  answersMap: Record<string, string>,
  visited: Set<string> = new Set()
): boolean {
  if (visited.has(field.fieldKey)) return true;
  const cfg = getActiveDependentConfig(field);
  if (!cfg) return true;

  visited.add(field.fieldKey);
  const byKey = getFieldMap(allFields);
  const parentField = byKey.get(cfg.parentFieldKey);
  if (!parentField) return true;

  if (!isDependentFieldActive(parentField, allFields, answersMap, visited)) {
    return false;
  }

  const parentRaw = String(answersMap[parentField.fieldKey] || '').trim();
  const parentValues = parseAnswerValues(parentField, parentRaw);
  if (parentValues.length === 0) {
    return false;
  }

  if (Array.isArray(cfg.showForParentValues) && cfg.showForParentValues.length > 0) {
    const allowed = new Set(cfg.showForParentValues.map((v) => v.trim().toLowerCase()).filter(Boolean));
    const anyMatch = parentValues.some((pv) => allowed.has(pv.toLowerCase()));
    if (!anyMatch) return false;
  }

  return true;
}

export function getEffectiveFieldOptions(
  field: AffidavitFieldConfig,
  allFields: AffidavitFieldConfig[],
  answersMap: Record<string, string>
): string[] {
  const cfg = getActiveDependentConfig(field);
  if (!cfg) {
    return sanitizeOptionsList(field.options);
  }
  if (!isDependentFieldActive(field, allFields, answersMap)) {
    return [];
  }
  if (!hasConfiguredOptionMappings(cfg)) {
    return sanitizeOptionsList(field.options);
  }
  const byKey = getFieldMap(allFields);
  const parentField = byKey.get(cfg.parentFieldKey);
  const parentRaw = String(answersMap[cfg.parentFieldKey] || '').trim();
  const parentValues = parseAnswerValues(parentField, parentRaw);
  return lookupOptionsForParentValues(cfg.optionsByParentValue || {}, parentValues);
}

export function getDependentInactiveReason(
  field: AffidavitFieldConfig,
  allFields: AffidavitFieldConfig[],
  answersMap: Record<string, string>
): string | null {
  const cfg = getActiveDependentConfig(field);
  if (!cfg) return null;
  const byKey = getFieldMap(allFields);
  const parentField = byKey.get(cfg.parentFieldKey);
  if (!parentField) return null;

  if (!isDependentFieldActive(field, allFields, answersMap)) {
    const parentRaw = String(answersMap[parentField.fieldKey] || '').trim();
    if (!parentRaw) {
      return `Please select "${parentField.label}" first.`;
    }
    if (Array.isArray(cfg.showForParentValues) && cfg.showForParentValues.length > 0) {
      return `Available only for selected "${parentField.label}" value(s).`;
    }
    return `Please complete "${parentField.label}" first.`;
  }

  if (isOptionFieldType(field.fieldType) && hasConfiguredOptionMappings(cfg)) {
    const opts = getEffectiveFieldOptions(field, allFields, answersMap);
    if (opts.length === 0) {
      return `No options available for the selected "${parentField.label}".`;
    }
  }

  return null;
}

export function formatOptionsMapAsBulkText(map?: Record<string, string[]>): string {
  if (!map || typeof map !== 'object') return '';
  return Object.entries(map)
    .filter(([k]) => k.trim())
    .map(([k, v]) => `${k}: ${(Array.isArray(v) ? v : []).join(', ')}`)
    .join('\n');
}

export function parseBulkTextToOptionsMap(text: string): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  const lines = String(text || '').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const sepIdx = line.indexOf(':');
    if (sepIdx === -1) continue;
    const parentKey = line.slice(0, sepIdx).trim();
    const rightSide = line.slice(sepIdx + 1);
    if (!parentKey) continue;
    const opts = sanitizeOptionsList(rightSide.split(','));
    result[parentKey] = opts;
  }
  return result;
}
