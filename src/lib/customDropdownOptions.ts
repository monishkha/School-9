import { useCallback, useEffect, useState } from 'react';

const STORAGE_PREFIX = 'edustream_custom_dropdowns_v1_';
const UPDATE_EVENT = 'edustream-custom-dropdowns-updated';

let activeSchoolId = 'global';

export function setActiveDropdownSchoolId(schoolId?: string | null): void {
  const next = String(schoolId || '').trim() || 'global';
  if (next === activeSchoolId) return;
  activeSchoolId = next;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: { schoolId: next } }));
  }
}

export function getActiveDropdownSchoolId(): string {
  return activeSchoolId;
}

export function normalizeDropdownKey(rawKey: string): string {
  return String(rawKey || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'default';
}

function dedupeItems(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(clean);
  }
  return out;
}

function readSchoolBucket(schoolId: string): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${schoolId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v)) {
        out[k] = dedupeItems(v.map((x) => String(x || '')));
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeSchoolBucket(schoolId: string, bucket: Record<string, string[]>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${schoolId}`, JSON.stringify(bucket));
  } catch {
    // Ignore storage quota / private-mode restrictions gracefully
  }
}

function emitUpdate(schoolId: string, key: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: { schoolId, key } }));
}

export function loadCustomDropdownOptions(storageKey: string, schoolId?: string): string[] {
  const scope = String(schoolId || '').trim() || activeSchoolId;
  const key = normalizeDropdownKey(storageKey);
  const bucket = readSchoolBucket(scope);
  return bucket[key] ? [...bucket[key]] : [];
}

export function addCustomDropdownOption(storageKey: string, value: string, schoolId?: string): string[] {
  const clean = String(value || '').trim();
  const scope = String(schoolId || '').trim() || activeSchoolId;
  const key = normalizeDropdownKey(storageKey);
  const bucket = readSchoolBucket(scope);
  const current = bucket[key] || [];
  if (!clean) return current;
  if (current.some((item) => item.toLowerCase() === clean.toLowerCase())) {
    return current;
  }
  const next = [clean, ...current];
  bucket[key] = next;
  writeSchoolBucket(scope, bucket);
  emitUpdate(scope, key);
  return next;
}

export function removeCustomDropdownOption(storageKey: string, value: string, schoolId?: string): string[] {
  const clean = String(value || '').trim().toLowerCase();
  const scope = String(schoolId || '').trim() || activeSchoolId;
  const key = normalizeDropdownKey(storageKey);
  const bucket = readSchoolBucket(scope);
  const current = bucket[key] || [];
  const next = current.filter((item) => item.toLowerCase() !== clean);
  if (next.length === 0) {
    delete bucket[key];
  } else {
    bucket[key] = next;
  }
  writeSchoolBucket(scope, bucket);
  emitUpdate(scope, key);
  return next;
}

export function useCustomDropdownOptions(
  storageKey: string,
  schoolId?: string,
): {
  customOptions: string[];
  addOption: (value: string) => void;
  removeOption: (value: string) => void;
} {
  const normalizedKey = normalizeDropdownKey(storageKey);
  const [customOptions, setCustomOptions] = useState<string[]>(() =>
    loadCustomDropdownOptions(normalizedKey, schoolId),
  );

  useEffect(() => {
    const sync = () => setCustomOptions(loadCustomDropdownOptions(normalizedKey, schoolId));
    sync();
    const onCustom = (evt: Event) => {
      const detail = (evt as CustomEvent<{ schoolId?: string; key?: string }>).detail;
      if (!detail?.key || detail.key === normalizedKey) {
        sync();
      }
    };
    const onStorage = (evt: StorageEvent) => {
      if (!evt.key || evt.key.startsWith(STORAGE_PREFIX)) {
        sync();
      }
    };
    window.addEventListener(UPDATE_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(UPDATE_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, [normalizedKey, schoolId]);

  const addOption = useCallback(
    (value: string) => {
      const next = addCustomDropdownOption(normalizedKey, value, schoolId);
      setCustomOptions(next);
    },
    [normalizedKey, schoolId],
  );

  const removeOption = useCallback(
    (value: string) => {
      const next = removeCustomDropdownOption(normalizedKey, value, schoolId);
      setCustomOptions(next);
    },
    [normalizedKey, schoolId],
  );

  return { customOptions, addOption, removeOption };
}
