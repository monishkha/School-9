import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';

import {
  getCachedDocumentTemplates,
  hexToRgb,
  type SchoolDocumentTemplates,
} from './documentTemplates';

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function downloadXlsx(filename: string, sheetName: string, headers: string[], rows: Array<Array<unknown>>) {
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31) || 'Sheet1');
  const out = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export async function parseSpreadsheetFile(file: File): Promise<{
  headers: string[];
  rows: Array<Record<string, string>>;
}> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded spreadsheet contains no sheets.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<Array<unknown>>(sheet, { header: 1, defval: '' });
  if (!matrix.length) {
    throw new Error('The uploaded file is empty.');
  }
  const headers = (matrix[0] || []).map((cell, idx) => {
    const clean = String(cell ?? '').trim();
    return clean || `Column_${idx + 1}`;
  });
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < matrix.length; i++) {
    const rawRow = matrix[i] || [];
    const hasData = rawRow.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasData) continue;
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = String(rawRow[idx] ?? '').trim();
    });
    rows.push(record);
  }
  return { headers, rows };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeAscii(val: unknown): string {
  return String(val ?? '-')
    .replace(/₹/g, 'INR ')
    .replace(/[—–]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/•|·/g, '|')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  const head = dataUrl.slice(0, 40).toLowerCase();
  if (head.includes('image/png')) return 'PNG';
  return 'JPEG';
}

function tryAddImage(
  doc: jsPDF,
  dataUrl: string | undefined,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
  fitContain = true,
): boolean {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return false;
  try {
    const fmt = detectImageFormat(dataUrl);
    if (!fitContain) {
      doc.addImage(dataUrl, fmt, x, y, maxW, maxH, undefined, 'FAST');
      return true;
    }
    const props = doc.getImageProperties(dataUrl);
    const iw = Math.max(1, Number(props?.width || 1));
    const ih = Math.max(1, Number(props?.height || 1));
    const scale = Math.min(maxW / iw, maxH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = x + (maxW - dw) / 2;
    const dy = y + (maxH - dh) / 2;
    doc.addImage(dataUrl, fmt, dx, dy, dw, dh, undefined, 'FAST');
    return true;
  } catch {
    return false;
  }
}

function withOpacity(doc: jsPDF, opacity: number, draw: () => void) {
  try {
    const GStateCtor = (doc as any).GState;
    if (typeof GStateCtor === 'function' && typeof (doc as any).setGState === 'function') {
      doc.saveGraphicsState();
      (doc as any).setGState(new GStateCtor({ opacity }));
      draw();
      doc.restoreGraphicsState();
      return;
    }
  } catch {
    // fall through to normal draw
  }
  draw();
}

function drawPdfHeader(
  doc: jsPDF,
  schoolName: string,
  subtitle: string,
  refLabel: string,
  opts?: { accentRgb?: [number, number, number]; logoDataUrl?: string },
) {
  const [r, g, b] = opts?.accentRgb || [7, 19, 45];
  doc.setFillColor(r, g, b);
  doc.rect(0, 0, 210, 34, 'F');
  let textX = 14;
  if (opts?.logoDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(12, 6, 22, 22, 2.5, 2.5, 'F');
    if (tryAddImage(doc, opts.logoDataUrl, 13.5, 7.5, 19, 19, true)) {
      textX = 39;
    }
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.text(safeAscii(schoolName).slice(0, 52), textX, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(186, 230, 253);
  doc.text(safeAscii(subtitle).slice(0, 68), textX, 23);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9);
  doc.text(safeAscii(refLabel), 196, 18, { align: 'right' });
  doc.setTextColor(15, 23, 42);
}

function buildBrandingLine(tpl: SchoolDocumentTemplates, schoolAddress?: string, schoolCode?: string): string {
  const parts: string[] = [];
  if (tpl.branding.boardName) parts.push(tpl.branding.boardName);
  if (tpl.branding.affiliationNo) parts.push(`Aff. No: ${tpl.branding.affiliationNo}`);
  if (tpl.branding.udiseCode) parts.push(`UDISE: ${tpl.branding.udiseCode}`);
  if (schoolCode) parts.push(`Code: ${schoolCode}`);
  const top = parts.join(' | ');
  if (schoolAddress && top) return `${schoolAddress} | ${top}`;
  return schoolAddress || top;
}

export interface FeeReceiptPdfParams {
  schoolId?: string;
  template?: SchoolDocumentTemplates;
  schoolName: string;
  schoolAddress?: string;
  receiptNumber: string;
  studentName: string;
  admissionNo?: string;
  className?: string;
  feeTitle: string;
  paymentDate: string;
  paymentMode: string;
  utrOrRef?: string;
  totalAmount: number;
  paidBefore?: number;
  paidNow: number;
  cumulativePaid?: number;
  balanceRemaining: number;
  collectedBy?: string;
}

function drawFeeReceiptBody(
  doc: jsPDF,
  params: FeeReceiptPdfParams,
  tpl: SchoolDocumentTemplates,
  startY: number,
  compact: boolean,
  transparentSurface: boolean,
) {
  const cfg = tpl.feeReceipt;
  const totalAmt = Math.max(0, Number(params.totalAmount || 0));
  const paidNow = Math.max(0, Number(params.paidNow || 0));
  const remaining = Math.max(0, Number(params.balanceRemaining ?? Math.max(0, totalAmt - paidNow)));
  const cumulativePaid =
    params.cumulativePaid !== undefined
      ? Math.max(0, Number(params.cumulativePaid))
      : Math.max(paidNow, totalAmt - remaining);
  const paidBefore =
    params.paidBefore !== undefined
      ? Math.max(0, Number(params.paidBefore))
      : Math.max(0, cumulativePaid - paidNow);
  const isPaidFull = remaining <= 0;

  let y = startY;
  const rowStep = compact ? 5.6 : 8;

  if (cfg.headerNote && !compact) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(safeAscii(cfg.headerNote).slice(0, 115), 14, y);
    y += 5.5;
  }

  // Student & payment box
  const boxH = compact ? 24 : 38;
  withOpacity(doc, transparentSurface ? 0.88 : 1, () => {
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, y, 182, boxH, 2.5, 2.5, 'FD');
  });
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(compact ? 8.2 : 9.6);
  if (!compact) {
    doc.setFont('helvetica', 'bold');
    doc.text('Student & Payment Details', 20, y + 8);
  }
  const topOff = compact ? 6.8 : 16.5;
  const gap = compact ? 6.2 : 7.8;
  doc.setFont('helvetica', 'normal');
  doc.text(`Student: ${safeAscii(params.studentName).slice(0, 38)}`, 19, y + topOff);
  doc.text(`Adm / Roll No: ${safeAscii(params.admissionNo || '-')}`, 19, y + topOff + gap);
  doc.text(`Class: ${safeAscii(params.className || '-')}`, 19, y + topOff + gap * 2);
  doc.text(`Receipt No: ${safeAscii(params.receiptNumber)}`, 116, y + topOff);
  doc.text(`Date: ${safeAscii(params.paymentDate)}`, 116, y + topOff + gap);
  doc.text(
    `Mode: ${safeAscii(params.paymentMode)} (${safeAscii(params.utrOrRef || 'Office').slice(0, 18)})`,
    116,
    y + topOff + gap * 2,
  );

  y += boxH + (compact ? 4 : 7);

  // Status banner
  const statusH = compact ? 7.5 : 10.5;
  withOpacity(doc, transparentSurface ? 0.92 : 1, () => {
    doc.setFillColor(isPaidFull ? 220 : 254, isPaidFull ? 252 : 243, isPaidFull ? 231 : 199);
    doc.setDrawColor(isPaidFull ? 34 : 217, isPaidFull ? 197 : 119, isPaidFull ? 94 : 6);
    doc.roundedRect(14, y, 182, statusH, 1.8, 1.8, 'FD');
  });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 7.6 : 9);
  doc.setTextColor(isPaidFull ? 21 : 146, isPaidFull ? 128 : 64, isPaidFull ? 61 : 14);
  doc.text(
    isPaidFull
      ? 'STATUS: PAID IN FULL (NO REMAINING DUES)'
      : `STATUS: PARTIAL PAYMENT - REMAINING DUE: INR ${remaining.toLocaleString('en-IN')}`,
    19,
    y + (compact ? 5.2 : 6.9),
  );

  y += statusH + (compact ? 4 : 6);

  // Particulars table
  const thH = compact ? 7 : 9.5;
  withOpacity(doc, transparentSurface ? 0.92 : 1, () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(14, y, 182, thH, 'F');
    const bodyRows = paidBefore > 0 ? 5 : 4;
    if (transparentSurface) {
      doc.setFillColor(255, 255, 255);
      doc.rect(14, y + thH, 182, bodyRows * rowStep + 10, 'F');
    }
    doc.setDrawColor(203, 213, 225);
    doc.rect(14, y, 182, thH + bodyRows * rowStep + (compact ? 7 : 10), 'S');
  });
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 8 : 9.5);
  doc.text('Particulars', 19, y + (compact ? 4.8 : 6.5));
  doc.text('Amount (INR)', 191, y + (compact ? 4.8 : 6.5), { align: 'right' });

  y += thH + (compact ? 5.2 : 7.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(compact ? 8 : 9.5);
  doc.text(`Total Fee: ${safeAscii(params.feeTitle).slice(0, 62)}`, 19, y);
  doc.text(`INR ${totalAmt.toLocaleString('en-IN')}`, 191, y, { align: 'right' });

  if (paidBefore > 0) {
    y += rowStep;
    doc.setTextColor(71, 85, 105);
    doc.text('Previously Paid', 19, y);
    doc.text(`INR ${paidBefore.toLocaleString('en-IN')}`, 191, y, { align: 'right' });
  }

  y += rowStep;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text('Paid Now (This Receipt)', 19, y);
  doc.text(`INR ${paidNow.toLocaleString('en-IN')}`, 191, y, { align: 'right' });

  y += rowStep;
  doc.setFont('helvetica', 'normal');
  doc.text('Total Paid Till Date', 19, y);
  doc.text(`INR ${cumulativePaid.toLocaleString('en-IN')}`, 191, y, { align: 'right' });

  y += compact ? 2.5 : 4;
  doc.setDrawColor(203, 213, 225);
  doc.line(14, y, 196, y);
  y += compact ? 4.8 : 6.8;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(isPaidFull ? 21 : 185, isPaidFull ? 128 : 28, isPaidFull ? 61 : 28);
  doc.text('Remaining Balance Due', 19, y);
  doc.text(`INR ${remaining.toLocaleString('en-IN')}`, 191, y, { align: 'right' });

  // Stamp & Signature footer
  y += compact ? 8 : 16;
  const sigBoxH = compact ? 13 : 20;
  if (cfg.showStamp) {
    if (tpl.branding.stampDataUrl) {
      tryAddImage(doc, tpl.branding.stampDataUrl, 16, y - 2, compact ? 18 : 26, sigBoxH, true);
    } else {
      doc.setDrawColor(148, 163, 184);
      doc.roundedRect(14, y, 40, sigBoxH - 2, 2, 2);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(compact ? 6.2 : 7.2);
      doc.setTextColor(100, 116, 139);
      doc.text('SCHOOL SEAL / STAMP', 34, y + (compact ? 6.5 : 10), { align: 'center' });
    }
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(compact ? 7.4 : 8.6);
  doc.setTextColor(71, 85, 105);
  doc.text(`Collected By: ${safeAscii(params.collectedBy || 'Accounts Office').slice(0, 30)}`, 64, y + sigBoxH - 4);

  if (cfg.showSignature && tpl.branding.signatureDataUrl) {
    tryAddImage(doc, tpl.branding.signatureDataUrl, 152, y - 4, 40, compact ? 11 : 16, true);
  }
  doc.setDrawColor(100, 116, 139);
  doc.line(146, y + sigBoxH - 6.5, 196, y + sigBoxH - 6.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 7.2 : 8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(safeAscii(cfg.signatoryLabel || 'Accounts Officer / Sign').slice(0, 34), 171, y + sigBoxH - 2, {
    align: 'center',
  });

  if (!compact && (cfg.footerNote || cfg.terms)) {
    let fy = y + sigBoxH + 8;
    if (cfg.footerNote) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(safeAscii(cfg.footerNote).slice(0, 120), 105, fy, { align: 'center' });
      fy += 4.8;
    }
    if (cfg.terms) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.4);
      doc.setTextColor(100, 116, 139);
      const wrapped = doc.splitTextToSize(safeAscii(cfg.terms), 176);
      doc.text(wrapped.slice(0, 2), 105, fy, { align: 'center' });
    }
  }
}

export function generateFeeReceiptPdf(params: FeeReceiptPdfParams) {
  const tpl = params.template || getCachedDocumentTemplates(params.schoolId);
  const cfg = tpl.feeReceipt;
  const accent = hexToRgb(cfg.accentColor, [29, 78, 216]);
  const logo = cfg.showLogo ? tpl.branding.logoDataUrl : '';
  const metaLine = buildBrandingLine(tpl, params.schoolAddress);
  const titleText = safeAscii(cfg.title || 'OFFICIAL FEE RECEIPT').toUpperCase();
  const doc = new jsPDF();

  if (cfg.style === 'custom' && cfg.customBgDataUrl) {
    if (cfg.useCustomBgAsHeaderOnly) {
      const hdrH = Math.max(24, Math.min(110, cfg.contentTopMm - 6));
      tryAddImage(doc, cfg.customBgDataUrl, 8, 6, 194, hdrH, true);
      doc.setDrawColor(accent[0], accent[1], accent[2]);
      doc.setLineWidth(0.5);
      doc.line(14, cfg.contentTopMm - 2, 196, cfg.contentTopMm - 2);
      drawFeeReceiptBody(doc, params, tpl, cfg.contentTopMm + 4, false, false);
    } else {
      tryAddImage(doc, cfg.customBgDataUrl, 0, 0, 210, 297, false);
      drawFeeReceiptBody(doc, params, tpl, Math.max(22, cfg.contentTopMm), false, true);
    }
    doc.save(`${safeAscii(params.receiptNumber || 'fee-receipt').replace(/\s+/g, '_')}.pdf`);
    return;
  }

  if (cfg.style === 'dual') {
    const drawHalf = (offsetY: number, copyLabel: string) => {
      doc.setDrawColor(accent[0], accent[1], accent[2]);
      doc.setLineWidth(0.5);
      doc.roundedRect(8, offsetY, 194, 134, 3, 3, 'S');
      doc.setFillColor(accent[0], accent[1], accent[2]);
      doc.rect(8, offsetY, 194, 22, 'F');
      let tx = 14;
      if (logo) {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(12, offsetY + 3, 16, 16, 2, 2, 'F');
        if (tryAddImage(doc, logo, 13, offsetY + 4, 14, 14, true)) tx = 32;
      }
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.text(safeAscii(params.schoolName).toUpperCase().slice(0, 48), tx, offsetY + 10);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(224, 242, 254);
      if (metaLine) doc.text(safeAscii(metaLine).slice(0, 78), tx, offsetY + 16.5);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(156, offsetY + 5, 40, 11, 1.8, 1.8, 'F');
      doc.setTextColor(accent[0], accent[1], accent[2]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.text(copyLabel, 176, offsetY + 11.8, { align: 'center' });

      drawFeeReceiptBody(doc, params, tpl, offsetY + 26, true, false);
    };

    drawHalf(8, 'OFFICE / SCHOOL COPY');
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    if (typeof (doc as any).setLineDashPattern === 'function') {
      (doc as any).setLineDashPattern([3, 2], 0);
    }
    doc.line(8, 148.5, 202, 148.5);
    if (typeof (doc as any).setLineDashPattern === 'function') {
      (doc as any).setLineDashPattern([], 0);
    }
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text('--- CUT HERE ---', 105, 147.2, { align: 'center' });
    drawHalf(154, 'STUDENT / PARENT COPY');
    doc.save(`${safeAscii(params.receiptNumber || 'fee-receipt').replace(/\s+/g, '_')}.pdf`);
    return;
  }

  if (cfg.style === 'modern') {
    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.rect(0, 0, 6, 297, 'F');
    let tx = 14;
    if (logo) {
      if (tryAddImage(doc, logo, 14, 12, 22, 22, true)) tx = 40;
    }
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(safeAscii(params.schoolName).slice(0, 44), tx, 20);
    if (tpl.branding.tagline) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(safeAscii(tpl.branding.tagline).slice(0, 68), tx, 26);
    }
    if (metaLine) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(safeAscii(metaLine).slice(0, 82), tx, tpl.branding.tagline ? 31.5 : 27);
    }
    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.roundedRect(142, 13, 54, 14, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(titleText.slice(0, 24), 169, 21.5, { align: 'center' });
    doc.setDrawColor(accent[0], accent[1], accent[2]);
    doc.setLineWidth(0.6);
    doc.line(14, 38, 196, 38);
    drawFeeReceiptBody(doc, params, tpl, 45, false, false);
    doc.save(`${safeAscii(params.receiptNumber || 'fee-receipt').replace(/\s+/g, '_')}.pdf`);
    return;
  }

  // Classic style (default)
  drawPdfHeader(doc, params.schoolName, titleText, `Receipt: ${params.receiptNumber}`, {
    accentRgb: accent,
    logoDataUrl: logo,
  });
  let y = 42;
  if (tpl.branding.tagline || metaLine) {
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const line = [tpl.branding.tagline, metaLine].filter(Boolean).join(' | ');
    doc.text(safeAscii(line).slice(0, 120), 14, y);
    y += 7;
  }
  drawFeeReceiptBody(doc, params, tpl, y, false, false);
  doc.save(`${safeAscii(params.receiptNumber || 'fee-receipt').replace(/\s+/g, '_')}.pdf`);
}

export interface TransferCertificatePdfParams {
  schoolId?: string;
  template?: SchoolDocumentTemplates;
  schoolName: string;
  schoolCode?: string;
  schoolAddress?: string;
  principalName?: string;
  tcNumber: string;
  issueDate: string;
  dateOfLeaving?: string;
  studentName: string;
  admissionNo?: string;
  guardianName?: string;
  motherName?: string;
  dob?: string;
  lastClassName?: string;
  academicSession?: string;
  reason: string;
  conduct?: string;
  pendingDues?: number;
  remarks?: string;
  issuedBy?: string;
}

export function generateTransferCertificatePdf(params: TransferCertificatePdfParams) {
  const tpl = params.template || getCachedDocumentTemplates(params.schoolId);
  const cfg = tpl.tc;
  const accent = hexToRgb(cfg.accentColor, [30, 58, 138]);
  const logo = cfg.showLogo ? tpl.branding.logoDataUrl : '';
  const subAddress = buildBrandingLine(tpl, params.schoolAddress, params.schoolCode);
  const titleText = safeAscii(cfg.title || 'TRANSFER CERTIFICATE').toUpperCase();
  const subtitleText = safeAscii(cfg.subtitle || '');
  const isCustomFull = cfg.style === 'custom' && Boolean(cfg.customBgDataUrl) && !cfg.useCustomBgAsHeaderOnly;
  const isCustomHeader = cfg.style === 'custom' && Boolean(cfg.customBgDataUrl) && cfg.useCustomBgAsHeaderOnly;
  const doc = new jsPDF();

  let y = 52;

  if (isCustomFull) {
    tryAddImage(doc, cfg.customBgDataUrl, 0, 0, 210, 297, false);
    y = Math.max(28, cfg.contentTopMm);
  } else if (isCustomHeader) {
    const hdrH = Math.max(26, Math.min(115, cfg.contentTopMm - 8));
    tryAddImage(doc, cfg.customBgDataUrl, 10, 8, 190, hdrH, true);
    doc.setDrawColor(accent[0], accent[1], accent[2]);
    doc.setLineWidth(0.7);
    doc.rect(7, 7, 196, 283);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(accent[0], accent[1], accent[2]);
    doc.text(titleText, 105, hdrH + 15, { align: 'center' });
    y = hdrH + 20;
  } else if (cfg.style === 'minimal') {
    doc.setDrawColor(accent[0], accent[1], accent[2]);
    doc.setLineWidth(0.7);
    doc.rect(10, 10, 190, 277);
    if (logo) tryAddImage(doc, logo, 16, 15, 22, 22, true);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(safeAscii(params.schoolName).toUpperCase().slice(0, 48), 105, 23, { align: 'center' });
    if (subAddress) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(71, 85, 105);
      doc.text(safeAscii(subAddress).slice(0, 100), 105, 29.5, { align: 'center' });
    }
    doc.setDrawColor(accent[0], accent[1], accent[2]);
    doc.setLineWidth(0.5);
    doc.line(20, 35, 190, 35);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(accent[0], accent[1], accent[2]);
    doc.text(subtitleText ? `${titleText} (${subtitleText})` : titleText, 105, 43, { align: 'center' });
    y = 49;
  } else if (cfg.style === 'modern') {
    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.rect(0, 0, 210, 7, 'F');
    doc.rect(0, 290, 210, 7, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.rect(10, 12, 190, 273);
    if (logo) tryAddImage(doc, logo, 16, 17, 24, 24, true);
    doc.setTextColor(accent[0], accent[1], accent[2]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16.5);
    doc.text(safeAscii(params.schoolName).toUpperCase().slice(0, 46), 105, 25, { align: 'center' });
    if (tpl.branding.tagline) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.2);
      doc.setTextColor(71, 85, 105);
      doc.text(safeAscii(tpl.branding.tagline).slice(0, 80), 105, 30.5, { align: 'center' });
    }
    if (subAddress) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(safeAscii(subAddress).slice(0, 98), 105, tpl.branding.tagline ? 35.5 : 31.5, { align: 'center' });
    }
    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.roundedRect(52, 40, 106, 9, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(titleText.slice(0, 40), 105, 46, { align: 'center' });
    y = 55;
  } else {
    // Formal bordered (default)
    doc.setDrawColor(accent[0], accent[1], accent[2]);
    doc.setLineWidth(0.9);
    doc.rect(7, 7, 196, 283);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.rect(10, 10, 190, 277);

    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.rect(10, 10, 190, 36, 'F');
    if (logo) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(15, 15, 24, 24, 2.5, 2.5, 'F');
      tryAddImage(doc, logo, 16.5, 16.5, 21, 21, true);
    }
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15.5);
    doc.text(safeAscii(params.schoolName).toUpperCase().slice(0, 46), 105, 22, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(224, 242, 254);
    if (subAddress) {
      doc.text(safeAscii(subAddress).slice(0, 96), 105, 29, { align: 'center' });
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(253, 224, 71);
    doc.text(subtitleText ? `${titleText} (${subtitleText})` : titleText, 105, 39, { align: 'center' });
    y = 53;
  }

  // Meta strip
  withOpacity(doc, isCustomFull ? 0.9 : 1, () => {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(16, y, 178, 11.5, 2, 2, 'FD');
  });
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.2);
  doc.setFont('helvetica', 'bold');
  doc.text(`TC No.: ${safeAscii(params.tcNumber)}`, 21, y + 7.5);
  doc.text(`Admission No.: ${safeAscii(params.admissionNo || '-')}`, 84, y + 7.5);
  doc.text(`Issue Date: ${safeAscii(params.issueDate)}`, 189, y + 7.5, { align: 'right' });

  y += 18;
  const rows: Array<[string, string]> = [
    ['1. Name of Student', safeAscii(params.studentName)],
    ['2. Father / Guardian Name', safeAscii(params.guardianName || '-')],
    ['3. Mother Name', safeAscii(params.motherName || '-')],
    ['4. Date of Birth', safeAscii(params.dob || '-')],
    ['5. Class Last Studied', safeAscii(params.lastClassName || '-')],
    ['6. Academic Session', safeAscii(params.academicSession || '-')],
    ['7. Date of Leaving School', safeAscii(params.dateOfLeaving || params.issueDate)],
    ['8. Reason for Leaving', safeAscii(params.reason)],
    ['9. General Conduct & Character', safeAscii(params.conduct || 'Good')],
    [
      '10. Fee & Facility Dues',
      Number(params.pendingDues || 0) > 0
        ? `Pending Dues: INR ${Number(params.pendingDues).toLocaleString('en-IN')}`
        : 'All Fees, Hostel & Transport Dues Cleared (No Dues)',
    ],
    ['11. Remarks (if any)', safeAscii(params.remarks || 'Promoted / Eligible for next academic institution')],
  ];

  const availableH = Math.max(96, 224 - y);
  const step = Math.min(12, availableH / rows.length);
  doc.setFontSize(step < 10 ? 8.6 : 9.4);
  for (let i = 0; i < rows.length; i++) {
    const [label, val] = rows[i];
    if (i % 2 === 0 || isCustomFull) {
      withOpacity(doc, isCustomFull ? 0.84 : 1, () => {
        doc.setFillColor(i % 2 === 0 ? 248 : 255, i % 2 === 0 ? 250 : 255, i % 2 === 0 ? 252 : 255);
        doc.rect(16, y - step * 0.4, 178, step - 0.5, 'F');
      });
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(16, y + step * 0.55, 194, y + step * 0.55);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text(label, 20, y + 1.8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(val, 96);
    doc.text(wrapped[0] || '-', 92, y + 1.8);
    y += step;
  }

  y += 6;
  const decl = safeAscii(
    cfg.declaration ||
      'Certified that the above particulars are in accordance with the official School Admission & Withdrawal Register.',
  );
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.6);
  doc.setTextColor(71, 85, 105);
  const declLines = doc.splitTextToSize(decl, 178);
  doc.text(declLines.slice(0, 2), 16, Math.min(y, 230));

  // Footer: Seal / Stamp & 3 Signatories
  const sigY = 238;
  if (cfg.showStamp) {
    if (tpl.branding.stampDataUrl) {
      tryAddImage(doc, tpl.branding.stampDataUrl, 19, sigY - 3, 28, 28, true);
    } else {
      doc.setDrawColor(accent[0], accent[1], accent[2]);
      doc.setLineWidth(0.5);
      doc.circle(34, sigY + 12, 13.5, 'S');
      doc.setLineWidth(0.22);
      doc.circle(34, sigY + 12, 11.5, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(accent[0], accent[1], accent[2]);
      doc.text('OFFICIAL', 34, sigY + 10, { align: 'center' });
      doc.text('SCHOOL SEAL', 34, sigY + 13.5, { align: 'center' });
      doc.text('/ STAMP', 34, sigY + 17, { align: 'center' });
    }
  } else {
    doc.setDrawColor(100, 116, 139);
    doc.line(18, sigY + 21, 64, sigY + 21);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(safeAscii(cfg.leftSignLabel || 'Prepared By').slice(0, 24), 41, sigY + 26, { align: 'center' });
  }

  doc.setDrawColor(100, 116, 139);
  doc.line(78, sigY + 21, 128, sigY + 21);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(safeAscii(cfg.midSignLabel || 'Checked / Verified By').slice(0, 26), 103, sigY + 26, { align: 'center' });
  if (params.issuedBy) {
    doc.setFontSize(7.2);
    doc.text(safeAscii(params.issuedBy).slice(0, 28), 103, sigY + 31, { align: 'center' });
  }

  if (cfg.showSignature && tpl.branding.signatureDataUrl) {
    tryAddImage(doc, tpl.branding.signatureDataUrl, 145, sigY + 2, 42, 17, true);
  }
  doc.setDrawColor(15, 23, 42);
  doc.line(140, sigY + 21, 192, sigY + 21);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(15, 23, 42);
  doc.text(safeAscii(cfg.rightSignLabel || 'Principal / Head of School').slice(0, 28), 166, sigY + 26, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    params.principalName ? `${safeAscii(params.principalName)} (Sign & Stamp)` : '(Signature & Stamp)',
    166,
    sigY + 31,
    { align: 'center' },
  );

  doc.save(`TC-${safeAscii(params.tcNumber).replace(/\s+/g, '_')}.pdf`);
}

export function generatePayslipPdf(params: {
  schoolId?: string;
  template?: SchoolDocumentTemplates;
  schoolName: string;
  monthLabel: string;
  employeeName: string;
  employeeCode?: string;
  designation?: string;
  department?: string;
  basicSalary: number;
  allowances: number;
  allowanceItems?: Array<{ name: string; amount: number }>;
  deductionItems?: Array<{ name: string; amount: number }>;
  fixedDeductions?: number;
  overtimePay: number;
  overtimeHours?: number;
  attendanceDeduction?: number;
  deductions: number;
  netSalary: number;
  status: string;
  utr?: string;
  paidAt?: string;
  workingDays?: number;
  presentDays?: number;
  halfDays?: number;
  absentDays?: number;
  leaveDays?: number;
  paidLeaveDays?: number;
  unpaidLeaveDays?: number;
}) {
  const tpl = params.template || getCachedDocumentTemplates(params.schoolId);
  const doc = new jsPDF();
  let y = 48;
  if (tpl.other.applyLetterheadToPayslip && tpl.other.letterheadDataUrl) {
    tryAddImage(doc, tpl.other.letterheadDataUrl, 10, 8, 190, 30, true);
    doc.setDrawColor(203, 213, 225);
    doc.line(14, 41, 196, 41);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(safeAscii(`SALARY SLIP - ${params.monthLabel}`).toUpperCase(), 14, 48);
    doc.setFontSize(9);
    doc.text(`Status: ${safeAscii(params.status)}`, 196, 48, { align: 'right' });
    y = 54;
  } else {
    drawPdfHeader(doc, params.schoolName, `SALARY PAYSLIP - ${params.monthLabel}`, `Status: ${params.status}`, {
      logoDataUrl: tpl.other.applyLogoToPayslip ? tpl.branding.logoDataUrl : '',
      accentRgb: hexToRgb(tpl.feeReceipt.accentColor, [7, 19, 45]),
    });
  }

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, 182, 42, 3, 3, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Employee Name: ${safeAscii(params.employeeName)}`, 20, y + 10);
  doc.text(`Staff ID: ${safeAscii(params.employeeCode || '-')}`, 20, y + 18);
  doc.text(`Department: ${safeAscii(params.department || 'General')}`, 20, y + 26);
  if (params.workingDays !== undefined) {
    const paidLv = params.paidLeaveDays !== undefined ? ` | PaidLv ${params.paidLeaveDays}` : '';
    const unpaidLv = params.unpaidLeaveDays ? ` | LOP ${params.unpaidLeaveDays}` : '';
    doc.text(
      `Attendance: P ${params.presentDays ?? 0} | HD ${params.halfDays ?? 0} | A ${params.absentDays ?? 0} | Lv ${params.leaveDays ?? 0}${paidLv}${unpaidLv} / ${params.workingDays}d`,
      20,
      y + 35,
    );
  }
  doc.text(`Designation: ${safeAscii(params.designation || 'Staff')}`, 120, y + 10);
  doc.text(`Payment Ref / UTR: ${safeAscii(params.utr || 'Pending')}`, 120, y + 18);
  doc.text(`Paid Date: ${safeAscii(params.paidAt || '-')}`, 120, y + 26);
  if (params.overtimeHours !== undefined) {
    doc.text(`Overtime Logged: ${params.overtimeHours} hrs`, 120, y + 35);
  }

  y += 52;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Salary Component', 20, y + 7);
  doc.text('Amount (INR)', 190, y + 7, { align: 'right' });

  const attCut = Math.abs(Number(params.attendanceDeduction || 0));
  const fixedItems = (params.deductionItems || []).filter((d) => Number(d.amount || 0) > 0);
  const fixedSum = fixedItems.length
    ? fixedItems.reduce((s, d) => s + Number(d.amount || 0), 0)
    : Math.max(0, Number(params.fixedDeductions || 0));
  const otherCut = Math.max(0, Math.abs(Number(params.deductions || 0)) - attCut - fixedSum);

  const lines: Array<[string, number]> = [['Basic Salary', params.basicSalary]];
  const allowList = (params.allowanceItems || []).filter((a) => Number(a.amount || 0) > 0);
  if (allowList.length > 0) {
    for (const al of allowList) {
      lines.push([`Allowance: ${safeAscii(al.name)}`, Number(al.amount || 0)]);
    }
  } else {
    lines.push(['Allowances', params.allowances]);
  }
  lines.push([
    params.overtimeHours ? `Approved Overtime Pay (${params.overtimeHours} hrs)` : 'Approved Overtime Pay',
    params.overtimePay,
  ]);

  if (attCut > 0) {
    lines.push([
      `Absent / Half-Day / Unpaid Cut (${params.absentDays ?? 0}A, ${params.halfDays ?? 0}HD)`,
      -attCut,
    ]);
  }
  for (const ded of fixedItems) {
    lines.push([`Deduction: ${safeAscii(ded.name)}`, -Math.abs(Number(ded.amount || 0))]);
  }
  if (!fixedItems.length && fixedSum > 0) {
    lines.push(['Structure Deductions', -fixedSum]);
  }
  if (otherCut > 0 || (attCut === 0 && fixedSum === 0)) {
    lines.push(['Other Deductions / Advances', -otherCut]);
  }

  y += 17;
  doc.setFont('helvetica', 'normal');
  for (const [label, amt] of lines) {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    doc.text(label, 20, y);
    doc.text(`${amt < 0 ? '-' : ''}INR ${Math.abs(amt).toLocaleString('en-IN')}`, 190, y, { align: 'right' });
    y += 9;
  }
  doc.line(14, y, 196, y);
  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Net Payable Salary', 20, y);
  doc.text(`INR ${Number(params.netSalary || 0).toLocaleString('en-IN')}`, 190, y, { align: 'right' });

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(
    safeAscii(tpl.other.payslipFooter || 'This is a computer-generated payslip.'),
    14,
    y + 20,
  );
  doc.save(
    `payslip-${safeAscii(params.employeeName).replace(/\s+/g, '_')}-${safeAscii(params.monthLabel).replace(/\s+/g, '_')}.pdf`,
  );
}

export function generateAttendanceRegisterPdf(params: {
  schoolName: string;
  className: string;
  date: string;
  rows: Array<{ studentName: string; rollNo?: string; status: string; remarks?: string }>;
}) {
  const doc = new jsPDF();
  drawPdfHeader(doc, params.schoolName, `ATTENDANCE REGISTER — ${params.className}`, `Date: ${params.date}`);
  let y = 46;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Roll', 18, y + 7);
  doc.text('Student Name', 40, y + 7);
  doc.text('Status', 135, y + 7);
  doc.text('Remarks', 165, y + 7);
  y += 16;
  doc.setFont('helvetica', 'normal');
  for (const row of params.rows) {
    doc.text(safeAscii(row.rollNo || '—'), 18, y);
    doc.text(safeAscii(row.studentName), 40, y);
    doc.text(safeAscii(row.status.toUpperCase()), 135, y);
    doc.text(safeAscii(row.remarks || '—').slice(0, 22), 165, y);
    y += 8;
    if (y > 270) {
      doc.addPage();
      y = 20;
    }
  }
  doc.save(`attendance-${safeAscii(params.className).replace(/\s+/g, '_')}-${params.date}.pdf`);
}

export function generateSubscriptionInvoicePdf(params: {
  platformName?: string;
  invoiceNumber: string;
  receiptNumber?: string;
  schoolName: string;
  schoolCode?: string;
  planName: string;
  billingCycle: string;
  amount: number;
  discountAmount?: number;
  utr: string;
  paymentMode: string;
  status: string;
  submittedAt: string;
  verifiedAt?: string;
  remarks?: string;
}) {
  const doc = new jsPDF();
  const title = params.status === 'VERIFIED' ? 'OFFICIAL SUBSCRIPTION RECEIPT & INVOICE' : 'SUBSCRIPTION INVOICE STATEMENT';
  drawPdfHeader(
    doc,
    params.platformName || 'School Office Suite',
    title,
    `Invoice: ${params.invoiceNumber}`,
  );
  let y = 46;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, 182, 42, 3, 3, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Billed School Tenant', 20, y + 9);
  doc.setFont('helvetica', 'normal');
  doc.text(`School: ${safeAscii(params.schoolName)}`, 20, y + 18);
  doc.text(`Tenant Code: ${safeAscii(params.schoolCode || '—')}`, 20, y + 26);
  doc.text(`Plan: ${safeAscii(params.planName)} (${safeAscii(params.billingCycle)})`, 20, y + 34);
  doc.text(`Receipt No: ${safeAscii(params.receiptNumber || '—')}`, 118, y + 18);
  doc.text(`Payment Mode: ${safeAscii(params.paymentMode)}`, 118, y + 26);
  doc.text(`Status: ${safeAscii(params.status)}`, 118, y + 34);

  y += 52;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Subscription Description', 20, y + 7);
  doc.text('Amount (INR)', 190, y + 7, { align: 'right' });

  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.text(`${safeAscii(params.planName)} Plan — ${safeAscii(params.billingCycle)} (Unlimited Students & Teachers)`, 20, y);
  doc.text(`INR ${Number(params.amount || 0).toLocaleString('en-IN')}`, 190, y, { align: 'right' });

  if (Number(params.discountAmount || 0) > 0) {
    y += 9;
    doc.text('Promotional / Institutional Discount Applied', 20, y);
    doc.text(`-INR ${Number(params.discountAmount || 0).toLocaleString('en-IN')}`, 190, y, { align: 'right' });
  }

  y += 10;
  doc.line(14, y, 196, y);
  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.text('Net Transaction Total', 20, y);
  doc.text(`INR ${Number(params.amount || 0).toLocaleString('en-IN')}`, 190, y, { align: 'right' });

  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`UTR / Reference: ${safeAscii(params.utr)}`, 14, y);
  doc.text(`Submitted: ${safeAscii(params.submittedAt)}`, 14, y + 7);
  if (params.verifiedAt) {
    doc.text(`Verified / Reconciled: ${safeAscii(params.verifiedAt)}`, 14, y + 14);
  }
  if (params.remarks) {
    doc.text(`Remarks: ${safeAscii(params.remarks).slice(0, 90)}`, 14, y + 21);
  }
  doc.text('Computer-generated platform billing document.', 196, y + 28, { align: 'right' });

  doc.save(`${safeAscii(params.invoiceNumber || params.receiptNumber || 'subscription-invoice')}.pdf`);
}

function drawAuthorizedSignatureFooter(doc: jsPDF, pageWidth = 210, bottomY?: number) {
  const pageHeight = doc.internal.pageSize.getHeight();
  const y = bottomY ?? pageHeight - 16;
  doc.setDrawColor(148, 163, 184);
  doc.line(pageWidth - 68, y - 4, pageWidth - 12, y - 4);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Authorized Signature', pageWidth - 12, y + 1, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`Generated: ${new Date().toISOString().slice(0, 10)}`, 12, y + 1);
}

export function generateMonthlyAttendanceSummaryPdf(params: {
  schoolName: string;
  monthLabel: string;
  departmentLabel?: string;
  finalizedStatus?: string;
  rows: Array<{
    employeeCode: string;
    staffName: string;
    departmentName: string;
    presentDays: number;
    absentDays: number;
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    halfDays: number;
    holidayDays: number;
    weeklyOffDays: number;
    overtimeHours: number;
    totalLateMinutes: number;
    payableDays: number;
  }>;
}) {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFillColor(7, 19, 45);
  doc.rect(0, 0, 297, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(safeAscii(params.schoolName), 12, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(125, 211, 252);
  doc.text(
    safeAscii(`MONTHLY ATTENDANCE SUMMARY — ${params.monthLabel}${params.departmentLabel ? ` (${params.departmentLabel})` : ''}`),
    12,
    22,
  );
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9);
  doc.text(safeAscii(`Status: ${params.finalizedStatus || 'OPEN'}`), 285, 18, { align: 'right' });

  const totalPresent = params.rows.reduce((s, r) => s + Number(r.presentDays || 0), 0);
  const totalAbsent = params.rows.reduce((s, r) => s + Number(r.absentDays || 0), 0);
  const totalOt = params.rows.reduce((s, r) => s + Number(r.overtimeHours || 0), 0);
  doc.setFillColor(239, 246, 255);
  doc.rect(12, 33, 273, 8, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(
    `Employees: ${params.rows.length}   |   Total Present-Days: ${totalPresent}   |   Total Absent-Days: ${totalAbsent}   |   Total Overtime: ${totalOt.toFixed(1)} hrs`,
    15,
    38.5,
  );

  let y = 44;
  doc.setFillColor(241, 245, 249);
  doc.rect(12, y, 273, 9, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Emp ID', 15, y + 6);
  doc.text('Employee Name', 38, y + 6);
  doc.text('Dept', 95, y + 6);
  doc.text('Pres', 135, y + 6, { align: 'right' });
  doc.text('Abs', 151, y + 6, { align: 'right' });
  doc.text('PaidLv', 168, y + 6, { align: 'right' });
  doc.text('Unpaid', 186, y + 6, { align: 'right' });
  doc.text('Half', 202, y + 6, { align: 'right' });
  doc.text('Hol', 217, y + 6, { align: 'right' });
  doc.text('W.Off', 233, y + 6, { align: 'right' });
  doc.text('OT(h)', 250, y + 6, { align: 'right' });
  doc.text('Late(m)', 267, y + 6, { align: 'right' });
  doc.text('PayDays', 283, y + 6, { align: 'right' });

  y += 14;
  doc.setFont('helvetica', 'normal');
  for (const r of params.rows) {
    if (y > 180) {
      doc.addPage();
      y = 18;
    }
    doc.text(safeAscii(r.employeeCode || '—').slice(0, 11), 15, y);
    doc.text(safeAscii(r.staffName).slice(0, 26), 38, y);
    doc.text(safeAscii(r.departmentName).slice(0, 16), 95, y);
    doc.text(String(r.presentDays), 135, y, { align: 'right' });
    doc.text(String(r.absentDays), 151, y, { align: 'right' });
    doc.text(String(r.paidLeaveDays), 168, y, { align: 'right' });
    doc.text(String(r.unpaidLeaveDays), 186, y, { align: 'right' });
    doc.text(String(r.halfDays), 202, y, { align: 'right' });
    doc.text(String(r.holidayDays), 217, y, { align: 'right' });
    doc.text(String(r.weeklyOffDays), 233, y, { align: 'right' });
    doc.text(String(r.overtimeHours), 250, y, { align: 'right' });
    doc.text(String(r.totalLateMinutes), 267, y, { align: 'right' });
    doc.text(String(r.payableDays), 283, y, { align: 'right' });
    y += 7.5;
  }

  drawAuthorizedSignatureFooter(doc, 297);
  doc.save(`monthly-attendance-${safeAscii(params.monthLabel)}.pdf`);
}

export function generateDailyAttendancePdf(params: {
  schoolName: string;
  date: string;
  calendarLabel: string;
  departmentLabel?: string;
  rows: Array<{
    employeeCode: string;
    staffName: string;
    departmentName: string;
    designation: string;
    shift: string;
    inTime: string;
    outTime: string;
    lateMinutes: number;
    workingHours: number;
    status: string;
    remarks: string;
  }>;
}) {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFillColor(7, 19, 45);
  doc.rect(0, 0, 297, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(safeAscii(params.schoolName), 12, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(125, 211, 252);
  doc.text(
    safeAscii(`DAILY EMPLOYEE ATTENDANCE — ${params.date}${params.departmentLabel ? ` (${params.departmentLabel})` : ''}`),
    12,
    22,
  );
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9);
  doc.text(safeAscii(params.calendarLabel), 285, 18, { align: 'right' });

  const presCnt = params.rows.filter((r) => r.status === 'present' || r.status === 'work_from_home').length;
  const absCnt = params.rows.filter((r) => r.status === 'absent').length;
  const lateCnt = params.rows.filter((r) => r.lateMinutes > 0 || r.status === 'late').length;
  const hdCnt = params.rows.filter((r) => r.status === 'half_day').length;
  const lvCnt = params.rows.filter((r) => r.status === 'paid_leave' || r.status === 'unpaid_leave' || r.status === 'comp_off').length;

  doc.setFillColor(239, 246, 255);
  doc.rect(12, 33, 273, 8, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(
    `Total: ${params.rows.length}   |   Present: ${presCnt}   |   Late: ${lateCnt}   |   Half Day: ${hdCnt}   |   On Leave: ${lvCnt}   |   Absent: ${absCnt}`,
    15,
    38.5,
  );

  let y = 44;
  doc.setFillColor(241, 245, 249);
  doc.rect(12, y, 273, 9, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Emp ID', 15, y + 6);
  doc.text('Employee Name', 38, y + 6);
  doc.text('Department', 90, y + 6);
  doc.text('Designation', 128, y + 6);
  doc.text('Shift', 164, y + 6);
  doc.text('In', 194, y + 6);
  doc.text('Out', 210, y + 6);
  doc.text('Late', 227, y + 6, { align: 'right' });
  doc.text('Hrs', 241, y + 6, { align: 'right' });
  doc.text('Status', 246, y + 6);
  doc.text('Remarks', 270, y + 6);

  y += 14;
  doc.setFont('helvetica', 'normal');
  for (const r of params.rows) {
    if (y > 180) {
      doc.addPage();
      y = 18;
    }
    doc.text(safeAscii(r.employeeCode || '—').slice(0, 10), 15, y);
    doc.text(safeAscii(r.staffName).slice(0, 24), 38, y);
    doc.text(safeAscii(r.departmentName).slice(0, 17), 90, y);
    doc.text(safeAscii(r.designation).slice(0, 16), 128, y);
    doc.text(safeAscii(r.shift).slice(0, 14), 164, y);
    doc.text(safeAscii(r.inTime || '—'), 194, y);
    doc.text(safeAscii(r.outTime || '—'), 210, y);
    doc.text(`${r.lateMinutes}m`, 227, y, { align: 'right' });
    doc.text(`${r.workingHours.toFixed(1)}h`, 241, y, { align: 'right' });
    doc.text(safeAscii(r.status.replace(/_/g, ' ').toUpperCase()).slice(0, 12), 246, y);
    doc.text(safeAscii(r.remarks || '—').slice(0, 14), 270, y);
    y += 7.5;
  }

  drawAuthorizedSignatureFooter(doc, 297);
  doc.save(`daily-attendance-${safeAscii(params.date)}.pdf`);
}

export function generateMonthlyAttendanceDetailPdf(params: {
  schoolName: string;
  monthLabel: string;
  employeeName: string;
  employeeCode: string;
  departmentName: string;
  designation: string;
  joiningDate?: string;
  employmentStatus?: string;
  stats: {
    workingDays: number;
    presentDays: number;
    absentDays: number;
    halfDays: number;
    approvedLeaves: number;
    holidays: number;
    weeklyOffs: number;
    lateArrivals: number;
    attendancePercentage: number;
  };
  dailyRows: Array<{
    date: string;
    dayName: string;
    inTime: string;
    outTime: string;
    workingHours: string;
    status: string;
    remarks: string;
  }>;
}) {
  const doc = new jsPDF();
  drawPdfHeader(
    doc,
    params.schoolName,
    `MONTHLY ATTENDANCE DETAIL — ${params.monthLabel}`,
    `Emp ID: ${params.employeeCode || '—'}`,
  );

  let y = 42;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, 182, 34, 3, 3, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(safeAscii(params.employeeName), 20, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Employee ID: ${safeAscii(params.employeeCode || '—')}`, 20, y + 16);
  doc.text(`Department: ${safeAscii(params.departmentName)}`, 20, y + 23);
  doc.text(`Designation: ${safeAscii(params.designation)}`, 20, y + 30);
  doc.text(`Joining Date: ${safeAscii(params.joiningDate || '—')}`, 115, y + 16);
  doc.text(`Status: ${safeAscii(params.employmentStatus || 'ACTIVE')}`, 115, y + 23);
  doc.text(`Attendance %: ${params.stats.attendancePercentage.toFixed(1)}%`, 115, y + 30);

  y += 40;
  doc.setFillColor(239, 246, 255);
  doc.roundedRect(14, y, 182, 16, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(
    `Working: ${params.stats.workingDays}   Present: ${params.stats.presentDays}   Absent: ${params.stats.absentDays}   Half Day: ${params.stats.halfDays}   Leave: ${params.stats.approvedLeaves}   Late: ${params.stats.lateArrivals}   Holidays: ${params.stats.holidays}   W.Off: ${params.stats.weeklyOffs}`,
    18,
    y + 10,
  );

  y += 22;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Date', 17, y + 5.5);
  doc.text('Day', 42, y + 5.5);
  doc.text('Check In', 62, y + 5.5);
  doc.text('Check Out', 84, y + 5.5);
  doc.text('Work Hrs', 108, y + 5.5);
  doc.text('Status', 132, y + 5.5);
  doc.text('Remarks', 160, y + 5.5);

  y += 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  for (const r of params.dailyRows) {
    if (y > 268) {
      doc.addPage();
      y = 18;
    }
    doc.text(safeAscii(r.date), 17, y);
    doc.text(safeAscii(r.dayName).slice(0, 6), 42, y);
    doc.text(safeAscii(r.inTime || '—'), 62, y);
    doc.text(safeAscii(r.outTime || '—'), 84, y);
    doc.text(safeAscii(r.workingHours), 108, y);
    doc.text(safeAscii(r.status).slice(0, 14), 132, y);
    doc.text(safeAscii(r.remarks || '—').slice(0, 22), 160, y);
    y += 6.5;
  }

  drawAuthorizedSignatureFooter(doc, 210);
  doc.save(`monthly-detail-${safeAscii(params.employeeCode || params.employeeName).replace(/\s+/g, '_')}-${safeAscii(params.monthLabel)}.pdf`);
}

export function generateAttendanceReportPdf(params: {
  schoolName: string;
  reportTitle: string;
  periodLabel: string;
  summaryItems: Array<{ label: string; value: string | number }>;
  headers: string[];
  rows: Array<Array<unknown>>;
  filename: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFillColor(7, 19, 45);
  doc.rect(0, 0, 297, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(safeAscii(params.schoolName), 12, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(125, 211, 252);
  doc.text(safeAscii(params.reportTitle.toUpperCase()), 12, 22);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9);
  doc.text(safeAscii(params.periodLabel), 285, 18, { align: 'right' });

  let y = 34;
  if (params.summaryItems.length > 0) {
    doc.setFillColor(239, 246, 255);
    doc.rect(12, y, 273, 10, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    const summaryText = params.summaryItems
      .map((item) => `${safeAscii(item.label)}: ${safeAscii(item.value)}`)
      .join('   |   ');
    doc.text(summaryText.slice(0, 145), 15, y + 6.5);
    y += 13;
  }

  const colCount = Math.max(1, params.headers.length);
  const usableWidth = 273;
  const colWidth = usableWidth / colCount;

  const drawTableHeader = (topY: number) => {
    doc.setFillColor(241, 245, 249);
    doc.rect(12, topY, usableWidth, 9, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    params.headers.forEach((h, idx) => {
      const maxChars = Math.max(8, Math.floor(colWidth / 1.9));
      doc.text(safeAscii(h).slice(0, maxChars), 14 + idx * colWidth, topY + 6);
    });
  };

  drawTableHeader(y);
  y += 13;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);

  if (params.rows.length === 0) {
    doc.text('No records matched the selected report filters.', 15, y);
  } else {
    for (const row of params.rows) {
      if (y > 180) {
        doc.addPage();
        y = 16;
        drawTableHeader(y);
        y += 13;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
      }
      row.slice(0, colCount).forEach((cell, idx) => {
        const maxChars = Math.max(8, Math.floor(colWidth / 1.8));
        doc.text(safeAscii(cell).slice(0, maxChars), 14 + idx * colWidth, y);
      });
      y += 7;
    }
  }

  drawAuthorizedSignatureFooter(doc, 297);
  doc.save(params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`);
}

export function generateAnnualExpenseReportPdf(params: {
  schoolName: string;
  fiscalYearLabel: string;
  totalSpent: number;
  categoryTotals: Array<{ category: string; amount: number; count: number }>;
  rows: Array<{
    date: string;
    title: string;
    category: string;
    department: string;
    vendor: string;
    paymentMode: string;
    amount: number;
  }>;
}) {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFillColor(7, 19, 45);
  doc.rect(0, 0, 297, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(safeAscii(params.schoolName), 12, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(125, 211, 252);
  doc.text(safeAscii(`ANNUAL EXPENSE REPORT — ${params.fiscalYearLabel}`), 12, 22);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9.5);
  doc.text(`Total Spend: INR ${Number(params.totalSpent || 0).toLocaleString('en-IN')}`, 285, 18, { align: 'right' });

  let y = 35;
  doc.setFillColor(239, 246, 255);
  doc.rect(12, y, 273, 10, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const topCats = params.categoryTotals
    .slice(0, 5)
    .map((c) => `${safeAscii(c.category)}: INR ${c.amount.toLocaleString('en-IN')} (${c.count})`)
    .join('   |   ');
  doc.text((topCats || `Total Entries: ${params.rows.length}`).slice(0, 145), 15, y + 6.5);

  y += 14;
  doc.setFillColor(241, 245, 249);
  doc.rect(12, y, 273, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Date', 15, y + 6);
  doc.text('Particulars / Expense Title', 42, y + 6);
  doc.text('Category', 120, y + 6);
  doc.text('Department', 165, y + 6);
  doc.text('Vendor / Ref', 208, y + 6);
  doc.text('Mode', 248, y + 6);
  doc.text('Amount (INR)', 283, y + 6, { align: 'right' });

  y += 13;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  for (const r of params.rows) {
    if (y > 180) {
      doc.addPage();
      y = 18;
    }
    doc.text(safeAscii(r.date).slice(0, 12), 15, y);
    doc.text(safeAscii(r.title).slice(0, 36), 42, y);
    doc.text(safeAscii(r.category).slice(0, 20), 120, y);
    doc.text(safeAscii(r.department).slice(0, 18), 165, y);
    doc.text(safeAscii(r.vendor || '—').slice(0, 18), 208, y);
    doc.text(safeAscii(r.paymentMode || '—').slice(0, 12), 248, y);
    doc.text(`INR ${Number(r.amount || 0).toLocaleString('en-IN')}`, 283, y, { align: 'right' });
    y += 7;
  }

  drawAuthorizedSignatureFooter(doc, 297);
  doc.save(`annual-expense-report-${safeAscii(params.fiscalYearLabel).replace(/\s+/g, '_')}.pdf`);
}


