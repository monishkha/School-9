import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeftRight,
  BarChart3,
  BedDouble,
  Building2,
  ChevronDown,
  ChevronUp,
  DoorOpen,
  Package,
  Paperclip,
  Plus,
  Send,
  Store,
  Users,
  Utensils,
} from 'lucide-react';
import { User } from '../../lib/authTypes';
import {
  createSchoolRecord,
  deleteSchoolRecord,
  listSchoolSubcollection,
  updateSchoolRecord,
} from '../../lib/erpDb';
import { useSchoolModules } from '../../lib/ModuleAccessContext';
import { AttachmentItem, PortalSession, SchoolEntityDoc } from '../../lib/types';
import {
  AttachmentGalleryModal,
  ClearFiltersButton,
  ConfirmDialog,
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
import { formatStudentIdentityLine, formatStudentOptionSubLabel, getFatherName } from '../../lib/studentDisplay';
import { DonutChartCard, SimpleBarChartCard } from '../staff/roleDashboardWidgets';
import { SegmentedTabBar, useChartTheme } from './SectionDashboardHeader';
import { isSchoolAdminSession } from './TransportDashboardView';

type HostelTab = 'rooms' | 'residents' | 'complaints' | 'buildings';
const EMPTY_ROOM = { buildingId: '', roomNo: '', capacity: '4', monthlyFee: '4500' };

export function HostelView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const { isLight, gridColor, axisColor, tooltipStyle } = useChartTheme();
  const prefersReduced = useReducedMotion();

  const [buildings, setBuildings] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [rooms, setRooms] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [allocations, setAllocations] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [complaints, setComplaints] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [students, setStudents] = useState<Array<SchoolEntityDoc<any>>>([]);

  const [activeTab, setActiveTab] = useState<HostelTab>('rooms');
  const [showGraphs, setShowGraphs] = useState(true);

  const [bldModalOpen, setBldModalOpen] = useState(false);
  const [bldName, setBldName] = useState('');

  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [roomForm, setRoomForm] = useState(EMPTY_ROOM);
  const [editingRoom, setEditingRoom] = useState<SchoolEntityDoc<any> | null>(null);

  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [allocForm, setAllocForm] = useState({ studentId: '', roomId: '' });

  const [compModalOpen, setCompModalOpen] = useState(false);
  const [compForm, setCompForm] = useState({ title: '', roomNo: '' });

  const [delTarget, setDelTarget] = useState<{ subcollection: string; id: string; title: string; label: string } | null>(null);
  const [roomBuildingFilter, setRoomBuildingFilter] = useState('');
  const [residentBuildingFilter, setResidentBuildingFilter] = useState('');
  const [complaintStatusFilter, setComplaintStatusFilter] = useState('');
  const [busy, setBusy] = useState(false);

  const { isSubcollectionEnabled, enabledModules } = useSchoolModules();

  async function load() {
    try {
      const [bl, rm, al, cm, stu] = await Promise.all([
        isSubcollectionEnabled('hostel_buildings') ? listSchoolSubcollection(session.schoolId, 'hostel_buildings', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('hostel_rooms') ? listSchoolSubcollection(session.schoolId, 'hostel_rooms', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('hostel_allocations') ? listSchoolSubcollection(session.schoolId, 'hostel_allocations', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('hostel_complaints') ? listSchoolSubcollection(session.schoolId, 'hostel_complaints', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('students') ? listSchoolSubcollection(session.schoolId, 'students', authUser).catch(() => []) : Promise.resolve([]),
      ]);
      setBuildings(bl);
      setRooms(rm);
      setAllocations(al);
      setComplaints(cm);
      setStudents(stu.filter((s) => s.status === 'ACTIVE'));
    } catch (err: any) {
      notify(err?.message || 'Failed to load hostel data.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId, enabledModules.join(',')]);

  const studentById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students],
  );

  const occupiedByRoomId = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of allocations) {
      if (a.status === 'ACTIVE' && a.payload?.roomId) {
        map.set(a.payload.roomId, (map.get(a.payload.roomId) || 0) + 1);
      }
    }
    return map;
  }, [allocations]);

  const hostelBuildingNames = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...buildings.map((b) => String(b.payload?.name || '').trim()),
            ...rooms.map((r) => String(r.payload?.buildingName || '').trim()),
          ].filter(Boolean),
        ),
      ).sort((a, b) => a.localeCompare(b)),
    [buildings, rooms],
  );

  const filteredRooms = useMemo(
    () => (roomBuildingFilter ? rooms.filter((r) => String(r.payload?.buildingName || '').trim() === roomBuildingFilter) : rooms),
    [rooms, roomBuildingFilter],
  );
  const filteredAllocations = useMemo(
    () => (residentBuildingFilter ? allocations.filter((a) => String(a.payload?.buildingName || '').trim() === residentBuildingFilter) : allocations),
    [allocations, residentBuildingFilter],
  );
  const filteredComplaints = useMemo(
    () => (complaintStatusFilter ? complaints.filter((c) => (c.status || 'OPEN') === complaintStatusFilter) : complaints),
    [complaints, complaintStatusFilter],
  );

  const totalBeds = useMemo(() => rooms.reduce((s, r) => s + Math.max(0, Number(r.payload?.capacity || 0)), 0), [rooms]);
  const occupiedBeds = useMemo(() => allocations.filter((a) => a.status === 'ACTIVE').length, [allocations]);
  const bedPct = totalBeds > 0 ? Math.min(100, Math.round((occupiedBeds / totalBeds) * 100)) : 0;
  const openComplaints = useMemo(() => complaints.filter((c) => (c.status || 'OPEN') === 'OPEN').length, [complaints]);

  const bedDonut = useMemo(
    () => [
      { name: 'Occupied Beds', value: occupiedBeds, color: '#10b981' },
      { name: 'Available Beds', value: Math.max(0, totalBeds - occupiedBeds), color: isLight ? '#cbd5e1' : '#334155' },
    ],
    [occupiedBeds, totalBeds, isLight],
  );

  const roomBarData = useMemo(
    () =>
      rooms.slice(0, 8).map((r) => ({
        room: `${r.payload?.roomNo || 'Room'}`,
        occupied: occupiedByRoomId.get(r.id) || 0,
        capacity: Number(r.payload?.capacity || 0),
      })),
    [rooms, occupiedByRoomId],
  );

  function openEditRoom(r: SchoolEntityDoc<any>) {
    setEditingRoom(r);
    setRoomForm({
      buildingId: r.payload?.buildingId || '',
      roomNo: r.payload?.roomNo || '',
      capacity: String(r.payload?.capacity ?? 4),
      monthlyFee: String(r.payload?.monthlyFee ?? 4500),
    });
    setRoomModalOpen(true);
  }

  async function addBuilding(e: React.FormEvent) {
    e.preventDefault();
    if (!bldName.trim()) return;
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'hostel_buildings',
        recordType: 'hostel_building',
        payload: { name: bldName.trim() },
        authUser,
      });
      setBldName('');
      setBldModalOpen(false);
      await load();
      notify('Hostel building added.');
    } catch (err: any) {
      notify(err?.message || 'Unable to add hostel building.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveRoom(e: React.FormEvent) {
    e.preventDefault();
    const cap = Number(roomForm.capacity);
    const fee = Number(roomForm.monthlyFee);
    if (!Number.isFinite(cap) || cap <= 0) {
      notify('Room bed capacity must be at least 1.', 'error');
      return;
    }
    if (!Number.isFinite(fee) || fee < 0) {
      notify('Monthly room fee cannot be negative.', 'error');
      return;
    }
    setBusy(true);
    try {
      const bld = buildings.find((b) => b.id === roomForm.buildingId);
      const payload = {
        ...roomForm,
        roomNo: roomForm.roomNo.trim(),
        buildingName: bld?.payload?.name || 'Main Block',
        capacity: cap,
        monthlyFee: fee,
      };
      if (editingRoom) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'hostel_rooms',
          docId: editingRoom.id,
          fullPayload: payload,
          authUser,
        });
        notify('Hostel room updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'hostel_rooms',
          recordType: 'hostel_room',
          payload,
          authUser,
        });
        notify('Hostel room added.');
      }
      setEditingRoom(null);
      setRoomForm(EMPTY_ROOM);
      setRoomModalOpen(false);
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save hostel room.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function allocateBed(e: React.FormEvent) {
    e.preventDefault();
    const rm = rooms.find((r) => r.id === allocForm.roomId);
    const stu = students.find((s) => s.id === allocForm.studentId);
    if (!rm || !stu) return;
    const occupied = occupiedByRoomId.get(rm.id) || 0;
    if (occupied >= Number(rm.payload?.capacity || 0)) {
      notify(`Room ${rm.payload?.roomNo} is full (${rm.payload?.capacity} beds).`, 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'hostel_allocations',
        recordType: 'hostel_allocation',
        payload: {
          studentId: stu.id,
          studentName: stu.payload?.name,
          fatherName: getFatherName(stu.payload),
          className: stu.payload?.className || '',
          section: stu.payload?.section || '',
          roomId: rm.id,
          roomNo: rm.payload?.roomNo,
          buildingName: rm.payload?.buildingName,
          monthlyFee: rm.payload?.monthlyFee,
          guardianEmail: stu.payload?.guardianEmail || '',
        },
        authUser,
      });
      setAllocForm({ studentId: '', roomId: '' });
      setAllocModalOpen(false);
      await load();
      notify(`${stu.payload?.name} assigned to Room ${rm.payload?.roomNo}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to assign hostel bed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function generateMonthlyCharges() {
    const active = allocations.filter((a) => a.status === 'ACTIVE');
    if (!active.length) {
      notify('No active hostel residents to charge.', 'error');
      return;
    }
    setBusy(true);
    try {
      const month = new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
      for (const a of active) {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'fees',
          recordType: 'fee',
          status: 'PENDING',
          userEmail: a.payload?.guardianEmail || null,
          payload: {
            studentId: a.payload?.studentId,
            studentName: a.payload?.studentName,
            fatherName: a.payload?.fatherName || getFatherName(studentById.get(a.payload?.studentId)?.payload),
            className: a.payload?.className || studentById.get(a.payload?.studentId)?.payload?.className || '',
            section: a.payload?.section || studentById.get(a.payload?.studentId)?.payload?.section || '',
            guardianEmail: a.payload?.guardianEmail || '',
            title: `Hostel Fee (${month}) — Room ${a.payload?.roomNo}`,
            amount: Number(a.payload?.monthlyFee || 0),
            paidAmount: 0,
            dueDate: new Date().toISOString().slice(0, 10),
          },
          authUser,
        });
      }
      notify(`Generated hostel fee demands for ${active.length} residents.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to generate hostel fee demands.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function addComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (!compForm.title.trim()) return;
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'hostel_complaints',
        recordType: 'hostel_complaint',
        status: 'OPEN',
        payload: { ...compForm, title: compForm.title.trim(), reportedBy: session.name },
        authUser,
      });
      setCompForm({ title: '', roomNo: '' });
      setCompModalOpen(false);
      await load();
      notify('Complaint logged.');
    } catch (err: any) {
      notify(err?.message || 'Unable to log complaint.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteHostelRecord() {
    if (!delTarget) return;
    setBusy(true);
    try {
      await deleteSchoolRecord({
        schoolId: session.schoolId,
        subcollection: delTarget.subcollection,
        docId: delTarget.id,
        authUser,
      });
      const label = delTarget.label;
      setDelTarget(null);
      await load();
      notify(`${label} removed.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to remove record.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const labelTone = (dark: string, light: string) => (isLight ? light : dark);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${isLight ? 'bg-violet-100 text-violet-700 border-violet-200' : 'bg-violet-500/15 text-violet-300 border-violet-400/30'}`}>
            <BedDouble className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className={`text-base sm:text-lg font-extrabold tracking-tight truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Hostel Rooms &amp; Beds
            </h2>
            <p className={`text-xs truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Manage buildings, rooms, resident beds &amp; complaints
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowGraphs((v) => !v)}
          className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
            isLight
              ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              : 'bg-[#081530]/85 border-[#204075] text-slate-200 hover:border-cyan-400/50 hover:text-white'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>{showGraphs ? 'Hide Graphs' : 'Show Graphs'}</span>
          {showGraphs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {showGraphs && (
          <motion.div
            key="hostel-overview"
            initial={prefersReduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-3.5 pb-1">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="erp-glass rounded-2xl p-3.5 sm:p-4">
                  <p className={`text-[11px] font-semibold ${labelTone('text-violet-300', 'text-indigo-700')}`}>Buildings</p>
                  <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{buildings.length}</p>
                  <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Hostel blocks</p>
                </div>
                <div className="erp-glass-cyan rounded-2xl p-3.5 sm:p-4">
                  <p className={`text-[11px] font-semibold ${labelTone('text-cyan-300', 'text-sky-700')}`}>Rooms</p>
                  <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{rooms.length}</p>
                  <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300/80'}`}>{totalBeds} total beds</p>
                </div>
                <div className="erp-glass-emerald rounded-2xl p-3.5 sm:p-4">
                  <p className={`text-[11px] font-semibold ${labelTone('text-emerald-300', 'text-emerald-700')}`}>Occupied Beds</p>
                  <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{occupiedBeds}</p>
                  <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300/80'}`}>{bedPct}% occupancy</p>
                </div>
                <div className="erp-glass-amber rounded-2xl p-3.5 sm:p-4">
                  <p className={`text-[11px] font-semibold ${labelTone('text-amber-300', 'text-amber-700')}`}>Open Complaints</p>
                  <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{openComplaints}</p>
                  <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300/80'}`}>{complaints.length} total logged</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <DonutChartCard
                  showChart
                  title="Bed Occupancy"
                  subtitle="Occupied vs available beds"
                  data={bedDonut}
                  centerLabel={`${bedPct}%`}
                  centerSub={`${occupiedBeds}/${totalBeds}`}
                  tooltipStyle={tooltipStyle}
                  emptyText="Add rooms to track bed occupancy."
                />
                <SimpleBarChartCard
                  showChart
                  title="Room Occupancy"
                  subtitle="Occupied beds vs capacity per room"
                  data={roomBarData}
                  xKey="room"
                  bars={[
                    { dataKey: 'occupied', name: 'Occupied', color: '#10b981' },
                    { dataKey: 'capacity', name: 'Beds', color: '#8b5cf6' },
                  ]}
                  gridColor={gridColor}
                  axisColor={axisColor}
                  tooltipStyle={tooltipStyle}
                  emptyText="Add rooms to see room occupancy."
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <SegmentedTabBar
        ariaLabel="Hostel sections"
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as HostelTab)}
        tabs={[
          { id: 'rooms', label: 'Rooms', icon: DoorOpen, count: rooms.length },
          { id: 'residents', label: 'Residents', icon: Users, count: allocations.length },
          { id: 'complaints', label: 'Complaints', icon: AlertCircle, count: openComplaints || complaints.length },
          { id: 'buildings', label: 'Buildings', icon: Building2, count: buildings.length },
        ]}
      />

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        >
          {activeTab === 'rooms' && (
            <div className="erp-glass rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Hostel Rooms ({filteredRooms.length})</h3>
                <button
                  type="button"
                  onClick={() => {
                    setEditingRoom(null);
                    setRoomForm(EMPTY_ROOM);
                    setRoomModalOpen(true);
                  }}
                  className="erp-btn-primary text-xs min-h-[40px]"
                >
                  <Plus className="w-4 h-4" /> Add Room
                </button>
              </div>
              <DataTable
                data={filteredRooms}
                rowKey={(r) => r.id}
                onRowClick={openEditRoom}
                searchPlaceholder="Search room or building…"
                emptyTitle="No rooms added yet"
                emptyDescription="Click 'Add Room' above to set up hostel rooms and bed counts."
                filters={
                  hostelBuildingNames.length > 0 ? (
                    <>
                      <FilterSelect
                        label="Filter rooms by building"
                        value={roomBuildingFilter}
                        onChange={setRoomBuildingFilter}
                        options={[
                          { value: '', label: 'All Buildings' },
                          ...hostelBuildingNames.map((b) => ({ value: b, label: b })),
                        ]}
                      />
                      <ClearFiltersButton activeCount={roomBuildingFilter ? 1 : 0} onClick={() => setRoomBuildingFilter('')} />
                    </>
                  ) : undefined
                }
                columns={[
                  { key: 'bld', header: 'Building', render: (r) => r.payload?.buildingName },
                  { key: 'rm', header: 'Room', render: (r) => <b className={isLight ? 'text-slate-900' : 'text-white'}>{r.payload?.roomNo}</b> },
                  { key: 'fee', header: 'Monthly Fee', render: (r) => <span className="tabular-nums">{formatMoney(r.payload?.monthlyFee)}</span> },
                  {
                    key: 'occ',
                    header: 'Beds Used',
                    render: (r) => `${occupiedByRoomId.get(r.id) || 0} / ${r.payload?.capacity}`,
                  },
                  {
                    key: 'act',
                    header: 'Actions',
                    render: (r) => (
                      <KebabActionMenu
                        ariaLabel={`Actions for room ${r.payload?.roomNo || ''}`}
                        items={[
                          { key: 'edit', label: 'Edit Room', variant: 'accent', onClick: () => openEditRoom(r) },
                          {
                            key: 'delete',
                            label: 'Delete Room',
                            variant: 'danger',
                            onClick: () =>
                              setDelTarget({
                                subcollection: 'hostel_rooms',
                                id: r.id,
                                title: 'Delete Hostel Room?',
                                label: `Room ${r.payload?.roomNo}`,
                              }),
                          },
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          )}

          {activeTab === 'residents' && (
            <div className="erp-glass rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Hostel Residents ({filteredAllocations.length})</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" disabled={busy} onClick={generateMonthlyCharges} className="erp-btn-secondary text-xs min-h-[40px]">
                    Bill All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAllocForm({ studentId: '', roomId: '' });
                      setAllocModalOpen(true);
                    }}
                    className="erp-btn-primary text-xs min-h-[40px]"
                  >
                    <Plus className="w-4 h-4" /> Assign Bed
                  </button>
                </div>
              </div>
              <DataTable
                data={filteredAllocations}
                rowKey={(r) => r.id}
                searchPlaceholder="Search student, room, building…"
                emptyTitle="No hostel residents yet"
                emptyDescription="Click 'Assign Bed' above to allot a bed to a student."
                filters={
                  hostelBuildingNames.length > 0 ? (
                    <>
                      <FilterSelect
                        label="Filter residents by building"
                        value={residentBuildingFilter}
                        onChange={setResidentBuildingFilter}
                        options={[
                          { value: '', label: 'All Buildings' },
                          ...hostelBuildingNames.map((b) => ({ value: b, label: b })),
                        ]}
                      />
                      <ClearFiltersButton activeCount={residentBuildingFilter ? 1 : 0} onClick={() => setResidentBuildingFilter('')} />
                    </>
                  ) : undefined
                }
                columns={[
                  {
                    key: 'stu',
                    header: 'Student',
                    render: (r) => (
                      <div>
                        <b className={isLight ? 'text-slate-900' : 'text-white'}>{r.payload?.studentName}</b>
                        <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                          {formatStudentIdentityLine(r.payload, studentById.get(r.payload?.studentId)?.payload)}
                        </p>
                      </div>
                    ),
                  },
                  { key: 'rm', header: 'Room', render: (r) => `${r.payload?.buildingName || ''} · ${r.payload?.roomNo}` },
                  { key: 'fee', header: 'Fee', render: (r) => <span className="tabular-nums">{formatMoney(r.payload?.monthlyFee)}</span> },
                  {
                    key: 'act',
                    header: 'Actions',
                    render: (r) => (
                      <KebabActionMenu
                        ariaLabel={`Actions for resident ${r.payload?.studentName || ''}`}
                        items={[
                          {
                            key: 'vacate',
                            label: 'Vacate Bed',
                            variant: 'danger',
                            onClick: () =>
                              setDelTarget({
                                subcollection: 'hostel_allocations',
                                id: r.id,
                                title: 'Vacate Hostel Bed?',
                                label: `Bed allocation for "${r.payload?.studentName}"`,
                              }),
                          },
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          )}

          {activeTab === 'complaints' && (
            <div className="erp-glass rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Complaints ({filteredComplaints.length})</h3>
                <button
                  type="button"
                  onClick={() => {
                    setCompForm({ title: '', roomNo: '' });
                    setCompModalOpen(true);
                  }}
                  className="erp-btn-primary text-xs min-h-[40px]"
                >
                  <Plus className="w-4 h-4" /> Add Complaint
                </button>
              </div>
              <DataTable
                data={filteredComplaints}
                rowKey={(r) => r.id}
                searchPlaceholder="Search room or issue…"
                emptyTitle="No complaints logged"
                emptyDescription="Click 'Add Complaint' above to record a maintenance issue."
                filters={
                  <>
                    <FilterSelect
                      label="Filter complaints by status"
                      value={complaintStatusFilter}
                      onChange={setComplaintStatusFilter}
                      options={[
                        { value: '', label: 'All Statuses' },
                        { value: 'OPEN', label: 'Open' },
                        { value: 'RESOLVED', label: 'Resolved' },
                      ]}
                    />
                    <ClearFiltersButton activeCount={complaintStatusFilter ? 1 : 0} onClick={() => setComplaintStatusFilter('')} />
                  </>
                }
                columns={[
                  { key: 'rm', header: 'Room', render: (r) => r.payload?.roomNo || '—' },
                  { key: 'title', header: 'Issue', render: (r) => r.payload?.title },
                  {
                    key: 'act',
                    header: 'Status & Actions',
                    render: (r) => (
                      <div className="flex items-center justify-end gap-2">
                        <StatusBadge status={r.status || 'OPEN'} />
                        <KebabActionMenu
                          ariaLabel={`Actions for complaint ${r.payload?.title || ''}`}
                          items={[
                            {
                              key: 'resolve',
                              label: 'Mark Resolved',
                              variant: 'success',
                              disabled: busy,
                              hidden: r.status !== 'OPEN',
                              onClick: async () => {
                                setBusy(true);
                                try {
                                  await updateSchoolRecord({ schoolId: session.schoolId, subcollection: 'hostel_complaints', docId: r.id, status: 'RESOLVED', authUser });
                                  await load();
                                  notify('Complaint marked resolved.');
                                } catch (err: any) {
                                  notify(err?.message || 'Unable to resolve complaint.', 'error');
                                } finally {
                                  setBusy(false);
                                }
                              },
                            },
                            {
                              key: 'delete',
                              label: 'Delete Complaint',
                              variant: 'danger',
                              onClick: () =>
                                setDelTarget({
                                  subcollection: 'hostel_complaints',
                                  id: r.id,
                                  title: 'Delete Complaint?',
                                  label: `Complaint "${r.payload?.title}"`,
                                }),
                            },
                          ]}
                        />
                      </div>
                    ),
                  },
                ]}
              />
            </div>
          )}

          {activeTab === 'buildings' && (
            <div className="erp-glass rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Buildings ({buildings.length})</h3>
                <button
                  type="button"
                  onClick={() => {
                    setBldName('');
                    setBldModalOpen(true);
                  }}
                  className="erp-btn-primary text-xs min-h-[40px]"
                >
                  <Plus className="w-4 h-4" /> Add Building
                </button>
              </div>
              <DataTable
                data={buildings}
                rowKey={(r) => r.id}
                searchPlaceholder="Search building…"
                emptyTitle="No buildings added yet"
                emptyDescription="Click 'Add Building' above to create a hostel block."
                columns={[
                  { key: 'name', header: 'Building Name', render: (r) => <b className={isLight ? 'text-slate-900' : 'text-white'}>{r.payload?.name}</b> },
                  {
                    key: 'rooms',
                    header: 'Rooms',
                    render: (r) => rooms.filter((rm) => rm.payload?.buildingId === r.id).length,
                  },
                  {
                    key: 'act',
                    header: 'Actions',
                    render: (r) => (
                      <KebabActionMenu
                        ariaLabel={`Actions for building ${r.payload?.name || ''}`}
                        items={[
                          {
                            key: 'delete',
                            label: 'Delete Building',
                            variant: 'danger',
                            onClick: () =>
                              setDelTarget({
                                subcollection: 'hostel_buildings',
                                id: r.id,
                                title: 'Delete Building?',
                                label: `Building "${r.payload?.name}"`,
                              }),
                          },
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <Modal open={bldModalOpen} title="Add Hostel Building" onClose={() => setBldModalOpen(false)} maxWidth="max-w-sm">
        <form onSubmit={addBuilding} className="space-y-3">
          <input className="erp-input" required placeholder="Building Name (e.g. Boys Block A)" value={bldName} onChange={(e) => setBldName(e.target.value)} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBldModalOpen(false)} className="erp-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">Save Building</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={roomModalOpen}
        title={editingRoom ? 'Edit Room' : 'Add Room'}
        onClose={() => {
          setRoomModalOpen(false);
          setEditingRoom(null);
        }}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveRoom} className="space-y-3">
          <SearchableSelect
            value={roomForm.buildingId}
            placeholder="Main Block"
            emptyOptionLabel="Main Block"
            searchPlaceholder="Search building…"
            options={buildings.map((b) => ({ value: b.id, label: String(b.payload?.name || b.id) }))}
            onChange={(val) => setRoomForm({ ...roomForm, buildingId: val })}
          />
          <div className="grid grid-cols-3 gap-2">
            <input className="erp-input" required placeholder="Room #" value={roomForm.roomNo} onChange={(e) => setRoomForm({ ...roomForm, roomNo: e.target.value })} />
            <input type="number" min={1} className="erp-input" placeholder="Beds" value={roomForm.capacity} onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })} />
            <input type="number" min={0} className="erp-input" placeholder="Fee ₹" value={roomForm.monthlyFee} onChange={(e) => setRoomForm({ ...roomForm, monthlyFee: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRoomModalOpen(false)} className="erp-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">{editingRoom ? 'Update Room' : 'Save Room'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={allocModalOpen} title="Assign Bed" onClose={() => setAllocModalOpen(false)} maxWidth="max-w-md">
        <form onSubmit={allocateBed} className="space-y-3">
          <SearchableSelect
            required
            value={allocForm.studentId}
            placeholder="Select Student *"
            emptyOptionLabel="Select Student *"
            searchPlaceholder="Search student…"
            options={students.map((s) => ({
              value: s.id,
              label: String(s.payload?.name || s.id),
              subLabel: formatStudentOptionSubLabel(s.payload),
            }))}
            onChange={(val) => setAllocForm({ ...allocForm, studentId: val })}
          />
          <SearchableSelect
            required
            value={allocForm.roomId}
            placeholder="Select Room *"
            emptyOptionLabel="Select Room *"
            searchPlaceholder="Search building or room…"
            options={rooms.map((r) => ({
              value: r.id,
              label: `${r.payload?.buildingName || 'Block'} — Room ${r.payload?.roomNo}`,
              subLabel: `${occupiedByRoomId.get(r.id) || 0}/${r.payload?.capacity} beds`,
            }))}
            onChange={(val) => setAllocForm({ ...allocForm, roomId: val })}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAllocModalOpen(false)} className="erp-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">Assign Bed</button>
          </div>
        </form>
      </Modal>

      <Modal open={compModalOpen} title="Add Complaint" onClose={() => setCompModalOpen(false)} maxWidth="max-w-md">
        <form onSubmit={addComplaint} className="space-y-3">
          <input className="erp-input" placeholder="Room # (optional)" value={compForm.roomNo} onChange={(e) => setCompForm({ ...compForm, roomNo: e.target.value })} />
          <input className="erp-input" required placeholder="Describe issue *" value={compForm.title} onChange={(e) => setCompForm({ ...compForm, title: e.target.value })} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCompModalOpen(false)} className="erp-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">Save Complaint</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(delTarget)}
        title={delTarget?.title || 'Confirm Remove'}
        message={`Permanently remove ${delTarget?.label}?`}
        confirmLabel="Remove"
        danger
        busy={busy}
        onConfirm={confirmDeleteHostelRecord}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}

const EMPTY_ITEM = { name: '', sku: '', currentStock: '20', minStock: '5', unitPrice: '200', custom: {} as Record<string, any> };
const EMPTY_VENDOR = { name: '', category: 'Supplies', phone: '', email: '', custom: {} as Record<string, any> };

export function InventoryVendorsView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const { isLight, gridColor, axisColor, tooltipStyle } = useChartTheme();
  const prefersReduced = useReducedMotion();

  const [items, setItems] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [vendors, setVendors] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [customFields, setCustomFields] = useState<Array<SchoolEntityDoc<any>>>([]);

  const [activeTab, setActiveTab] = useState<'items' | 'vendors'>('items');
  const [showGraphs, setShowGraphs] = useState(true);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM);
  const [editingItem, setEditingItem] = useState<SchoolEntityDoc<any> | null>(null);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txForm, setTxForm] = useState({ itemId: '', type: 'PURCHASE', qty: '5' });

  const [vendorModalOpen, setVendorModalOpen] = useState(false);
  const [vendorForm, setVendorForm] = useState(EMPTY_VENDOR);
  const [editingVendor, setEditingVendor] = useState<SchoolEntityDoc<any> | null>(null);

  const [delTarget, setDelTarget] = useState<{ subcollection: string; id: string; title: string; label: string } | null>(null);
  const [stockLevelFilter, setStockLevelFilter] = useState<'' | 'LOW_STOCK' | 'IN_STOCK'>('');
  const [vendorCatFilter, setVendorCatFilter] = useState('');
  const [busy, setBusy] = useState(false);

  const { isModuleEnabled, isSubcollectionEnabled } = useSchoolModules();
  const canVendors = isModuleEnabled('purchase') || isSubcollectionEnabled('vendors');
  const canCustomFields = isModuleEnabled('office') && isSubcollectionEnabled('custom_fields');

  async function load() {
    try {
      const [it, vn, cf] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'inventory_items', authUser),
        canVendors ? listSchoolSubcollection(session.schoolId, 'vendors', authUser).catch(() => []) : Promise.resolve([]),
        canCustomFields ? listSchoolSubcollection(session.schoolId, 'custom_fields', authUser).catch(() => []) : Promise.resolve([]),
      ]);
      setItems(it);
      setVendors(vn);
      setCustomFields(cf);
    } catch (err: any) {
      notify(err?.message || 'Failed to load store & vendors.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId, canVendors, canCustomFields]);

  const filteredItems = useMemo(
    () =>
      items.filter((i) => {
        const isLow = Number(i.payload?.currentStock || 0) <= Number(i.payload?.minStock || 5);
        if (stockLevelFilter === 'LOW_STOCK' && !isLow) return false;
        if (stockLevelFilter === 'IN_STOCK' && isLow) return false;
        return true;
      }),
    [items, stockLevelFilter],
  );

  const vendorCategories = useMemo(
    () =>
      Array.from(new Set(vendors.map((v) => String(v.payload?.category || '').trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [vendors],
  );

  const filteredVendors = useMemo(
    () => (vendorCatFilter ? vendors.filter((v) => String(v.payload?.category || '').trim() === vendorCatFilter) : vendors),
    [vendors, vendorCatFilter],
  );

  const lowStockCount = useMemo(
    () => items.filter((i) => Number(i.payload?.currentStock || 0) <= Number(i.payload?.minStock || 5)).length,
    [items],
  );
  const stockValue = useMemo(
    () => items.reduce((s, i) => s + Number(i.payload?.currentStock || 0) * Number(i.payload?.unitPrice || 0), 0),
    [items],
  );

  const stockDonut = useMemo(
    () => [
      { name: 'Healthy Stock', value: Math.max(0, items.length - lowStockCount), color: '#10b981' },
      { name: 'Low Stock', value: lowStockCount, color: '#ef4444' },
    ],
    [items.length, lowStockCount],
  );

  const stockBarData = useMemo(
    () =>
      items.slice(0, 8).map((i) => ({
        name: String(i.payload?.name || 'Item'),
        current: Number(i.payload?.currentStock || 0),
        min: Number(i.payload?.minStock || 5),
      })),
    [items],
  );

  function openEditItem(r: SchoolEntityDoc<any>) {
    setEditingItem(r);
    setItemForm({
      name: r.payload?.name || '',
      sku: r.payload?.sku || '',
      currentStock: String(r.payload?.currentStock ?? 0),
      minStock: String(r.payload?.minStock ?? 5),
      unitPrice: String(r.payload?.unitPrice ?? 0),
      custom: r.payload?.custom || {},
    });
    setItemModalOpen(true);
  }

  function openEditVendor(r: SchoolEntityDoc<any>) {
    setEditingVendor(r);
    setVendorForm({
      name: r.payload?.name || '',
      category: r.payload?.category || 'Supplies',
      phone: r.payload?.phone || '',
      email: r.payload?.email || '',
      custom: r.payload?.custom || {},
    });
    setVendorModalOpen(true);
  }

  async function saveItem(e: React.FormEvent) {
    e.preventDefault();
    const currentStock = Number(itemForm.currentStock) || 0;
    const minStock = Number(itemForm.minStock) || 0;
    const unitPrice = Number(itemForm.unitPrice) || 0;
    if (currentStock < 0 || minStock < 0 || unitPrice < 0) {
      notify('Stock quantities and unit price cannot be negative.', 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = { ...itemForm, name: itemForm.name.trim(), currentStock, minStock, unitPrice };
      if (editingItem) {
        await updateSchoolRecord({ schoolId: session.schoolId, subcollection: 'inventory_items', docId: editingItem.id, fullPayload: payload, authUser });
        notify('Item updated.');
      } else {
        await createSchoolRecord({ schoolId: session.schoolId, subcollection: 'inventory_items', recordType: 'inventory_item', payload, authUser });
        notify('Item added.');
      }
      setEditingItem(null);
      setItemForm(EMPTY_ITEM);
      setItemModalOpen(false);
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save item.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function runStockTx(e: React.FormEvent) {
    e.preventDefault();
    const item = items.find((i) => i.id === txForm.itemId);
    if (!item) return;
    const qty = Number(txForm.qty);
    if (!Number.isFinite(qty) || qty <= 0) {
      notify('Quantity must be greater than 0.', 'error');
      return;
    }
    const cur = Number(item.payload?.currentStock || 0);
    if (txForm.type === 'ISSUE' && qty > cur) {
      notify(`Cannot issue ${qty} units: only ${cur} in stock.`, 'error');
      return;
    }
    setBusy(true);
    try {
      const next = txForm.type === 'ISSUE' ? cur - qty : cur + qty;
      await updateSchoolRecord({ schoolId: session.schoolId, subcollection: 'inventory_items', docId: item.id, payloadPatch: { currentStock: next }, authUser });
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'inventory_transactions',
        recordType: 'inventory_tx',
        payload: { itemId: item.id, itemName: item.payload?.name, type: txForm.type, qty, by: session.name },
        authUser,
      });
      setTxModalOpen(false);
      await load();
      notify(`Stock ${txForm.type.toLowerCase()} recorded.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to update stock movement.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveVendor(e: React.FormEvent) {
    e.preventDefault();
    if (!vendorForm.name.trim()) return;
    setBusy(true);
    try {
      const payload = { ...vendorForm, name: vendorForm.name.trim() };
      if (editingVendor) {
        await updateSchoolRecord({ schoolId: session.schoolId, subcollection: 'vendors', docId: editingVendor.id, fullPayload: payload, authUser });
        notify('Vendor updated.');
      } else {
        await createSchoolRecord({ schoolId: session.schoolId, subcollection: 'vendors', recordType: 'vendor', payload, authUser });
        notify('Vendor added.');
      }
      setEditingVendor(null);
      setVendorForm(EMPTY_VENDOR);
      setVendorModalOpen(false);
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save vendor.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const labelTone = (dark: string, light: string) => (isLight ? light : dark);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${isLight ? 'bg-sky-100 text-sky-700 border-sky-200' : 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30'}`}>
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className={`text-base sm:text-lg font-extrabold tracking-tight truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Store &amp; Stock
            </h1>
            <p className={`text-xs truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Manage stock items, low-stock alerts, stock in/out &amp; vendors
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowGraphs((v) => !v)}
          className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
            isLight
              ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              : 'bg-[#081530]/85 border-[#204075] text-slate-200 hover:border-cyan-400/50 hover:text-white'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>{showGraphs ? 'Hide Summary' : 'Show Summary'}</span>
          {showGraphs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {showGraphs && (
          <motion.div
            key="inv-overview"
            initial={prefersReduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-3.5 pb-1">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="erp-glass-cyan rounded-2xl p-3.5 sm:p-4">
                  <p className={`text-[11px] font-semibold ${labelTone('text-cyan-300', 'text-sky-700')}`}>Total Items</p>
                  <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{items.length}</p>
                </div>
                <div className="erp-glass-amber rounded-2xl p-3.5 sm:p-4">
                  <p className={`text-[11px] font-semibold ${labelTone('text-amber-300', 'text-amber-700')}`}>Low Stock</p>
                  <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${lowStockCount > 0 ? 'text-rose-500' : isLight ? 'text-slate-900' : 'text-white'}`}>{lowStockCount}</p>
                </div>
                <div className="erp-glass-emerald rounded-2xl p-3.5 sm:p-4">
                  <p className={`text-[11px] font-semibold ${labelTone('text-emerald-300', 'text-emerald-700')}`}>Stock Value</p>
                  <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{formatMoney(stockValue)}</p>
                </div>
                <div className="erp-glass rounded-2xl p-3.5 sm:p-4">
                  <p className={`text-[11px] font-semibold ${labelTone('text-violet-300', 'text-indigo-700')}`}>Vendors</p>
                  <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{vendors.length}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <DonutChartCard
                  title="Stock Health"
                  subtitle="Healthy vs low-stock items"
                  data={stockDonut}
                  centerLabel={items.length}
                  centerSub="Items"
                  tooltipStyle={tooltipStyle}
                  emptyText="Add store items to track stock health."
                />
                <SimpleBarChartCard
                  title="Stock Levels"
                  subtitle="Available qty vs minimum alert level"
                  data={stockBarData}
                  xKey="name"
                  bars={[
                    { dataKey: 'current', name: 'In Stock', color: '#0ea5e9' },
                    { dataKey: 'min', name: 'Min Level', color: '#f59e0b' },
                  ]}
                  gridColor={gridColor}
                  axisColor={axisColor}
                  tooltipStyle={tooltipStyle}
                  emptyText="Add store items to view levels."
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <SegmentedTabBar
        ariaLabel="Store and stock sections"
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as 'items' | 'vendors')}
        tabs={[
          { id: 'items', label: 'Stock Items', icon: Package, count: items.length },
          { id: 'vendors', label: 'Vendors', icon: Store, count: vendors.length, hidden: !canVendors },
        ]}
      />

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        >
          {activeTab === 'items' && (
            <div className="erp-glass rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Stock Items ({filteredItems.length})</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTxForm({ itemId: '', type: 'PURCHASE', qty: '5' });
                      setTxModalOpen(true);
                    }}
                    className="erp-btn-secondary text-xs min-h-[40px]"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" /> Stock In / Out
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(null);
                      setItemForm(EMPTY_ITEM);
                      setItemModalOpen(true);
                    }}
                    className="erp-btn-primary text-xs min-h-[40px]"
                  >
                    <Plus className="w-4 h-4" /> Add Item
                  </button>
                </div>
              </div>
              <DataTable
                data={filteredItems}
                rowKey={(r) => r.id}
                onRowClick={openEditItem}
                searchPlaceholder="Search inventory item…"
                emptyTitle="No stock items yet"
                emptyDescription="Click 'Add Item' above to add your first store item."
                filters={
                  <>
                    <FilterSelect
                      label="Filter inventory by stock alert"
                      value={stockLevelFilter}
                      onChange={(v) => setStockLevelFilter(v as any)}
                      options={[
                        { value: '', label: 'All Stock Levels' },
                        { value: 'LOW_STOCK', label: 'Low Stock Alert' },
                        { value: 'IN_STOCK', label: 'Healthy Stock' },
                      ]}
                    />
                    <ClearFiltersButton activeCount={stockLevelFilter ? 1 : 0} onClick={() => setStockLevelFilter('')} />
                  </>
                }
                columns={[
                  { key: 'n', header: 'Item', render: (r) => <b className={isLight ? 'text-slate-900' : 'text-white'}>{r.payload?.name}</b> },
                  { key: 'q', header: 'In Stock', render: (r) => <b className="tabular-nums">{r.payload?.currentStock}</b> },
                  { key: 'm', header: 'Min Level', render: (r) => <span className="tabular-nums">{r.payload?.minStock ?? 5}</span> },
                  { key: 'p', header: 'Unit Price', render: (r) => <span className="tabular-nums">{formatMoney(r.payload?.unitPrice)}</span> },
                  {
                    key: 'st',
                    header: 'Status',
                    render: (r) =>
                      Number(r.payload?.currentStock || 0) <= Number(r.payload?.minStock || 5) ? (
                        <StatusBadge status="LOW STOCK" />
                      ) : (
                        <StatusBadge status="OK" />
                      ),
                  },
                  {
                    key: 'act',
                    header: 'Actions',
                    render: (r) => (
                      <KebabActionMenu
                        ariaLabel={`Actions for item ${r.payload?.name || ''}`}
                        items={[
                          {
                            key: 'tx',
                            label: 'Stock In / Out',
                            onClick: () => {
                              setTxForm({ itemId: r.id, type: 'PURCHASE', qty: '5' });
                              setTxModalOpen(true);
                            },
                          },
                          { key: 'edit', label: 'Edit Item', variant: 'accent', onClick: () => openEditItem(r) },
                          {
                            key: 'delete',
                            label: 'Delete Item',
                            variant: 'danger',
                            onClick: () =>
                              setDelTarget({
                                subcollection: 'inventory_items',
                                id: r.id,
                                title: 'Delete Item?',
                                label: `Item "${r.payload?.name}"`,
                              }),
                          },
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          )}

          {activeTab === 'vendors' && canVendors && (
            <div className="erp-glass rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Vendors ({filteredVendors.length})</h2>
                <button
                  type="button"
                  onClick={() => {
                    setEditingVendor(null);
                    setVendorForm(EMPTY_VENDOR);
                    setVendorModalOpen(true);
                  }}
                  className="erp-btn-primary text-xs min-h-[40px]"
                >
                  <Plus className="w-4 h-4" /> Add Vendor
                </button>
              </div>
              <DataTable
                data={filteredVendors}
                rowKey={(r) => r.id}
                onRowClick={openEditVendor}
                searchPlaceholder="Search vendor name, category, phone…"
                emptyTitle="No vendors added yet"
                emptyDescription="Click 'Add Vendor' above to save supplier contacts."
                filters={
                  vendorCategories.length > 0 ? (
                    <>
                      <FilterSelect
                        label="Filter vendors by category"
                        value={vendorCatFilter}
                        onChange={setVendorCatFilter}
                        options={[
                          { value: '', label: 'All Categories' },
                          ...vendorCategories.map((c) => ({ value: c, label: c })),
                        ]}
                      />
                      <ClearFiltersButton activeCount={vendorCatFilter ? 1 : 0} onClick={() => setVendorCatFilter('')} />
                    </>
                  ) : undefined
                }
                columns={[
                  { key: 'n', header: 'Vendor', render: (r) => <b className={isLight ? 'text-slate-900' : 'text-white'}>{r.payload?.name}</b> },
                  { key: 'c', header: 'Category', render: (r) => r.payload?.category },
                  { key: 'p', header: 'Phone', render: (r) => r.payload?.phone || '—' },
                  {
                    key: 'act',
                    header: 'Actions',
                    render: (r) => (
                      <KebabActionMenu
                        ariaLabel={`Actions for vendor ${r.payload?.name || ''}`}
                        items={[
                          { key: 'edit', label: 'Edit Vendor', variant: 'accent', onClick: () => openEditVendor(r) },
                          {
                            key: 'delete',
                            label: 'Delete Vendor',
                            variant: 'danger',
                            onClick: () =>
                              setDelTarget({
                                subcollection: 'vendors',
                                id: r.id,
                                title: 'Delete Vendor?',
                                label: `Vendor "${r.payload?.name}"`,
                              }),
                          },
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <Modal
        open={itemModalOpen}
        title={editingItem ? 'Edit Item' : 'Add Stock Item'}
        onClose={() => {
          setItemModalOpen(false);
          setEditingItem(null);
        }}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveItem} className="space-y-3">
          <input className="erp-input" required placeholder="Item Name *" value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} />
          <div className="grid grid-cols-3 gap-2">
            <input type="number" min={0} className="erp-input" placeholder="Qty" value={itemForm.currentStock} onChange={(e) => setItemForm({ ...itemForm, currentStock: e.target.value })} />
            <input type="number" min={0} className="erp-input" placeholder="Min" value={itemForm.minStock} onChange={(e) => setItemForm({ ...itemForm, minStock: e.target.value })} />
            <input type="number" min={0} className="erp-input" placeholder="Price ₹" value={itemForm.unitPrice} onChange={(e) => setItemForm({ ...itemForm, unitPrice: e.target.value })} />
          </div>
          <CustomFieldInputs fields={customFields} entityType="inventory" values={itemForm.custom} onChange={(custom) => setItemForm({ ...itemForm, custom })} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setItemModalOpen(false)} className="erp-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">{editingItem ? 'Update Item' : 'Save Item'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={txModalOpen} title="Stock In / Issue" onClose={() => setTxModalOpen(false)} maxWidth="max-w-md">
        <form onSubmit={runStockTx} className="space-y-3">
          <SearchableSelect
            required
            value={txForm.itemId}
            placeholder="Select Item *"
            emptyOptionLabel="Select Item *"
            searchPlaceholder="Search item…"
            options={items.map((i) => ({
              value: i.id,
              label: String(i.payload?.name || i.id),
              subLabel: `${i.payload?.currentStock} avail`,
            }))}
            onChange={(val) => setTxForm({ ...txForm, itemId: val })}
          />
          <div className="grid grid-cols-2 gap-2">
            <select className="erp-input" value={txForm.type} onChange={(e) => setTxForm({ ...txForm, type: e.target.value })}>
              <option value="PURCHASE">Stock In (+)</option>
              <option value="ISSUE">Issue Out (-)</option>
              <option value="RETURN">Return (+)</option>
            </select>
            <input type="number" min={1} className="erp-input" value={txForm.qty} onChange={(e) => setTxForm({ ...txForm, qty: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTxModalOpen(false)} className="erp-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">Save Movement</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={vendorModalOpen}
        title={editingVendor ? 'Edit Vendor' : 'Add Vendor'}
        onClose={() => {
          setVendorModalOpen(false);
          setEditingVendor(null);
        }}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveVendor} className="space-y-3">
          <input className="erp-input" required placeholder="Vendor Name *" value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} />
          <input className="erp-input" placeholder="Category (e.g. Stationery, Supplies)" value={vendorForm.category} onChange={(e) => setVendorForm({ ...vendorForm, category: e.target.value })} />
          <PhoneNumberInput
            placeholder="10-digit Phone"
            ariaLabel="Vendor Phone"
            value={vendorForm.phone}
            onChange={(val) => setVendorForm({ ...vendorForm, phone: val })}
          />
          <CustomFieldInputs fields={customFields} entityType="vendor" values={vendorForm.custom} onChange={(custom) => setVendorForm({ ...vendorForm, custom })} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setVendorModalOpen(false)} className="erp-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">{editingVendor ? 'Update Vendor' : 'Save Vendor'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(delTarget)}
        title={delTarget?.title || 'Confirm Delete'}
        message={`Permanently delete ${delTarget?.label}?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delTarget) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: delTarget.subcollection, docId: delTarget.id, authUser });
            const label = delTarget.label;
            setDelTarget(null);
            await load();
            notify(`${label} deleted.`);
          } catch (err: any) {
            notify(err?.message || 'Unable to delete record.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}

const makeEmptyPurchase = () => ({
  item: '',
  amount: '1200',
  date: new Date().toISOString().slice(0, 10),
  attachments: [] as AttachmentItem[],
});

export function MessView({
  session,
  authUser,
  notify,
  onNavigate,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
  onNavigate?: (tab: string) => void;
}) {
  const isAdmin = isSchoolAdminSession(session);
  const { isLight } = useChartTheme();

  const [purchases, setPurchases] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [allocationsCount, setAllocationsCount] = useState(0);
  const [departments, setDepartments] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundRequests, setFundRequests] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundDisbursements, setFundDisbursements] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundExpenses, setFundExpenses] = useState<Array<SchoolEntityDoc<any>>>([]);

  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [form, setForm] = useState(makeEmptyPurchase);
  const [editingPurchase, setEditingPurchase] = useState<SchoolEntityDoc<any> | null>(null);
  const [delPurchase, setDelPurchase] = useState<SchoolEntityDoc<any> | null>(null);
  const [galleryTarget, setGalleryTarget] = useState<{ title: string; items: AttachmentItem[] } | null>(null);
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [moneyReqForm, setMoneyReqForm] = useState({ purpose: 'Weekly Kitchen Groceries & Milk Supply', requestedAmount: '12000' });
  const [messMonthFilter, setMessMonthFilter] = useState('');
  const [busy, setBusy] = useState(false);

  const { isModuleEnabled, isSubcollectionEnabled, enabledModules } = useSchoolModules();
  const hostelEnabled = isModuleEnabled('hostel');
  const fundRequestsEnabled = isModuleEnabled('fund_requests');
  const expensesEnabled = isModuleEnabled('expenses');

  async function load() {
    try {
      const [mp, al, dep, fr, fd, fe] = await Promise.all([
        isSubcollectionEnabled('mess_purchases') ? listSchoolSubcollection(session.schoolId, 'mess_purchases', authUser).catch(() => []) : Promise.resolve([]),
        hostelEnabled ? listSchoolSubcollection(session.schoolId, 'hostel_allocations', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('departments') ? listSchoolSubcollection(session.schoolId, 'departments', authUser).catch(() => []) : Promise.resolve([]),
        fundRequestsEnabled ? listSchoolSubcollection(session.schoolId, 'fund_requests', authUser).catch(() => []) : Promise.resolve([]),
        fundRequestsEnabled ? listSchoolSubcollection(session.schoolId, 'fund_disbursements', authUser).catch(() => []) : Promise.resolve([]),
        expensesEnabled ? listSchoolSubcollection(session.schoolId, 'fund_expenses', authUser).catch(() => []) : Promise.resolve([]),
      ]);
      setPurchases(mp);
      setAllocationsCount(al.filter((a) => a.status === 'ACTIVE').length);
      setDepartments(dep);
      setFundRequests(fr);
      setFundDisbursements(fd);
      setFundExpenses(fe);
    } catch (err: any) {
      notify(err?.message || 'Failed to load mess operations.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId, enabledModules.join(',')]);

  const messMonths = useMemo(
    () =>
      Array.from(new Set(purchases.map((p) => String(p.payload?.date || '').slice(0, 7)).filter(Boolean)))
        .sort()
        .reverse(),
    [purchases],
  );
  const filteredPurchases = useMemo(
    () => (messMonthFilter ? purchases.filter((p) => String(p.payload?.date || '').startsWith(messMonthFilter)) : purchases),
    [purchases, messMonthFilter],
  );

  const messDept = departments.find((d) => /hostel|mess|canteen/i.test(String(d.payload?.name || '')));
  const messRequests = fundRequests.filter(
    (r) =>
      (messDept && r.payload?.departmentId === messDept.id) ||
      /hostel|mess|canteen/i.test(String(r.payload?.departmentName || '')),
  );
  const pendingMessReqCount = messRequests.filter((r) => r.status === 'PENDING').length;
  const messReqIds = new Set(messRequests.map((r) => r.id));
  const messDisbursements = fundDisbursements.filter((d) => messReqIds.has(d.payload?.requestId));
  const moneyReceived = messDisbursements
    .filter((d) => d.status === 'CONFIRMED')
    .reduce((s, d) => s + Number(d.payload?.amount || 0), 0);
  const totalCost =
    purchases.reduce((s, p) => s + Number(p.payload?.amount || 0), 0) +
    fundExpenses.filter((x) => messReqIds.has(x.payload?.requestId)).reduce((s, x) => s + Number(x.payload?.amount || 0), 0);
  const messBalance = moneyReceived - totalCost;
  const perStudent = allocationsCount > 0 ? Math.round(totalCost / allocationsCount) : totalCost;
  const billsCount = useMemo(
    () => purchases.reduce((s, p) => s + (Array.isArray(p.payload?.attachments) ? p.payload.attachments.length : 0), 0),
    [purchases],
  );

  async function savePurchase(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(form.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Purchase amount must be greater than ₹0.', 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        item: form.item.trim(),
        amount: amt,
        date: form.date,
        attachments: form.attachments,
        recordedBy: session.name,
      };
      if (editingPurchase) {
        await updateSchoolRecord({ schoolId: session.schoolId, subcollection: 'mess_purchases', docId: editingPurchase.id, fullPayload: payload, authUser });
        notify('Mess purchase updated.');
      } else {
        await createSchoolRecord({ schoolId: session.schoolId, subcollection: 'mess_purchases', recordType: 'mess_purchase', payload, authUser });
        notify('Mess purchase saved.');
      }
      setEditingPurchase(null);
      setForm(makeEmptyPurchase());
      setPurchaseModalOpen(false);
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save mess purchase.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function submitMoneyRequest(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(moneyReqForm.requestedAmount) || 0;
    if (amt <= 0) {
      notify('Enter a valid amount to request.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fund_requests',
        recordType: 'fund_request',
        status: 'PENDING',
        payload: {
          departmentId: messDept?.id || session.departmentId || 'hostel_mess',
          departmentName: messDept?.payload?.name || 'Hostel & Mess',
          purpose: moneyReqForm.purpose.trim(),
          requestedAmount: amt,
          approvedAmount: 0,
          requestedByName: session.name,
          requestedByEmail: session.memberEmail,
        },
        authUser,
        auditAction: 'FUND_REQUEST_CREATED',
        actorName: session.name,
      });
      setReqModalOpen(false);
      setMoneyReqForm({ purpose: 'Weekly Kitchen Groceries & Milk Supply', requestedAmount: '12000' });
      await load();
      notify('Mess fund request sent to Accounts & Admin.');
    } catch (err: any) {
      notify(err?.message || 'Unable to send mess fund request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const labelTone = (dark: string, light: string) => (isLight ? light : dark);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${isLight ? 'bg-amber-100 text-amber-700 border-amber-200' : 'bg-amber-500/15 text-amber-300 border-amber-400/30'}`}>
            <Utensils className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className={`text-base sm:text-lg font-extrabold tracking-tight truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Mess &amp; Kitchen
            </h2>
            <p className={`text-xs truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Track grocery purchases, bills &amp; monthly mess cost
            </p>
          </div>
        </div>
        {isAdmin && pendingMessReqCount > 0 && onNavigate && (
          <button type="button" onClick={() => onNavigate('expenses')} className="erp-btn-secondary text-xs min-h-[38px]">
            Review {pendingMessReqCount} Fund Request{pendingMessReqCount > 1 ? 's' : ''}
          </button>
        )}
      </div>

      {isAdmin ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="erp-glass-amber rounded-2xl p-3.5 sm:p-4">
            <span className={`text-[11px] font-semibold ${labelTone('text-amber-300', 'text-amber-700')}`}>Total Mess Spend</span>
            <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{formatMoney(totalCost)}</p>
          </div>
          <div className="erp-glass-cyan rounded-2xl p-3.5 sm:p-4">
            <span className={`text-[11px] font-semibold ${labelTone('text-cyan-300', 'text-sky-700')}`}>Active Diners</span>
            <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{allocationsCount}</p>
          </div>
          <div className="erp-glass-emerald rounded-2xl p-3.5 sm:p-4">
            <span className={`text-[11px] font-semibold ${labelTone('text-emerald-300', 'text-emerald-700')}`}>Per Student</span>
            <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{formatMoney(perStudent)}</p>
          </div>
          <div className="erp-glass rounded-2xl p-3.5 sm:p-4">
            <span className={`text-[11px] font-semibold ${labelTone('text-violet-300', 'text-indigo-700')}`}>Purchase Entries</span>
            <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>{purchases.length}</p>
            <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{billsCount} bills attached</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="erp-glass-emerald rounded-2xl p-4">
            <span className={`text-xs font-semibold ${labelTone('text-emerald-300', 'text-emerald-700')}`}>Money Received</span>
            <p className={`text-2xl font-bold tabular-nums mt-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>{formatMoney(moneyReceived)}</p>
            <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300'}`}>Confirmed from Accounts</p>
          </div>
          <div className="erp-glass-amber rounded-2xl p-4">
            <span className={`text-xs font-semibold ${labelTone('text-amber-300', 'text-amber-700')}`}>Total Mess Spend</span>
            <p className={`text-2xl font-bold tabular-nums mt-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>{formatMoney(totalCost)}</p>
            <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300'}`}>
              {hostelEnabled ? `${allocationsCount} diners · ${formatMoney(perStudent)}/student` : `${purchases.length} entries`}
            </p>
          </div>
          <div className="erp-glass-cyan rounded-2xl p-4">
            <span className={`text-xs font-semibold ${labelTone('text-cyan-300', 'text-sky-700')}`}>Mess Cash Balance</span>
            <p className={`text-2xl font-bold tabular-nums mt-1 ${messBalance >= 0 ? (isLight ? 'text-slate-900' : 'text-white') : 'text-rose-500'}`}>
              {formatMoney(messBalance)}
            </p>
            <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300'}`}>Received minus mess spend</p>
          </div>
          {fundRequestsEnabled && (
            <div className="erp-glass rounded-2xl p-4 flex flex-col justify-between gap-2">
              <div>
                <p className={`text-xs font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>Request Ration Money</p>
                <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Sent to Accountant / Admin.</p>
              </div>
              <button type="button" onClick={() => setReqModalOpen(true)} className="erp-btn-primary text-xs w-full">
                <Send className="w-3.5 h-3.5" /> Request Money
              </button>
            </div>
          )}
        </div>
      )}

      {!isAdmin && messDisbursements.some((d) => d.status === 'TRANSFERRED') && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-bold text-emerald-300">Confirm Received Mess Funds</p>
          <div className="flex flex-wrap gap-2">
            {messDisbursements
              .filter((d) => d.status === 'TRANSFERRED')
              .map((d) => (
                <button
                  key={d.id}
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await updateSchoolRecord({
                        schoolId: session.schoolId,
                        subcollection: 'fund_disbursements',
                        docId: d.id,
                        status: 'CONFIRMED',
                        payloadPatch: { confirmedBy: session.name, confirmedAt: new Date().toISOString() },
                        authUser,
                      });
                      await load();
                      notify(`Confirmed receipt of ${formatMoney(d.payload?.amount)}.`);
                    } catch (err: any) {
                      notify(err?.message || 'Unable to confirm mess funds.', 'error');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="erp-btn-primary text-xs"
                >
                  Confirm {formatMoney(d.payload?.amount)} ({d.payload?.utr})
                </button>
              ))}
          </div>
        </div>
      )}

      <div className="erp-glass rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
            Mess Purchases ({filteredPurchases.length})
          </h3>
          <button
            type="button"
            onClick={() => {
              setEditingPurchase(null);
              setForm(makeEmptyPurchase());
              setPurchaseModalOpen(true);
            }}
            className="erp-btn-primary text-xs min-h-[40px]"
          >
            <Plus className="w-4 h-4" /> Add Purchase
          </button>
        </div>
        <DataTable
          data={filteredPurchases}
          rowKey={(r) => r.id}
          searchPlaceholder="Search grocery item, vendor, date…"
          emptyTitle="No mess purchases yet"
          emptyDescription="Click 'Add Purchase' above to record groceries or kitchen bills."
          filters={
            messMonths.length > 0 ? (
              <>
                <FilterSelect
                  label="Filter purchases by month"
                  value={messMonthFilter}
                  onChange={setMessMonthFilter}
                  options={[
                    { value: '', label: 'All Months' },
                    ...messMonths.map((m) => ({ value: m, label: m })),
                  ]}
                />
                <ClearFiltersButton activeCount={messMonthFilter ? 1 : 0} onClick={() => setMessMonthFilter('')} />
              </>
            ) : undefined
          }
          columns={[
            { key: 'd', header: 'Date', render: (r) => formatDateIN(r.payload?.date) },
            { key: 'i', header: 'Item', render: (r) => <b className={isLight ? 'text-slate-900' : 'text-white'}>{r.payload?.item}</b> },
            {
              key: 'a',
              header: 'Amount',
              render: (r) => <b className={`tabular-nums ${labelTone('text-emerald-300', 'text-emerald-700')}`}>{formatMoney(r.payload?.amount)}</b>,
            },
            {
              key: 'bills',
              header: 'Bills',
              render: (r) => {
                const atts: AttachmentItem[] = Array.isArray(r.payload?.attachments) ? r.payload.attachments : [];
                return atts.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setGalleryTarget({ title: `${r.payload?.item} — Bills`, items: atts })}
                    className={`inline-flex items-center gap-1 text-xs underline cursor-pointer ${labelTone('text-cyan-300', 'text-sky-700')}`}
                  >
                    <Paperclip className="w-3 h-3" /> {atts.length} bill{atts.length > 1 ? 's' : ''}
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">—</span>
                );
              },
            },
            {
              key: 'act',
              header: 'Actions',
              render: (r) => {
                const atts: AttachmentItem[] = Array.isArray(r.payload?.attachments) ? r.payload.attachments : [];
                return (
                  <KebabActionMenu
                    ariaLabel={`Actions for purchase ${r.payload?.item || ''}`}
                    items={[
                      {
                        key: 'bills',
                        label: `View Bills (${atts.length})`,
                        hidden: atts.length === 0,
                        onClick: () => setGalleryTarget({ title: `${r.payload?.item} — Bills`, items: atts }),
                      },
                      {
                        key: 'edit',
                        label: 'Edit Purchase',
                        variant: 'accent',
                        onClick: () => {
                          setEditingPurchase(r);
                          setForm({
                            item: r.payload?.item || '',
                            amount: String(r.payload?.amount ?? 1200),
                            date: r.payload?.date || new Date().toISOString().slice(0, 10),
                            attachments: atts,
                          });
                          setPurchaseModalOpen(true);
                        },
                      },
                      {
                        key: 'delete',
                        label: 'Delete Purchase',
                        variant: 'danger',
                        onClick: () => setDelPurchase(r),
                      },
                    ]}
                  />
                );
              },
            },
          ]}
        />
      </div>

      <Modal
        open={purchaseModalOpen}
        title={editingPurchase ? 'Edit Mess Purchase' : 'Add Mess Purchase'}
        subtitle="Record grocery, milk, gas, or vendor purchase with bills"
        onClose={() => {
          setPurchaseModalOpen(false);
          setEditingPurchase(null);
        }}
        maxWidth="max-w-lg"
      >
        <form onSubmit={savePurchase} className="space-y-3">
          <input className="erp-input" required placeholder="Groceries / Gas / Milk / Vendor Item *" value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min={1} className="erp-input" required placeholder="Amount ₹" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <IndianDateInput value={form.date} onChange={(val) => setForm({ ...form, date: val })} ariaLabel="Mess purchase date" />
          </div>
          <MultiAttachmentInput
            attachments={form.attachments}
            onChange={(attachments) => setForm({ ...form, attachments })}
            presetCategories={['Grocery Bill', 'Gas / Milk Bill', 'Vendor Invoice']}
            title="Attach Purchase Bills (optional)"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPurchaseModalOpen(false)} className="erp-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">{editingPurchase ? 'Update Purchase' : 'Save Purchase'}</button>
          </div>
        </form>
      </Modal>

      {!isAdmin && (
        <Modal open={reqModalOpen} title="Request Mess / Kitchen Funds" subtitle="Sent to Accounts & School Admin" onClose={() => setReqModalOpen(false)} maxWidth="max-w-md">
          <form onSubmit={submitMoneyRequest} className="space-y-3">
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Purpose / Ration Details *</span>
              <input required className="erp-input" value={moneyReqForm.purpose} onChange={(e) => setMoneyReqForm({ ...moneyReqForm, purpose: e.target.value })} />
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Requested Amount (₹) *</span>
              <input type="number" required min={100} className="erp-input" value={moneyReqForm.requestedAmount} onChange={(e) => setMoneyReqForm({ ...moneyReqForm, requestedAmount: e.target.value })} />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReqModalOpen(false)} className="erp-btn-secondary text-xs">Cancel</button>
              <button type="submit" disabled={busy} className="erp-btn-primary text-xs">Send Request</button>
            </div>
          </form>
        </Modal>
      )}

      <AttachmentGalleryModal
        open={Boolean(galleryTarget)}
        title={galleryTarget?.title || 'Bills'}
        attachments={galleryTarget?.items || []}
        onClose={() => setGalleryTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(delPurchase)}
        title="Delete Mess Purchase?"
        message={`Delete purchase "${delPurchase?.payload?.item}" (${formatMoney(delPurchase?.payload?.amount)})?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delPurchase) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'mess_purchases', docId: delPurchase.id, authUser });
            setDelPurchase(null);
            await load();
            notify('Mess purchase deleted.');
          } catch (err: any) {
            notify(err?.message || 'Unable to delete mess purchase.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelPurchase(null)}
      />
    </div>
  );
}
