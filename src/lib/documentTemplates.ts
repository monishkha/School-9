import type { User } from './authTypes';
import {
  createSchoolRecord,
  listSchoolSubcollection,
  updateSchoolRecord,
} from './erpDb';

export type FeeReceiptStyle = 'classic' | 'modern' | 'dual' | 'custom';
export type TcStyle = 'formal' | 'modern' | 'minimal' | 'custom';

export interface SchoolDocumentTemplates {
  branding: {
    logoDataUrl: string;
    stampDataUrl: string;
    signatureDataUrl: string;
    boardName: string;
    affiliationNo: string;
    udiseCode: string;
    tagline: string;
    website: string;
  };
  feeReceipt: {
    style: FeeReceiptStyle;
    title: string;
    prefix: string;
    headerNote: string;
    footerNote: string;
    terms: string;
    accentColor: string;
    showLogo: boolean;
    showStamp: boolean;
    showSignature: boolean;
    customBgDataUrl: string;
    useCustomBgAsHeaderOnly: boolean;
    contentTopMm: number;
    signatoryLabel: string;
  };
  tc: {
    style: TcStyle;
    title: string;
    subtitle: string;
    prefix: string;
    declaration: string;
    leftSignLabel: string;
    midSignLabel: string;
    rightSignLabel: string;
    accentColor: string;
    showLogo: boolean;
    showStamp: boolean;
    showSignature: boolean;
    customBgDataUrl: string;
    useCustomBgAsHeaderOnly: boolean;
    contentTopMm: number;
  };
  other: {
    letterheadDataUrl: string;
    applyLogoToPayslip: boolean;
    applyLetterheadToPayslip: boolean;
    applyLogoToReports: boolean;
    payslipFooter: string;
    bonafideTitle: string;
    bonafideBgDataUrl: string;
    extraNotes: string;
  };
  updatedAt?: string;
}

export const DEFAULT_SCHOOL_DOCUMENT_TEMPLATES: SchoolDocumentTemplates = {
  branding: {
    logoDataUrl: '',
    stampDataUrl: '',
    signatureDataUrl: '',
    boardName: '',
    affiliationNo: '',
    udiseCode: '',
    tagline: '',
    website: '',
  },
  feeReceipt: {
    style: 'classic',
    title: 'OFFICIAL FEE RECEIPT',
    prefix: 'RCP',
    headerNote: '',
    footerNote: 'Thank you. Please keep this receipt for school records.',
    terms: 'Fees once paid are subject to school refund rules.',
    accentColor: '#1d4ed8',
    showLogo: true,
    showStamp: true,
    showSignature: true,
    customBgDataUrl: '',
    useCustomBgAsHeaderOnly: false,
    contentTopMm: 48,
    signatoryLabel: 'Accounts Officer / Sign',
  },
  tc: {
    style: 'formal',
    title: 'TRANSFER CERTIFICATE',
    subtitle: 'School Leaving Certificate',
    prefix: 'TC',
    declaration:
      'Certified that the above particulars are in accordance with the official School Admission & Withdrawal Register.',
    leftSignLabel: 'Prepared By / Clerk',
    midSignLabel: 'Checked / Verified By',
    rightSignLabel: 'Principal / Head of School',
    accentColor: '#1e3a8a',
    showLogo: true,
    showStamp: true,
    showSignature: true,
    customBgDataUrl: '',
    useCustomBgAsHeaderOnly: false,
    contentTopMm: 52,
  },
  other: {
    letterheadDataUrl: '',
    applyLogoToPayslip: true,
    applyLetterheadToPayslip: false,
    applyLogoToReports: true,
    payslipFooter: 'This is a computer-generated salary slip.',
    bonafideTitle: 'BONAFIDE CERTIFICATE',
    bonafideBgDataUrl: '',
    extraNotes: '',
  },
};

export function mergeDocumentTemplates(raw?: any): SchoolDocumentTemplates {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    branding: {
      ...DEFAULT_SCHOOL_DOCUMENT_TEMPLATES.branding,
      ...(src.branding && typeof src.branding === 'object' ? src.branding : {}),
    },
    feeReceipt: {
      ...DEFAULT_SCHOOL_DOCUMENT_TEMPLATES.feeReceipt,
      ...(src.feeReceipt && typeof src.feeReceipt === 'object' ? src.feeReceipt : {}),
      contentTopMm: Number.isFinite(Number(src.feeReceipt?.contentTopMm))
        ? Math.min(140, Math.max(18, Number(src.feeReceipt.contentTopMm)))
        : DEFAULT_SCHOOL_DOCUMENT_TEMPLATES.feeReceipt.contentTopMm,
    },
    tc: {
      ...DEFAULT_SCHOOL_DOCUMENT_TEMPLATES.tc,
      ...(src.tc && typeof src.tc === 'object' ? src.tc : {}),
      contentTopMm: Number.isFinite(Number(src.tc?.contentTopMm))
        ? Math.min(140, Math.max(18, Number(src.tc.contentTopMm)))
        : DEFAULT_SCHOOL_DOCUMENT_TEMPLATES.tc.contentTopMm,
    },
    other: {
      ...DEFAULT_SCHOOL_DOCUMENT_TEMPLATES.other,
      ...(src.other && typeof src.other === 'object' ? src.other : {}),
    },
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : undefined,
  };
}

const DOC_ID = 'doc_templates';
const STORAGE_PREFIX = 'edustream_doc_templates_v1_';
const memoryCache = new Map<string, SchoolDocumentTemplates>();
const listeners = new Set<() => void>();
let activeSchoolId = '';

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore subscriber failure
    }
  });
}

export function subscribeDocumentTemplates(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setActiveTemplateSchoolId(schoolId: string | null | undefined) {
  const next = String(schoolId || '').trim();
  if (next && next !== activeSchoolId) {
    activeSchoolId = next;
    notifyListeners();
  }
}

export function getActiveTemplateSchoolId(): string {
  return activeSchoolId;
}

function writeLocalCache(schoolId: string, templates: SchoolDocumentTemplates) {
  if (!schoolId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${schoolId}`, JSON.stringify(templates));
  } catch {
    // localStorage quota exceeded; in-memory cache still holds it
  }
}

function readLocalCache(schoolId: string): SchoolDocumentTemplates | null {
  if (!schoolId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${schoolId}`);
    if (!raw) return null;
    return mergeDocumentTemplates(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function getCachedDocumentTemplates(schoolId?: string | null): SchoolDocumentTemplates {
  const sid = String(schoolId || activeSchoolId || '').trim();
  if (!sid) return mergeDocumentTemplates();
  const inMem = memoryCache.get(sid);
  if (inMem) return inMem;
  const fromLocal = readLocalCache(sid);
  if (fromLocal) {
    memoryCache.set(sid, fromLocal);
    return fromLocal;
  }
  return mergeDocumentTemplates();
}

export async function loadSchoolDocumentTemplates(
  schoolId: string,
  authUser: User,
): Promise<SchoolDocumentTemplates> {
  const sid = String(schoolId || '').trim();
  if (!sid) return mergeDocumentTemplates();
  activeSchoolId = sid;
  try {
    const docs = await listSchoolSubcollection<any>(sid, 'school_settings', authUser);
    const match = docs.find((d) => d.id === DOC_ID);
    const merged = mergeDocumentTemplates(match?.payload);
    memoryCache.set(sid, merged);
    writeLocalCache(sid, merged);
    notifyListeners();
    return merged;
  } catch {
    const cached = getCachedDocumentTemplates(sid);
    memoryCache.set(sid, cached);
    notifyListeners();
    return cached;
  }
}

export function estimateTemplatesBytes(templates: SchoolDocumentTemplates): number {
  try {
    return new Blob([JSON.stringify(templates)]).size;
  } catch {
    return JSON.stringify(templates).length;
  }
}

export const MAX_TEMPLATES_BYTES = 850_000; // safely below Firestore 1 MiB document cap

export async function saveSchoolDocumentTemplates(params: {
  schoolId: string;
  templates: SchoolDocumentTemplates;
  authUser: User;
  actorName?: string;
}): Promise<SchoolDocumentTemplates> {
  const sid = String(params.schoolId || '').trim();
  const normalized: SchoolDocumentTemplates = {
    ...mergeDocumentTemplates(params.templates),
    updatedAt: new Date().toISOString(),
  };

  const bytes = estimateTemplatesBytes(normalized);
  if (bytes > MAX_TEMPLATES_BYTES) {
    const kb = Math.round(bytes / 1024);
    throw new Error(
      `Uploaded images are too large together (${kb} KB). Please keep total under ${Math.round(
        MAX_TEMPLATES_BYTES / 1024,
      )} KB by removing an unused image or uploading smaller JPG/PNG files.`,
    );
  }

  let saved = false;
  try {
    await updateSchoolRecord({
      schoolId: sid,
      subcollection: 'school_settings',
      docId: DOC_ID,
      fullPayload: normalized,
      authUser: params.authUser,
      auditAction: 'UPDATE_SCHOOL_DOCUMENT_TEMPLATES',
      actorName: params.actorName,
    });
    saved = true;
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    const isNotFound = msg.includes('404') || msg.includes('not found') || msg.includes('missing');
    if (!isNotFound) {
      // Try creating once in case server returns generic error on missing doc
      try {
        await createSchoolRecord({
          schoolId: sid,
          subcollection: 'school_settings',
          recordType: 'school_settings',
          customId: DOC_ID,
          payload: normalized,
          authUser: params.authUser,
          auditAction: 'UPDATE_SCHOOL_DOCUMENT_TEMPLATES',
          actorName: params.actorName,
        });
        saved = true;
      } catch {
        throw err;
      }
    }
  }

  if (!saved) {
    await createSchoolRecord({
      schoolId: sid,
      subcollection: 'school_settings',
      recordType: 'school_settings',
      customId: DOC_ID,
      payload: normalized,
      authUser: params.authUser,
      auditAction: 'UPDATE_SCHOOL_DOCUMENT_TEMPLATES',
      actorName: params.actorName,
    });
  }

  memoryCache.set(sid, normalized);
  writeLocalCache(sid, normalized);
  activeSchoolId = sid;
  notifyListeners();
  return normalized;
}

export function hexToRgb(hex: string | undefined, fallback: [number, number, number] = [29, 78, 216]): [number, number, number] {
  const clean = String(hex || '').trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export async function compressImageToDataUrl(
  file: File,
  opts: {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
    preferPng?: boolean;
    maxOutputKb?: number;
  } = {},
): Promise<string> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Please upload a PNG or JPG image of your school format.');
  }
  const maxWidth = opts.maxWidth ?? 1100;
  const maxHeight = opts.maxHeight ?? 1550;
  const initialQuality = opts.quality ?? 0.78;
  const preferPng = Boolean(opts.preferPng);
  const maxOutputBytes = (opts.maxOutputKb ?? (preferPng ? 140 : 210)) * 1024;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file. Please try another PNG or JPG.'));
    el.src = dataUrl;
  });

  const ratio = Math.min(1, maxWidth / Math.max(1, img.width), maxHeight / Math.max(1, img.height));
  let targetW = Math.max(1, Math.round(img.width * ratio));
  let targetH = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  const render = (w: number, h: number, mime: 'image/png' | 'image/jpeg', q?: number) => {
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL(mime, q);
  };

  if (preferPng) {
    let png = render(targetW, targetH, 'image/png');
    if (png.length <= maxOutputBytes) return png;
    // Shrink gently if PNG is still heavy
    for (const scale of [0.8, 0.65]) {
      png = render(Math.max(80, Math.round(targetW * scale)), Math.max(80, Math.round(targetH * scale)), 'image/png');
      if (png.length <= maxOutputBytes) return png;
    }
  }

  let q = initialQuality;
  let out = render(targetW, targetH, 'image/jpeg', q);
  while (out.length > maxOutputBytes && q > 0.38) {
    q -= 0.1;
    out = render(targetW, targetH, 'image/jpeg', q);
  }
  while (out.length > maxOutputBytes && targetW > 520) {
    targetW = Math.round(targetW * 0.8);
    targetH = Math.round(targetH * 0.8);
    out = render(targetW, targetH, 'image/jpeg', Math.max(0.45, q));
  }
  return out;
}
