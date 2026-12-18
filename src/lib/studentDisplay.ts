/**
 * Shared helpers to consistently display student identity across the entire ERP:
 * Student Name + Father Name + Class - Section (no internal IDs or clutter).
 */

export function formatClassSection(className?: string | null, section?: string | null): string {
  const cls = String(className || '').trim();
  const sec = String(section || '')
    .replace(/^section\s+/i, '')
    .trim();
  if (!cls && !sec) return '—';
  if (!cls) return `Sec ${sec}`;
  if (!sec) return cls;
  const escaped = sec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const alreadyHasSec = new RegExp(`(?:^|[\\s\\-–—/])${escaped}$`, 'i').test(cls);
  return alreadyHasSec ? cls : `${cls} - ${sec}`;
}

export function getFatherName(payload?: Record<string, any> | null, fallback?: Record<string, any> | null): string {
  const raw =
    payload?.fatherName ||
    payload?.guardianName ||
    fallback?.fatherName ||
    fallback?.guardianName ||
    '';
  return String(raw || '').trim();
}

export function formatStudentIdentityLine(
  payload?: Record<string, any> | null,
  fallback?: Record<string, any> | null,
): string {
  const father = getFatherName(payload, fallback);
  const cls = formatClassSection(
    payload?.className || fallback?.className,
    payload?.section || fallback?.section,
  );
  const parts: string[] = [];
  if (father && father !== '—') parts.push(`Father: ${father}`);
  if (cls && cls !== '—') parts.push(cls);
  return parts.join(' · ') || '—';
}

export function formatStudentOptionSubLabel(
  payload?: Record<string, any> | null,
  fallback?: Record<string, any> | null,
): string {
  return formatStudentIdentityLine(payload, fallback);
}
