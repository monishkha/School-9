import { useCallback, useEffect, useState } from 'react';

const STORAGE_PREFIX = 'edustream_custom_dropdowns_v1_';
const HIDDEN_STORAGE_PREFIX = 'edustream_hidden_dropdowns_v1_';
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

function readBucket(prefix: string, schoolId: string): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${prefix}${schoolId}`);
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

function writeBucket(prefix: string, schoolId: string, bucket: Record<string, string[]>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${prefix}${schoolId}`, JSON.stringify(bucket));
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
  const bucket = readBucket(STORAGE_PREFIX, scope);
  return bucket[key] ? [...bucket[key]] : [];
}

export function loadHiddenDropdownOptions(storageKey: string, schoolId?: string): string[] {
  const scope = String(schoolId || '').trim() || activeSchoolId;
  const key = normalizeDropdownKey(storageKey);
  const bucket = readBucket(HIDDEN_STORAGE_PREFIX, scope);
  return bucket[key] ? [...bucket[key]] : [];
}

export function hideDropdownOption(storageKey: string, value: string, schoolId?: string): string[] {
  const clean = String(value || '').trim();
  const scope = String(schoolId || '').trim() || activeSchoolId;
  const key = normalizeDropdownKey(storageKey);
  const bucket = readBucket(HIDDEN_STORAGE_PREFIX, scope);
  const current = bucket[key] || [];
  if (!clean) return current;
  if (current.some((item) => item.toLowerCase() === clean.toLowerCase())) {
    return current;
  }
  const next = [...current, clean];
  bucket[key] = next;
  writeBucket(HIDDEN_STORAGE_PREFIX, scope, bucket);
  emitUpdate(scope, key);
  return next;
}

export function unhideDropdownOption(storageKey: string, value: string, schoolId?: string): string[] {
  const clean = String(value || '').trim().toLowerCase();
  const scope = String(schoolId || '').trim() || activeSchoolId;
  const key = normalizeDropdownKey(storageKey);
  const bucket = readBucket(HIDDEN_STORAGE_PREFIX, scope);
  const current = bucket[key] || [];
  if (!clean || !current.some((item) => item.toLowerCase() === clean)) {
    return current;
  }
  const next = current.filter((item) => item.toLowerCase() !== clean);
  if (next.length === 0) {
    delete bucket[key];
  } else {
    bucket[key] = next;
  }
  writeBucket(HIDDEN_STORAGE_PREFIX, scope, bucket);
  emitUpdate(scope, key);
  return next;
}

export function addCustomDropdownOption(storageKey: string, value: string, schoolId?: string): string[] {
  const clean = String(value || '').trim();
  const scope = String(schoolId || '').trim() || activeSchoolId;
  const key = normalizeDropdownKey(storageKey);
  if (clean) {
    const hiddenBucket = readBucket(HIDDEN_STORAGE_PREFIX, scope);
    const hiddenCurrent = hiddenBucket[key] || [];
    if (hiddenCurrent.some((item) => item.toLowerCase() === clean.toLowerCase())) {
      const hiddenNext = hiddenCurrent.filter((item) => item.toLowerCase() !== clean.toLowerCase());
      if (hiddenNext.length === 0) {
        delete hiddenBucket[key];
      } else {
        hiddenBucket[key] = hiddenNext;
      }
      writeBucket(HIDDEN_STORAGE_PREFIX, scope, hiddenBucket);
    }
  }
  const bucket = readBucket(STORAGE_PREFIX, scope);
  const current = bucket[key] || [];
  if (!clean) return current;
  if (current.some((item) => item.toLowerCase() === clean.toLowerCase())) {
    emitUpdate(scope, key);
    return current;
  }
  const next = [clean, ...current];
  bucket[key] = next;
  writeBucket(STORAGE_PREFIX, scope, bucket);
  emitUpdate(scope, key);
  return next;
}

export function removeCustomDropdownOption(storageKey: string, value: string, schoolId?: string): string[] {
  const clean = String(value || '').trim().toLowerCase();
  const scope = String(schoolId || '').trim() || activeSchoolId;
  const key = normalizeDropdownKey(storageKey);
  const bucket = readBucket(STORAGE_PREFIX, scope);
  const current = bucket[key] || [];
  const next = current.filter((item) => item.toLowerCase() !== clean);
  if (next.length === 0) {
    delete bucket[key];
  } else {
    bucket[key] = next;
  }
  writeBucket(STORAGE_PREFIX, scope, bucket);
  emitUpdate(scope, key);
  return next;
}

export function useCustomDropdownOptions(
  storageKey: string,
  schoolId?: string,
): {
  customOptions: string[];
  hiddenOptions: string[];
  addOption: (value: string) => void;
  removeOption: (value: string) => void;
  hideOption: (value: string) => void;
  unhideOption: (value: string) => void;
} {
  const normalizedKey = normalizeDropdownKey(storageKey);
  const [customOptions, setCustomOptions] = useState<string[]>(() =>
    loadCustomDropdownOptions(normalizedKey, schoolId),
  );
  const [hiddenOptions, setHiddenOptions] = useState<string[]>(() =>
    loadHiddenDropdownOptions(normalizedKey, schoolId),
  );

  useEffect(() => {
    const sync = () => {
      setCustomOptions(loadCustomDropdownOptions(normalizedKey, schoolId));
      setHiddenOptions(loadHiddenDropdownOptions(normalizedKey, schoolId));
    };
    sync();
    const onCustom = (evt: Event) => {
      const detail = (evt as CustomEvent<{ schoolId?: string; key?: string }>).detail;
      if (!detail?.key || detail.key === normalizedKey) {
        sync();
      }
    };
    const onStorage = (evt: StorageEvent) => {
      if (
        !evt.key ||
        evt.key.startsWith(STORAGE_PREFIX) ||
        evt.key.startsWith(HIDDEN_STORAGE_PREFIX)
      ) {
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
      setHiddenOptions(loadHiddenDropdownOptions(normalizedKey, schoolId));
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

  const hideOption = useCallback(
    (value: string) => {
      const next = hideDropdownOption(normalizedKey, value, schoolId);
      setHiddenOptions(next);
    },
    [normalizedKey, schoolId],
  );

  const unhideOption = useCallback(
    (value: string) => {
      const next = unhideDropdownOption(normalizedKey, value, schoolId);
      setHiddenOptions(next);
    },
    [normalizedKey, schoolId],
  );

  return { customOptions, hiddenOptions, addOption, removeOption, hideOption, unhideOption };
}
