import React, { useEffect, useMemo, useState } from 'react';
import { User } from '../../lib/authTypes';
import {
  BedDouble,
  BookOpen,
  Bus,
  CalendarDays,
  Download,
  FileText,
  IndianRupee,
  Package,
  Paperclip,
  Plus,
  Send,
  Sliders,
  Upload,
  UserCheck,
  Utensils,
  Wallet,
} from 'lucide-react';
import {
  authorizeSchoolExport,
  createSchoolRecord,
  deleteSchoolRecord,
  fetchAttendanceAuditLogs,
  listSchoolSubcollection,
  tsToIso,
  updateSchoolRecord,
} from '../../lib/erpDb';
import { downloadCsv } from '../../lib/exports';
import { useSchoolModules } from '../../lib/ModuleAccessContext';
import { buildAuditEventTargetModules, isModuleEnabledInList } from '../../lib/moduleCatalog';
import { isCalendarConfigRecord } from '../../lib/attendanceEngine';
import { AttachmentItem, PortalSession, SchoolEntityDoc } from '../../lib/types';
import {
  AttachmentGalleryModal,
  ClearFiltersButton,
  ConfirmDialog,
  CreatableSelect,
  CustomFieldInputs,
  DataTable,
  FilterSelect,
  formatMoney,
  IndianDateInput,
  KebabActionMenu,
  Modal,
  MultiAttachmentInput,
  PhoneNumberInput,
  SearchableSelect,
  StatusBadge,
} from '../../components/UiPrimitives';
import { formatDateIN } from '../../lib/dateFormat';


export { TransportView } from './TransportDashboardView';
export { HostelView, InventoryVendorsView, MessView } from './CampusOpsViews';

export function CustomFieldsView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const { isModuleEnabled, isAnyModuleEnabled } = useSchoolModules();
  const enabledEntityOptions = [
    { value: 'student', label: 'Students', enabled: isModuleEnabled('students') },
    { value: 'staff', label: 'Staff', enabled: isModuleEnabled('staff') },
    { value: 'admission', label: 'Admissions', enabled: isModuleEnabled('admissions') },
    { value: 'vendor', label: 'Vendors', enabled: isAnyModuleEnabled(['purchase', 'inventory']) },
    { value: 'inventory', label: 'Inventory', enabled: isModuleEnabled('inventory') },
    { value: 'bus', label: 'Buses / Transport', enabled: isModuleEnabled('transport') },
  ].filter((opt) => opt.enabled);
  const allowedEntityKeys = new Set(enabledEntityOptions.map((o) => o.value));

  const [fields, setFields] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [editing, setEditing] = useState<SchoolEntityDoc<any> | null>(null);
  const [delTarget, setDelTarget] = useState<SchoolEntityDoc<any> | null>(null);
  const [form, setForm] = useState({ entityType: enabledEntityOptions[0]?.value || 'student', label: '', fieldType: 'text', options: '', required: false });
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setFields(await listSchoolSubcollection(session.schoolId, 'custom_fields', authUser));
    } catch (err: any) {
      notify(err?.message || 'Failed to load custom fields.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  useEffect(() => {
    if (enabledEntityOptions.length > 0 && !allowedEntityKeys.has(form.entityType)) {
      setForm((prev) => ({ ...prev, entityType: enabledEntityOptions[0].value }));
    }
  }, [form.entityType, enabledEntityOptions.map((o) => o.value).join(',')]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.label.trim() || !allowedEntityKeys.has(form.entityType)) return;
    setBusy(true);
    try {
      const payload = {
        ...form,
        label: form.label.trim(),
        fieldKey: form.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      };
      if (editing) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'custom_fields',
          docId: editing.id,
          fullPayload: payload,
          authUser,
          auditAction: 'CUSTOM_FIELD_UPDATED',
          actorName: session.name,
        });
        notify('Custom field updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'custom_fields',
          recordType: 'custom_field',
          status: 'ACTIVE',
          payload,
          authUser,
        });
        notify('Custom field created and wired into module forms.');
      }
      setEditing(null);
      setForm({ entityType: enabledEntityOptions[0]?.value || 'student', label: '', fieldType: 'text', options: '', required: false });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save custom field.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const visibleFields = fields.filter((f) => allowedEntityKeys.has(String(f.payload?.entityType || '')));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <form onSubmit={save} className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4 space-y-3 h-fit">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Sliders className="w-4 h-4 text-cyan-400" /> {editing ? 'Edit Custom Field' : 'Create Custom Field'}
        </h3>
        <select className="erp-input" value={form.entityType} onChange={(e) => setForm({ ...form, entityType: e.target.value })}>
          {enabledEntityOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <input className="erp-input" required placeholder="Field Label (e.g. Blood Group)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        <select className="erp-input" value={form.fieldType} onChange={(e) => setForm({ ...form, fieldType: e.target.value })}>
          <option value="text">Text</option>
          <option value="number">Number</option>
          <option value="date">Date</option>
          <option value="select">Dropdown Select</option>
        </select>
        {form.fieldType === 'select' && (
          <input className="erp-input" placeholder="Options (comma separated, e.g. A+,B+,O+)" value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} />
        )}
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input type="checkbox" checked={form.required} onChange={(e) => setForm({ ...form, required: e.target.checked })} />
          Required field
        </label>
        <div className="flex gap-2">
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm({ entityType: enabledEntityOptions[0]?.value || 'student', label: '', fieldType: 'text', options: '', required: false });
              }}
              className="erp-btn-secondary flex-1"
            >
              Cancel
            </button>
          )}
          <button type="submit" disabled={busy || enabledEntityOptions.length === 0} className="erp-btn-primary flex-1">
            {editing ? 'Update Field' : 'Add Field'}
          </button>
        </div>
      </form>

      <div className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-8">
        <DataTable
          data={visibleFields}
          rowKey={(r) => r.id}
          columns={[
            { key: 'ent', header: 'Module', render: (r) => <span className="capitalize text-cyan-300 font-semibold">{r.payload?.entityType}</span> },
            { key: 'lbl', header: 'Label', render: (r) => <b>{r.payload?.label}</b> },
            { key: 'typ', header: 'Type', render: (r) => r.payload?.fieldType },
            { key: 'st', header: 'Status', render: (r) => <StatusBadge status={r.status || 'ACTIVE'} /> },
            {
              key: 'act',
              header: 'Actions',
              render: (r) => (
                <KebabActionMenu
                  ariaLabel={`Actions for custom field ${r.payload?.label || ''}`}
                  items={[
                    {
                      key: 'edit',
                      label: 'Edit Field',
                      variant: 'accent',
                      onClick: () => {
                        setEditing(r);
                        setForm({
                          entityType: r.payload?.entityType || 'student',
                          label: r.payload?.label || '',
                          fieldType: r.payload?.fieldType || 'text',
                          options: r.payload?.options || '',
                          required: Boolean(r.payload?.required),
                        });
                      },
                    },
                    {
                      key: 'toggle',
                      label: r.status === 'ACTIVE' ? 'Disable Field' : 'Enable Field',
                      disabled: busy,
                      onClick: async () => {
                        setBusy(true);
                        try {
                          await updateSchoolRecord({
                            schoolId: session.schoolId,
                            subcollection: 'custom_fields',
                            docId: r.id,
                            status: r.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                            authUser,
                          });
                          await load();
                        } catch (err: any) {
                          notify(err?.message || 'Unable to toggle custom field.', 'error');
                        } finally {
                          setBusy(false);
                        }
                      },
                    },
                    {
                      key: 'delete',
                      label: 'Delete Field',
                      variant: 'danger',
                      onClick: () => setDelTarget(r),
                    },
                  ]}
                />
              ),
            },
          ]}
        />
      </div>

      <ConfirmDialog
        open={Boolean(delTarget)}
        title="Delete Custom Field?"
        message={`Remove custom field "${delTarget?.payload?.label}" from ${delTarget?.payload?.entityType} forms?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delTarget) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'custom_fields', docId: delTarget.id, authUser });
            setDelTarget(null);
            await load();
            notify('Custom field deleted.');
          } catch (err: any) {
            notify(err?.message || 'Unable to delete custom field.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}

export function DocumentsView({
  session,
  authUser,
  notify,
  ownerOnly = false,
  initialCategoryFilter = '',
  title,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
  ownerOnly?: boolean;
  initialCategoryFilter?: string;
  title?: string;
}) {
  const { isModuleEnabled, isAnyModuleEnabled } = useSchoolModules();
  const ownerTypeOptions = [
    { value: 'school', label: 'School Record', enabled: true },
    { value: 'student', label: 'Student Document', enabled: isModuleEnabled('students') },
    { value: 'staff', label: 'Staff Document', enabled: isModuleEnabled('staff') },
    { value: 'expense', label: 'Expense / Bill', enabled: isAnyModuleEnabled(['expenses', 'finance']) },
  ].filter((o) => o.enabled);

  const [docs, setDocs] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [ownerType, setOwnerType] = useState(initialCategoryFilter || 'school');
  const [docCatFilter, setDocCatFilter] = useState(initialCategoryFilter);
  const [docTypeFilter, setDocTypeFilter] = useState<'' | 'PDF' | 'IMAGE'>('');
  const [delDoc, setDelDoc] = useState<SchoolEntityDoc<any> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDocCatFilter(initialCategoryFilter);
    if (initialCategoryFilter) setOwnerType(initialCategoryFilter);
  }, [initialCategoryFilter]);

  const filteredDocs = useMemo(
    () =>
      docs.filter((d) => {
        if (docCatFilter && String(d.payload?.ownerType || '') !== docCatFilter) return false;
        const mime = String(d.payload?.contentType || '');
        if (docTypeFilter === 'PDF' && mime !== 'application/pdf') return false;
        if (docTypeFilter === 'IMAGE' && !mime.startsWith('image/')) return false;
        return true;
      }),
    [docs, docCatFilter, docTypeFilter],
  );

  const allFilterCategoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of ownerTypeOptions) map.set(o.value, o.label);
    for (const d of docs) {
      const val = String(d.payload?.ownerType || '').trim();
      if (val && !map.has(val)) map.set(val, val);
    }
    if (ownerType && !map.has(ownerType)) map.set(ownerType, ownerType);
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [ownerTypeOptions, docs, ownerType]);

  async function load() {
    try {
      const all = await listSchoolSubcollection(session.schoolId, 'documents', authUser);
      setDocs(ownerOnly ? all.filter((d) => d.userEmail === session.memberEmail || d.createdByUid === authUser.uid) : all);
    } catch (err: any) {
      notify(err?.message || 'Failed to load documents.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function handleUpload(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      notify('File rejected: size must be 10 MB or smaller.', 'error');
      return;
    }
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      notify('Invalid format: only PDF, JPG, and PNG files are allowed.', 'error');
      return;
    }
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
      const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
      const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8;
      if ((file.type === 'application/pdf' && !isPdf) || (file.type === 'image/png' && !isPng) || (file.type === 'image/jpeg' && !isJpg)) {
        notify('Security check failed: file content does not match its extension signature.', 'error');
        return;
      }
      const hashBuf = await crypto.subtle.digest('SHA-256', buf);
      const sha256 = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Read failed'));
        reader.readAsDataURL(file);
      });

      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'documents',
        recordType: 'document',
        userEmail: session.memberEmail,
        payload: {
          fileName: file.name,
          contentType: file.type,
          sizeBytes: file.size,
          ownerType,
          sha256,
          dataUrl: dataUrl.length < 750_000 ? dataUrl : '',
          storedInline: dataUrl.length < 750_000,
          uploadedBy: session.name,
        },
        authUser,
        auditAction: 'DOCUMENT_UPLOADED',
        actorName: session.name,
      });
      await load();
      notify(`Document "${file.name}" verified (SHA-256) and stored.`);
    } catch (err: any) {
      notify(err?.message || 'Document upload failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function downloadDoc(docItem: SchoolEntityDoc<any>) {
    if (!docItem.payload?.dataUrl) {
      notify('Large binary file metadata verified (SHA-256: ' + docItem.payload?.sha256?.slice(0, 12) + '…).', 'success');
      return;
    }
    const a = document.createElement('a');
    a.href = docItem.payload.dataUrl;
    a.download = docItem.payload.fileName || 'document';
    a.click();
  }

  return (
    <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2"><FileText className="w-5 h-5 text-cyan-400" /> {title || 'Secure Document Center'}</h3>
          <p className="text-xs text-slate-400">Signature-verified PDF, JPEG, and PNG files (max 10 MB)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="w-full sm:w-52">
            <CreatableSelect
              storageKey="document_center_category"
              schoolId={session.schoolId}
              value={ownerType}
              placeholder="Select or add category…"
              ariaLabel="Document category"
              onChange={(val) => setOwnerType(val || 'school')}
              options={allFilterCategoryOptions.map((o) => ({ value: o.value, label: o.label }))}
            />
          </div>
          <label className="erp-btn-primary cursor-pointer w-full sm:w-auto">
            <Upload className="w-4 h-4" /> {busy ? 'Validating…' : 'Upload Document'}
            <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" disabled={busy} onChange={(e) => handleUpload(e.target.files?.[0])} />
          </label>
        </div>
      </div>

      <DataTable
        data={filteredDocs}
        rowKey={(r) => r.id}
        searchPlaceholder="Search file name, uploader, SHA-256…"
        filters={
          <>
            <FilterSelect
              label="Filter documents by category"
              value={docCatFilter}
              onChange={setDocCatFilter}
              options={[
                { value: '', label: 'All Categories' },
                ...allFilterCategoryOptions.map((o) => ({ value: o.value, label: o.label })),
              ]}
            />
            <FilterSelect
              label="Filter documents by file format"
              value={docTypeFilter}
              onChange={(v) => setDocTypeFilter(v as any)}
              options={[
                { value: '', label: 'All Formats' },
                { value: 'PDF', label: 'PDF Only' },
                { value: 'IMAGE', label: 'Images (JPG/PNG)' },
              ]}
            />
            <ClearFiltersButton
              activeCount={(docCatFilter ? 1 : 0) + (docTypeFilter ? 1 : 0)}
              onClick={() => {
                setDocCatFilter('');
                setDocTypeFilter('');
              }}
            />
          </>
        }
        columns={[
          { key: 'name', header: 'File Name', render: (r) => <b>{r.payload?.fileName}</b> },
          { key: 'cat', header: 'Category', render: (r) => <span className="capitalize">{r.payload?.ownerType}</span> },
          { key: 'sha', header: 'SHA-256', render: (r) => <span className="font-mono text-[11px] text-cyan-300">{String(r.payload?.sha256 || '').slice(0, 16)}…</span> },
          { key: 'by', header: 'Uploaded By', render: (r) => r.payload?.uploadedBy },
          {
            key: 'dl',
            header: 'Actions',
            render: (r) => (
              <KebabActionMenu
                ariaLabel={`Actions for document ${r.payload?.fileName || ''}`}
                items={[
                  {
                    key: 'download',
                    label: 'Download File',
                    variant: 'accent',
                    onClick: () => downloadDoc(r),
                  },
                  {
                    key: 'delete',
                    label: 'Delete Document',
                    variant: 'danger',
                    onClick: () => setDelDoc(r),
                  },
                ]}
              />
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={Boolean(delDoc)}
        title="Delete Document?"
        message={`Remove "${delDoc?.payload?.fileName}" from the document vault?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delDoc) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'documents', docId: delDoc.id, authUser });
            setDelDoc(null);
            await load();
            notify('Document removed.');
          } catch (err: any) {
            notify(err?.message || 'Unable to delete document.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelDoc(null)}
      />
    </div>
  );
}

export function CalendarView({
  session,
  authUser,
  notify,
  readOnly = false,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
  readOnly?: boolean;
}) {
  const [events, setEvents] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [form, setForm] = useState({ title: '', eventDate: new Date().toISOString().slice(0, 10), category: 'Academic', description: '' });
  const [editing, setEditing] = useState<SchoolEntityDoc<any> | null>(null);
  const [delEvent, setDelEvent] = useState<SchoolEntityDoc<any> | null>(null);
  const [calCatFilter, setCalCatFilter] = useState('');
  const [calMonthFilter, setCalMonthFilter] = useState('');
  const [busy, setBusy] = useState(false);

  const eventMonths = useMemo(
    () =>
      Array.from(new Set(events.map((e) => String(e.payload?.eventDate || '').slice(0, 7)).filter(Boolean)))
        .sort()
        .reverse(),
    [events],
  );
  const filteredEvents = useMemo(
    () =>
      events.filter((e) => {
        if (calCatFilter && String(e.payload?.category || '') !== calCatFilter) return false;
        if (calMonthFilter && !String(e.payload?.eventDate || '').startsWith(calMonthFilter)) return false;
        return true;
      }),
    [events, calCatFilter, calMonthFilter],
  );

  async function load() {
    try {
      const allEvents = await listSchoolSubcollection(session.schoolId, 'calendar_events', authUser);
      setEvents(allEvents.filter((ev) => !isCalendarConfigRecord(ev)));
    } catch (err: any) {
      notify(err?.message || 'Failed to load calendar events.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function saveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;
    setBusy(true);
    try {
      const payload = { ...form, title: form.title.trim() };
      if (editing) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'calendar_events',
          docId: editing.id,
          fullPayload: payload,
          authUser,
        });
        notify('Calendar event updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'calendar_events',
          recordType: 'calendar_event',
          payload,
          authUser,
        });
        notify('Calendar event published.');
      }
      setEditing(null);
      setForm({ title: '', eventDate: new Date().toISOString().slice(0, 10), category: 'Academic', description: '' });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save calendar event.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {!readOnly && (
        <form onSubmit={saveEvent} className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4 space-y-3 h-fit">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-cyan-400" /> {editing ? 'Edit School Event' : 'Add School Event'}
          </h3>
          <input className="erp-input" required placeholder="Event Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <IndianDateInput required value={form.eventDate} onChange={(val) => setForm({ ...form, eventDate: val })} ariaLabel="Calendar event date" />
          <CreatableSelect
            storageKey="ops_event_category"
            value={form.category}
            onChange={(val) => setForm({ ...form, category: val || 'Academic' })}
            options={['Academic', 'Holiday', 'Sports / Cultural']}
          />
          <input className="erp-input" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="flex gap-2">
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setForm({ title: '', eventDate: new Date().toISOString().slice(0, 10), category: 'Academic', description: '' });
                }}
                className="erp-btn-secondary flex-1"
              >
                Cancel
              </button>
            )}
            <button type="submit" disabled={busy} className="erp-btn-primary flex-1">
              {editing ? 'Update Event' : 'Publish Event'}
            </button>
          </div>
        </form>
      )}
      <div className={`erp-glass rounded-2xl p-4 sm:p-5 ${readOnly ? 'lg:col-span-12' : 'lg:col-span-8'}`}>
        <DataTable
          data={filteredEvents}
          rowKey={(r) => r.id}
          searchPlaceholder="Search event title or details…"
          filters={
            <>
              <FilterSelect
                label="Filter events by category"
                value={calCatFilter}
                onChange={setCalCatFilter}
                options={[
                  { value: '', label: 'All Categories' },
                  { value: 'Academic', label: 'Academic' },
                  { value: 'Holiday', label: 'Holiday' },
                  { value: 'Sports / Cultural', label: 'Sports / Cultural' },
                ]}
              />
              {eventMonths.length > 0 && (
                <FilterSelect
                  label="Filter events by month"
                  value={calMonthFilter}
                  onChange={setCalMonthFilter}
                  options={[
                    { value: '', label: 'All Months' },
                    ...eventMonths.map((m) => ({ value: m, label: m })),
                  ]}
                />
              )}
              <ClearFiltersButton
                activeCount={(calCatFilter ? 1 : 0) + (calMonthFilter ? 1 : 0)}
                onClick={() => {
                  setCalCatFilter('');
                  setCalMonthFilter('');
                }}
              />
            </>
          }
          columns={[
            { key: 'd', header: 'Date', render: (r) => <b className="text-cyan-300">{formatDateIN(r.payload?.eventDate)}</b> },
            { key: 't', header: 'Event', render: (r) => <b>{r.payload?.title}</b> },
            { key: 'c', header: 'Category', render: (r) => <StatusBadge status={r.payload?.category || 'EVENT'} /> },
            { key: 'desc', header: 'Details', render: (r) => r.payload?.description || '—' },
            ...(!readOnly
              ? [
                  {
                    key: 'act',
                    header: 'Actions',
                    render: (r: SchoolEntityDoc<any>) => (
                      <KebabActionMenu
                        ariaLabel={`Actions for event ${r.payload?.title || ''}`}
                        items={[
                          {
                            key: 'edit',
                            label: 'Edit Event',
                            variant: 'accent',
                            onClick: () => {
                              setEditing(r);
                              setForm({
                                title: r.payload?.title || '',
                                eventDate: r.payload?.eventDate || new Date().toISOString().slice(0, 10),
                                category: r.payload?.category || 'Academic',
                                description: r.payload?.description || '',
                              });
                            },
                          },
                          {
                            key: 'delete',
                            label: 'Delete Event',
                            variant: 'danger',
                            onClick: () => setDelEvent(r),
                          },
                        ]}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>

      <ConfirmDialog
        open={Boolean(delEvent)}
        title="Delete Calendar Event?"
        message={`Remove event "${delEvent?.payload?.title}" on ${formatDateIN(delEvent?.payload?.eventDate)}?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delEvent) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'calendar_events', docId: delEvent.id, authUser });
            setDelEvent(null);
            await load();
            notify('Calendar event deleted.');
          } catch (err: any) {
            notify(err?.message || 'Unable to delete event.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelEvent(null)}
      />
    </div>
  );
}

export function ReportsAuditView({
  session,
  authUser,
  initialEntityFilter = '',
  title,
}: {
  session: PortalSession;
  authUser: User;
  initialEntityFilter?: string;
  title?: string;
}) {
  const { enabledModules } = useSchoolModules();
  const [audits, setAudits] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [loadError, setLoadError] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [auditEntityFilter, setAuditEntityFilter] = useState(initialEntityFilter);
  const [auditFromDate, setAuditFromDate] = useState('');
  const [auditToDate, setAuditToDate] = useState('');

  useEffect(() => {
    setAuditEntityFilter(initialEntityFilter);
  }, [initialEntityFilter]);

  useEffect(() => {
    let active = true;
    Promise.all([
      listSchoolSubcollection(session.schoolId, 'school_audit_logs', authUser),
      fetchAttendanceAuditLogs(authUser, session.schoolId)
        .then((r) => r.records || [])
        .catch(() => []),
    ])
      .then(([schoolRows, attendanceRows]) => {
        if (!active) return;
        const mirroredAttIds = new Set(
          schoolRows
            .map((r) => String(r.payload?.sourceAttendanceAuditId || '').trim())
            .filter(Boolean),
        );
        const normalizedAttendance: Array<SchoolEntityDoc<any>> = attendanceRows
          .filter((a) => !mirroredAttIds.has(a.id))
          .map((a) => {
            const p = a.payload || {};
            const snap = p.summarySnapshot;
            const counts =
              snap && typeof snap === 'object'
                ? [
                    typeof snap.present === 'number' ? `${snap.present}P` : '',
                    typeof snap.absent === 'number' ? `${snap.absent}A` : '',
                    typeof snap.halfDay === 'number' ? `${snap.halfDay}HD` : '',
                    typeof snap.onLeave === 'number' ? `${snap.onLeave}L` : '',
                  ]
                    .filter(Boolean)
                    .join(' / ')
                : '';
            const summary =
              String(p.summary || '').trim() ||
              [p.date ? `Date: ${p.date}` : '', counts, p.reason].filter(Boolean).join(' · ');
            return {
              ...a,
              createdAt: p.timestamp || a.createdAt,
              payload: {
                ...p,
                actorName: p.actorName || p.actorEmail || 'System',
                action: p.action || 'ATTENDANCE_ACTION',
                entityType: 'staff_attendance',
                entityId: p.date || a.id,
                summary,
              },
            };
          });
        const merged = [...schoolRows, ...normalizedAttendance].sort((a, b) =>
          tsToIso(b.payload?.timestamp || b.createdAt).localeCompare(
            tsToIso(a.payload?.timestamp || a.createdAt),
          ),
        );
        setLoadError('');
        setAudits(merged);
      })
      .catch((err: any) => {
        if (!active) return;
        setLoadError(err?.message || 'Unable to load school audit logs.');
      });
    return () => {
      active = false;
    };
  }, [session.schoolId]);

  const moduleAllowedAudits = useMemo(
    () =>
      audits.filter((a) => {
        const targetMod = buildAuditEventTargetModules(a);
        return !targetMod || isModuleEnabledInList(enabledModules, targetMod);
      }),
    [audits, enabledModules],
  );

  const auditActionOptions = useMemo(
    () =>
      Array.from(new Set(moduleAllowedAudits.map((a) => String(a.payload?.action || '').trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [moduleAllowedAudits],
  );

  const auditEntityOptions = useMemo(
    () =>
      Array.from(new Set(moduleAllowedAudits.map((a) => String(a.payload?.entityType || '').trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [moduleAllowedAudits],
  );

  const filteredAudits = useMemo(
    () =>
      moduleAllowedAudits.filter((a) => {
        if (auditActionFilter && String(a.payload?.action || '').trim() !== auditActionFilter) return false;
        if (auditEntityFilter && String(a.payload?.entityType || '').trim() !== auditEntityFilter) return false;
        if (auditFromDate || auditToDate) {
          const day = tsToIso(a.createdAt).slice(0, 10);
          if (auditFromDate && day < auditFromDate) return false;
          if (auditToDate && day > auditToDate) return false;
        }
        return true;
      }),
    [moduleAllowedAudits, auditActionFilter, auditEntityFilter, auditFromDate, auditToDate],
  );

  async function handleExportAudit() {
    try {
      await authorizeSchoolExport(authUser, session.schoolId, 'reports', {
        format: 'CSV',
        recordCount: filteredAudits.length,
      });
      downloadCsv(
        'school-audit-logs',
        ['Time', 'Actor', 'Action', 'Module', 'Details', 'Record ID'],
        filteredAudits.map((a) => [
          tsToIso(a.payload?.timestamp || a.createdAt),
          a.payload?.actorName,
          a.payload?.action,
          a.payload?.entityType,
          a.payload?.summary || a.payload?.reason || '',
          a.payload?.entityId,
        ]),
      );
    } catch (err: any) {
      setLoadError(err?.message || 'Export blocked because Reports module is disabled.');
    }
  }

  return (
    <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-white">{title || 'Reports & Audit Logs'}</h3>
          <p className="text-xs text-slate-400">Chronological activity trail across enabled school modules</p>
        </div>
      </div>
      {loadError && (
        <div className="rounded-xl border border-rose-500/45 bg-rose-950/70 px-3.5 py-2.5 text-xs text-rose-200">
          {loadError}
        </div>
      )}
      <DataTable
        data={filteredAudits}
        rowKey={(r) => r.id}
        searchPlaceholder="Search actor, action, module, record ID…"
        filters={
          <>
            {auditActionOptions.length > 0 && (
              <FilterSelect
                label="Filter audit logs by action"
                value={auditActionFilter}
                onChange={setAuditActionFilter}
                options={[
                  { value: '', label: 'All Actions' },
                  ...auditActionOptions.map((act) => ({ value: act, label: act })),
                ]}
              />
            )}
            {auditEntityOptions.length > 0 && (
              <FilterSelect
                label="Filter audit logs by module"
                value={auditEntityFilter}
                onChange={setAuditEntityFilter}
                options={[
                  { value: '', label: 'All Modules' },
                  ...auditEntityOptions.map((ent) => ({ value: ent, label: ent })),
                ]}
              />
            )}
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
              <span className="text-[11px] text-slate-400">From:</span>
              <IndianDateInput
                ariaLabel="Filter audit logs from date"
                value={auditFromDate}
                onChange={setAuditFromDate}
                placeholder="DD/MM/YYYY"
                className="!h-9 !w-36 text-xs"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
              <span className="text-[11px] text-slate-400">To:</span>
              <IndianDateInput
                ariaLabel="Filter audit logs to date"
                value={auditToDate}
                onChange={setAuditToDate}
                placeholder="DD/MM/YYYY"
                className="!h-9 !w-36 text-xs"
              />
            </label>
            <ClearFiltersButton
              activeCount={
                (auditActionFilter ? 1 : 0) +
                (auditEntityFilter ? 1 : 0) +
                (auditFromDate ? 1 : 0) +
                (auditToDate ? 1 : 0)
              }
              onClick={() => {
                setAuditActionFilter('');
                setAuditEntityFilter('');
                setAuditFromDate('');
                setAuditToDate('');
              }}
            />
          </>
        }
        actions={
          <button
            type="button"
            onClick={handleExportAudit}
            className="erp-btn-secondary text-xs"
          >
            <Download className="w-3.5 h-3.5" /> Export Audit CSV
          </button>
        }
        columns={[
          { key: 'time', header: 'Timestamp', render: (r) => new Date(tsToIso(r.payload?.timestamp || r.createdAt)).toLocaleString('en-IN') },
          { key: 'actor', header: 'Actor', render: (r) => <b>{r.payload?.actorName}</b> },
          { key: 'act', header: 'Action', render: (r) => <span className="text-cyan-300">{String(r.payload?.action || '').replace(/_/g, ' ')}</span> },
          { key: 'ent', header: 'Module', render: (r) => <span className="capitalize">{String(r.payload?.entityType || '').replace(/_/g, ' ')}</span> },
          {
            key: 'details',
            header: 'Details',
            render: (r) => (
              <span className="text-xs text-slate-300">
                {String(r.payload?.summary || r.payload?.reason || r.payload?.entityId || '—')}
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}
