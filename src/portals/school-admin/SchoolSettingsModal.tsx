import React, { useEffect, useState } from 'react';
import type { User } from '../../lib/authTypes';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileBadge2,
  FileText,
  ImagePlus,
  Receipt,
  Save,
  Share,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { usePWAInstall } from '../../lib/usePWAInstall';
import { Modal, PhoneNumberInput } from '../../components/UiPrimitives';
import {
  compressImageToDataUrl,
  DEFAULT_SCHOOL_DOCUMENT_TEMPLATES,
  estimateTemplatesBytes,
  FeeReceiptStyle,
  getCachedDocumentTemplates,
  loadSchoolDocumentTemplates,
  MAX_TEMPLATES_BYTES,
  saveSchoolDocumentTemplates,
  SchoolDocumentTemplates,
  TcStyle,
} from '../../lib/documentTemplates';
import {
  generateFeeReceiptPdf,
  generateTransferCertificatePdf,
} from '../../lib/exports';
import { MODULE_CATALOG } from '../../lib/moduleCatalog';
import { PortalSession } from '../../lib/types';

export interface SchoolProfileFormState {
  name: string;
  principalName: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
}

type SettingsTab = 'info' | 'fee_receipt' | 'tc' | 'other' | 'app';

const ACCENT_SWATCHES = ['#1d4ed8', '#0f766e', '#4338ca', '#1e293b', '#9f1239', '#b45309'];

function ImageUploadTile({
  label,
  hint,
  value,
  onUpload,
  onRemove,
  busy,
  tall = false,
}: {
  label: string;
  hint: string;
  value: string;
  onUpload: (file: File) => void;
  onRemove: () => void;
  busy?: boolean;
  tall?: boolean;
}) {
  return (
    <div className="rounded-xl border border-[#244a82] bg-[#081530]/80 p-3 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-white truncate">{label}</p>
          <p className="text-[11px] text-slate-400">{hint}</p>
        </div>
        {value && (
          <button
            type="button"
            onClick={onRemove}
            className="p-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 shrink-0"
            title={`Remove ${label}`}
            aria-label={`Remove ${label}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {value ? (
        <div
          className={`rounded-lg border border-slate-300/60 bg-white flex items-center justify-center overflow-hidden p-2 ${
            tall ? 'h-36' : 'h-24'
          }`}
        >
          <img src={value} alt={label} className="max-h-full max-w-full object-contain" />
        </div>
      ) : (
        <div
          className={`rounded-lg border-2 border-dashed border-[#2b5ea3] bg-[#061229]/70 flex flex-col items-center justify-center gap-1 text-slate-400 ${
            tall ? 'h-28' : 'h-20'
          }`}
        >
          <ImagePlus className="w-5 h-5 text-cyan-400" />
          <span className="text-[11px]">No file uploaded</span>
        </div>
      )}

      <label className="erp-btn-secondary w-full !py-1.5 text-xs cursor-pointer">
        <Upload className="w-3.5 h-3.5" />
        <span>{busy ? 'Processing…' : value ? 'Replace Image' : 'Upload PNG / JPG'}</span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUpload(f);
            e.target.value = '';
          }}
        />
      </label>
    </div>
  );
}

export function SchoolSettingsModal({
  open,
  onClose,
  session,
  authUser,
  schoolForm,
  setSchoolForm,
  onSaveSchoolProfile,
  savingProfile,
  enabledModules,
  notify,
  initialTab = 'info',
  canEditProfile = true,
}: {
  open: boolean;
  onClose: () => void;
  session: PortalSession;
  authUser: User;
  schoolForm?: SchoolProfileFormState;
  setSchoolForm?: React.Dispatch<React.SetStateAction<SchoolProfileFormState>>;
  onSaveSchoolProfile?: () => Promise<boolean>;
  savingProfile?: boolean;
  enabledModules?: string[];
  notify: (msg: string, type?: 'success' | 'error') => void;
  initialTab?: SettingsTab;
  canEditProfile?: boolean;
}) {
  const [tab, setTab] = useState<SettingsTab>(canEditProfile ? initialTab : 'fee_receipt');
  const [tpl, setTpl] = useState<SchoolDocumentTemplates>(() =>
    getCachedDocumentTemplates(session.schoolId),
  );
  const [loadingTpl, setLoadingTpl] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [savingTpl, setSavingTpl] = useState(false);
  const [showModules, setShowModules] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const { isInstallable, isInstalled, isIOS, installing, install } = usePWAInstall();

  const resolvedInitialTab: SettingsTab =
    initialTab === 'info' && !canEditProfile ? 'fee_receipt' : initialTab;

  useEffect(() => {
    if (!open) return;
    setTab(resolvedInitialTab);
    let active = true;
    setLoadingTpl(true);
    loadSchoolDocumentTemplates(session.schoolId, authUser)
      .then((loaded) => {
        if (active) setTpl(loaded);
      })
      .finally(() => {
        if (active) setLoadingTpl(false);
      });
    return () => {
      active = false;
    };
  }, [open, session.schoolId, authUser, initialTab, canEditProfile]);

  const usedBytes = estimateTemplatesBytes(tpl);
  const usedKb = Math.round(usedBytes / 1024);
  const maxKb = Math.round(MAX_TEMPLATES_BYTES / 1024);
  const usedPct = Math.min(100, Math.round((usedBytes / MAX_TEMPLATES_BYTES) * 100));

  const schoolName = schoolForm?.name || session.schoolName;
  const schoolAddress = [
    schoolForm?.address,
    schoolForm?.city,
    schoolForm?.state,
    schoolForm?.postalCode,
  ]
    .filter(Boolean)
    .join(', ');

  async function handleImagePick(
    key: string,
    file: File,
    opts: { preferPng?: boolean; maxWidth?: number; maxHeight?: number; maxOutputKb?: number },
    apply: (dataUrl: string) => void,
  ) {
    setUploadingKey(key);
    try {
      const dataUrl = await compressImageToDataUrl(file, opts);
      apply(dataUrl);
      notify('Image added. Click "Save Settings" to keep your changes.');
    } catch (err: any) {
      notify(err?.message || 'Could not load image.', 'error');
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleSaveAll() {
    setSavingTpl(true);
    try {
      if (canEditProfile && onSaveSchoolProfile) {
        const ok = await onSaveSchoolProfile();
        if (!ok) {
          setSavingTpl(false);
          return;
        }
      }
      const saved = await saveSchoolDocumentTemplates({
        schoolId: session.schoolId,
        templates: tpl,
        authUser,
        actorName: session.name,
      });
      setTpl(saved);
      notify('School settings and document formats saved! All new Fee Receipts & TCs will use them automatically.');
      onClose();
    } catch (err: any) {
      notify(err?.message || 'Failed to save document formats.', 'error');
    } finally {
      setSavingTpl(false);
    }
  }

  function downloadSampleReceipt() {
    generateFeeReceiptPdf({
      schoolId: session.schoolId,
      template: tpl,
      schoolName,
      schoolAddress,
      receiptNumber: `${tpl.feeReceipt.prefix || 'RCP'}-2026-0001`,
      studentName: 'Aarav Sharma',
      admissionNo: 'ADM-2026-104',
      className: 'Class 6 - A',
      feeTitle: 'Quarterly School & Bus Fee',
      paymentDate: new Date().toLocaleDateString('en-IN'),
      paymentMode: 'UPI',
      utrOrRef: 'UTR9823412098',
      totalAmount: 12000,
      paidBefore: 0,
      paidNow: 12000,
      cumulativePaid: 12000,
      balanceRemaining: 0,
      collectedBy: session.name,
    });
  }

  function downloadSampleTc() {
    generateTransferCertificatePdf({
      schoolId: session.schoolId,
      template: tpl,
      schoolName,
      schoolCode: session.schoolCode,
      schoolAddress,
      principalName: schoolForm?.principalName || 'Principal',
      tcNumber: `${tpl.tc.prefix || 'TC'}-2026-001`,
      issueDate: new Date().toLocaleDateString('en-IN'),
      dateOfLeaving: new Date().toLocaleDateString('en-IN'),
      studentName: 'Ananya Verma',
      admissionNo: 'ADM-2022-048',
      guardianName: 'Rajesh Verma',
      motherName: 'Sunita Verma',
      dob: '14/05/2013',
      lastClassName: 'Class 8 - A',
      academicSession: '2026-27',
      reason: 'Parent Transfer to Another City',
      conduct: 'Very Good',
      pendingDues: 0,
      remarks: 'Promoted to Class 9. Eligible for admission in next school.',
      issuedBy: session.name,
    });
  }

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    ...(canEditProfile ? [{ id: 'info' as const, label: 'School Info & Logo', icon: Building2 }] : []),
    { id: 'fee_receipt', label: 'Fee Receipt Format', icon: Receipt },
    { id: 'tc', label: 'TC Format', icon: FileText },
    { id: 'other', label: 'Other Formats', icon: FileBadge2 },
    { id: 'app', label: 'Mobile App', icon: Smartphone },
  ];

  const receiptStyles: Array<{ id: FeeReceiptStyle; label: string; desc: string }> = [
    { id: 'classic', label: 'Classic Official', desc: 'Colored top header with logo, seal & summary' },
    { id: 'modern', label: 'Modern Clean', desc: 'White top with clean side accent stripe' },
    { id: 'dual', label: '2-in-1 Dual Copy', desc: 'School Copy + Student Copy on 1 A4 page' },
    { id: 'custom', label: 'My Uploaded Format', desc: 'Uses your own school receipt image below' },
  ];

  const tcStyles: Array<{ id: TcStyle; label: string; desc: string }> = [
    { id: 'formal', label: 'Formal Bordered', desc: 'Double official border & classic header' },
    { id: 'modern', label: 'Modern Official', desc: 'Clean white sheet with top & bottom accent' },
    { id: 'minimal', label: 'Simple / Ink-Saver', desc: 'Light border for fast plain-paper printing' },
    { id: 'custom', label: 'My Uploaded Format', desc: 'Uses your own school TC format image below' },
  ];

  const isBusy = Boolean(savingProfile || savingTpl || uploadingKey);

  return (
    <Modal
      open={open}
      title="School Settings & Document Formats"
      subtitle="Upload your school logo, fee receipt format, TC format, stamp & signature"
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-[#1f3d70]">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  active
                    ? 'bg-gradient-to-r from-[#0ea5e9] via-[#2563eb] to-[#4f46e5] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-[#102652]/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {loadingTpl && (
          <p className="text-xs text-cyan-300">Loading saved document formats…</p>
        )}

        {/* TAB 1: SCHOOL INFO & LOGO */}
        {tab === 'info' && schoolForm && setSchoolForm && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs text-slate-300 space-y-1 sm:col-span-2">
                <span className="font-semibold">School Name *</span>
                <input
                  required
                  className="erp-input"
                  value={schoolForm.name}
                  onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })}
                />
              </label>
              <label className="text-xs text-slate-300 space-y-1">
                <span className="font-semibold">Principal Name</span>
                <input
                  className="erp-input"
                  value={schoolForm.principalName}
                  onChange={(e) => setSchoolForm({ ...schoolForm, principalName: e.target.value })}
                />
              </label>
              <div className="text-xs text-slate-300 space-y-1">
                <span className="font-semibold">Contact Phone</span>
                <PhoneNumberInput
                  ariaLabel="School Contact Phone"
                  value={schoolForm.phone}
                  onChange={(val) => setSchoolForm({ ...schoolForm, phone: val })}
                />
              </div>
              <label className="text-xs text-slate-300 space-y-1 sm:col-span-2">
                <span className="font-semibold">School Email</span>
                <input
                  type="email"
                  className="erp-input"
                  value={schoolForm.email}
                  onChange={(e) => setSchoolForm({ ...schoolForm, email: e.target.value })}
                />
              </label>
              <label className="text-xs text-slate-300 space-y-1 sm:col-span-2">
                <span className="font-semibold">Address</span>
                <input
                  className="erp-input"
                  value={schoolForm.address}
                  onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })}
                />
              </label>
              <label className="text-xs text-slate-300 space-y-1">
                <span className="font-semibold">City</span>
                <input
                  className="erp-input"
                  value={schoolForm.city}
                  onChange={(e) => setSchoolForm({ ...schoolForm, city: e.target.value })}
                />
              </label>
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
                <label className="space-y-1">
                  <span className="font-semibold">State</span>
                  <input
                    className="erp-input"
                    value={schoolForm.state}
                    onChange={(e) => setSchoolForm({ ...schoolForm, state: e.target.value })}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">PIN Code</span>
                  <input
                    className="erp-input"
                    value={schoolForm.postalCode}
                    onChange={(e) => setSchoolForm({ ...schoolForm, postalCode: e.target.value })}
                  />
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-[#244a82] bg-[#081530]/60 p-3.5 space-y-3">
              <p className="text-xs font-bold text-cyan-300">Printed Header Details (Shown on Receipts &amp; TC)</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-slate-300">
                <label className="space-y-1">
                  <span>Board Name</span>
                  <input
                    className="erp-input"
                    placeholder="e.g. CBSE / RBSE / ICSE"
                    value={tpl.branding.boardName}
                    onChange={(e) =>
                      setTpl({ ...tpl, branding: { ...tpl.branding, boardName: e.target.value } })
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span>Affiliation No.</span>
                  <input
                    className="erp-input"
                    placeholder="Optional"
                    value={tpl.branding.affiliationNo}
                    onChange={(e) =>
                      setTpl({ ...tpl, branding: { ...tpl.branding, affiliationNo: e.target.value } })
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span>UDISE Code</span>
                  <input
                    className="erp-input"
                    placeholder="Optional"
                    value={tpl.branding.udiseCode}
                    onChange={(e) =>
                      setTpl({ ...tpl, branding: { ...tpl.branding, udiseCode: e.target.value } })
                    }
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span>School Tagline / Motto</span>
                  <input
                    className="erp-input"
                    placeholder="e.g. Knowledge is Power · English Medium Co-Ed"
                    value={tpl.branding.tagline}
                    onChange={(e) =>
                      setTpl({ ...tpl, branding: { ...tpl.branding, tagline: e.target.value } })
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span>Website</span>
                  <input
                    className="erp-input"
                    placeholder="www.myschool.edu.in"
                    value={tpl.branding.website}
                    onChange={(e) =>
                      setTpl({ ...tpl, branding: { ...tpl.branding, website: e.target.value } })
                    }
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <ImageUploadTile
                label="School Logo"
                hint="Square PNG/JPG (auto-resized)"
                value={tpl.branding.logoDataUrl}
                busy={uploadingKey === 'logo'}
                onUpload={(f) =>
                  handleImagePick('logo', f, { preferPng: true, maxWidth: 320, maxHeight: 320, maxOutputKb: 95 }, (url) =>
                    setTpl((prev) => ({ ...prev, branding: { ...prev.branding, logoDataUrl: url } })),
                  )
                }
                onRemove={() => setTpl((prev) => ({ ...prev, branding: { ...prev.branding, logoDataUrl: '' } }))}
              />
              <ImageUploadTile
                label="School Stamp / Seal"
                hint="Round/box stamp PNG or JPG"
                value={tpl.branding.stampDataUrl}
                busy={uploadingKey === 'stamp'}
                onUpload={(f) =>
                  handleImagePick('stamp', f, { preferPng: true, maxWidth: 320, maxHeight: 320, maxOutputKb: 90 }, (url) =>
                    setTpl((prev) => ({ ...prev, branding: { ...prev.branding, stampDataUrl: url } })),
                  )
                }
                onRemove={() => setTpl((prev) => ({ ...prev, branding: { ...prev.branding, stampDataUrl: '' } }))}
              />
              <ImageUploadTile
                label="Principal Signature"
                hint="Clean sign on white/clear PNG"
                value={tpl.branding.signatureDataUrl}
                busy={uploadingKey === 'sign'}
                onUpload={(f) =>
                  handleImagePick('sign', f, { preferPng: true, maxWidth: 380, maxHeight: 180, maxOutputKb: 75 }, (url) =>
                    setTpl((prev) => ({ ...prev, branding: { ...prev.branding, signatureDataUrl: url } })),
                  )
                }
                onRemove={() => setTpl((prev) => ({ ...prev, branding: { ...prev.branding, signatureDataUrl: '' } }))}
              />
            </div>

            {enabledModules && (
              <div className="rounded-xl border border-[#244a82] bg-[#081530]/60 p-3">
                <button
                  type="button"
                  onClick={() => setShowModules((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-cyan-300 cursor-pointer"
                >
                  <span>Active School Features ({enabledModules.length} enabled)</span>
                  <span className="text-[11px] underline">{showModules ? 'Hide' : 'View'}</span>
                </button>
                {showModules && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5 max-h-36 overflow-y-auto">
                    {MODULE_CATALOG.filter((m) => enabledModules.includes(m.key)).map((mod) => (
                      <span
                        key={mod.key}
                        className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-200"
                      >
                        {mod.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: FEE RECEIPT FORMAT */}
        {tab === 'fee_receipt' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 space-y-3">
              <div>
                <p className="text-xs font-bold text-white mb-2">Choose Fee Receipt Style</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {receiptStyles.map((st) => {
                    const active = tpl.feeReceipt.style === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          setTpl({ ...tpl, feeReceipt: { ...tpl.feeReceipt, style: st.id } })
                        }
                        className={`text-left rounded-xl border p-2.5 text-xs transition cursor-pointer ${
                          active
                            ? 'border-cyan-400 bg-cyan-500/15 text-white'
                            : 'border-[#244a82] bg-[#081530]/70 text-slate-300 hover:border-cyan-500/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold">{st.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{st.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <ImageUploadTile
                label="Upload School's Own Fee Receipt Format (PNG / JPG)"
                hint="Scan or photo of your blank receipt / letterhead. Fee details auto-print on it when downloading PDF."
                value={tpl.feeReceipt.customBgDataUrl}
                tall
                busy={uploadingKey === 'fee_bg'}
                onUpload={(f) =>
                  handleImagePick('fee_bg', f, { preferPng: false, maxWidth: 1050, maxHeight: 1480, maxOutputKb: 185 }, (url) =>
                    setTpl((prev) => ({
                      ...prev,
                      feeReceipt: { ...prev.feeReceipt, customBgDataUrl: url, style: 'custom' },
                    })),
                  )
                }
                onRemove={() =>
                  setTpl((prev) => ({
                    ...prev,
                    feeReceipt: {
                      ...prev.feeReceipt,
                      customBgDataUrl: '',
                      style: prev.feeReceipt.style === 'custom' ? 'classic' : prev.feeReceipt.style,
                    },
                  }))
                }
              />

              {tpl.feeReceipt.customBgDataUrl && (
                <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/20 p-3 space-y-2.5 text-xs">
                  <div className="flex flex-wrap gap-3">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
                      <input
                        type="radio"
                        checked={!tpl.feeReceipt.useCustomBgAsHeaderOnly}
                        onChange={() =>
                          setTpl({
                            ...tpl,
                            feeReceipt: { ...tpl.feeReceipt, useCustomBgAsHeaderOnly: false },
                          })
                        }
                      />
                      Full Page Background
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
                      <input
                        type="radio"
                        checked={tpl.feeReceipt.useCustomBgAsHeaderOnly}
                        onChange={() =>
                          setTpl({
                            ...tpl,
                            feeReceipt: { ...tpl.feeReceipt, useCustomBgAsHeaderOnly: true },
                          })
                        }
                      />
                      Top Header / Letterhead Only
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-semibold">
                      Start Student Details From Top: <b className="text-cyan-300">{tpl.feeReceipt.contentTopMm} mm</b>
                    </span>
                    <input
                      type="range"
                      min={20}
                      max={120}
                      value={tpl.feeReceipt.contentTopMm}
                      onChange={(e) =>
                        setTpl({
                          ...tpl,
                          feeReceipt: { ...tpl.feeReceipt, contentTopMm: Number(e.target.value) },
                        })
                      }
                      className="w-full"
                    />
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-300">
                <label className="space-y-1">
                  <span className="font-semibold">Receipt Heading</span>
                  <input
                    className="erp-input"
                    value={tpl.feeReceipt.title}
                    onChange={(e) =>
                      setTpl({ ...tpl, feeReceipt: { ...tpl.feeReceipt, title: e.target.value } })
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Receipt Number Prefix</span>
                  <input
                    className="erp-input"
                    placeholder="e.g. RCP"
                    value={tpl.feeReceipt.prefix}
                    onChange={(e) =>
                      setTpl({ ...tpl, feeReceipt: { ...tpl.feeReceipt, prefix: e.target.value.toUpperCase().slice(0, 10) } })
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Signature Label</span>
                  <input
                    className="erp-input"
                    value={tpl.feeReceipt.signatoryLabel}
                    onChange={(e) =>
                      setTpl({ ...tpl, feeReceipt: { ...tpl.feeReceipt, signatoryLabel: e.target.value } })
                    }
                  />
                </label>
                <div className="space-y-1">
                  <span className="font-semibold block">Theme Color</span>
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    {ACCENT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          setTpl({ ...tpl, feeReceipt: { ...tpl.feeReceipt, accentColor: hex } })
                        }
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                          tpl.feeReceipt.accentColor === hex ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Color ${hex}`}
                      />
                    ))}
                    <input
                      type="color"
                      value={tpl.feeReceipt.accentColor}
                      onChange={(e) =>
                        setTpl({ ...tpl, feeReceipt: { ...tpl.feeReceipt, accentColor: e.target.value } })
                      }
                      className="w-7 h-6 rounded cursor-pointer border-0 bg-transparent"
                      aria-label="Pick custom color"
                    />
                  </div>
                </div>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold">Footer Note</span>
                  <input
                    className="erp-input"
                    value={tpl.feeReceipt.footerNote}
                    onChange={(e) =>
                      setTpl({ ...tpl, feeReceipt: { ...tpl.feeReceipt, footerNote: e.target.value } })
                    }
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold">Short Terms / Rules</span>
                  <input
                    className="erp-input"
                    value={tpl.feeReceipt.terms}
                    onChange={(e) =>
                      setTpl({ ...tpl, feeReceipt: { ...tpl.feeReceipt, terms: e.target.value } })
                    }
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-slate-200 pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tpl.feeReceipt.showLogo}
                    onChange={(e) =>
                      setTpl({ ...tpl, feeReceipt: { ...tpl.feeReceipt, showLogo: e.target.checked } })
                    }
                  />
                  Show Logo
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tpl.feeReceipt.showStamp}
                    onChange={(e) =>
                      setTpl({ ...tpl, feeReceipt: { ...tpl.feeReceipt, showStamp: e.target.checked } })
                    }
                  />
                  Show School Stamp
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tpl.feeReceipt.showSignature}
                    onChange={(e) =>
                      setTpl({ ...tpl, feeReceipt: { ...tpl.feeReceipt, showSignature: e.target.checked } })
                    }
                  />
                  Show Signature
                </label>
              </div>
            </div>

            {/* Live Receipt Mini Preview */}
            <div className="lg:col-span-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-cyan-300">Live Preview</p>
                <button
                  type="button"
                  onClick={downloadSampleReceipt}
                  className="erp-btn-secondary !py-1 !px-2.5 text-[11px]"
                >
                  <Download className="w-3.5 h-3.5" /> Test Sample PDF
                </button>
              </div>
              <div className="relative rounded-xl border border-slate-300 bg-white text-slate-900 overflow-hidden shadow-md min-h-[300px]">
                {tpl.feeReceipt.style === 'custom' && tpl.feeReceipt.customBgDataUrl && !tpl.feeReceipt.useCustomBgAsHeaderOnly && (
                  <img
                    src={tpl.feeReceipt.customBgDataUrl}
                    alt="Receipt background"
                    className="absolute inset-0 w-full h-full object-cover opacity-90 pointer-events-none"
                  />
                )}
                <div className="relative z-10">
                  {tpl.feeReceipt.style === 'custom' && tpl.feeReceipt.customBgDataUrl ? (
                    tpl.feeReceipt.useCustomBgAsHeaderOnly ? (
                      <div className="p-2 border-b border-slate-200 bg-white">
                        <img
                          src={tpl.feeReceipt.customBgDataUrl}
                          alt="Receipt header"
                          className="w-full max-h-20 object-contain"
                        />
                      </div>
                    ) : (
                      <div style={{ height: `${Math.round(tpl.feeReceipt.contentTopMm * 1.1)}px` }} />
                    )
                  ) : (
                    <div
                      className="p-3 flex items-center gap-2.5"
                      style={{
                        backgroundColor: tpl.feeReceipt.style === 'modern' ? '#ffffff' : tpl.feeReceipt.accentColor,
                        color: tpl.feeReceipt.style === 'modern' ? '#0f172a' : '#ffffff',
                        borderLeft: tpl.feeReceipt.style === 'modern' ? `5px solid ${tpl.feeReceipt.accentColor}` : undefined,
                        borderBottom: tpl.feeReceipt.style === 'modern' ? `2px solid ${tpl.feeReceipt.accentColor}` : undefined,
                      }}
                    >
                      {tpl.feeReceipt.showLogo && tpl.branding.logoDataUrl && (
                        <img
                          src={tpl.branding.logoDataUrl}
                          alt="Logo"
                          className="w-9 h-9 rounded bg-white p-0.5 object-contain shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold uppercase truncate">{schoolName}</p>
                        <p className="text-[10px] opacity-85 truncate">{tpl.feeReceipt.title || 'OFFICIAL FEE RECEIPT'}</p>
                      </div>
                      <span className="text-[9px] font-mono font-bold shrink-0">
                        {tpl.feeReceipt.prefix || 'RCP'}-0001
                      </span>
                    </div>
                  )}

                  <div className="p-3 space-y-2 text-[10px]">
                    <div className="rounded-lg bg-white/90 border border-slate-200 p-2 grid grid-cols-2 gap-1">
                      <span><b>Student:</b> Aarav Sharma</span>
                      <span><b>Class:</b> 6 - A</span>
                      <span><b>Mode:</b> UPI</span>
                      <span><b>Status:</b> Paid Full</span>
                    </div>
                    <div className="rounded-lg bg-white/90 border border-slate-200 overflow-hidden">
                      <div className="flex justify-between px-2 py-1 bg-slate-100 font-bold">
                        <span>School &amp; Bus Fee</span>
                        <span>₹12,000</span>
                      </div>
                      <div className="flex justify-between px-2 py-1 font-bold text-emerald-700">
                        <span>Paid Now</span>
                        <span>₹12,000</span>
                      </div>
                    </div>
                    <div className="flex items-end justify-between pt-2">
                      {tpl.feeReceipt.showStamp ? (
                        tpl.branding.stampDataUrl ? (
                          <img src={tpl.branding.stampDataUrl} alt="Stamp" className="h-9 w-9 object-contain" />
                        ) : (
                          <span className="border border-dashed border-slate-400 px-2 py-1 text-[8px] font-bold text-slate-500">
                            STAMP
                          </span>
                        )
                      ) : <span />}
                      <div className="text-right">
                        {tpl.feeReceipt.showSignature && tpl.branding.signatureDataUrl && (
                          <img src={tpl.branding.signatureDataUrl} alt="Sign" className="h-6 ml-auto object-contain" />
                        )}
                        <p className="border-t border-slate-400 pt-0.5 text-[8px] font-semibold">
                          {tpl.feeReceipt.signatoryLabel || 'Accounts Sign'}
                        </p>
                      </div>
                    </div>
                    {tpl.feeReceipt.style === 'dual' && (
                      <p className="text-center text-[9px] font-semibold text-slate-500 border-t border-dashed border-slate-400 pt-1">
                        ✂ PDF prints 2 copies (School + Student) on 1 A4 page
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TC FORMAT */}
        {tab === 'tc' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 space-y-3">
              <div>
                <p className="text-xs font-bold text-white mb-2">Choose Transfer Certificate (TC) Style</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {tcStyles.map((st) => {
                    const active = tpl.tc.style === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setTpl({ ...tpl, tc: { ...tpl.tc, style: st.id } })}
                        className={`text-left rounded-xl border p-2.5 text-xs transition cursor-pointer ${
                          active
                            ? 'border-cyan-400 bg-cyan-500/15 text-white'
                            : 'border-[#244a82] bg-[#081530]/70 text-slate-300 hover:border-cyan-500/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold">{st.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{st.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <ImageUploadTile
                label="Upload School's Own TC Format (PNG / JPG)"
                hint="Blank TC page or school letterhead. When issuing TC, student details fill automatically on it."
                value={tpl.tc.customBgDataUrl}
                tall
                busy={uploadingKey === 'tc_bg'}
                onUpload={(f) =>
                  handleImagePick('tc_bg', f, { preferPng: false, maxWidth: 1050, maxHeight: 1480, maxOutputKb: 195 }, (url) =>
                    setTpl((prev) => ({ ...prev, tc: { ...prev.tc, customBgDataUrl: url, style: 'custom' } })),
                  )
                }
                onRemove={() =>
                  setTpl((prev) => ({
                    ...prev,
                    tc: {
                      ...prev.tc,
                      customBgDataUrl: '',
                      style: prev.tc.style === 'custom' ? 'formal' : prev.tc.style,
                    },
                  }))
                }
              />

              {tpl.tc.customBgDataUrl && (
                <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/20 p-3 space-y-2.5 text-xs">
                  <div className="flex flex-wrap gap-3">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
                      <input
                        type="radio"
                        checked={!tpl.tc.useCustomBgAsHeaderOnly}
                        onChange={() => setTpl({ ...tpl, tc: { ...tpl.tc, useCustomBgAsHeaderOnly: false } })}
                      />
                      Full Page Background
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
                      <input
                        type="radio"
                        checked={tpl.tc.useCustomBgAsHeaderOnly}
                        onChange={() => setTpl({ ...tpl, tc: { ...tpl.tc, useCustomBgAsHeaderOnly: true } })}
                      />
                      Top Header / Letterhead Only
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-semibold">
                      Start TC Table From Top: <b className="text-cyan-300">{tpl.tc.contentTopMm} mm</b>
                    </span>
                    <input
                      type="range"
                      min={24}
                      max={120}
                      value={tpl.tc.contentTopMm}
                      onChange={(e) =>
                        setTpl({ ...tpl, tc: { ...tpl.tc, contentTopMm: Number(e.target.value) } })
                      }
                      className="w-full"
                    />
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-300">
                <label className="space-y-1">
                  <span className="font-semibold">Certificate Title</span>
                  <input
                    className="erp-input"
                    value={tpl.tc.title}
                    onChange={(e) => setTpl({ ...tpl, tc: { ...tpl.tc, title: e.target.value } })}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Subtitle</span>
                  <input
                    className="erp-input"
                    value={tpl.tc.subtitle}
                    onChange={(e) => setTpl({ ...tpl, tc: { ...tpl.tc, subtitle: e.target.value } })}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">TC Number Prefix</span>
                  <input
                    className="erp-input"
                    value={tpl.tc.prefix}
                    onChange={(e) =>
                      setTpl({ ...tpl, tc: { ...tpl.tc, prefix: e.target.value.toUpperCase().slice(0, 10) } })
                    }
                  />
                </label>
                <div className="space-y-1">
                  <span className="font-semibold block">Border / Header Color</span>
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    {ACCENT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setTpl({ ...tpl, tc: { ...tpl.tc, accentColor: hex } })}
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                          tpl.tc.accentColor === hex ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Color ${hex}`}
                      />
                    ))}
                  </div>
                </div>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold">Declaration Line</span>
                  <textarea
                    rows={2}
                    className="erp-input !h-auto py-2"
                    value={tpl.tc.declaration}
                    onChange={(e) => setTpl({ ...tpl, tc: { ...tpl.tc, declaration: e.target.value } })}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Middle Sign Label</span>
                  <input
                    className="erp-input"
                    value={tpl.tc.midSignLabel}
                    onChange={(e) => setTpl({ ...tpl, tc: { ...tpl.tc, midSignLabel: e.target.value } })}
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Right Sign Label</span>
                  <input
                    className="erp-input"
                    value={tpl.tc.rightSignLabel}
                    onChange={(e) => setTpl({ ...tpl, tc: { ...tpl.tc, rightSignLabel: e.target.value } })}
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-slate-200 pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tpl.tc.showLogo}
                    onChange={(e) => setTpl({ ...tpl, tc: { ...tpl.tc, showLogo: e.target.checked } })}
                  />
                  Show Logo
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tpl.tc.showStamp}
                    onChange={(e) => setTpl({ ...tpl, tc: { ...tpl.tc, showStamp: e.target.checked } })}
                  />
                  Show School Stamp
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tpl.tc.showSignature}
                    onChange={(e) => setTpl({ ...tpl, tc: { ...tpl.tc, showSignature: e.target.checked } })}
                  />
                  Show Principal Sign
                </label>
              </div>
            </div>

            {/* Live TC Mini Preview */}
            <div className="lg:col-span-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-cyan-300">Live Preview</p>
                <button
                  type="button"
                  onClick={downloadSampleTc}
                  className="erp-btn-secondary !py-1 !px-2.5 text-[11px]"
                >
                  <Download className="w-3.5 h-3.5" /> Test Sample TC PDF
                </button>
              </div>
              <div
                className="relative rounded-xl bg-white text-slate-900 overflow-hidden shadow-md min-h-[340px]"
                style={{
                  border: tpl.tc.style === 'minimal' ? `1px solid ${tpl.tc.accentColor}` : `2px solid ${tpl.tc.accentColor}`,
                }}
              >
                {tpl.tc.style === 'custom' && tpl.tc.customBgDataUrl && !tpl.tc.useCustomBgAsHeaderOnly && (
                  <img
                    src={tpl.tc.customBgDataUrl}
                    alt="TC background"
                    className="absolute inset-0 w-full h-full object-cover opacity-90 pointer-events-none"
                  />
                )}
                <div className="relative z-10">
                  {tpl.tc.style === 'custom' && tpl.tc.customBgDataUrl ? (
                    tpl.tc.useCustomBgAsHeaderOnly ? (
                      <div className="p-2 border-b border-slate-200 bg-white">
                        <img src={tpl.tc.customBgDataUrl} alt="TC header" className="w-full max-h-20 object-contain" />
                        <p className="text-center text-[10px] font-bold mt-1" style={{ color: tpl.tc.accentColor }}>
                          {tpl.tc.title}
                        </p>
                      </div>
                    ) : (
                      <div style={{ height: `${Math.round(tpl.tc.contentTopMm * 1.1)}px` }} />
                    )
                  ) : (
                    <div
                      className="p-3 text-center"
                      style={{
                        backgroundColor: tpl.tc.style === 'formal' ? tpl.tc.accentColor : '#ffffff',
                        color: tpl.tc.style === 'formal' ? '#ffffff' : '#0f172a',
                        borderBottom: `2px solid ${tpl.tc.accentColor}`,
                      }}
                    >
                      <div className="flex items-center justify-center gap-2">
                        {tpl.tc.showLogo && tpl.branding.logoDataUrl && (
                          <img
                            src={tpl.branding.logoDataUrl}
                            alt="Logo"
                            className="w-8 h-8 rounded bg-white p-0.5 object-contain"
                          />
                        )}
                        <p className="text-xs font-extrabold uppercase truncate">{schoolName}</p>
                      </div>
                      <span
                        className="inline-block mt-1.5 px-2.5 py-0.5 rounded text-[9px] font-bold tracking-wider"
                        style={{
                          backgroundColor: tpl.tc.style === 'formal' ? '#0f172a' : tpl.tc.accentColor,
                          color: tpl.tc.style === 'formal' ? '#fde047' : '#ffffff',
                        }}
                      >
                        {tpl.tc.title || 'TRANSFER CERTIFICATE'}
                      </span>
                    </div>
                  )}

                  <div className="p-3 space-y-1.5 text-[10px]">
                    <div className="flex justify-between bg-slate-100/95 px-2 py-1 rounded font-bold text-[9px]">
                      <span>TC: {tpl.tc.prefix || 'TC'}-001</span>
                      <span>Adm: 2022-048</span>
                      <span>Class 8 - A</span>
                    </div>
                    {[
                      ['1. Student Name', 'Ananya Verma'],
                      ['2. Father Name', 'Rajesh Verma'],
                      ['3. Mother Name', 'Sunita Verma'],
                      ['4. Reason', 'Parent Transfer'],
                      ['5. Conduct', 'Very Good'],
                      ['6. Fee Dues', 'All Cleared'],
                    ].map(([k, v]) => (
                      <div key={k} className="grid grid-cols-12 border-b border-slate-200 bg-white/85 py-0.5 px-1">
                        <span className="col-span-5 font-semibold text-slate-600">{k}</span>
                        <span className="col-span-7">{v}</span>
                      </div>
                    ))}
                    <div className="flex items-end justify-between pt-3">
                      {tpl.tc.showStamp && tpl.branding.stampDataUrl ? (
                        <img src={tpl.branding.stampDataUrl} alt="Stamp" className="h-9 w-9 object-contain" />
                      ) : (
                        <span className="w-9 h-9 rounded-full border border-dashed border-slate-400 flex items-center justify-center text-[7px] font-bold text-slate-500">
                          SEAL
                        </span>
                      )}
                      <span className="border-t border-slate-400 pt-0.5 text-[8px]">{tpl.tc.midSignLabel}</span>
                      <div className="text-center">
                        {tpl.tc.showSignature && tpl.branding.signatureDataUrl && (
                          <img src={tpl.branding.signatureDataUrl} alt="Sign" className="h-6 mx-auto object-contain" />
                        )}
                        <span className="border-t border-slate-700 pt-0.5 text-[8px] font-bold block">
                          {tpl.tc.rightSignLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: OTHER FORMATS */}
        {tab === 'other' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ImageUploadTile
                label="School Letterhead Banner (Salary Slips / Notices)"
                hint="Wide header image (PNG/JPG) used at top of salary slips"
                value={tpl.other.letterheadDataUrl}
                tall
                busy={uploadingKey === 'letterhead'}
                onUpload={(f) =>
                  handleImagePick('letterhead', f, { preferPng: false, maxWidth: 1100, maxHeight: 420, maxOutputKb: 140 }, (url) =>
                    setTpl((prev) => ({
                      ...prev,
                      other: { ...prev.other, letterheadDataUrl: url, applyLetterheadToPayslip: true },
                    })),
                  )
                }
                onRemove={() =>
                  setTpl((prev) => ({
                    ...prev,
                    other: { ...prev.other, letterheadDataUrl: '', applyLetterheadToPayslip: false },
                  }))
                }
              />
              <ImageUploadTile
                label="Bonafide / Other Certificate Format"
                hint="Optional 3rd school document template (PNG/JPG)"
                value={tpl.other.bonafideBgDataUrl}
                tall
                busy={uploadingKey === 'bonafide'}
                onUpload={(f) =>
                  handleImagePick('bonafide', f, { preferPng: false, maxWidth: 1000, maxHeight: 1400, maxOutputKb: 170 }, (url) =>
                    setTpl((prev) => ({ ...prev, other: { ...prev.other, bonafideBgDataUrl: url } })),
                  )
                }
                onRemove={() =>
                  setTpl((prev) => ({ ...prev, other: { ...prev.other, bonafideBgDataUrl: '' } }))
                }
              />
            </div>

            <div className="rounded-xl border border-[#244a82] bg-[#081530]/70 p-3.5 space-y-3 text-xs text-slate-200">
              <p className="font-bold text-cyan-300">Salary Slip &amp; General PDF Options</p>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tpl.other.applyLogoToPayslip}
                    onChange={(e) =>
                      setTpl({ ...tpl, other: { ...tpl.other, applyLogoToPayslip: e.target.checked } })
                    }
                  />
                  Show School Logo on Salary Slips
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tpl.other.applyLetterheadToPayslip}
                    disabled={!tpl.other.letterheadDataUrl}
                    onChange={(e) =>
                      setTpl({ ...tpl, other: { ...tpl.other, applyLetterheadToPayslip: e.target.checked } })
                    }
                  />
                  Use Letterhead Banner on Salary Slips
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-slate-300">
                <label className="space-y-1">
                  <span className="font-semibold">Salary Slip Footer Text</span>
                  <input
                    className="erp-input"
                    value={tpl.other.payslipFooter}
                    onChange={(e) =>
                      setTpl({ ...tpl, other: { ...tpl.other, payslipFooter: e.target.value } })
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">3rd Certificate Title</span>
                  <input
                    className="erp-input"
                    value={tpl.other.bonafideTitle}
                    onChange={(e) =>
                      setTpl({ ...tpl, other: { ...tpl.other, bonafideTitle: e.target.value } })
                    }
                  />
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-[#244a82] bg-[#081530]/60 p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-semibold">Template Image Storage Used</span>
                <span className={`font-mono font-bold ${usedPct > 90 ? 'text-rose-300' : 'text-cyan-300'}`}>
                  {usedKb} KB / {maxKb} KB
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#071128] overflow-hidden">
                <div
                  className={`h-full rounded-full ${usedPct > 90 ? 'bg-rose-500' : 'bg-gradient-to-r from-cyan-400 to-blue-500'}`}
                  style={{ width: `${usedPct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Images are compressed automatically so PDFs open fast on phones and computers.
              </p>
            </div>
          </div>
        )}

        {/* TAB 5: Mobile App (Install App & Android APK Guide) */}
        {tab === 'app' && (() => {
          const appUrl = typeof window !== 'undefined' ? window.location.origin : '';
          const handleCopyUrl = async () => {
            try {
              await navigator.clipboard.writeText(appUrl);
              setCopiedUrl(true);
              notify('App link copied!', 'success');
              setTimeout(() => setCopiedUrl(false), 2000);
            } catch {
              notify('Could not copy link. Please select and copy manually.', 'error');
            }
          };
          const handleInstallClick = async () => {
            const result = await install();
            if (result === 'accepted') {
              notify('App installed! Open it from your phone home screen.', 'success');
            } else if (result === 'unavailable') {
              notify('Open Chrome menu (⋮) and tap "Install app" or "Add to Home screen".', 'success');
            }
          };

          return (
            <div className="space-y-4">
              {/* Card 1: Direct 1-Tap Install (PWA) */}
              <div className="rounded-2xl border border-[#244a82] bg-[#081530]/85 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0ea5e9] via-[#2563eb] to-[#4f46e5] flex items-center justify-center shrink-0 shadow-md">
                    <Smartphone className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold text-white">Install EduStream App on Phone</h4>
                    <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                      Full-screen app experience with home screen icon, fast loading, and offline shell — no browser bar.
                    </p>
                  </div>
                </div>

                {isInstalled ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2.5 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Already installed on this device!</span>
                  </div>
                ) : isInstallable ? (
                  <button
                    type="button"
                    disabled={installing}
                    onClick={handleInstallClick}
                    className="erp-btn-primary w-full justify-center text-xs sm:text-sm !py-2.5"
                  >
                    <Download className="w-4 h-4" />
                    {installing ? 'Installing…' : 'Install App Now (1 Tap)'}
                  </button>
                ) : isIOS ? (
                  <div className="rounded-xl border border-sky-500/35 bg-sky-950/40 p-3 text-xs text-slate-200 space-y-1.5">
                    <p className="font-semibold text-sky-300 flex items-center gap-1.5">
                      <Share className="w-3.5 h-3.5" /> iPhone / iPad Install Steps:
                    </p>
                    <ol className="list-decimal list-inside space-y-1 text-slate-300">
                      <li>Open this app link in <strong className="text-white">Safari</strong>.</li>
                      <li>Tap the <strong className="text-white">Share</strong> icon at the bottom.</li>
                      <li>Select <strong className="text-white">Add to Home Screen</strong> → <strong className="text-white">Add</strong>.</li>
                    </ol>
                  </div>
                ) : (
                  <div className="rounded-xl border border-sky-500/35 bg-sky-950/40 p-3 text-xs text-slate-200 space-y-1.5">
                    <p className="font-semibold text-sky-300">Android Chrome Install Steps:</p>
                    <ol className="list-decimal list-inside space-y-1 text-slate-300">
                      <li>Open the live app link directly in <strong className="text-white">Google Chrome</strong> (not inside preview frame).</li>
                      <li>Tap the <strong className="text-white">⋮</strong> menu at the top-right corner.</li>
                      <li>Tap <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.</li>
                    </ol>
                  </div>
                )}
              </div>

              {/* Card 2: Real Android .APK Packaging Guide (PWABuilder) */}
              <div className="rounded-2xl border border-[#244a82] bg-[#081530]/75 p-4 space-y-3">
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-white">Generate Real Android APK File</h4>
                  <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                    A standalone <span className="font-mono text-cyan-300">.apk</span> connects directly to this same server — so all APIs, login, database, fees &amp; PDFs work identically inside the APK.
                  </p>
                </div>

                {/(^https?:\/\/)?(ais-dev-|ais-pre-|localhost|127\.0\.0\.1)/i.test(appUrl) && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 p-3 text-xs text-amber-200 leading-relaxed">
                    <strong className="text-amber-300">Important:</strong> This is a private preview URL. Do <strong>not</strong> paste it in PWABuilder — PWABuilder cannot log into it and will show &ldquo;Missing Name / Create a web app manifest&rdquo;. First <strong>Publish</strong> the app to get your public HTTPS URL, then paste that published URL in PWABuilder.
                  </div>
                )}

                {appUrl && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#254b82] bg-[#061229] px-3 py-2">
                    <span className="text-[11px] font-mono text-cyan-300 truncate flex-1">{appUrl}</span>
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedUrl ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                )}

                <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-300">
                  <li>Click <strong className="text-white">Publish</strong> to put the app live (same backend server &amp; APIs stay active).</li>
                  <li>Open the <strong className="text-white">published public URL</strong> in Chrome and copy it.</li>
                  <li>Paste that live URL into <strong className="text-white">pwabuilder.com</strong> → <strong className="text-white">Package for stores → Android → Download APK</strong>.</li>
                </ol>

                <a
                  href="https://www.pwabuilder.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="erp-btn-secondary w-full justify-center text-xs !py-2 no-underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open PWABuilder (Free APK Builder)
                </a>

                <p className="text-[11px] text-slate-400">
                  Note: Direct Install App above already gives the same full-screen app experience on Android and iPhone with zero APK warnings.
                </p>
              </div>
            </div>
          );
        })()}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#1f3d70]">
          {tab === 'app' ? (
            <>
              <span className="text-[11px] text-slate-400">PWA manifest & icons are ready</span>
              <button type="button" onClick={onClose} className="erp-btn-secondary text-xs">
                Close
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setTpl({ ...DEFAULT_SCHOOL_DOCUMENT_TEMPLATES })}
                className="text-xs text-slate-400 hover:text-rose-300 underline cursor-pointer"
              >
                Reset Formats to Default
              </button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={onClose} className="erp-btn-secondary text-xs">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleSaveAll}
                  className="erp-btn-primary text-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingTpl || savingProfile ? 'Saving…' : 'Save Settings'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
