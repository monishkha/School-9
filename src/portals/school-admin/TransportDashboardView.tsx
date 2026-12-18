import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BarChart3,
  Bus,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  Paperclip,
  Plus,
  Route as RouteIcon,
  Send,
  UserCheck,
  Users,
  Wallet,
  Wrench,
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

export function isSchoolAdminSession(session: PortalSession): boolean {
  const rk = String(session.roleKey || '').toLowerCase();
  return Boolean(
    session.isPlatformOwner ||
      session.portal === 'school' ||
      session.portal === 'super' ||
      rk === 'school_admin' ||
      (Array.isArray(session.permissions) && session.permissions.includes('*')),
  );
}

type TransportTab = 'buses' | 'drivers' | 'routes' | 'riders' | 'maintenance';

const EMPTY_DRIVER = { name: '', phone: '', licenseNo: '', licenseExpiry: '', experienceYears: '3' };
const EMPTY_BUS = { busNumber: '', driverId: '', driverName: '', driverPhone: '', capacity: '40', routeId: '', custom: {} as Record<string, any> };
const EMPTY_ROUTE = { name: '', stops: '', monthlyFee: '1500' };
const EMPTY_ASSIGN = { studentId: '', busId: '', stopName: '' };
const EMPTY_MAINT = { busId: '', description: '', cost: '2500', attachments: [] as AttachmentItem[] };

export function TransportView({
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
  const { isLight, gridColor, axisColor, tooltipStyle } = useChartTheme();
  const prefersReduced = useReducedMotion();

  const [buses, setBuses] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [drivers, setDrivers] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [routes, setRoutes] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [assignments, setAssignments] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [maintenance, setMaintenance] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [students, setStudents] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [customFields, setCustomFields] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [departments, setDepartments] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundRequests, setFundRequests] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundDisbursements, setFundDisbursements] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundExpenses, setFundExpenses] = useState<Array<SchoolEntityDoc<any>>>([]);

  const [activeTab, setActiveTab] = useState<TransportTab>('buses');
  const [showGraphs, setShowGraphs] = useState(true);

  const [driverModalOpen, setDriverModalOpen] = useState(false);
  const [driverForm, setDriverForm] = useState(EMPTY_DRIVER);
  const [editingDriver, setEditingDriver] = useState<SchoolEntityDoc<any> | null>(null);

  const [busModalOpen, setBusModalOpen] = useState(false);
  const [busForm, setBusForm] = useState(EMPTY_BUS);
  const [editingBus, setEditingBus] = useState<SchoolEntityDoc<any> | null>(null);

  const [routeModalOpen, setRouteModalOpen] = useState(false);
  const [routeForm, setRouteForm] = useState(EMPTY_ROUTE);
  const [editingRoute, setEditingRoute] = useState<SchoolEntityDoc<any> | null>(null);

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignForm, setAssignForm] = useState(EMPTY_ASSIGN);

  const [maintModalOpen, setMaintModalOpen] = useState(false);
  const [maintForm, setMaintForm] = useState(EMPTY_MAINT);

  const [galleryTarget, setGalleryTarget] = useState<{ title: string; items: AttachmentItem[] } | null>(null);
  const [delTarget, setDelTarget] = useState<{ subcollection: string; id: string; title: string; label: string } | null>(null);
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [moneyReqForm, setMoneyReqForm] = useState({ purpose: 'Diesel / Monthly Fleet Fuel & Service', requestedAmount: '15000' });
  const [riderBusFilter, setRiderBusFilter] = useState('');
  const [maintBusFilter, setMaintBusFilter] = useState('');
  const [maintStatusFilter, setMaintStatusFilter] = useState('');
  const [busy, setBusy] = useState(false);

  const { isModuleEnabled, isSubcollectionEnabled, enabledModules } = useSchoolModules();
  const driversEnabled = isModuleEnabled('drivers');
  const fundRequestsEnabled = isModuleEnabled('fund_requests');

  useEffect(() => {
    if (!driversEnabled && activeTab === 'drivers') {
      setActiveTab('buses');
    }
  }, [driversEnabled, activeTab]);

  async function load() {
    try {
      const [bs, dr, rt, as, mn, stu, cf, dep, fr, fd, fe] = await Promise.all([
        isSubcollectionEnabled('buses') ? listSchoolSubcollection(session.schoolId, 'buses', authUser).catch(() => []) : Promise.resolve([]),
        driversEnabled ? listSchoolSubcollection(session.schoolId, 'drivers', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('transport_routes') ? listSchoolSubcollection(session.schoolId, 'transport_routes', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('transport_assignments') ? listSchoolSubcollection(session.schoolId, 'transport_assignments', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('transport_maintenance') ? listSchoolSubcollection(session.schoolId, 'transport_maintenance', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('students') ? listSchoolSubcollection(session.schoolId, 'students', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('custom_fields') ? listSchoolSubcollection(session.schoolId, 'custom_fields', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('departments') ? listSchoolSubcollection(session.schoolId, 'departments', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('fund_requests') ? listSchoolSubcollection(session.schoolId, 'fund_requests', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('fund_disbursements') ? listSchoolSubcollection(session.schoolId, 'fund_disbursements', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('fund_expenses') ? listSchoolSubcollection(session.schoolId, 'fund_expenses', authUser).catch(() => []) : Promise.resolve([]),
      ]);
      setBuses(bs);
      setDrivers(dr);
      setRoutes(rt);
      setAssignments(as);
      setMaintenance(mn);
      setStudents(stu.filter((s) => s.status === 'ACTIVE'));
      setCustomFields(cf);
      setDepartments(dep);
      setFundRequests(fr);
      setFundDisbursements(fd);
      setFundExpenses(fe);
    } catch (err: any) {
      notify(err?.message || 'Failed to load transport operations.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId, enabledModules.join(',')]);

  const filteredAssignments = useMemo(
    () => (riderBusFilter ? assignments.filter((a) => a.payload?.busId === riderBusFilter) : assignments),
    [assignments, riderBusFilter],
  );
  const filteredMaintenance = useMemo(
    () =>
      maintenance.filter((m) => {
        if (maintBusFilter && m.payload?.busId !== maintBusFilter) return false;
        if (maintStatusFilter && (m.status || 'PENDING') !== maintStatusFilter) return false;
        return true;
      }),
    [maintenance, maintBusFilter, maintStatusFilter],
  );

  const studentById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students],
  );

  const ridersByBusId = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of assignments) {
      if (a.status === 'ACTIVE' && a.payload?.busId) {
        map.set(a.payload.busId, (map.get(a.payload.busId) || 0) + 1);
      }
    }
    return map;
  }, [assignments]);

  const activeBuses = useMemo(() => buses.filter((b) => b.status !== 'INACTIVE' && b.status !== 'ARCHIVED'), [buses]);
  const totalSeats = useMemo(() => buses.reduce((s, b) => s + Math.max(0, Number(b.payload?.capacity || 0)), 0), [buses]);
  const activeRidersCount = useMemo(() => assignments.filter((a) => a.status === 'ACTIVE').length, [assignments]);
  const occupancyPct = totalSeats > 0 ? Math.min(100, Math.round((activeRidersCount / totalSeats) * 100)) : 0;

  const transportDept = departments.find((d) => /transport|bus|fleet/i.test(String(d.payload?.name || '')));
  const transportRequests = fundRequests.filter(
    (r) =>
      (transportDept && r.payload?.departmentId === transportDept.id) ||
      /transport|bus|fleet/i.test(String(r.payload?.departmentName || '')),
  );
  const pendingTransportReqCount = transportRequests.filter((r) => r.status === 'PENDING').length;
  const transportReqIds = new Set(transportRequests.map((r) => r.id));
  const transportDisbursements = fundDisbursements.filter((d) => transportReqIds.has(d.payload?.requestId));
  const moneyReceived = transportDisbursements
    .filter((d) => d.status === 'CONFIRMED')
    .reduce((s, d) => s + Number(d.payload?.amount || 0), 0);
  const pendingConfirmCount = transportDisbursements.filter((d) => d.status === 'TRANSFERRED').length;
  const totalMaintSpend =
    maintenance.reduce((s, m) => s + Number(m.payload?.cost || 0), 0) +
    fundExpenses.filter((x) => transportReqIds.has(x.payload?.requestId)).reduce((s, x) => s + Number(x.payload?.amount || 0), 0);
  const transportBalance = moneyReceived - totalMaintSpend;

  const occupancyDonut = useMemo(
    () => [
      { name: 'Filled Seats', value: activeRidersCount, color: '#10b981' },
      { name: 'Empty Seats', value: Math.max(0, totalSeats - activeRidersCount), color: isLight ? '#cbd5e1' : '#334155' },
    ],
    [activeRidersCount, totalSeats, isLight],
  );

  const busBarData = useMemo(
    () =>
      buses.slice(0, 8).map((b) => ({
        bus: String(b.payload?.busNumber || 'Bus'),
        riders: ridersByBusId.get(b.id) || 0,
        capacity: Number(b.payload?.capacity || 0),
      })),
    [buses, ridersByBusId],
  );

  function openAddBus() {
    setEditingBus(null);
    setBusForm(EMPTY_BUS);
    setBusModalOpen(true);
  }
  function openEditBus(r: SchoolEntityDoc<any>) {
    setEditingBus(r);
    setBusForm({
      busNumber: r.payload?.busNumber || '',
      driverId: r.payload?.driverId || '',
      driverName: r.payload?.driverName || '',
      driverPhone: r.payload?.driverPhone || '',
      capacity: String(r.payload?.capacity ?? 40),
      routeId: r.payload?.routeId || '',
      custom: r.payload?.custom || {},
    });
    setBusModalOpen(true);
  }

  function openAddDriver() {
    setEditingDriver(null);
    setDriverForm(EMPTY_DRIVER);
    setDriverModalOpen(true);
  }
  function openEditDriver(r: SchoolEntityDoc<any>) {
    setEditingDriver(r);
    setDriverForm({
      name: r.payload?.name || '',
      phone: r.payload?.phone || '',
      licenseNo: r.payload?.licenseNo || '',
      licenseExpiry: r.payload?.licenseExpiry || '',
      experienceYears: String(r.payload?.experienceYears ?? 3),
    });
    setDriverModalOpen(true);
  }

  function openAddRoute() {
    setEditingRoute(null);
    setRouteForm(EMPTY_ROUTE);
    setRouteModalOpen(true);
  }
  function openEditRoute(r: SchoolEntityDoc<any>) {
    setEditingRoute(r);
    setRouteForm({
      name: r.payload?.name || '',
      stops: r.payload?.stops || '',
      monthlyFee: String(r.payload?.monthlyFee ?? 1500),
    });
    setRouteModalOpen(true);
  }

  async function saveDriver(e: React.FormEvent) {
    e.preventDefault();
    if (!driverForm.name.trim()) return;
    setBusy(true);
    try {
      const payload = {
        name: driverForm.name.trim(),
        phone: driverForm.phone.trim(),
        licenseNo: driverForm.licenseNo.trim(),
        licenseExpiry: driverForm.licenseExpiry,
        experienceYears: Math.max(0, Number(driverForm.experienceYears) || 0),
      };
      if (editingDriver) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'drivers',
          docId: editingDriver.id,
          payloadPatch: payload,
          authUser,
          auditAction: 'DRIVER_UPDATED',
          actorName: session.name,
        });
        notify('Driver details updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'drivers',
          recordType: 'driver',
          status: 'ACTIVE',
          payload,
          authUser,
          auditAction: 'DRIVER_ADDED',
          actorName: session.name,
        });
        notify('Bus driver added.');
      }
      setEditingDriver(null);
      setDriverForm(EMPTY_DRIVER);
      setDriverModalOpen(false);
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save driver details.', 'error');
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
          departmentId: transportDept?.id || session.departmentId || 'transport',
          departmentName: transportDept?.payload?.name || 'Transport',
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
      setMoneyReqForm({ purpose: 'Diesel / Monthly Fleet Fuel & Service', requestedAmount: '15000' });
      await load();
      notify('Money request sent to Accounts & School Admin.');
    } catch (err: any) {
      notify(err?.message || 'Unable to send money request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveRoute(e: React.FormEvent) {
    e.preventDefault();
    if (!routeForm.name.trim()) return;
    if ((Number(routeForm.monthlyFee) || 0) < 0) {
      notify('Monthly route fee cannot be negative.', 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = { ...routeForm, name: routeForm.name.trim(), monthlyFee: Number(routeForm.monthlyFee) || 0 };
      if (editingRoute) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'transport_routes',
          docId: editingRoute.id,
          fullPayload: payload,
          authUser,
          auditAction: 'ROUTE_UPDATED',
          actorName: session.name,
        });
        notify('Route updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'transport_routes',
          recordType: 'route',
          payload,
          authUser,
        });
        notify('Route added.');
      }
      setEditingRoute(null);
      setRouteForm(EMPTY_ROUTE);
      setRouteModalOpen(false);
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save route.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveBus(e: React.FormEvent) {
    e.preventDefault();
    if (!busForm.busNumber.trim()) return;
    const cap = Number(busForm.capacity);
    if (!Number.isFinite(cap) || cap <= 0) {
      notify('Bus capacity must be at least 1 seat.', 'error');
      return;
    }
    setBusy(true);
    try {
      const rt = routes.find((r) => r.id === busForm.routeId);
      const drv = drivers.find((d) => d.id === busForm.driverId);
      const payload = {
        ...busForm,
        busNumber: busForm.busNumber.trim(),
        driverName: drv?.payload?.name || busForm.driverName.trim(),
        driverPhone: drv?.payload?.phone || busForm.driverPhone.trim(),
        capacity: cap,
        routeName: rt?.payload?.name || 'Unassigned',
      };
      if (editingBus) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'buses',
          docId: editingBus.id,
          fullPayload: payload,
          authUser,
          auditAction: 'BUS_UPDATED',
          actorName: session.name,
        });
        notify('Bus details updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'buses',
          recordType: 'bus',
          payload,
          authUser,
          auditAction: 'BUS_ADDED',
          actorName: session.name,
        });
        notify('Bus added.');
      }
      setEditingBus(null);
      setBusForm(EMPTY_BUS);
      setBusModalOpen(false);
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save bus.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function assignStudent(e: React.FormEvent) {
    e.preventDefault();
    const bus = buses.find((b) => b.id === assignForm.busId);
    const stu = students.find((s) => s.id === assignForm.studentId);
    if (!bus || !stu) return;
    const used = ridersByBusId.get(bus.id) || 0;
    if (used >= Number(bus.payload?.capacity || 0)) {
      notify(`Bus ${bus.payload?.busNumber} is full (${bus.payload?.capacity} seats).`, 'error');
      return;
    }
    const rt = routes.find((r) => r.id === bus.payload?.routeId);
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'transport_assignments',
        recordType: 'transport_assignment',
        payload: {
          studentId: stu.id,
          studentName: stu.payload?.name,
          fatherName: getFatherName(stu.payload),
          className: stu.payload?.className || '',
          section: stu.payload?.section || '',
          busId: bus.id,
          busNumber: bus.payload?.busNumber,
          routeName: bus.payload?.routeName || rt?.payload?.name || '',
          monthlyFee: Number(rt?.payload?.monthlyFee || 0),
          stopName: assignForm.stopName.trim(),
        },
        authUser,
      });
      setAssignForm(EMPTY_ASSIGN);
      setAssignModalOpen(false);
      await load();
      notify(`${stu.payload?.name} assigned to ${bus.payload?.busNumber}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to assign student to bus.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function addMaintenance(e: React.FormEvent) {
    e.preventDefault();
    const bus = buses.find((b) => b.id === maintForm.busId);
    if (!bus) return;
    const cost = Number(maintForm.cost);
    if (!Number.isFinite(cost) || cost <= 0) {
      notify('Cost must be greater than ₹0.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'transport_maintenance',
        recordType: 'transport_maintenance',
        status: 'PENDING',
        payload: {
          busId: bus.id,
          busNumber: bus.payload?.busNumber,
          description: maintForm.description.trim(),
          category: maintForm.description.trim(),
          cost,
          attachments: maintForm.attachments,
          date: new Date().toISOString().slice(0, 10),
        },
        authUser,
      });
      setMaintForm(EMPTY_MAINT);
      setMaintModalOpen(false);
      await load();
      notify('Fuel / repair expense added.');
    } catch (err: any) {
      notify(err?.message || 'Unable to log expense.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function completeMaintenance(m: SchoolEntityDoc<any>) {
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'transport_maintenance',
        docId: m.id,
        status: 'PAID_COMPLETED',
        authUser,
      });
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'ledger_entries',
        recordType: 'ledger',
        status: 'POSTED',
        payload: {
          entryType: 'EXPENSE',
          category: 'Transport Maintenance',
          reference: m.payload?.busNumber,
          amount: Number(m.payload?.cost || 0),
          description: m.payload?.description,
          entryDate: m.payload?.date,
        },
        authUser,
      });
      await load();
      notify('Marked paid & posted to accounts.');
    } catch (err: any) {
      notify(err?.message || 'Unable to update maintenance payment.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteTransportRecord() {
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
      notify(`${label} deleted.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to delete record.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const labelTone = (dark: string, light: string) => (isLight ? light : dark);

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isLight ? 'bg-violet-100 text-violet-700 border-violet-200' : 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30'
            }`}
          >
            <Bus className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className={`text-base sm:text-lg font-extrabold tracking-tight truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Bus &amp; Transport
            </h1>
            <p className={`text-xs truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Manage buses, drivers, routes, student riders &amp; fuel bills
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && pendingTransportReqCount > 0 && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="erp-btn-secondary text-xs min-h-[38px]"
            >
              Review {pendingTransportReqCount} Fund Request{pendingTransportReqCount > 1 ? 's' : ''}
            </button>
          )}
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
      </div>

      {/* KPI Strip + Graphs */}
      <AnimatePresence initial={false}>
        {showGraphs && (
          <motion.div
            key="transport-overview"
            initial={prefersReduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-3.5 pb-1">
              {isAdmin ? (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="erp-glass-cyan rounded-2xl p-3.5 sm:p-4">
                    <span className={`text-[11px] font-semibold flex items-center gap-1.5 ${labelTone('text-cyan-300', 'text-sky-700')}`}>
                      <Bus className="w-3.5 h-3.5" /> Active Buses
                    </span>
                    <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {activeBuses.length}
                    </p>
                    <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300/80'}`}>
                      {buses.length} total · {routes.length} routes
                    </p>
                  </div>
                  <div className="erp-glass-emerald rounded-2xl p-3.5 sm:p-4">
                    <span className={`text-[11px] font-semibold flex items-center gap-1.5 ${labelTone('text-emerald-300', 'text-emerald-700')}`}>
                      <UserCheck className="w-3.5 h-3.5" /> {driversEnabled ? 'Bus Drivers' : 'Total Routes'}
                    </span>
                    <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {driversEnabled ? drivers.length : routes.length}
                    </p>
                    <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300/80'}`}>
                      {driversEnabled ? 'Registered with DL' : 'Active pickup routes'}
                    </p>
                  </div>
                  <div className="erp-glass rounded-2xl p-3.5 sm:p-4">
                    <span className={`text-[11px] font-semibold flex items-center gap-1.5 ${labelTone('text-violet-300', 'text-indigo-700')}`}>
                      <Users className="w-3.5 h-3.5" /> Student Riders
                    </span>
                    <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {activeRidersCount}
                    </p>
                    <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300/80'}`}>
                      of {totalSeats} seats ({occupancyPct}% full)
                    </p>
                  </div>
                  <div className="erp-glass-amber rounded-2xl p-3.5 sm:p-4">
                    <span className={`text-[11px] font-semibold flex items-center gap-1.5 ${labelTone('text-amber-300', 'text-amber-700')}`}>
                      <IndianRupee className="w-3.5 h-3.5" /> Fuel &amp; Repairs
                    </span>
                    <p className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {formatMoney(totalMaintSpend)}
                    </p>
                    <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300/80'}`}>
                      {maintenance.length} entries logged
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                  <div className="erp-glass-emerald rounded-2xl p-4">
                    <span className={`text-xs font-semibold flex items-center gap-1.5 ${labelTone('text-emerald-300', 'text-emerald-700')}`}>
                      <Wallet className="w-4 h-4" /> Money Received
                    </span>
                    <p className={`text-2xl font-extrabold tabular-nums mt-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {formatMoney(moneyReceived)}
                    </p>
                    <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300'}`}>
                      {pendingConfirmCount > 0
                        ? `${pendingConfirmCount} transfer awaiting confirmation`
                        : `${buses.length} buses · ${drivers.length} drivers`}
                    </p>
                  </div>
                  <div className="erp-glass-amber rounded-2xl p-4">
                    <span className={`text-xs font-semibold flex items-center gap-1.5 ${labelTone('text-amber-300', 'text-amber-700')}`}>
                      <IndianRupee className="w-4 h-4" /> Fuel &amp; Repair Spend
                    </span>
                    <p className={`text-2xl font-extrabold tabular-nums mt-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {formatMoney(totalMaintSpend)}
                    </p>
                    <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300'}`}>
                      {maintenance.length} service &amp; fuel logs
                    </p>
                  </div>
                  <div className="erp-glass-cyan rounded-2xl p-4">
                    <span className={`text-xs font-semibold ${labelTone('text-cyan-300', 'text-sky-700')}`}>Cash Balance</span>
                    <p
                      className={`text-2xl font-extrabold tabular-nums mt-1 ${
                        transportBalance >= 0 ? (isLight ? 'text-slate-900' : 'text-white') : 'text-rose-500'
                      }`}
                    >
                      {formatMoney(transportBalance)}
                    </p>
                    <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300'}`}>
                      Received minus fleet spend
                    </p>
                  </div>
                  {fundRequestsEnabled ? (
                    <div className="erp-glass rounded-2xl p-4 flex flex-col justify-between gap-2">
                      <div>
                        <p className={`text-xs font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                          Need Fuel or Repair Money?
                        </p>
                        <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          Request goes to Accounts &amp; Admin.
                        </p>
                      </div>
                      <button type="button" onClick={() => setReqModalOpen(true)} className="erp-btn-primary text-xs w-full">
                        <Send className="w-3.5 h-3.5" /> Request Money
                      </button>
                    </div>
                  ) : (
                    <div className="erp-glass rounded-2xl p-4">
                      <span className={`text-xs font-semibold ${labelTone('text-violet-300', 'text-indigo-700')}`}>Student Riders</span>
                      <p className={`text-2xl font-extrabold tabular-nums mt-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {activeRidersCount}
                      </p>
                      <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300'}`}>
                        of {totalSeats} seats ({occupancyPct}%)
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <DonutChartCard
                  title="Seat Occupancy"
                  subtitle="Filled vs empty bus seats across fleet"
                  data={occupancyDonut}
                  centerLabel={`${occupancyPct}%`}
                  centerSub={`${activeRidersCount}/${totalSeats}`}
                  tooltipStyle={tooltipStyle}
                  emptyText="Add a bus to see seat occupancy."
                />
                <SimpleBarChartCard
                  title="Riders vs Capacity"
                  subtitle="Seat usage per bus"
                  data={busBarData}
                  xKey="bus"
                  bars={[
                    { dataKey: 'riders', name: 'Riders', color: '#0ea5e9' },
                    { dataKey: 'capacity', name: 'Seats', color: '#6366f1' },
                  ]}
                  gridColor={gridColor}
                  axisColor={axisColor}
                  tooltipStyle={tooltipStyle}
                  emptyText="Add buses to compare seat capacity."
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Incoming Fund Transfer Confirmation (Transport Manager only — not School Admin) */}
      {!isAdmin && transportDisbursements.some((d) => d.status === 'TRANSFERRED') && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-emerald-300">Incoming Fund Transfer Ready to Confirm</p>
            <p className="text-xs text-slate-300">Confirm receipt so Accounts and Transport balances match.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {transportDisbursements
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
                      notify(`Confirmed receipt of ${formatMoney(d.payload?.amount)} (UTR: ${d.payload?.utr}).`);
                    } catch (err: any) {
                      notify(err?.message || 'Unable to confirm transfer.', 'error');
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

      {/* Smooth Section Tabs */}
      <SegmentedTabBar
        ariaLabel="Bus and transport sections"
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as TransportTab)}
        tabs={[
          { id: 'buses', label: 'Buses', icon: Bus, count: buses.length },
          { id: 'drivers', label: 'Drivers', icon: UserCheck, count: drivers.length, hidden: !driversEnabled },
          { id: 'routes', label: 'Routes', icon: RouteIcon, count: routes.length },
          { id: 'riders', label: 'Student Riders', icon: Users, count: assignments.length },
          { id: 'maintenance', label: 'Fuel & Repairs', icon: Wrench, count: maintenance.length },
        ]}
      />

      {/* Active Tab Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        >
          {activeTab === 'buses' && (
            <div className="erp-glass rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Buses ({buses.length})
                  </h2>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Click a bus or use the 3-dot menu to edit, view riders, or add fuel bills.
                  </p>
                </div>
                <button type="button" onClick={openAddBus} className="erp-btn-primary text-xs min-h-[40px]">
                  <Plus className="w-4 h-4" /> Add Bus
                </button>
              </div>
              <DataTable
                data={buses}
                rowKey={(r) => r.id}
                onRowClick={openEditBus}
                searchPlaceholder="Search bus number, driver, route…"
                emptyTitle="No buses added yet"
                emptyDescription="Click 'Add Bus' above to register your first school bus."
                columns={[
                  {
                    key: 'num',
                    header: 'Bus',
                    render: (r) => <b className={isLight ? 'text-slate-900' : 'text-white'}>{r.payload?.busNumber}</b>,
                  },
                  {
                    key: 'drv',
                    header: 'Driver',
                    hideMobileLabel: true,
                    render: (r) => (
                      <div className="space-y-0.5">
                        <p className="text-[11.5px]">
                          <span className={`font-semibold md:hidden ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Driver: </span>
                          <span className="font-medium">{r.payload?.driverName || 'Unassigned'}</span>
                        </p>
                        {r.payload?.driverPhone && (
                          <p className={`text-[11px] tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                            <span className={`font-semibold md:hidden ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Mobile: </span>
                            {r.payload.driverPhone}
                          </p>
                        )}
                      </div>
                    ),
                  },
                  { key: 'rt', header: 'Route', render: (r) => r.payload?.routeName || 'Unassigned' },
                  {
                    key: 'cap',
                    header: 'Seats Used',
                    render: (r) => {
                      const used = ridersByBusId.get(r.id) || 0;
                      const cap = Math.max(0, Number(r.payload?.capacity || 0));
                      const pct = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
                      return (
                        <div className="flex items-center gap-2 min-w-[110px]">
                          <span className="text-xs font-semibold tabular-nums shrink-0">
                            {used} / {cap}
                          </span>
                          <div className={`h-1.5 flex-1 rounded-full overflow-hidden max-w-[120px] ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                            <div
                              className={`h-full rounded-full ${pct >= 95 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    },
                  },
                  {
                    key: 'act',
                    header: 'Actions',
                    render: (r) => (
                      <KebabActionMenu
                        ariaLabel={`Actions for bus ${r.payload?.busNumber || ''}`}
                        items={[
                          { key: 'edit', label: 'Edit Bus', variant: 'accent', onClick: () => openEditBus(r) },
                          {
                            key: 'riders',
                            label: 'View Riders',
                            onClick: () => {
                              setRiderBusFilter(r.id);
                              setActiveTab('riders');
                            },
                          },
                          {
                            key: 'fuel',
                            label: 'Add Fuel / Repair',
                            onClick: () => {
                              setMaintForm({ ...EMPTY_MAINT, busId: r.id });
                              setMaintModalOpen(true);
                            },
                          },
                          {
                            key: 'delete',
                            label: 'Delete Bus',
                            variant: 'danger',
                            onClick: () =>
                              setDelTarget({
                                subcollection: 'buses',
                                id: r.id,
                                title: 'Delete Bus?',
                                label: `Bus "${r.payload?.busNumber}"`,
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

          {activeTab === 'drivers' && driversEnabled && (
            <div className="erp-glass rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Bus Drivers ({drivers.length})
                  </h2>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Store driver phone numbers and driving license details.
                  </p>
                </div>
                <button type="button" onClick={openAddDriver} className="erp-btn-primary text-xs min-h-[40px]">
                  <Plus className="w-4 h-4" /> Add Driver
                </button>
              </div>
              <DataTable
                data={drivers}
                rowKey={(r) => r.id}
                onRowClick={openEditDriver}
                searchPlaceholder="Search driver name, phone, license…"
                emptyTitle="No drivers added yet"
                emptyDescription="Click 'Add Driver' above to register bus drivers."
                columns={[
                  {
                    key: 'drv',
                    header: 'Driver',
                    render: (r) => (
                      <div>
                        <b className={isLight ? 'text-slate-900' : 'text-white'}>{r.payload?.name}</b>
                        <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          {r.payload?.experienceYears || 0} yrs experience
                        </p>
                      </div>
                    ),
                  },
                  { key: 'phone', header: 'Phone', render: (r) => r.payload?.phone || '—' },
                  {
                    key: 'dl',
                    header: 'License #',
                    render: (r) => (
                      <div>
                        <span className={`font-mono text-xs ${labelTone('text-cyan-300', 'text-sky-700')}`}>
                          {r.payload?.licenseNo || '—'}
                        </span>
                        {r.payload?.licenseExpiry && (
                          <p className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            Exp: {formatDateIN(r.payload.licenseExpiry)}
                          </p>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'bus',
                    header: 'Assigned Bus',
                    render: (r) => {
                      const assigned = buses.filter((b) => b.payload?.driverId === r.id).map((b) => b.payload?.busNumber);
                      return assigned.length > 0 ? assigned.join(', ') : '—';
                    },
                  },
                  {
                    key: 'act',
                    header: 'Actions',
                    render: (r) => (
                      <KebabActionMenu
                        ariaLabel={`Actions for driver ${r.payload?.name || ''}`}
                        items={[
                          { key: 'edit', label: 'Edit Driver', variant: 'accent', onClick: () => openEditDriver(r) },
                          {
                            key: 'delete',
                            label: 'Delete Driver',
                            variant: 'danger',
                            onClick: () =>
                              setDelTarget({
                                subcollection: 'drivers',
                                id: r.id,
                                title: 'Delete Driver?',
                                label: `Driver "${r.payload?.name}"`,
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

          {activeTab === 'routes' && (
            <div className="erp-glass rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Routes ({routes.length})
                  </h2>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Set route names, pickup stops, and monthly transport fee.
                  </p>
                </div>
                <button type="button" onClick={openAddRoute} className="erp-btn-primary text-xs min-h-[40px]">
                  <Plus className="w-4 h-4" /> Add Route
                </button>
              </div>
              <DataTable
                data={routes}
                rowKey={(r) => r.id}
                onRowClick={openEditRoute}
                searchPlaceholder="Search route name or stops…"
                emptyTitle="No routes added yet"
                emptyDescription="Click 'Add Route' above to set up pickup stops and fees."
                columns={[
                  { key: 'name', header: 'Route', render: (r) => <b className={isLight ? 'text-slate-900' : 'text-white'}>{r.payload?.name}</b> },
                  {
                    key: 'stops',
                    header: 'Stops',
                    render: (r) => <span className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>{r.payload?.stops || '—'}</span>,
                  },
                  {
                    key: 'fee',
                    header: 'Monthly Fee',
                    render: (r) => (
                      <span className={`font-semibold tabular-nums ${labelTone('text-emerald-300', 'text-emerald-700')}`}>
                        {formatMoney(r.payload?.monthlyFee)}
                      </span>
                    ),
                  },
                  {
                    key: 'buses',
                    header: 'Buses',
                    render: (r) => {
                      const count = buses.filter((b) => b.payload?.routeId === r.id).length;
                      return <span className="tabular-nums">{count}</span>;
                    },
                  },
                  {
                    key: 'act',
                    header: 'Actions',
                    render: (r) => (
                      <KebabActionMenu
                        ariaLabel={`Actions for route ${r.payload?.name || ''}`}
                        items={[
                          { key: 'edit', label: 'Edit Route', variant: 'accent', onClick: () => openEditRoute(r) },
                          {
                            key: 'delete',
                            label: 'Delete Route',
                            variant: 'danger',
                            onClick: () =>
                              setDelTarget({
                                subcollection: 'transport_routes',
                                id: r.id,
                                title: 'Delete Route?',
                                label: `Route "${r.payload?.name}"`,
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

          {activeTab === 'riders' && (
            <div className="erp-glass rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Student Riders ({filteredAssignments.length})
                  </h2>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Students assigned to school buses and pickup stops.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAssignForm({ ...EMPTY_ASSIGN, busId: riderBusFilter });
                    setAssignModalOpen(true);
                  }}
                  className="erp-btn-primary text-xs min-h-[40px]"
                >
                  <Plus className="w-4 h-4" /> Assign Student
                </button>
              </div>
              <DataTable
                data={filteredAssignments}
                rowKey={(r) => r.id}
                searchPlaceholder="Search student, bus, pickup stop…"
                emptyTitle="No student riders assigned"
                emptyDescription="Click 'Assign Student' above to add a student to a bus."
                filters={
                  <>
                    <FilterSelect
                      label="Filter riders by bus"
                      value={riderBusFilter}
                      onChange={setRiderBusFilter}
                      options={[
                        { value: '', label: 'All Buses' },
                        ...buses.map((b) => ({
                          value: b.id,
                          label: b.payload?.busNumber || b.id,
                        })),
                      ]}
                    />
                    <ClearFiltersButton activeCount={riderBusFilter ? 1 : 0} onClick={() => setRiderBusFilter('')} />
                  </>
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
                  { key: 'bus', header: 'Bus', render: (r) => r.payload?.busNumber || '—' },
                  { key: 'rt', header: 'Route', render: (r) => r.payload?.routeName || '—' },
                  { key: 'stop', header: 'Pickup Stop', render: (r) => r.payload?.stopName || '—' },
                  {
                    key: 'fee',
                    header: 'Fee',
                    render: (r) => <span className="tabular-nums">{formatMoney(r.payload?.monthlyFee)}</span>,
                  },
                  {
                    key: 'act',
                    header: 'Actions',
                    render: (r) => (
                      <KebabActionMenu
                        ariaLabel={`Actions for rider ${r.payload?.studentName || ''}`}
                        items={[
                          {
                            key: 'remove',
                            label: 'Remove Rider',
                            variant: 'danger',
                            onClick: () =>
                              setDelTarget({
                                subcollection: 'transport_assignments',
                                id: r.id,
                                title: 'Remove Bus Rider?',
                                label: `Bus assignment for "${r.payload?.studentName}"`,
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

          {activeTab === 'maintenance' && (
            <div className="erp-glass rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Fuel &amp; Repairs ({filteredMaintenance.length})
                  </h2>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Log diesel, service, and repair bills for each bus.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMaintForm({ ...EMPTY_MAINT, busId: maintBusFilter });
                    setMaintModalOpen(true);
                  }}
                  className="erp-btn-primary text-xs min-h-[40px]"
                >
                  <Plus className="w-4 h-4" /> Add Expense
                </button>
              </div>
              <DataTable
                data={filteredMaintenance}
                rowKey={(r) => r.id}
                onRowClick={(r) => {
                  const atts: AttachmentItem[] = Array.isArray(r.payload?.attachments) ? r.payload.attachments : [];
                  if (atts.length > 0) {
                    setGalleryTarget({ title: `${r.payload?.busNumber} — Fuel / Repair Bills`, items: atts });
                  }
                }}
                searchPlaceholder="Search bus or repair note…"
                emptyTitle="No fuel or repair entries yet"
                emptyDescription="Click 'Add Expense' above to log a fuel or repair bill."
                filters={
                  <>
                    <FilterSelect
                      label="Filter logs by bus"
                      value={maintBusFilter}
                      onChange={setMaintBusFilter}
                      options={[
                        { value: '', label: 'All Buses' },
                        ...buses.map((b) => ({
                          value: b.id,
                          label: b.payload?.busNumber || b.id,
                        })),
                      ]}
                    />
                    <FilterSelect
                      label="Filter logs by status"
                      value={maintStatusFilter}
                      onChange={setMaintStatusFilter}
                      options={[
                        { value: '', label: 'All Statuses' },
                        { value: 'PENDING', label: 'Pending' },
                        { value: 'PAID_COMPLETED', label: 'Paid & Completed' },
                      ]}
                    />
                    <ClearFiltersButton
                      activeCount={(maintBusFilter ? 1 : 0) + (maintStatusFilter ? 1 : 0)}
                      onClick={() => {
                        setMaintBusFilter('');
                        setMaintStatusFilter('');
                      }}
                    />
                  </>
                }
                columns={[
                  { key: 'date', header: 'Date', render: (r) => (r.payload?.date ? formatDateIN(r.payload.date) : '—') },
                  { key: 'bus', header: 'Bus', render: (r) => <b className={isLight ? 'text-slate-900' : 'text-white'}>{r.payload?.busNumber}</b> },
                  { key: 'desc', header: 'Work / Fuel', render: (r) => r.payload?.description },
                  {
                    key: 'cost',
                    header: 'Cost',
                    render: (r) => (
                      <b className={`tabular-nums ${labelTone('text-amber-300', 'text-amber-700')}`}>
                        {formatMoney(r.payload?.cost)}
                      </b>
                    ),
                  },
                  {
                    key: 'bills',
                    header: 'Bills',
                    render: (r) => {
                      const atts: AttachmentItem[] = Array.isArray(r.payload?.attachments) ? r.payload.attachments : [];
                      return atts.length > 0 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setGalleryTarget({ title: `${r.payload?.busNumber} — Fuel / Repair Bills`, items: atts });
                          }}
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
                    header: 'Status & Actions',
                    render: (r) => {
                      const atts: AttachmentItem[] = Array.isArray(r.payload?.attachments) ? r.payload.attachments : [];
                      return (
                        <div className="flex items-center justify-end gap-2">
                          <StatusBadge status={r.status || 'PENDING'} />
                          <KebabActionMenu
                            ariaLabel={`Actions for maintenance ${r.payload?.busNumber || ''}`}
                            items={[
                              {
                                key: 'bills',
                                label: `View Bills (${atts.length})`,
                                hidden: atts.length === 0,
                                onClick: () => setGalleryTarget({ title: `${r.payload?.busNumber} — Fuel / Repair Bills`, items: atts }),
                              },
                              {
                                key: 'pay',
                                label: 'Mark Paid & Done',
                                variant: 'success',
                                disabled: busy,
                                hidden: r.status !== 'PENDING',
                                onClick: () => completeMaintenance(r),
                              },
                              {
                                key: 'delete',
                                label: 'Delete Log',
                                variant: 'danger',
                                onClick: () =>
                                  setDelTarget({
                                    subcollection: 'transport_maintenance',
                                    id: r.id,
                                    title: 'Delete Expense Log?',
                                    label: `Expense log "${r.payload?.description}"`,
                                  }),
                              },
                            ]}
                          />
                        </div>
                      );
                    },
                  },
                ]}
              />
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Add / Edit Bus Modal */}
      <Modal
        open={busModalOpen}
        title={editingBus ? 'Edit Bus' : 'Add Bus'}
        subtitle="Enter bus number, seat capacity, driver, and route"
        onClose={() => {
          setBusModalOpen(false);
          setEditingBus(null);
        }}
        maxWidth="max-w-lg"
      >
        <form onSubmit={saveBus} className="space-y-3">
          <label className="block text-xs space-y-1">
            <span className="font-semibold">Bus Number *</span>
            <input
              className="erp-input"
              required
              placeholder="e.g. RJ14-PB-1024"
              value={busForm.busNumber}
              onChange={(e) => setBusForm({ ...busForm, busNumber: e.target.value })}
            />
          </label>
          {driversEnabled && (
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Select Driver (optional)</span>
              <SearchableSelect
                value={busForm.driverId}
                placeholder="Select Registered Driver"
                emptyOptionLabel="Select Registered Driver (or type below)"
                searchPlaceholder="Search driver name or license…"
                options={drivers
                  .filter((d) => d.status === 'ACTIVE')
                  .map((d) => ({
                    value: d.id,
                    label: String(d.payload?.name || d.id),
                    subLabel: d.payload?.licenseNo ? `DL: ${d.payload.licenseNo}` : undefined,
                  }))}
                onChange={(id) => {
                  const drv = drivers.find((d) => d.id === id);
                  setBusForm({
                    ...busForm,
                    driverId: id,
                    driverName: drv?.payload?.name || busForm.driverName,
                    driverPhone: drv?.payload?.phone || busForm.driverPhone,
                  });
                }}
              />
            </label>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Driver Name *</span>
              <input
                className="erp-input"
                required
                placeholder="Driver Name"
                value={busForm.driverName}
                onChange={(e) => setBusForm({ ...busForm, driverName: e.target.value })}
              />
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Driver Phone</span>
              <PhoneNumberInput
                placeholder="10-digit Phone"
                ariaLabel="Bus Driver Phone"
                value={busForm.driverPhone}
                onChange={(val) => setBusForm({ ...busForm, driverPhone: val })}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Total Seats *</span>
              <input
                type="number"
                min={1}
                required
                className="erp-input"
                placeholder="40"
                value={busForm.capacity}
                onChange={(e) => setBusForm({ ...busForm, capacity: e.target.value })}
              />
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Route</span>
              <SearchableSelect
                value={busForm.routeId}
                placeholder="Select Route"
                emptyOptionLabel="No Route"
                searchPlaceholder="Search route…"
                options={routes.map((r) => ({ value: r.id, label: String(r.payload?.name || r.id) }))}
                onChange={(val) => setBusForm({ ...busForm, routeId: val })}
              />
            </label>
          </div>
          <CustomFieldInputs fields={customFields} entityType="bus" values={busForm.custom} onChange={(custom) => setBusForm({ ...busForm, custom })} />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBusModalOpen(false)} className="erp-btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">
              {editingBus ? 'Update Bus' : 'Save Bus'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Driver Modal */}
      {driversEnabled && (
        <Modal
          open={driverModalOpen}
          title={editingDriver ? 'Edit Driver' : 'Add Bus Driver'}
          subtitle="Save driver contact & driving license details"
          onClose={() => {
            setDriverModalOpen(false);
            setEditingDriver(null);
          }}
          maxWidth="max-w-md"
        >
          <form onSubmit={saveDriver} className="space-y-3">
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Full Name *</span>
              <input
                className="erp-input"
                required
                placeholder="Driver Full Name"
                value={driverForm.name}
                onChange={(e) => setDriverForm({ ...driverForm, name: e.target.value })}
              />
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Phone Number *</span>
              <PhoneNumberInput
                required
                placeholder="10-digit Phone"
                ariaLabel="Driver Phone"
                value={driverForm.phone}
                onChange={(val) => setDriverForm({ ...driverForm, phone: val })}
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs space-y-1">
                <span className="font-semibold">DL Number *</span>
                <input
                  className="erp-input"
                  required
                  placeholder="DL Number"
                  value={driverForm.licenseNo}
                  onChange={(e) => setDriverForm({ ...driverForm, licenseNo: e.target.value })}
                />
              </label>
              <label className="block text-xs space-y-1">
                <span className="font-semibold">Experience (years)</span>
                <input
                  type="number"
                  min={0}
                  className="erp-input"
                  placeholder="3"
                  value={driverForm.experienceYears}
                  onChange={(e) => setDriverForm({ ...driverForm, experienceYears: e.target.value })}
                />
              </label>
            </div>
            <label className="block text-xs space-y-1">
              <span className="font-semibold">License Expiry Date</span>
              <IndianDateInput
                value={driverForm.licenseExpiry}
                onChange={(val) => setDriverForm({ ...driverForm, licenseExpiry: val })}
                placeholder="DD/MM/YYYY"
                ariaLabel="License Expiry"
                title="License Expiry"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDriverModalOpen(false)} className="erp-btn-secondary text-xs">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="erp-btn-primary text-xs">
                {editingDriver ? 'Update Driver' : 'Save Driver'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Add / Edit Route Modal */}
      <Modal
        open={routeModalOpen}
        title={editingRoute ? 'Edit Route' : 'Add Route'}
        subtitle="Set route name, pickup stops & monthly fee"
        onClose={() => {
          setRouteModalOpen(false);
          setEditingRoute(null);
        }}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveRoute} className="space-y-3">
          <label className="block text-xs space-y-1">
            <span className="font-semibold">Route Name *</span>
            <input
              className="erp-input"
              required
              placeholder="e.g. Vaishali Nagar – School"
              value={routeForm.name}
              onChange={(e) => setRouteForm({ ...routeForm, name: e.target.value })}
            />
          </label>
          <label className="block text-xs space-y-1">
            <span className="font-semibold">Stops (comma separated)</span>
            <input
              className="erp-input"
              placeholder="e.g. Chitrakoot, Amrapali, Queens Road"
              value={routeForm.stops}
              onChange={(e) => setRouteForm({ ...routeForm, stops: e.target.value })}
            />
          </label>
          <label className="block text-xs space-y-1">
            <span className="font-semibold">Monthly Fee (₹)</span>
            <input
              type="number"
              min={0}
              className="erp-input"
              placeholder="1500"
              value={routeForm.monthlyFee}
              onChange={(e) => setRouteForm({ ...routeForm, monthlyFee: e.target.value })}
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRouteModalOpen(false)} className="erp-btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">
              {editingRoute ? 'Update Route' : 'Save Route'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Student Modal */}
      <Modal
        open={assignModalOpen}
        title="Assign Student to Bus"
        subtitle="Choose student, bus, and pickup stop"
        onClose={() => setAssignModalOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={assignStudent} className="space-y-3">
          <label className="block text-xs space-y-1">
            <span className="font-semibold">Student *</span>
            <SearchableSelect
              required
              value={assignForm.studentId}
              placeholder="Select Student"
              emptyOptionLabel="Select Student"
              searchPlaceholder="Search student name or class…"
              options={students.map((s) => ({
                value: s.id,
                label: String(s.payload?.name || s.id),
                subLabel: formatStudentOptionSubLabel(s.payload),
              }))}
              onChange={(val) => setAssignForm({ ...assignForm, studentId: val })}
            />
          </label>
          <label className="block text-xs space-y-1">
            <span className="font-semibold">Bus *</span>
            <SearchableSelect
              required
              value={assignForm.busId}
              placeholder="Select Bus"
              emptyOptionLabel="Select Bus"
              searchPlaceholder="Search bus number…"
              options={buses.map((b) => ({
                value: b.id,
                label: String(b.payload?.busNumber || b.id),
                subLabel: `${ridersByBusId.get(b.id) || 0}/${b.payload?.capacity} seats`,
              }))}
              onChange={(val) => setAssignForm({ ...assignForm, busId: val })}
            />
          </label>
          <label className="block text-xs space-y-1">
            <span className="font-semibold">Pickup Stop *</span>
            <input
              className="erp-input"
              required
              placeholder="Enter pickup stop"
              value={assignForm.stopName}
              onChange={(e) => setAssignForm({ ...assignForm, stopName: e.target.value })}
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAssignModalOpen(false)} className="erp-btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">
              Assign Student
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Fuel / Repair Expense Modal */}
      <Modal
        open={maintModalOpen}
        title="Add Fuel / Repair Expense"
        subtitle="Record fuel, servicing, or repair cost with bills"
        onClose={() => setMaintModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={addMaintenance} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Bus *</span>
              <SearchableSelect
                required
                value={maintForm.busId}
                placeholder="Select Bus"
                emptyOptionLabel="Select Bus"
                searchPlaceholder="Search bus…"
                options={buses.map((b) => ({ value: b.id, label: String(b.payload?.busNumber || b.id) }))}
                onChange={(val) => setMaintForm({ ...maintForm, busId: val })}
              />
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Cost (₹) *</span>
              <input
                type="number"
                min={1}
                required
                className="erp-input"
                placeholder="2500"
                value={maintForm.cost}
                onChange={(e) => setMaintForm({ ...maintForm, cost: e.target.value })}
              />
            </label>
          </div>
          <label className="block text-xs space-y-1">
            <span className="font-semibold">Work / Fuel Note *</span>
            <input
              className="erp-input"
              required
              placeholder="e.g. Diesel refill, tyre change, engine service"
              value={maintForm.description}
              onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })}
            />
          </label>
          <MultiAttachmentInput
            attachments={maintForm.attachments}
            onChange={(attachments) => setMaintForm({ ...maintForm, attachments })}
            presetCategories={['Fuel Bill', 'Repair Invoice', 'Toll / Permit', 'Receipt']}
            title="Attach Bills (optional)"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setMaintModalOpen(false)} className="erp-btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">
              Save Expense
            </button>
          </div>
        </form>
      </Modal>

      {/* Request Money Modal (Staff / Transport Manager only) */}
      {!isAdmin && (
        <Modal
          open={reqModalOpen}
          title="Request Transport Funds"
          subtitle="Sent to Accounts & School Admin"
          onClose={() => setReqModalOpen(false)}
          maxWidth="max-w-md"
        >
          <form onSubmit={submitMoneyRequest} className="space-y-3">
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Purpose / Requirement *</span>
              <input
                required
                className="erp-input"
                value={moneyReqForm.purpose}
                onChange={(e) => setMoneyReqForm({ ...moneyReqForm, purpose: e.target.value })}
              />
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Requested Amount (₹) *</span>
              <input
                type="number"
                required
                min={100}
                className="erp-input"
                value={moneyReqForm.requestedAmount}
                onChange={(e) => setMoneyReqForm({ ...moneyReqForm, requestedAmount: e.target.value })}
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReqModalOpen(false)} className="erp-btn-secondary text-xs">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="erp-btn-primary text-xs">
                Send Request
              </button>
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
        open={Boolean(delTarget)}
        title={delTarget?.title || 'Confirm Delete'}
        message={`Permanently delete ${delTarget?.label}?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={confirmDeleteTransportRecord}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}
