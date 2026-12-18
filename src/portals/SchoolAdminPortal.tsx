import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from '../lib/authTypes';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BedDouble,
  BookOpen,
  Building2,
  Bus,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HelpCircle,
  Home,
  IndianRupee,
  KeyRound,
  Layers,
  LockKeyhole,
  LogOut,
  Megaphone,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Network,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  Send,
  Settings,
  Shield,
  Sliders,
  UserCheck,
  UserPlus,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import {
  changeMyPassword,
  computeSchoolDashboard,
  createNotification,
  createSchoolRecord,
  createSupportTicket,
  listPlatformAnnouncements,
  listPlatformNotifications,
  listSubscriptionPlans,
  listSupportTickets,
  markNotificationRead,
  populateCurrentSchoolSampleData,
  submitPlatformPayment,
  tsToIso,
  updateSchoolProfile,
} from '../lib/erpDb';
import { getSchoolSubscriptionState } from '../lib/platformAnalytics';
import { ModuleAccessProvider, useSchoolModules } from '../lib/ModuleAccessContext';
import {
  PlatformAnnouncement,
  PlatformNotification,
  PortalSession,
  SchoolEntityDoc,
  SchoolRecord,
  SubscriptionPlan,
  SupportTicket,
} from '../lib/types';
import { setActiveDropdownSchoolId } from '../lib/customDropdownOptions';
import {
  getCachedDocumentTemplates,
  loadSchoolDocumentTemplates,
  setActiveTemplateSchoolId,
  subscribeDocumentTemplates,
} from '../lib/documentTemplates';
import {
  Breadcrumbs,
  CreatableSelect,
  FeedbackToast,
  GlassCard,
  Modal,
  NotificationDropdown,
  SearchInput,
  SideDrawer,
  SkeletonLoader,
  StatusBadge,
  UserProfileMenu,
} from '../components/UiPrimitives';
import { usePlatformTheme } from '../lib/useTheme';
import { SchoolDashboardView } from './school-admin/SchoolDashboardView';
import { SchoolSettingsModal } from './school-admin/SchoolSettingsModal';
import { AttendanceCalendarPage } from './school-admin/AttendanceCalendarPage';
import { EmployeeAttendancePage } from './school-admin/EmployeeAttendancePage';
import { MonthlyAttendanceSummaryPage } from './school-admin/MonthlyAttendanceSummaryPage';
import { MonthlyAttendanceDetailPage } from './school-admin/MonthlyAttendanceDetailPage';
import { AdmissionsView, StudentsView } from './school-admin/AcademicsViews';
import { StudentPromotionPage } from './school-admin/StudentPromotionPage';
import { TransferCertificatePage } from './school-admin/TransferCertificatePage';
import {
  DepartmentsView,
  LeaveHrView,
  OrgChainView,
  RolesMatrixView,
  StaffView,
} from './school-admin/StaffHrViews';
import {
  ExcelImportView,
  ExpensesFundsView,
  FeesView,
  PayrollView,
} from './school-admin/FinanceViews';
import {
  CalendarView,
  CustomFieldsView,
  DocumentsView,
  HostelView,
  InventoryVendorsView,
  MessView,
  ReportsAuditView,
  TransportView,
} from './school-admin/OperationsViews';
import { ExecutiveDeptSummariesView } from './school-admin/ExecutiveDeptSummariesView';
import { SectionDashboardHeader, SegmentedTabBar, SegmentedTabItem } from './school-admin/SectionDashboardHeader';

interface NavItem {
  id: string;
  label: string;
  tabLabel?: string;
  group: 'CORE' | 'OPERATIONS & ADMIN';
  moduleKey: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Dashboard', tabLabel: 'Dashboard', group: 'CORE', moduleKey: 'dashboard', icon: Home },

  { id: 'students', label: 'Students', tabLabel: 'Students', group: 'CORE', moduleKey: 'students', icon: Users },
  { id: 'admissions', label: 'Admissions', tabLabel: 'Admissions', group: 'CORE', moduleKey: 'admissions', icon: UserPlus },
  { id: 'student_promotion', label: 'Student Promotion', tabLabel: 'Student Promotion', group: 'CORE', moduleKey: 'students', icon: Layers },
  { id: 'transfer_certificate', label: 'Transfer Certificate (TC)', tabLabel: 'Transfer Certificate', group: 'CORE', moduleKey: 'students', icon: FileText },

  { id: 'attendance_calendar', label: 'Holidays & Shifts', tabLabel: 'Holidays & Shifts', group: 'CORE', moduleKey: 'attendance', icon: CalendarDays },
  { id: 'employee_attendance', label: 'Staff Attendance', tabLabel: 'Staff Attendance', group: 'CORE', moduleKey: 'attendance', icon: UserCheck },
  { id: 'monthly_attendance_summary', label: 'Monthly Summary', tabLabel: 'Monthly Summary', group: 'CORE', moduleKey: 'attendance', icon: ClipboardList },
  { id: 'monthly_attendance_detail', label: 'Staff Monthly Detail', tabLabel: 'Staff Detail', group: 'CORE', moduleKey: 'attendance', icon: CalendarDays },

  { id: 'fees', label: 'Student Fees', tabLabel: 'Fees & Income', group: 'CORE', moduleKey: 'fees', icon: IndianRupee },
  { id: 'payroll', label: 'Salary & Payroll', tabLabel: 'Salary & Payroll', group: 'CORE', moduleKey: 'payroll', icon: Wallet },
  { id: 'expenses', label: 'Funds & Expenses', tabLabel: 'Funds & Expenses', group: 'CORE', moduleKey: 'expenses', icon: Receipt },

  { id: 'teachers', label: 'Teachers', tabLabel: 'Teachers', group: 'CORE', moduleKey: 'teachers', icon: GraduationCap },
  { id: 'staff', label: 'Other Staff', tabLabel: 'Staff List', group: 'CORE', moduleKey: 'staff', icon: UserCheck },
  { id: 'leave_hr', label: 'Leaves & Approvals', tabLabel: 'Leaves & HR', group: 'CORE', moduleKey: 'leave_hr', icon: Layers },
  { id: 'roles', label: 'Roles & Access', tabLabel: 'Roles & Access', group: 'CORE', moduleKey: 'roles', icon: Shield },
  { id: 'departments', label: 'Departments', tabLabel: 'Departments', group: 'CORE', moduleKey: 'departments', icon: Building2 },
  { id: 'org_chain', label: 'Staff Hierarchy', tabLabel: 'Hierarchy', group: 'CORE', moduleKey: 'departments', icon: Network },

  { id: 'dept_transport', label: 'Bus & Transport', tabLabel: 'Bus & Transport', group: 'OPERATIONS & ADMIN', moduleKey: 'transport', icon: Bus },
  { id: 'dept_hostel', label: 'Hostel & Mess', tabLabel: 'Hostel & Mess', group: 'OPERATIONS & ADMIN', moduleKey: 'hostel', icon: BedDouble },
  { id: 'dept_academics', label: 'Classes & Subjects', tabLabel: 'Classes & Subjects', group: 'OPERATIONS & ADMIN', moduleKey: 'academics', icon: BookOpen },
  { id: 'dept_inventory', label: 'Store & Stock', tabLabel: 'Store & Stock', group: 'OPERATIONS & ADMIN', moduleKey: 'inventory', icon: Package },

  { id: 'calendar', label: 'School Calendar', tabLabel: 'School Calendar', group: 'OPERATIONS & ADMIN', moduleKey: 'dashboard', icon: CalendarDays },
  { id: 'documents', label: 'Documents', tabLabel: 'Documents', group: 'OPERATIONS & ADMIN', moduleKey: 'documents', icon: FileText },

  { id: 'reports', label: 'Reports & Log', tabLabel: 'Reports & Log', group: 'OPERATIONS & ADMIN', moduleKey: 'audit', icon: ChartNoAxesCombined },
  { id: 'excel_import', label: 'Upload Excel', tabLabel: 'Upload Excel', group: 'OPERATIONS & ADMIN', moduleKey: 'imports', icon: FileSpreadsheet },
  { id: 'custom_fields', label: 'Extra Fields', tabLabel: 'Extra Fields', group: 'OPERATIONS & ADMIN', moduleKey: 'custom_fields', icon: Sliders },
];

interface NavHubDef {
  id: string;
  label: string;
  group: NavItem['group'];
  icon: React.ComponentType<{ className?: string }>;
  targetIds: string[];
}

const NAV_HUBS: NavHubDef[] = [
  { id: 'overview', label: 'Dashboard', group: 'CORE', icon: Home, targetIds: ['overview'] },
  {
    id: 'students_hub',
    label: 'Students',
    group: 'CORE',
    icon: GraduationCap,
    targetIds: ['students', 'admissions', 'student_promotion', 'transfer_certificate', 'fees'],
  },
  {
    id: 'hr_hub',
    label: 'Teachers & Staff',
    group: 'CORE',
    icon: UserCheck,
    targetIds: ['staff', 'teachers', 'employee_attendance', 'monthly_attendance_summary', 'monthly_attendance_detail', 'attendance_calendar', 'leave_hr', 'payroll', 'departments', 'org_chain', 'roles'],
  },
  { id: 'finance_hub', label: 'Fees & Accounts', group: 'CORE', icon: IndianRupee, targetIds: ['expenses'] },
  {
    id: 'campus_hub',
    label: 'Campus Operations',
    group: 'OPERATIONS & ADMIN',
    icon: Building2,
    targetIds: ['dept_transport', 'dept_hostel', 'dept_academics', 'dept_inventory'],
  },
  { id: 'ops_hub', label: 'Calendar & Files', group: 'OPERATIONS & ADMIN', icon: CalendarDays, targetIds: ['calendar', 'documents'] },
  { id: 'admin_tools_hub', label: 'Reports & Tools', group: 'OPERATIONS & ADMIN', icon: ChartNoAxesCombined, targetIds: ['reports', 'excel_import', 'custom_fields'] },
];

interface DrawerSubItemDef {
  key: string;
  targetTab: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  action?:
    | 'student_active'
    | 'student_promotion'
    | 'student_alumni'
    | 'student_archived'
    | 'student_docs'
    | 'student_reports'
    | 'staff_all'
    | 'staff_add'
    | 'all_docs'
    | 'all_reports';
}

interface DrawerSectionDef {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'sky' | 'emerald' | 'indigo' | 'amber' | 'violet' | 'slate';
  items: DrawerSubItemDef[];
}

const DRAWER_SECTIONS: DrawerSectionDef[] = [
  {
    id: 'student_management',
    title: '1. Student Management',
    subtitle: 'Admissions, student list & fees',
    icon: GraduationCap,
    tone: 'sky',
    items: [
      { key: 'student_dashboard', targetTab: 'students', label: 'Student Dashboard', icon: ChartNoAxesCombined, action: 'student_active' },
      { key: 'admissions', targetTab: 'admissions', label: 'Admissions', icon: UserPlus },
      { key: 'student_fees', targetTab: 'fees', label: 'Student Fees', icon: IndianRupee },
      { key: 'student_promotion', targetTab: 'student_promotion', label: 'Student Promotion', icon: Layers },
      { key: 'transfer_certificate', targetTab: 'transfer_certificate', label: 'Transfer Certificate (TC)', icon: FileText },
      { key: 'student_docs', targetTab: 'documents', label: 'Student Documents', icon: FileText, action: 'student_docs' },
      { key: 'student_reports', targetTab: 'reports', label: 'Student Reports', icon: ChartNoAxesCombined, action: 'student_reports' },
      { key: 'students_alumni', targetTab: 'students', label: 'Passed Out / Alumni', icon: GraduationCap, action: 'student_alumni' },
      { key: 'students_archived', targetTab: 'students', label: 'Archived Students', icon: ClipboardList, action: 'student_archived' },
    ],
  },
  {
    id: 'staff_management',
    title: '2. Teachers & Staff',
    subtitle: 'Staff dashboard, attendance, leaves & salary',
    icon: Users,
    tone: 'emerald',
    items: [
      { key: 'staff_dashboard', targetTab: 'staff', label: 'Staff Dashboard', icon: ChartNoAxesCombined, action: 'staff_all' },
      { key: 'teachers', targetTab: 'teachers', label: 'Teachers', icon: GraduationCap },
      { key: 'employee_attendance', targetTab: 'employee_attendance', label: 'Staff Attendance', icon: UserCheck },
      { key: 'monthly_attendance_summary', targetTab: 'monthly_attendance_summary', label: 'Monthly Summary', icon: ClipboardList },
      { key: 'monthly_attendance_detail', targetTab: 'monthly_attendance_detail', label: 'Staff Monthly Detail', icon: CalendarDays },
      { key: 'attendance_calendar', targetTab: 'attendance_calendar', label: 'Holidays & Shifts', icon: CalendarDays },
      { key: 'leave_hr', targetTab: 'leave_hr', label: 'Leaves & Approvals', icon: Layers },
      { key: 'payroll', targetTab: 'payroll', label: 'Salary & Payroll', icon: Wallet },
      { key: 'departments', targetTab: 'departments', label: 'Departments', icon: Building2 },
      { key: 'org_chain', targetTab: 'org_chain', label: 'Staff Hierarchy', icon: Network },
      { key: 'roles', targetTab: 'roles', label: 'Roles & Access', icon: Shield },
    ],
  },
  {
    id: 'finance_approvals',
    title: '3. Fees & Accounts',
    subtitle: 'School funds & expenses',
    icon: IndianRupee,
    tone: 'amber',
    items: [
      { key: 'expenses', targetTab: 'expenses', label: 'Funds & Expenses', icon: Receipt },
    ],
  },
  {
    id: 'campus_departments',
    title: '4. Campus & Bus',
    subtitle: 'Buses, drivers, hostel, classes & store',
    icon: Building2,
    tone: 'violet',
    items: [
      { key: 'dept_transport', targetTab: 'dept_transport', label: 'Bus & Transport', icon: Bus },
      { key: 'dept_hostel', targetTab: 'dept_hostel', label: 'Hostel & Mess', icon: BedDouble },
      { key: 'dept_academics', targetTab: 'dept_academics', label: 'Classes & Subjects', icon: BookOpen },
      { key: 'dept_inventory', targetTab: 'dept_inventory', label: 'Store & Stock', icon: Package },
    ],
  },
  {
    id: 'calendar_vault_tools',
    title: '5. Calendar, Files & Tools',
    subtitle: 'Events, documents, reports & Excel upload',
    icon: ChartNoAxesCombined,
    tone: 'slate',
    items: [
      { key: 'calendar', targetTab: 'calendar', label: 'School Calendar', icon: CalendarDays },
      { key: 'documents', targetTab: 'documents', label: 'Documents', icon: FileText, action: 'all_docs' },
      { key: 'reports', targetTab: 'reports', label: 'Reports & Log', icon: ChartNoAxesCombined, action: 'all_reports' },
      { key: 'excel_import', targetTab: 'excel_import', label: 'Upload Excel', icon: FileSpreadsheet },
      { key: 'custom_fields', targetTab: 'custom_fields', label: 'Extra Fields', icon: Sliders },
    ],
  },
];

export function SchoolAdminPortal(props: {
  authUser: User;
  session: PortalSession;
  availableSessions: PortalSession[];
  schools: SchoolRecord[];
  onSelectSession: (next: PortalSession) => void;
  onSwitchPortal?: () => void;
  onLogout: () => void;
}) {
  useEffect(() => {
    setActiveDropdownSchoolId(props.session.schoolId);
    setActiveTemplateSchoolId(props.session.schoolId);
    loadSchoolDocumentTemplates(props.session.schoolId, props.authUser).catch(() => {});
  }, [props.session.schoolId, props.authUser]);
  return (
    <ModuleAccessProvider
      schoolId={props.session.schoolId}
      authUser={props.authUser}
      session={props.session}
    >
      <SchoolAdminPortalInner {...props} />
    </ModuleAccessProvider>
  );
}

function SchoolAdminPortalInner({
  authUser,
  session,
  availableSessions,
  schools,
  onSelectSession,
  onSwitchPortal,
  onLogout,
}: {
  authUser: User;
  session: PortalSession;
  availableSessions: PortalSession[];
  schools: SchoolRecord[];
  onSelectSession: (next: PortalSession) => void;
  onSwitchPortal?: () => void;
  onLogout: () => void;
}) {
  const {
    isLoading: loadingModules,
    isHydrated: modulesHydrated,
    error: modulesError,
    enabledModules,
    isModuleEnabled,
    isAnyModuleEnabled,
    hasAccess,
    refreshEntitlements,
  } = useSchoolModules();

  const visibleNav = useMemo(() => {
    if (!modulesHydrated) return [];
    return NAV_ITEMS.filter((item) => {
      if (item.id === 'overview') return true;
      if (item.id === 'fees') return isModuleEnabled('fees') && hasAccess('fees', 'view');
      if (item.id === 'payroll') {
        return (
          isAnyModuleEnabled(['payroll', 'salary']) &&
          (hasAccess('payroll', 'view') || hasAccess('salary', 'view'))
        );
      }
      if (item.id === 'expenses') {
        return (
          isAnyModuleEnabled(['expenses', 'fund_requests']) &&
          (hasAccess('expenses', 'view') || hasAccess('fund_requests', 'view'))
        );
      }
      if (item.id === 'teachers') {
        return (
          isAnyModuleEnabled(['teachers', 'academics']) &&
          (hasAccess('teachers', 'view') || hasAccess('staff', 'view'))
        );
      }
      if (item.id === 'staff') {
        return isModuleEnabled('staff') && hasAccess('staff', 'view');
      }
      if (item.id === 'roles') return isModuleEnabled('staff') && hasAccess('roles', 'view');
      if (item.id === 'departments') {
        return (
          isAnyModuleEnabled(['staff', 'office']) &&
          (hasAccess('departments', 'view') || hasAccess('office', 'view'))
        );
      }
      if (item.id === 'org_chain') return isModuleEnabled('office') && hasAccess('departments', 'view');
      if (item.id === 'leave_hr') return isModuleEnabled('hr') && hasAccess('leave_hr', 'view');
      if (item.id === 'students') return isModuleEnabled('students') && hasAccess('students', 'view');
      if (item.id === 'student_promotion') return isModuleEnabled('students') && hasAccess('students', 'edit');
      if (item.id === 'transfer_certificate') return isModuleEnabled('students') && hasAccess('students', 'view');
      if (item.id === 'admissions') return isModuleEnabled('admissions') && hasAccess('admissions', 'view');
      if (
        item.id === 'attendance_calendar' ||
        item.id === 'employee_attendance' ||
        item.id === 'monthly_attendance_summary' ||
        item.id === 'monthly_attendance_detail'
      ) {
        return (
          isAnyModuleEnabled(['attendance', 'hr']) &&
          (hasAccess('attendance', 'view') || hasAccess('hr', 'view'))
        );
      }
      if (item.id === 'dept_transport') {
        return (
          isAnyModuleEnabled(['transport', 'drivers']) &&
          (hasAccess('transport', 'view') || hasAccess('drivers', 'view'))
        );
      }
      if (item.id === 'dept_hostel') {
        return (
          isAnyModuleEnabled(['hostel', 'mess']) &&
          (hasAccess('hostel', 'view') || hasAccess('mess', 'view'))
        );
      }
      if (item.id === 'dept_academics') {
        return (
          isAnyModuleEnabled([
            'academics',
            'classes',
            'subjects',
            'timetable',
          ]) &&
          (hasAccess('academics', 'view') ||
            hasAccess('classes', 'view'))
        );
      }
      if (item.id === 'dept_inventory') {
        return (
          isAnyModuleEnabled(['inventory', 'purchase', 'maintenance']) &&
          (hasAccess('inventory', 'view') ||
            hasAccess('purchase', 'view') ||
            hasAccess('maintenance', 'view'))
        );
      }
      if (item.id === 'calendar') return isModuleEnabled('office') && hasAccess('office', 'view');
      if (item.id === 'documents') return isModuleEnabled('documents') && hasAccess('documents', 'view');
      if (item.id === 'excel_import') {
        return (
          isModuleEnabled('reports') &&
          isAnyModuleEnabled(['students', 'staff', 'fees', 'inventory', 'transport', 'hostel']) &&
          hasAccess('imports', 'view')
        );
      }
      if (item.id === 'custom_fields') return isModuleEnabled('office') && hasAccess('custom_fields', 'view');
      if (item.id === 'reports') return isModuleEnabled('reports') && hasAccess('audit', 'view');
      return isModuleEnabled(item.moduleKey) && hasAccess(item.moduleKey, 'view');
    }).map((item) => {
      if (item.id === 'dept_hostel') {
        const hasHostel = isModuleEnabled('hostel');
        const hasMess = isModuleEnabled('mess');
        return {
          ...item,
          label: hasHostel && hasMess ? 'Hostel & Mess' : hasMess ? 'Mess & Canteen' : 'Hostel',
        };
      }
      if (item.id === 'dept_academics') {
        return {
          ...item,
          label: 'Classes & Subjects',
        };
      }
      if (item.id === 'dept_inventory') {
        const hasInv = isModuleEnabled('inventory');
        const hasPur = isModuleEnabled('purchase');
        const hasMnt = isModuleEnabled('maintenance');
        const label =
          hasInv && hasMnt
            ? 'Store & Repairs'
            : hasInv
              ? 'Store & Stock'
              : hasPur
                ? 'Purchases & Vendors'
                : 'Repairs & Maintenance';
        return { ...item, label };
      }
      if (item.id === 'expenses') {
        const hasFund = isModuleEnabled('fund_requests');
        const hasExp = isModuleEnabled('expenses');
        return {
          ...item,
          label: hasFund && hasExp ? 'Funds & Expenses' : hasFund ? 'Fund Requests' : 'Expense Approvals',
        };
      }
      if (item.id === 'payroll') {
        return {
          ...item,
          label: isModuleEnabled('payroll') ? 'Salary & Payroll' : 'Salary Structures',
        };
      }
      return item;
    });
  }, [modulesHydrated, isModuleEnabled, isAnyModuleEnabled, hasAccess]);

  const { theme, toggleTheme } = usePlatformTheme();
  const prefersReduced = useReducedMotion();
  const [activeTab, setActiveTab] = useState<string>('overview');
  const historyDepthRef = useRef<number>(0);
  const [schoolLogoUrl, setSchoolLogoUrl] = useState<string>(
    () => getCachedDocumentTemplates(session.schoolId).branding.logoDataUrl || '',
  );

  useEffect(() => {
    const syncLogo = () => {
      setSchoolLogoUrl(getCachedDocumentTemplates(session.schoolId).branding.logoDataUrl || '');
    };
    syncLogo();
    return subscribeDocumentTemplates(syncLogo);
  }, [session.schoolId]);

  useEffect(() => {
    if (modulesHydrated && activeTab !== 'overview' && !visibleNav.some((n) => n.id === activeTab)) {
      setActiveTab('overview');
    }
  }, [modulesHydrated, visibleNav, activeTab]);
  const [attendanceDetailTarget, setAttendanceDetailTarget] = useState<{
    employeeId: string;
    year: number;
    month: number;
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [academicSession, setAcademicSession] = useState<string>(() => {
    try {
      return localStorage.getItem(`erp_session_${session.schoolId}`) || '2025–26';
    } catch {
      return '2025–26';
    }
  });
  const [quickOpen, setQuickOpen] = useState(false);
  const quickRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [globalQuery, setGlobalQuery] = useState('');
  const [summary, setSummary] = useState<any>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);
  const [announcements, setAnnouncements] = useState<PlatformAnnouncement[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportBusy, setSupportBusy] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    subject: '',
    category: 'Billing & Subscription',
    priority: 'MEDIUM' as SupportTicket['priority'],
    description: '',
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'info' | 'fee_receipt' | 'tc' | 'other' | 'app'>('info');
  const [hostelSectionTab, setHostelSectionTab] = useState<'hostel' | 'mess'>('hostel');
  const [savingSettings, setSavingSettings] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [schoolOverride, setSchoolOverride] = useState<Partial<SchoolRecord> | null>(null);
  const [schoolForm, setSchoolForm] = useState({
    name: '',
    phone: '',
    email: '',
    principalName: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
  });
  const [announceForm, setAnnounceForm] = useState({ title: '', body: '', category: 'ANNOUNCEMENT' });
  const [availablePlans, setAvailablePlans] = useState<SubscriptionPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [subPayForm, setSubPayForm] = useState({
    amount: '',
    utr: '',
    paymentMode: 'UPI',
    planName: '',
    billingCycle: '',
    remarks: '',
  });
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [populatingSchoolData, setPopulatingSchoolData] = useState(false);
  const [openAddStaffTrigger, setOpenAddStaffTrigger] = useState(false);
  const [activeNavKey, setActiveNavKey] = useState<string>('overview');
  const [studentStatusFilter, setStudentStatusFilter] = useState<'ACTIVE' | 'ALL' | 'ARCHIVED' | 'TRANSFERRED' | 'ALUMNI'>('ACTIVE');
  const [staffDirectoryScope, setStaffDirectoryScope] = useState<'all' | 'teachers' | 'non_teaching'>('all');
  const [docCategoryFilter, setDocCategoryFilter] = useState<string>('');
  const [reportEntityFilter, setReportEntityFilter] = useState<string>('');
  const [tcPreselectedStudent, setTcPreselectedStudent] = useState<SchoolEntityDoc<any> | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({
    attendance_payroll: true,
    finance_approvals: true,
    campus_departments: true,
    calendar_vault_tools: true,
  });

  const currentSchool = useMemo(() => {
    const found = schools.find((s) => s.id === session.schoolId);
    return found ? { ...found, ...(schoolOverride || {}) } : undefined;
  }, [schools, session.schoolId, schoolOverride]);

  const subState = useMemo(() => getSchoolSubscriptionState(currentSchool), [currentSchool]);
  const isSubscriptionLocked = Boolean(
    currentSchool &&
      (subState.isExpired || subState.isSuspended || currentSchool.status !== 'ACTIVE') &&
      !session.isPlatformOwner,
  );

  function notify(msg: string, type: 'success' | 'error' = 'success') {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }

  async function loadDashboardAndAlerts() {
    if (!modulesHydrated) return;
    setLoadingDashboard(true);
    try {
      const [dash, notifs, allAnn, schoolTickets] = await Promise.all([
        computeSchoolDashboard(session.schoolId, authUser, enabledModules),
        listPlatformNotifications(authUser, session.schoolId),
        listPlatformAnnouncements().catch(() => []),
        listSupportTickets(authUser, session.schoolId).catch(() => []),
      ]);
      setSummary(dash);
      setNotifications(notifs);
      setAnnouncements(allAnn.filter((a) => a.isActive));
      setTickets(schoolTickets);
    } catch (err: any) {
      notify(err?.message || 'Failed to load school metrics', 'error');
    } finally {
      setLoadingDashboard(false);
    }
  }

  async function handlePopulateSchoolData() {
    setPopulatingSchoolData(true);
    try {
      const res = await populateCurrentSchoolSampleData(authUser, session.schoolId);
      await loadDashboardAndAlerts();
      if (res.skipped || res.documentsWritten === 0) {
        notify(`All modules for ${res.schoolName} are already populated.`);
      } else {
        notify(
          `Populated ${res.documentsWritten} records across Nursery–12, HR Attendance, Payroll, Fees & Operations for ${res.schoolName}. Sample staff password: ${res.demoPassword}`,
        );
      }
    } catch (err: any) {
      notify(err?.message || 'Unable to populate empty school modules.', 'error');
    } finally {
      setPopulatingSchoolData(false);
    }
  }

  useEffect(() => {
    if (modulesHydrated && !visibleNav.some((n) => n.id === activeTab)) {
      setActiveTab(visibleNav[0]?.id || 'overview');
    }
  }, [modulesHydrated, visibleNav, activeTab]);

  useEffect(() => {
    setSchoolOverride(null);
    setSummary(null);
    setNotifications([]);
    setTickets([]);
    setActiveTab('overview');
    setActiveNavKey('overview');
    historyDepthRef.current = 0;
    try {
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          { portal: 'school_admin', schoolId: session.schoolId, tab: 'overview', navKey: 'overview' },
          '',
        );
      }
      setAcademicSession(localStorage.getItem(`erp_session_${session.schoolId}`) || '2025–26');
    } catch {
      setAcademicSession('2025–26');
    }
  }, [session.schoolId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = (evt: PopStateEvent) => {
      setDrawerOpen(false);
      const st = evt.state as
        | {
            portal?: string;
            schoolId?: string;
            tab?: string;
            navKey?: string;
            studentStatusFilter?: 'ACTIVE' | 'ALL' | 'ALUMNI' | 'ARCHIVED' | 'TRANSFERRED';
            staffDirectoryScope?: 'all' | 'non_teaching' | 'teachers';
            docCategoryFilter?: string;
            reportEntityFilter?: string;
          }
        | null;
      if (st?.portal === 'school_admin' && st.schoolId === session.schoolId && st.tab) {
        historyDepthRef.current = Math.max(0, historyDepthRef.current - 1);
        setActiveTab(st.tab);
        setActiveNavKey(st.navKey || st.tab);
        if (st.studentStatusFilter) setStudentStatusFilter(st.studentStatusFilter);
        if (st.staffDirectoryScope) setStaffDirectoryScope(st.staffDirectoryScope);
        if (typeof st.docCategoryFilter === 'string') setDocCategoryFilter(st.docCategoryFilter);
        if (typeof st.reportEntityFilter === 'string') setReportEntityFilter(st.reportEntityFilter);
        return;
      }
      historyDepthRef.current = 0;
      setActiveTab('overview');
      setActiveNavKey('overview');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [session.schoolId]);

  useEffect(() => {
    if (modulesHydrated) {
      loadDashboardAndAlerts();
    }
  }, [session.schoolId, modulesHydrated, enabledModules.join(',')]);

  useEffect(() => {
    try {
      localStorage.setItem(`erp_session_${session.schoolId}`, academicSession);
    } catch {
      // ignore storage failure
    }
  }, [session.schoolId, academicSession]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === 'Escape') setQuickOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (quickRef.current && !quickRef.current.contains(e.target as Node)) {
        setQuickOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, []);

  useEffect(() => {
    if (currentSchool) {
      setSchoolForm({
        name: currentSchool.name || '',
        phone: currentSchool.phone || '',
        email: currentSchool.email || '',
        principalName: currentSchool.principalName || '',
        address: currentSchool.address || '',
        city: currentSchool.city || '',
        state: currentSchool.state || '',
        postalCode: currentSchool.postalCode || '',
      });
    }
  }, [currentSchool?.id]);

  // Load strictly Super Admin-published plans when Pay Plan modal opens (unselected by default)
  useEffect(() => {
    if (!paymentModalOpen) return;
    let active = true;
    setLoadingPlans(true);
    setSubPayForm({
      amount: '',
      utr: '',
      paymentMode: 'UPI',
      planName: '',
      billingCycle: '',
      remarks: '',
    });
    listSubscriptionPlans(authUser)
      .then((plans) => {
        if (active) setAvailablePlans((plans || []).filter((p) => p.isActive !== false));
      })
      .catch(() => {
        if (active) setAvailablePlans([]);
      })
      .finally(() => {
        if (active) setLoadingPlans(false);
      });
    return () => {
      active = false;
    };
  }, [paymentModalOpen, authUser]);

  const superAdminPlanNames = useMemo(
    () => Array.from(new Set(availablePlans.map((p) => p.name).filter(Boolean))),
    [availablePlans],
  );

  const superAdminBillingCycles = useMemo(() => {
    const source = subPayForm.planName
      ? availablePlans.filter((p) => p.name === subPayForm.planName)
      : availablePlans;
    return Array.from(new Set(source.map((p) => p.billingCycle).filter(Boolean)));
  }, [availablePlans, subPayForm.planName]);

  async function saveSchoolProfileData(): Promise<boolean> {
    if (!schoolForm.name.trim()) {
      notify('School name is required.', 'error');
      return false;
    }
    setSavingSettings(true);
    try {
      const patch = {
        name: schoolForm.name.trim(),
        phone: schoolForm.phone.trim(),
        email: schoolForm.email.trim(),
        principalName: schoolForm.principalName.trim(),
        address: schoolForm.address.trim(),
        city: schoolForm.city.trim(),
        state: schoolForm.state.trim(),
        postalCode: schoolForm.postalCode.trim(),
      };
      await updateSchoolProfile(session.schoolId, patch);
      setSchoolOverride(patch);
      return true;
    } catch (err: any) {
      notify(err?.message || 'Unable to update school settings.', 'error');
      return false;
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleQuickDocUpload(file: File) {
    if (file.size > 10 * 1024 * 1024) {
      notify('File rejected: size must be 10 MB or smaller.', 'error');
      return;
    }
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      notify('Invalid format: only PDF, JPG, and PNG files are allowed.', 'error');
      return;
    }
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
          ownerType: 'school',
          sha256,
          dataUrl: dataUrl.length < 750_000 ? dataUrl : '',
          storedInline: dataUrl.length < 750_000,
          uploadedBy: session.name,
        },
        authUser,
        auditAction: 'DOCUMENT_UPLOADED',
        actorName: session.name,
      });
      await loadDashboardAndAlerts();
      notify(`Document "${file.name}" verified & stored.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to upload document.', 'error');
    }
  }

  function handleDownloadQuickDoc(docItem: any) {
    if (!docItem?.payload?.dataUrl) {
      notify('Verified document metadata (SHA-256: ' + String(docItem?.payload?.sha256 || '').slice(0, 12) + '…).');
      return;
    }
    const a = document.createElement('a');
    a.href = docItem.payload.dataUrl;
    a.download = docItem.payload.fileName || 'document';
    a.click();
  }

  async function handlePublishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!announceForm.title.trim() || !announceForm.body.trim()) return;
    try {
      await createNotification(authUser, {
        schoolId: session.schoolId,
        schoolName: session.schoolName,
        title: announceForm.title.trim(),
        body: announceForm.body.trim(),
        category: announceForm.category,
        accessEmails: currentSchool?.accessEmails || [session.memberEmail],
      });
      setAnnounceForm({ title: '', body: '', category: 'ANNOUNCEMENT' });
      setNotifications(await listPlatformNotifications(authUser, session.schoolId));
      notify('School announcement sent to school staff & members.');
    } catch (err: any) {
      notify(err?.message || 'Unable to publish announcement.', 'error');
    }
  }

  async function handleSubmitSubscriptionPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSchool) return;
    if (!subPayForm.planName || !subPayForm.billingCycle) {
      notify('Please select a Plan and Billing Cycle provided by Super Admin.', 'error');
      return;
    }
    if (!subPayForm.utr.trim()) {
      notify('UTR / Bank Reference number is required.', 'error');
      return;
    }
    if (Number(subPayForm.amount || 0) <= 0) {
      notify('Selected plan amount must be greater than zero.', 'error');
      return;
    }
    try {
      await submitPlatformPayment(authUser, currentSchool, {
        amount: Number(subPayForm.amount || 0),
        utr: subPayForm.utr.trim(),
        paymentMode: subPayForm.paymentMode,
        planName: subPayForm.planName,
        billingCycle: subPayForm.billingCycle,
        remarks: subPayForm.remarks.trim(),
      });
      setPaymentModalOpen(false);
      setSubPayForm({ amount: '', utr: '', paymentMode: 'UPI', planName: '', billingCycle: '', remarks: '' });
      notify('Subscription payment UTR submitted for Super Admin verification.');
    } catch (err: any) {
      notify(err?.message || 'Unable to submit subscription payment.', 'error');
    }
  }

  async function handleSubmitSupportTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!ticketForm.subject.trim() || !ticketForm.description.trim()) return;
    setSupportBusy(true);
    try {
      await createSupportTicket(
        authUser,
        currentSchool || {
          id: session.schoolId,
          name: session.schoolName,
          accessEmails: [session.memberEmail, authUser.email || ''].filter(Boolean),
          primaryAdminEmail: session.memberEmail,
        },
        {
          subject: ticketForm.subject.trim(),
          description: ticketForm.description.trim(),
          category: ticketForm.category,
          priority: ticketForm.priority,
          requesterName: session.name,
          requesterEmail: session.memberEmail || authUser.email || '',
        },
      );
      setTicketForm({ subject: '', category: 'Billing & Subscription', priority: 'MEDIUM', description: '' });
      setTickets(await listSupportTickets(authUser, session.schoolId));
      notify('Support ticket submitted to Platform Super Admin.');
    } catch (err: any) {
      notify(err?.message || 'Could not create support ticket.', 'error');
    } finally {
      setSupportBusy(false);
    }
  }

  const relevantAnnouncements = useMemo(
    () =>
      announcements.filter((a) => {
        if (a.targetScope === 'SPECIFIC_SCHOOL') return a.targetSchoolId === session.schoolId;
        if (a.targetScope === 'ACTIVE_ONLY') return currentSchool?.status === 'ACTIVE';
        if (a.targetScope === 'TRIAL_ONLY') return currentSchool?.subscriptionStatus === 'TRIALING';
        return true;
      }),
    [announcements, session.schoolId, currentSchool?.status, currentSchool?.subscriptionStatus],
  );

  const visibleHubs = useMemo(() => {
    const byId = new Map(visibleNav.map((n) => [n.id, n]));
    return NAV_HUBS.map((hub) => {
      const targets = hub.targetIds
        .map((id) => byId.get(id))
        .filter((x): x is NavItem => Boolean(x));
      if (targets.length === 0) return null;
      return {
        ...hub,
        label: targets.length === 1 ? targets[0].label : hub.label,
        targets,
      };
    }).filter((h): h is NonNullable<typeof h> => Boolean(h));
  }, [visibleNav]);

  const currentHub = useMemo(
    () => visibleHubs.find((h) => h.targets.some((t) => t.id === activeTab)) || visibleHubs[0],
    [visibleHubs, activeTab],
  );

  const hubForTargetId = (id: string) =>
    visibleHubs.find((h) => h.targets.some((t) => t.id === id))?.label || 'Module';

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const searchMatches = globalQuery.trim()
    ? visibleNav.filter((n) => {
        const q = globalQuery.trim().toLowerCase();
        return (
          n.label.toLowerCase().includes(q) ||
          (n.tabLabel || '').toLowerCase().includes(q) ||
          hubForTargetId(n.id).toLowerCase().includes(q)
        );
      })
    : [];

  const visibleDrawerSections = useMemo(() => {
    const byId = new Map(visibleNav.map((n) => [n.id, n]));
    return DRAWER_SECTIONS.map((sec) => ({
      ...sec,
      items: sec.items
        .filter((item) => byId.has(item.targetTab))
        .map((item) => {
          if (item.targetTab.startsWith('dept_') || item.key === 'expenses' || item.key === 'payroll') {
            const navMeta = byId.get(item.targetTab);
            return navMeta ? { ...item, label: navMeta.label } : item;
          }
          return item;
        }),
    })).filter((sec) => sec.items.length > 0);
  }, [visibleNav]);

  function pushNavHistory(
    tabId: string,
    navKey: string,
    extra?: {
      studentStatusFilter?: 'ACTIVE' | 'ALL' | 'ALUMNI' | 'ARCHIVED' | 'TRANSFERRED';
      staffDirectoryScope?: 'all' | 'non_teaching' | 'teachers';
      docCategoryFilter?: string;
      reportEntityFilter?: string;
    },
  ) {
    if (typeof window === 'undefined') return;
    const cur = window.history.state as { portal?: string; schoolId?: string; tab?: string; navKey?: string } | null;
    if (cur?.portal === 'school_admin' && cur.schoolId === session.schoolId && cur.tab === tabId && cur.navKey === navKey) {
      return;
    }
    try {
      window.history.pushState(
        {
          portal: 'school_admin',
          schoolId: session.schoolId,
          tab: tabId,
          navKey,
          studentStatusFilter: extra?.studentStatusFilter ?? studentStatusFilter,
          staffDirectoryScope: extra?.staffDirectoryScope ?? staffDirectoryScope,
          docCategoryFilter: extra?.docCategoryFilter ?? docCategoryFilter,
          reportEntityFilter: extra?.reportEntityFilter ?? reportEntityFilter,
        },
        '',
      );
      historyDepthRef.current += 1;
    } catch {
      // ignore history errors in restricted frames
    }
  }

  function handleSelectDrawerItem(item: DrawerSubItemDef) {
    let nextStudentStatus = studentStatusFilter;
    let nextStaffScope = staffDirectoryScope;
    let nextDocCat = docCategoryFilter;
    let nextReportFilter = reportEntityFilter;
    setActiveNavKey(item.key);
    if (item.action === 'student_active') {
      nextStudentStatus = 'ACTIVE';
      setStudentStatusFilter('ACTIVE');
    } else if (item.action === 'student_alumni') {
      nextStudentStatus = 'ALUMNI';
      setStudentStatusFilter('ALUMNI');
    } else if (item.action === 'student_archived') {
      nextStudentStatus = 'ARCHIVED';
      setStudentStatusFilter('ARCHIVED');
    } else if (item.action === 'student_docs') {
      nextDocCat = 'student';
      setDocCategoryFilter('student');
    } else if (item.action === 'all_docs') {
      nextDocCat = '';
      setDocCategoryFilter('');
    } else if (item.action === 'student_reports') {
      nextReportFilter = 'student';
      setReportEntityFilter('student');
    } else if (item.action === 'all_reports') {
      nextReportFilter = '';
      setReportEntityFilter('');
    } else if (item.action === 'staff_all') {
      nextStaffScope = 'all';
      setStaffDirectoryScope('all');
    } else if (item.action === 'staff_add') {
      nextStaffScope = 'all';
      setStaffDirectoryScope('all');
      setOpenAddStaffTrigger(true);
    } else if (item.targetTab === 'staff') {
      nextStaffScope = 'non_teaching';
      setStaffDirectoryScope('non_teaching');
    }
    pushNavHistory(item.targetTab, item.key, {
      studentStatusFilter: nextStudentStatus,
      staffDirectoryScope: nextStaffScope,
      docCategoryFilter: nextDocCat,
      reportEntityFilter: nextReportFilter,
    });
    setActiveTab(item.targetTab);
    setDrawerOpen(false);
  }

  function navigateToTab(tabId: string, explicitKey?: string) {
    const defaultKey =
      tabId === 'students'
        ? 'student_dashboard'
        : tabId === 'staff'
          ? 'staff_dashboard'
          : tabId === 'fees'
            ? 'student_fees'
            : tabId;
    const resolvedKey = explicitKey || defaultKey;
    let nextStudentStatus = studentStatusFilter;
    let nextStaffScope = staffDirectoryScope;
    let nextDocCat = docCategoryFilter;
    let nextReportFilter = reportEntityFilter;
    setActiveTab(tabId);
    setActiveNavKey(resolvedKey);
    if (tabId === 'students' && !explicitKey) {
      nextStudentStatus = 'ACTIVE';
      setStudentStatusFilter('ACTIVE');
    }
    if (tabId === 'staff' && !explicitKey) {
      nextStaffScope = 'all';
      setStaffDirectoryScope('all');
    }
    if (tabId === 'documents' && !explicitKey) {
      nextDocCat = '';
      setDocCategoryFilter('');
    }
    if (tabId === 'reports' && !explicitKey) {
      nextReportFilter = '';
      setReportEntityFilter('');
    }
    pushNavHistory(tabId, resolvedKey, {
      studentStatusFilter: nextStudentStatus,
      staffDirectoryScope: nextStaffScope,
      docCategoryFilter: nextDocCat,
      reportEntityFilter: nextReportFilter,
    });
    const parentSec =
      DRAWER_SECTIONS.find((sec) => sec.items.some((it) => it.key === resolvedKey)) ||
      DRAWER_SECTIONS.find((sec) => sec.items.some((it) => it.targetTab === tabId));
    if (parentSec) {
      setCollapsedSections((prev) => (prev[parentSec.id] ? { ...prev, [parentSec.id]: false } : prev));
    }
  }

  function toggleSectionOpen(sectionId: string) {
    setCollapsedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  }

  const SECTION_CARD_TONES: Record<DrawerSectionDef['tone'], { light: string; dark: string; iconLight: string; iconDark: string }> = {
    sky: {
      light: 'bg-sky-50/85 border-sky-200/90',
      dark: 'bg-[#091b3e]/80 border-[#1e437c]',
      iconLight: 'text-sky-600',
      iconDark: 'text-sky-300',
    },
    emerald: {
      light: 'bg-emerald-50/80 border-emerald-200/90',
      dark: 'bg-[#081f38]/80 border-[#184f60]',
      iconLight: 'text-emerald-600',
      iconDark: 'text-emerald-300',
    },
    indigo: {
      light: 'bg-indigo-50/80 border-indigo-200/90',
      dark: 'bg-[#0c1942]/80 border-[#283c82]',
      iconLight: 'text-indigo-600',
      iconDark: 'text-indigo-300',
    },
    amber: {
      light: 'bg-amber-50/75 border-amber-200/90',
      dark: 'bg-[#171c34]/80 border-[#4b3e24]',
      iconLight: 'text-amber-600',
      iconDark: 'text-amber-300',
    },
    violet: {
      light: 'bg-violet-50/75 border-violet-200/90',
      dark: 'bg-[#141740]/80 border-[#3b2f7a]',
      iconLight: 'text-violet-600',
      iconDark: 'text-violet-300',
    },
    slate: {
      light: 'bg-slate-50/95 border-slate-200/95',
      dark: 'bg-[#091838]/75 border-[#203f72]',
      iconLight: 'text-slate-600',
      iconDark: 'text-cyan-300',
    },
  };

  const renderSidebarContent = (collapsed = false) => (
    <div className="flex flex-col h-full">
      {/* Brand header */}
      <div className={`px-3 py-2.5 sm:px-3.5 sm:py-3.5 border-b ${theme === 'light' ? 'border-slate-200' : 'border-[#1c3869]'} flex items-center ${collapsed ? 'justify-center flex-col gap-2' : 'justify-between gap-2'}`}>
        <div className={`flex items-center gap-2 sm:gap-2.5 min-w-0 ${collapsed ? 'justify-center' : ''}`}>
          {schoolLogoUrl ? (
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white p-0.5 sm:p-1 border border-cyan-400/40 shadow-sm shrink-0 flex items-center justify-center overflow-hidden">
              <img src={schoolLogoUrl} alt={currentSchool?.name || session.schoolName} className="w-full h-full object-contain" />
            </div>
          ) : (
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-gradient-to-br from-cyan-400 via-blue-500 to-violet-600 flex items-center justify-center shadow-[0_0_20px_rgba(34,211,238,0.45)] shrink-0">
              <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
          )}
          {!collapsed && (
            <div className="min-w-0">
              <p className={`text-[11.5px] sm:text-xs font-extrabold tracking-tight truncate ${theme === 'light' ? 'text-slate-900' : 'text-white'}`}>
                {currentSchool?.name || session.schoolName}
              </p>
              <p className={`text-[9.5px] sm:text-[10px] font-semibold truncate ${theme === 'light' ? 'text-sky-700' : 'text-cyan-300'}`}>
                {session.roleName} · {session.schoolCode}
              </p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          className={`hidden lg:flex p-1.5 rounded-lg border transition ${
            theme === 'light'
              ? 'border-slate-300 bg-slate-100 text-slate-700 hover:text-sky-700 hover:border-sky-400'
              : 'border-[#244880] bg-[#0a1a3d] text-slate-300 hover:text-cyan-300 hover:border-cyan-400/50'
          }`}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className={`lg:hidden p-1.5 rounded-lg ${theme === 'light' ? 'text-slate-600 hover:text-slate-900' : 'text-slate-300 hover:text-white'}`}
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Collapsible Categorized Drawer Navigation (Student & Staff Open by Default) */}
      <nav className="flex-1 overflow-y-auto px-2 py-2 sm:px-2.5 sm:py-3 space-y-1.5 sm:space-y-2.5">
        {/* Pinned Dashboard */}
        <button
          type="button"
          title={collapsed ? 'Dashboard' : undefined}
          onClick={() => {
            navigateToTab('overview', 'overview');
            setDrawerOpen(false);
          }}
          className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'gap-2 sm:gap-2.5 px-2.5 sm:px-3'} py-1.5 sm:py-2.5 rounded-xl text-[11.5px] sm:text-xs font-bold transition min-h-[34px] sm:min-h-[40px] cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-gradient-to-r from-[#0ea5e9] via-[#2563eb] to-[#4f46e5] text-white shadow-[0_6px_18px_rgba(37,99,235,0.3)]'
              : theme === 'light'
                ? 'bg-white border border-slate-200 text-slate-800 hover:bg-sky-50 hover:border-sky-300'
                : 'bg-[#091838]/80 border border-[#1f3e73] text-slate-200 hover:bg-[#102652]'
          }`}
        >
          <Home className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${activeTab === 'overview' ? 'text-white' : theme === 'light' ? 'text-sky-600' : 'text-cyan-400'}`} />
          {!collapsed && <span className="truncate">Dashboard</span>}
        </button>

        {collapsed ? (
          <div className="space-y-1.5 pt-1">
            {visibleDrawerSections.map((sec) => {
              const SecIcon = sec.icon;
              const isGroupActive = sec.items.some((it) => it.targetTab === activeTab);
              return (
                <button
                  key={sec.id}
                  type="button"
                  title={sec.title}
                  onClick={() => handleSelectDrawerItem(sec.items[0])}
                  className={`w-full flex items-center justify-center p-2.5 rounded-xl transition cursor-pointer ${
                    isGroupActive
                      ? 'bg-gradient-to-r from-[#0ea5e9] via-[#2563eb] to-[#4f46e5] text-white shadow-md'
                      : theme === 'light'
                        ? 'text-slate-600 hover:bg-slate-100'
                        : 'text-slate-300 hover:bg-[#102652]'
                  }`}
                >
                  <SecIcon className="w-4 h-4 shrink-0" />
                </button>
              );
            })}
          </div>
        ) : (
          visibleDrawerSections.map((sec) => {
            const SecIcon = sec.icon;
            const isOpen = !collapsedSections[sec.id];
            const toneCfg = SECTION_CARD_TONES[sec.tone];
            return (
              <div
                key={sec.id}
                className={`rounded-2xl border transition-colors ${theme === 'light' ? toneCfg.light : toneCfg.dark}`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleSectionOpen(sec.id)}
                  className="w-full px-2.5 py-2 sm:px-3 sm:py-2.5 flex items-start justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <SecIcon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 mt-0.5 ${theme === 'light' ? toneCfg.iconLight : toneCfg.iconDark}`} />
                    <div className="min-w-0">
                      <p className={`text-[11.5px] sm:text-xs font-bold leading-snug ${theme === 'light' ? 'text-slate-900' : 'text-white'}`}>
                        {sec.title}
                      </p>
                      <p className={`text-[9.5px] sm:text-[10.5px] leading-tight mt-0.5 ${theme === 'light' ? 'text-slate-500' : 'text-slate-400'}`}>
                        {sec.subtitle}
                      </p>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronDown className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 mt-0.5 ${theme === 'light' ? 'text-slate-500' : 'text-slate-400'}`} />
                  ) : (
                    <ChevronRight className={`w-4 h-4 shrink-0 mt-0.5 ${theme === 'light' ? 'text-slate-500' : 'text-slate-400'}`} />
                  )}
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      key={`${sec.id}-items`}
                      initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="px-1.5 pb-1.5 sm:px-2 sm:pb-2.5 pt-0.5 space-y-0.5">
                        {sec.items.map((item) => {
                          const ItemIcon = item.icon;
                          const isItemActive =
                            activeTab !== 'overview' &&
                            (activeNavKey === item.key ||
                              (!sec.items.some((s) => s.key === activeNavKey) &&
                                visibleDrawerSections.every((other) => !other.items.some((s) => s.key === activeNavKey)) &&
                                activeTab === item.targetTab));
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => handleSelectDrawerItem(item)}
                              className={`w-full flex items-center gap-2 sm:gap-2.5 px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-medium transition-all duration-150 text-left min-h-[32px] sm:min-h-[38px] cursor-pointer ${
                                isItemActive
                                  ? 'bg-gradient-to-r from-[#0ea5e9] via-[#2563eb] to-[#4f46e5] text-white font-semibold shadow-[0_4px_14px_rgba(37,99,235,0.28)]'
                                  : theme === 'light'
                                    ? 'text-slate-700 hover:bg-white/90 hover:text-slate-950'
                                    : 'text-slate-300 hover:bg-[#102652]/85 hover:text-white'
                              }`}
                            >
                              <ItemIcon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isItemActive ? 'text-white' : theme === 'light' ? 'text-slate-500' : 'text-slate-400'
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </nav>

      {/* Footer Info */}
      <div className={`p-2 sm:p-2.5 border-t ${theme === 'light' ? 'border-slate-200' : 'border-[#1c3869]'} space-y-1.5 sm:space-y-2`}>
        {currentSchool && !collapsed && (
          <div className="rounded-xl bg-[#091838]/90 border border-[#22457a] p-2 sm:p-2.5 text-[10.5px] sm:text-[11px] flex items-center justify-between gap-2">
            <div>
              <p className="text-slate-400">Plan: <b className="text-cyan-300">{currentSchool.planName || 'Pro'}</b></p>
              <p className="text-[9.5px] sm:text-[10px] text-slate-400">{currentSchool.billingCycle || 'Monthly'}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPaymentModalOpen(true);
                setDrawerOpen(false);
              }}
              className="px-2 py-1 sm:px-2.5 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 font-semibold hover:bg-cyan-500/25 shrink-0"
            >
              Pay Plan
            </button>
          </div>
        )}
        <div className={`flex items-center gap-1.5 ${collapsed ? 'flex-col' : ''}`}>
          <button
            type="button"
            onClick={() => {
              setSettingsInitialTab('info');
              setSettingsOpen(true);
              setDrawerOpen(false);
            }}
            className={`${collapsed ? 'p-2' : 'flex-1 px-2.5 py-1.5 sm:px-3 sm:py-2 justify-center'} min-h-[34px] sm:min-h-[38px] inline-flex items-center gap-1.5 sm:gap-2 rounded-xl border text-[11px] sm:text-xs font-semibold transition cursor-pointer ${
              theme === 'light'
                ? 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
                : 'border-cyan-500/35 bg-[#0a1d42] text-cyan-200 hover:border-cyan-400/70 hover:bg-[#10295c]'
            }`}
            title="School Settings & Document Formats"
            aria-label="School Settings"
          >
            <Settings className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="truncate">Settings</span>}
          </button>
          <button
            type="button"
            onClick={() => {
              setSupportOpen(true);
              setDrawerOpen(false);
            }}
            className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-[#264b80] bg-[#0a1b3f] text-cyan-200 text-xs font-semibold hover:border-cyan-400/50 cursor-pointer"
            title="Help & Support"
            aria-label="Help & Support"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          {!collapsed && onSwitchPortal && (
            <button
              type="button"
              onClick={onSwitchPortal}
              className="erp-btn-secondary !py-2 !px-2.5 text-xs min-h-[38px]"
              title="Switch to Super Admin"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-200 text-xs font-semibold hover:bg-rose-500/25 cursor-pointer"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const activeNavMeta = visibleNav.find((n) => n.id === activeTab);

  return (
    <div className={`min-h-screen flex max-w-full overflow-x-clip bg-[radial-gradient(ellipse_at_top,#102a63_0%,#061029_45%,#040917_90%)] text-slate-100 ${theme === 'light' ? 'erp-theme-scope' : ''}`}>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex shrink-0 flex-col border-r border-[#1a3464] bg-[#06112b]/90 backdrop-blur-xl sticky top-0 h-screen transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[74px]' : 'w-72'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Collapsible Drawer */}
      <SideDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="School Admin Navigation" widthClass="w-[264px] max-w-[82vw] sm:w-80">
        {renderSidebarContent(false)}
      </SideDrawer>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 border-b border-[#1c396b] bg-[#071432]/85 backdrop-blur-xl px-2.5 sm:px-6 py-2 sm:py-3 flex flex-wrap items-center justify-between gap-1.5 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden shrink-0 p-1.5 sm:p-2 rounded-xl border border-[#264b80] bg-[#0a1a3d] text-slate-200 min-h-[34px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            <h1 className="sm:hidden text-[13px] font-bold text-white truncate">
              {currentHub?.label || activeNavMeta?.label || 'Overview'}
            </h1>

            <div className="hidden sm:block shrink-0 space-y-0.5">
              <Breadcrumbs
                items={[
                  { label: 'School Admin', onClick: () => navigateToTab('overview') },
                  ...(currentHub
                    ? currentHub.targets.length > 1 && activeNavMeta
                      ? [
                          { label: currentHub.label, onClick: () => navigateToTab(currentHub.targets[0].id) },
                          { label: activeNavMeta.tabLabel || activeNavMeta.label },
                        ]
                      : [{ label: currentHub.label }]
                    : [{ label: 'Overview' }]),
                ]}
              />
              <h1 className="text-sm sm:text-base font-bold text-white leading-tight">
                {currentHub?.label || activeNavMeta?.label || 'Overview'}
              </h1>
            </div>
          </div>

          {/* Module Quick Jump Search */}
          <div className="relative order-last w-full sm:order-none sm:w-auto sm:flex-1 sm:max-w-md min-w-0 sm:ml-2">
            <SearchInput
              inputRef={searchInputRef}
              value={globalQuery}
              onChange={setGlobalQuery}
              shortcutHint="Ctrl K"
              placeholder={`Jump to module (${visibleHubs.slice(1, 5).map((h) => h.label.split(' ')[0]).join(', ') || 'Dashboard'}…)`}
            />
            {searchMatches.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-[#2b548f] bg-[#081737] shadow-2xl overflow-hidden z-40">
                {searchMatches.slice(0, 7).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      navigateToTab(m.id);
                      setGlobalQuery('');
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs text-slate-200 hover:bg-[#122b5e] flex items-center justify-between gap-2"
                  >
                    <span>{m.label}</span>
                    <span className="text-[10px] text-cyan-400 shrink-0">{hubForTargetId(m.id)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
            <div className="hidden lg:block w-36" title="Active Academic Session">
              <CreatableSelect
                storageKey="academic_session"
                schoolId={session.schoolId}
                value={academicSession}
                onChange={(val) => val && setAcademicSession(val)}
                ariaLabel="Academic session"
                placeholder="Session"
                options={[
                  { value: '2024–25', label: 'AY 2024–25' },
                  { value: '2025–26', label: 'AY 2025–26' },
                  { value: '2026–27', label: 'AY 2026–27' },
                ]}
                triggerClassName="h-10 w-full rounded-xl border border-[#264b80] bg-[#091839] px-2.5 text-xs font-semibold text-cyan-300 flex items-center justify-between gap-1"
              />
            </div>

            {/* Quick Actions Dropdown */}
            <div ref={quickRef} className="relative">
              <button
                type="button"
                onClick={() => setQuickOpen((o) => !o)}
                className="erp-btn-primary !px-2 !py-1.5 sm:!px-3 sm:!py-2 text-xs"
                aria-expanded={quickOpen}
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden sm:inline">Quick</span>
              </button>
              <AnimatePresence>
                {quickOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#2b5896] bg-[#081635] shadow-[0_24px_64px_rgba(2,6,20,0.78)] backdrop-blur-xl z-50 p-1.5 space-y-0.5 text-xs"
                  >
                    {[
                      { label: 'Add Student', tab: 'students', icon: Users },
                      { label: 'Add Staff / Teacher', tab: 'staff', icon: UserPlus, openAddStaff: true },
                      { label: 'Collect Fees', tab: 'fees', icon: Receipt },
                      { label: 'Bus & Drivers', tab: 'dept_transport', icon: Bus },
                      { label: 'Staff Attendance', tab: 'employee_attendance', icon: UserCheck },
                      { label: 'Funds & Expenses', tab: 'expenses', icon: Wallet },
                    ]
                      .filter((act) => visibleNav.some((n) => n.id === act.tab))
                      .map((act) => {
                      const ActIcon = act.icon;
                      return (
                        <button
                          key={act.tab}
                          type="button"
                          onClick={() => {
                            if (act.openAddStaff) {
                              setStaffDirectoryScope('all');
                              setOpenAddStaffTrigger(true);
                              navigateToTab('staff', 'staff_dashboard');
                            } else {
                              navigateToTab(act.tab);
                            }
                            setQuickOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-[#102652] hover:text-white transition text-left"
                        >
                          <ActIcon className="w-4 h-4 text-cyan-300" />
                          <span>{act.label}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setQuickOpen(false);
                        setNotifOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-[#102652] hover:text-white transition text-left border-t border-[#1c396b] mt-1 pt-2"
                    >
                      <Megaphone className="w-4 h-4 text-violet-300" />
                      <span>Broadcast Alert</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={loadDashboardAndAlerts}
              className="p-1.5 sm:p-2.5 rounded-xl border border-[#264b80] bg-[#0a1b3f] text-slate-300 hover:text-cyan-300"
              title="Refresh data"
              aria-label="Refresh school data"
            >
              <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${loadingDashboard ? 'animate-spin text-cyan-400' : ''}`} />
            </button>

            <NotificationDropdown
              notifications={notifications}
              unreadCount={unreadCount}
              onMarkRead={async (id) => {
                await markNotificationRead(id);
                setNotifications(await listPlatformNotifications(authUser, session.schoolId));
              }}
              onViewAll={() => setNotifOpen(true)}
              formatDate={(n) => new Date(tsToIso(n.createdAt)).toLocaleString('en-IN')}
            />

            <UserProfileMenu
              name={session.name}
              email={session.memberEmail}
              roleLabel={session.roleName}
              theme={theme}
              onToggleTheme={toggleTheme}
              onOpenSettings={() => {
                setSettingsInitialTab('info');
                setSettingsOpen(true);
              }}
              onSwitchPortal={onSwitchPortal}
              onLogout={onLogout}
              extraItems={[
                { label: 'Change My Password', icon: KeyRound, onClick: () => setPwModalOpen(true) },
                { label: 'Platform Support', icon: HelpCircle, onClick: () => setSupportOpen(true) },
              ]}
            />
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 p-2 sm:p-6 max-w-[1600px] w-full mx-auto space-y-2.5 sm:space-y-5 overflow-x-hidden min-w-0">
          {subState.isTrialing && (
            <div className="rounded-xl border border-cyan-500/45 bg-cyan-950/55 px-3.5 sm:px-4 py-3 text-xs text-cyan-100 flex flex-wrap items-center justify-between gap-3 min-w-0">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <AlertTriangle className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                <span className="break-words min-w-0">
                  <b>TRIAL — {Math.max(0, subState.daysLeft ?? 0)} day(s) left:</b> Your {currentSchool?.planName || 'Pro'} trial expires{' '}
                  {subState.endsAtIso ? new Date(subState.endsAtIso).toLocaleDateString('en-IN') : 'soon'}. Pay now to keep using all features.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-100 font-semibold hover:bg-cyan-500/30 shrink-0"
              >
                Pay Plan
              </button>
            </div>
          )}

          {currentSchool && (currentSchool.subscriptionStatus === 'EXPIRED' || currentSchool.subscriptionStatus === 'SUSPENDED' || subState.isExpired || subState.isSuspended) && (
            <div className="rounded-xl border border-amber-500/45 bg-amber-950/60 px-3.5 sm:px-4 py-3 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-3 min-w-0">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span className="break-words min-w-0">
                  <b>Subscription {subState.isSuspended ? 'SUSPENDED' : 'EXPIRED'}:</b> Submit your renewal payment or contact Support to continue.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/45 text-amber-100 font-semibold hover:bg-amber-500/30 shrink-0"
              >
                Renew Plan
              </button>
            </div>
          )}

          {activeTab === 'overview' && relevantAnnouncements.slice(0, 2).map((ann) => (
            <div
              key={ann.id}
              className={`rounded-xl border px-3.5 sm:px-4 py-3 text-xs flex items-start gap-2.5 min-w-0 ${
                ann.severity === 'CRITICAL'
                  ? 'border-rose-500/45 bg-rose-950/60 text-rose-100'
                  : ann.severity === 'WARNING'
                  ? 'border-amber-500/45 bg-amber-950/60 text-amber-100'
                  : 'border-cyan-500/40 bg-cyan-950/50 text-cyan-100'
              }`}
            >
              <Megaphone className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0 flex-1 break-words">
                <p className="font-bold break-words">{ann.title}</p>
                <p className="opacity-90 break-words">{ann.body}</p>
              </div>
            </div>
          ))}

          {loadingModules && !modulesHydrated ? (
            <SkeletonLoader variant="dashboard" />
          ) : !modulesHydrated ? (
            <GlassCard tone="rose" className="max-w-xl mx-auto p-6 sm:p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 mx-auto flex items-center justify-center">
                <LockKeyhole className="w-6 h-6 text-rose-300" />
              </div>
              <h2 className="text-lg font-extrabold text-white">Unable to Verify School Module Access</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {modulesError || 'Entitlement verification failed. Access stays restricted until school module permissions are confirmed.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => refreshEntitlements()}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold"
                >
                  Retry Verification
                </button>
                {onSwitchPortal && (
                  <button type="button" onClick={onSwitchPortal} className="erp-btn-secondary !py-2 text-xs">
                    Back to Super Admin
                  </button>
                )}
              </div>
            </GlassCard>
          ) : isSubscriptionLocked ? (
            <GlassCard tone="rose" className="max-w-xl mx-auto p-6 sm:p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 mx-auto flex items-center justify-center">
                <LockKeyhole className="w-6 h-6 text-rose-300" />
              </div>
              <h2 className="text-lg font-extrabold text-white">
                {subState.isSuspended || currentSchool?.status !== 'ACTIVE'
                  ? 'School Subscription Suspended'
                  : 'Trial or Subscription Expired'}
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Workspace operations for <b>{currentSchool?.name || session.schoolName}</b> are paused until the subscription is renewed or reactivated by the Platform Super Admin.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold"
                >
                  Renew Plan
                </button>
                <button
                  type="button"
                  onClick={() => setSupportOpen(true)}
                  className="erp-btn-secondary !py-2 text-xs"
                >
                  Platform Support
                </button>
                {onSwitchPortal && (
                  <button
                    type="button"
                    onClick={onSwitchPortal}
                    className="erp-btn-secondary !py-2 text-xs"
                  >
                    Back to Super Admin
                  </button>
                )}
                <button
                  type="button"
                  onClick={onLogout}
                  className="px-3.5 py-2 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-200 text-xs font-semibold"
                >
                  Sign Out
                </button>
              </div>
            </GlassCard>
          ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${session.schoolId}:${currentHub?.id || activeTab}`}
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              {(() => {
                if (activeTab === 'overview') return null;
                const hubId = currentHub?.id;
                if (hubId !== 'students_hub' && hubId !== 'hr_hub') return null;
                const byId = new Map(visibleNav.map((n) => [n.id, n]));
                let section: 'students' | 'staff' = 'students';
                let tabs: SegmentedTabItem[] = [];
                if (hubId === 'students_hub') {
                  section = 'students';
                  tabs = [
                    byId.has('students') ? { id: 'students', label: 'All Students', icon: Users, count: summary?.studentsCount } : null,
                    byId.has('admissions') ? { id: 'admissions', label: 'Admissions', icon: UserPlus } : null,
                    byId.has('student_promotion') ? { id: 'student_promotion', label: 'Promotion', icon: Layers } : null,
                    byId.has('transfer_certificate') ? { id: 'transfer_certificate', label: 'TC', icon: FileText } : null,
                    byId.has('fees') ? { id: 'fees', label: 'Student Fees', icon: IndianRupee } : null,
                  ].filter(Boolean) as SegmentedTabItem[];
                } else {
                  section = 'staff';
                  tabs = [
                    byId.has('staff') ? { id: 'staff', label: 'All Staff', icon: Users, count: summary?.staffCount } : null,
                    byId.has('teachers') ? { id: 'teachers', label: 'Teachers', icon: GraduationCap, count: summary?.teachersCount } : null,
                    byId.has('employee_attendance') ? { id: 'employee_attendance', label: 'Staff Attendance', icon: UserCheck } : null,
                    byId.has('monthly_attendance_summary') ? { id: 'monthly_attendance_summary', label: 'Monthly Summary', icon: ClipboardList } : null,
                    activeTab === 'monthly_attendance_detail' && byId.has('monthly_attendance_detail')
                      ? { id: 'monthly_attendance_detail', label: 'Staff Detail', icon: CalendarDays }
                      : null,
                    byId.has('attendance_calendar') ? { id: 'attendance_calendar', label: 'Holidays & Shifts', icon: CalendarDays } : null,
                    byId.has('leave_hr')
                      ? {
                          id: 'leave_hr',
                          label: 'Leaves',
                          icon: Layers,
                          count: (summary?.pendingLeavesCount || 0) + (summary?.pendingOvertimeCount || 0) || undefined,
                        }
                      : null,
                    byId.has('payroll') ? { id: 'payroll', label: 'Salary', icon: Wallet } : null,
                    byId.has('departments') ? { id: 'departments', label: 'Departments', icon: Building2 } : null,
                    byId.has('org_chain') ? { id: 'org_chain', label: 'Hierarchy', icon: Network } : null,
                    byId.has('roles') ? { id: 'roles', label: 'Roles', icon: Shield } : null,
                  ].filter(Boolean) as SegmentedTabItem[];
                }
                if (tabs.length === 0) return null;
                return (
                  <SectionDashboardHeader
                    section={section}
                    summary={summary}
                    tabs={tabs}
                    activeTabId={activeTab}
                    onSelectTab={(id) => navigateToTab(id)}
                    isLandingTab={activeTab === 'students' || activeTab === 'staff' || activeTab === 'fees'}
                  />
                );
              })()}
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${activeTab}:${activeTab === 'students' ? studentStatusFilter : ''}:${activeTab === 'staff' ? staffDirectoryScope : ''}`}
                  initial={prefersReduced ? false : { opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                >
              {activeTab === 'overview' && (
                loadingDashboard && !summary ? (
                  <SkeletonLoader variant="dashboard" />
                ) : (
                  <SchoolDashboardView
                    summary={summary}
                    school={currentSchool}
                    academicSession={academicSession}
                    adminName={session.name}
                    theme={theme}
                    onNavigate={(tab) => navigateToTab(tab)}
                    onUploadQuickDocument={handleQuickDocUpload}
                    onDownloadDocument={handleDownloadQuickDoc}
                    onOpenPaymentModal={() => setPaymentModalOpen(true)}
                    onPopulateSchoolData={handlePopulateSchoolData}
                    populatingData={populatingSchoolData}
                    onQuickAddStaff={() => {
                      setStaffDirectoryScope('all');
                      setOpenAddStaffTrigger(true);
                      navigateToTab('staff', 'staff_dashboard');
                    }}
                    onOpenSettings={(tab) => {
                      setSettingsInitialTab(tab || 'info');
                      setSettingsOpen(true);
                    }}
                  />
                )
              )}
              {activeTab === 'students' && visibleNav.some((n) => n.id === 'students') && (
                <StudentsView
                  session={session}
                  authUser={authUser}
                  notify={notify}
                  initialStatusFilter={studentStatusFilter}
                  onOpenPromotion={
                    hasAccess('students', 'edit') ? () => navigateToTab('student_promotion', 'student_promotion') : undefined
                  }
                  onOpenTcPage={(st) => {
                    setTcPreselectedStudent(st || null);
                    navigateToTab('transfer_certificate', 'transfer_certificate');
                  }}
                />
              )}
              {activeTab === 'student_promotion' && visibleNav.some((n) => n.id === 'student_promotion') && (
                <StudentPromotionPage
                  session={session}
                  authUser={authUser}
                  notify={notify}
                  onBackToStudents={() => navigateToTab('students', 'student_dashboard')}
                />
              )}
              {activeTab === 'transfer_certificate' && visibleNav.some((n) => n.id === 'transfer_certificate') && (
                <TransferCertificatePage
                  session={session}
                  authUser={authUser}
                  school={currentSchool}
                  notify={notify}
                  preselectedStudent={tcPreselectedStudent}
                  onClearPreselectedStudent={() => setTcPreselectedStudent(null)}
                  onBackToStudents={() => navigateToTab('students', 'student_dashboard')}
                />
              )}
              {activeTab === 'admissions' && visibleNav.some((n) => n.id === 'admissions') && (
                <AdmissionsView session={session} authUser={authUser} notify={notify} />
              )}
              {activeTab === 'attendance_calendar' && visibleNav.some((n) => n.id === 'attendance_calendar') && (
                <AttendanceCalendarPage
                  session={session}
                  authUser={authUser}
                  notify={notify}
                  showModuleNav={false}
                  onNavigate={(tab) => navigateToTab(tab)}
                />
              )}
              {activeTab === 'employee_attendance' && visibleNav.some((n) => n.id === 'employee_attendance') && (
                <EmployeeAttendancePage
                  session={session}
                  authUser={authUser}
                  notify={notify}
                  showModuleNav={false}
                  onNavigate={(tab) => navigateToTab(tab)}
                  onOpenEmployeeDetail={(employeeId, year, month) => {
                    setAttendanceDetailTarget({ employeeId, year, month });
                    navigateToTab('monthly_attendance_detail');
                  }}
                />
              )}
              {activeTab === 'monthly_attendance_summary' &&
                visibleNav.some((n) => n.id === 'monthly_attendance_summary') && (
                  <MonthlyAttendanceSummaryPage
                    session={session}
                    authUser={authUser}
                    notify={notify}
                    showModuleNav={false}
                    onNavigate={(tab) => navigateToTab(tab)}
                    onOpenPayroll={
                      visibleNav.some((n) => n.id === 'payroll') ? () => navigateToTab('payroll') : undefined
                    }
                    onOpenEmployeeDetail={(employeeId, year, month) => {
                      setAttendanceDetailTarget({ employeeId, year, month });
                      navigateToTab('monthly_attendance_detail');
                    }}
                  />
                )}
              {activeTab === 'monthly_attendance_detail' &&
                visibleNav.some((n) => n.id === 'monthly_attendance_detail') && (
                  <MonthlyAttendanceDetailPage
                    session={session}
                    authUser={authUser}
                    notify={notify}
                    showModuleNav={false}
                    initialEmployeeId={attendanceDetailTarget?.employeeId}
                    initialYear={attendanceDetailTarget?.year}
                    initialMonth={attendanceDetailTarget?.month}
                    onNavigate={(tab) => navigateToTab(tab)}
                    onNavigateDashboard={() => navigateToTab('overview')}
                    onBackToMonthlySummary={() => navigateToTab('monthly_attendance_summary')}
                  />
                )}
              {activeTab === 'teachers' && visibleNav.some((n) => n.id === 'teachers') && (
                <StaffView
                  key="teachers"
                  directoryScope="teachers"
                  session={session}
                  authUser={authUser}
                  notify={notify}
                  startInAddMode={openAddStaffTrigger}
                  onConsumedAddTrigger={() => setOpenAddStaffTrigger(false)}
                />
              )}
              {activeTab === 'staff' && visibleNav.some((n) => n.id === 'staff') && (
                <StaffView
                  key={`staff-${staffDirectoryScope}`}
                  directoryScope={staffDirectoryScope}
                  session={session}
                  authUser={authUser}
                  notify={notify}
                  startInAddMode={openAddStaffTrigger}
                  onConsumedAddTrigger={() => setOpenAddStaffTrigger(false)}
                />
              )}
              {activeTab === 'roles' && visibleNav.some((n) => n.id === 'roles') && (
                <RolesMatrixView session={session} authUser={authUser} notify={notify} />
              )}
              {activeTab === 'departments' && visibleNav.some((n) => n.id === 'departments') && (
                <DepartmentsView session={session} authUser={authUser} notify={notify} />
              )}
              {activeTab === 'leave_hr' && visibleNav.some((n) => n.id === 'leave_hr') && (
                <LeaveHrView session={session} authUser={authUser} notify={notify} />
              )}
              {activeTab === 'org_chain' && visibleNav.some((n) => n.id === 'org_chain') && (
                <OrgChainView session={session} authUser={authUser} notify={notify} />
              )}
              {activeTab === 'fees' && visibleNav.some((n) => n.id === 'fees') && (
                <FeesView
                  session={session}
                  authUser={authUser}
                  notify={notify}
                  title={activeNavKey === 'student_fees' ? 'Student Fees' : undefined}
                />
              )}
              {activeTab === 'payroll' && visibleNav.some((n) => n.id === 'payroll') && (
                <PayrollView session={session} authUser={authUser} notify={notify} />
              )}
              {activeTab === 'expenses' && visibleNav.some((n) => n.id === 'expenses') && (
                <ExpensesFundsView session={session} authUser={authUser} notify={notify} />
              )}
              {activeTab === 'excel_import' && visibleNav.some((n) => n.id === 'excel_import') && (
                <ExcelImportView session={session} authUser={authUser} notify={notify} />
              )}
              {activeTab === 'dept_transport' && visibleNav.some((n) => n.id === 'dept_transport') && (
                <TransportView session={session} authUser={authUser} notify={notify} onNavigate={(t) => navigateToTab(t)} />
              )}
              {activeTab === 'dept_hostel' && visibleNav.some((n) => n.id === 'dept_hostel') && (
                <div className="space-y-4">
                  <SegmentedTabBar
                    ariaLabel="Hostel and mess"
                    activeId={hostelSectionTab}
                    onChange={(id) => setHostelSectionTab(id as 'hostel' | 'mess')}
                    tabs={[
                      { id: 'hostel', label: 'Hostel', icon: BedDouble },
                      { id: 'mess', label: 'Mess & Kitchen', icon: Utensils, hidden: !isModuleEnabled('mess') && !isModuleEnabled('hostel') },
                    ]}
                  />
                  {hostelSectionTab === 'hostel' ? (
                    <HostelView session={session} authUser={authUser} notify={notify} />
                  ) : (
                    <MessView session={session} authUser={authUser} notify={notify} onNavigate={(t) => navigateToTab(t)} />
                  )}
                </div>
              )}
              {activeTab === 'dept_academics' && visibleNav.some((n) => n.id === 'dept_academics') && (
                <ExecutiveDeptSummariesView session={session} authUser={authUser} mode="academics" notify={notify} onNavigate={(t) => navigateToTab(t)} />
              )}
              {activeTab === 'dept_inventory' && visibleNav.some((n) => n.id === 'dept_inventory') && (
                <InventoryVendorsView session={session} authUser={authUser} notify={notify} />
              )}
              {activeTab === 'custom_fields' && visibleNav.some((n) => n.id === 'custom_fields') && (
                <CustomFieldsView session={session} authUser={authUser} notify={notify} />
              )}
              {activeTab === 'documents' && visibleNav.some((n) => n.id === 'documents') && (
                <DocumentsView
                  session={session}
                  authUser={authUser}
                  notify={notify}
                  initialCategoryFilter={docCategoryFilter}
                  title={docCategoryFilter === 'student' ? 'Student Documents' : undefined}
                />
              )}
              {activeTab === 'calendar' && visibleNav.some((n) => n.id === 'calendar') && (
                <CalendarView session={session} authUser={authUser} notify={notify} />
              )}
              {activeTab === 'reports' && visibleNav.some((n) => n.id === 'reports') && (
                <ReportsAuditView
                  session={session}
                  authUser={authUser}
                  initialEntityFilter={reportEntityFilter}
                  title={reportEntityFilter === 'student' ? 'Student Reports & Audit' : undefined}
                />
              )}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </AnimatePresence>
          )}
        </main>
      </div>

      {/* Notifications & Announcements Modal */}
      <Modal
        open={notifOpen}
        title="School Notifications & Announcements"
        subtitle={session.schoolName}
        onClose={() => setNotifOpen(false)}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <form onSubmit={handlePublishAnnouncement} className="rounded-xl border border-[#244a82] bg-[#081530] p-3.5 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-400">Broadcast School Announcement</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                required
                placeholder="Announcement Title"
                value={announceForm.title}
                onChange={(e) => setAnnounceForm({ ...announceForm, title: e.target.value })}
                className="erp-input sm:col-span-2"
              />
              <CreatableSelect
                storageKey="announcement_category"
                schoolId={session.schoolId}
                value={announceForm.category}
                onChange={(val) => setAnnounceForm({ ...announceForm, category: val || 'ANNOUNCEMENT' })}
                placeholder="Category"
                options={[
                  { value: 'ANNOUNCEMENT', label: 'General' },
                  { value: 'FEE_REMINDER', label: 'Fee Reminder' },
                  { value: 'HOLIDAY', label: 'Holiday' },
                ]}
              />
            </div>
            <textarea
              required
              rows={2}
              placeholder="Write message for school staff & members…"
              value={announceForm.body}
              onChange={(e) => setAnnounceForm({ ...announceForm, body: e.target.value })}
              className="w-full rounded-xl border border-[#284f86] bg-[#061128] p-2.5 text-sm text-white"
            />
            <div className="flex justify-end">
              <button type="submit" className="erp-btn-primary">
                <Send className="w-3.5 h-3.5" /> Send Notification
              </button>
            </div>
          </form>

          <div className="space-y-2.5 max-h-[340px] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No notifications recorded for this school yet.</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                    n.readAt ? 'border-[#1d3a6b] bg-[#08142e]/60' : 'border-cyan-500/40 bg-[#0b1f48]/90'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">{n.title}</span>
                      <StatusBadge status={n.category} />
                    </div>
                    <p className="text-xs text-slate-300">{n.body}</p>
                    <p className="text-[11px] text-slate-400">{new Date(tsToIso(n.createdAt)).toLocaleString('en-IN')}</p>
                  </div>
                  {!n.readAt && (
                    <button
                      type="button"
                      onClick={async () => {
                        await markNotificationRead(n.id);
                        setNotifications(await listPlatformNotifications(authUser, session.schoolId));
                      }}
                      className="erp-btn-secondary text-xs !py-1 !px-2.5 shrink-0"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark Read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* Subscription Payment Modal — Strictly Super Admin Plans (Read-Only, Unselected by Default) */}
      <Modal
        open={paymentModalOpen}
        title="Pay Subscription Plan"
        subtitle="Select a plan published by Super Admin & submit payment reference"
        onClose={() => setPaymentModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmitSubscriptionPayment} className="space-y-3">
          {loadingPlans ? (
            <p className="text-xs text-cyan-300">Loading plans from Super Admin…</p>
          ) : availablePlans.length === 0 ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 p-3 text-xs text-amber-200">
              No active plans have been published by Super Admin yet. Please contact support.
            </div>
          ) : null}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs text-slate-300 space-y-1">
              <span>Plan *</span>
              <select
                required
                className="erp-input"
                value={subPayForm.planName}
                onChange={(e) => {
                  const nextPlan = e.target.value;
                  const matchingCycles = availablePlans.filter((p) => p.name === nextPlan);
                  const stillValidCycle = matchingCycles.find((p) => p.billingCycle === subPayForm.billingCycle);
                  const nextCycle = stillValidCycle ? stillValidCycle.billingCycle : '';
                  const matchedPlan = matchingCycles.find((p) => p.billingCycle === nextCycle);
                  const netPrice = matchedPlan
                    ? Math.round(Number(matchedPlan.price || 0) * (1 - Number(matchedPlan.discountPercent || 0) / 100))
                    : '';
                  setSubPayForm({
                    ...subPayForm,
                    planName: nextPlan,
                    billingCycle: nextCycle,
                    amount: netPrice !== '' ? String(netPrice) : '',
                  });
                }}
              >
                <option value="">-- Select Plan --</option>
                {superAdminPlanNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>Billing Cycle *</span>
              <select
                required
                className="erp-input"
                value={subPayForm.billingCycle}
                onChange={(e) => {
                  const nextCycle = e.target.value;
                  const matched = availablePlans.find(
                    (p) => (!subPayForm.planName || p.name === subPayForm.planName) && p.billingCycle === nextCycle,
                  );
                  const netPrice = matched
                    ? Math.round(Number(matched.price || 0) * (1 - Number(matched.discountPercent || 0) / 100))
                    : '';
                  setSubPayForm({
                    ...subPayForm,
                    planName: subPayForm.planName || matched?.name || '',
                    billingCycle: nextCycle,
                    amount: netPrice !== '' ? String(netPrice) : '',
                  });
                }}
              >
                <option value="">-- Select Billing Cycle --</option>
                {superAdminBillingCycles.map((cycle) => (
                  <option key={cycle} value={cycle}>
                    {cycle}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>Payable Amount (INR)</span>
              <input
                readOnly
                type="text"
                placeholder="Select plan & cycle"
                className="erp-input opacity-90 cursor-not-allowed tabular-nums font-semibold"
                value={subPayForm.amount ? `₹${Number(subPayForm.amount).toLocaleString('en-IN')}` : ''}
              />
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>Payment Mode</span>
              <select
                className="erp-input"
                value={subPayForm.paymentMode}
                onChange={(e) => setSubPayForm({ ...subPayForm, paymentMode: e.target.value })}
              >
                <option value="UPI">UPI</option>
                <option value="NEFT">NEFT / RTGS</option>
                <option value="IMPS">IMPS</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </label>
          </div>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>UTR / Transaction Reference *</span>
            <input required placeholder="Enter bank UTR number" className="erp-input" value={subPayForm.utr} onChange={(e) => setSubPayForm({ ...subPayForm, utr: e.target.value })} />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Remarks</span>
            <input placeholder="Optional note for platform billing team" className="erp-input" value={subPayForm.remarks} onChange={(e) => setSubPayForm({ ...subPayForm, remarks: e.target.value })} />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPaymentModalOpen(false)} className="erp-btn-secondary">Cancel</button>
            <button
              type="submit"
              disabled={!subPayForm.planName || !subPayForm.billingCycle || !Number(subPayForm.amount)}
              className="erp-btn-primary disabled:opacity-50"
            >
              <CreditCard className="w-4 h-4" /> Submit Payment
            </button>
          </div>
        </form>
      </Modal>

      {/* School Settings & Document Formats Modal */}
      <SchoolSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        session={session}
        authUser={authUser}
        schoolForm={schoolForm}
        setSchoolForm={setSchoolForm}
        onSaveSchoolProfile={saveSchoolProfileData}
        savingProfile={savingSettings}
        enabledModules={enabledModules}
        notify={notify}
        initialTab={settingsInitialTab}
        canEditProfile
      />

      {/* Platform Support Tickets Modal */}
      <Modal
        open={supportOpen}
        title="Platform Support & Helpdesk"
        subtitle={`${session.schoolName} · Direct to Super Admin`}
        onClose={() => setSupportOpen(false)}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <form onSubmit={handleSubmitSupportTicket} className="rounded-xl border border-[#244a82] bg-[#081530] p-3.5 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-400">Raise New Support Ticket</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                required
                placeholder="Subject (e.g. Plan upgrade, UTR check)"
                value={ticketForm.subject}
                onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                className="erp-input sm:col-span-3"
              />
              <div className="sm:col-span-2">
                <CreatableSelect
                  storageKey="ticket_category"
                  schoolId={session.schoolId}
                  value={ticketForm.category}
                  onChange={(val) => setTicketForm({ ...ticketForm, category: val || 'Technical Issue' })}
                  options={[
                    'Billing & Subscription',
                    'Account & Credentials',
                    'Module Configuration',
                    'Technical Issue',
                  ]}
                />
              </div>
              <CreatableSelect
                storageKey="ticket_priority"
                schoolId={session.schoolId}
                value={ticketForm.priority}
                onChange={(val) => setTicketForm({ ...ticketForm, priority: (val || 'MEDIUM') as SupportTicket['priority'] })}
                options={[
                  { value: 'LOW', label: 'Low Priority' },
                  { value: 'MEDIUM', label: 'Medium Priority' },
                  { value: 'HIGH', label: 'High Priority' },
                  { value: 'URGENT', label: 'Urgent' },
                ]}
              />
            </div>
            <textarea
              required
              rows={3}
              placeholder="Describe your request or issue…"
              value={ticketForm.description}
              onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
              className="w-full rounded-xl border border-[#284f86] bg-[#061128] p-2.5 text-sm text-white"
            />
            <div className="flex justify-end">
              <button type="submit" disabled={supportBusy} className="erp-btn-primary">
                <Send className="w-3.5 h-3.5" /> {supportBusy ? 'Submitting…' : 'Submit Ticket'}
              </button>
            </div>
          </form>

          <div className="space-y-2.5 max-h-[300px] overflow-y-auto">
            {tickets.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-5">No support tickets submitted by this school yet.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="rounded-xl border border-[#1f4276] bg-[#08142e]/85 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{t.subject}</span>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={t.priority} />
                      <StatusBadge status={t.status} />
                    </div>
                  </div>
                  <p className="text-xs text-slate-300">{t.description}</p>
                  {t.resolutionSummary && (
                    <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/35 px-2.5 py-1.5 text-xs text-emerald-200">
                      <b>Platform Response:</b> {t.resolutionSummary}
                    </div>
                  )}
                  <p className="text-[10px] text-slate-400">
                    {t.category} · {new Date(tsToIso(t.createdAt)).toLocaleString('en-IN')}
                    {t.assignedTo ? ` · Assigned: ${t.assignedTo}` : ''}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={pwModalOpen}
        title="Change My Password"
        subtitle={session.memberEmail}
        onClose={() => {
          setPwModalOpen(false);
          setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        }}
        maxWidth="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (pwForm.newPassword.length < 6) {
              notify('New password must be at least 6 characters.', 'error');
              return;
            }
            if (pwForm.newPassword !== pwForm.confirmPassword) {
              notify('New passwords do not match.', 'error');
              return;
            }
            setPwBusy(true);
            try {
              await changeMyPassword(authUser, pwForm.currentPassword, pwForm.newPassword, session.schoolId);
              setPwModalOpen(false);
              setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
              notify('Your password has been updated.');
            } catch (err: any) {
              notify(err?.message || 'Unable to change password.', 'error');
            } finally {
              setPwBusy(false);
            }
          }}
          className="space-y-3"
        >
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Current Password *</span>
            <input
              type="password"
              required
              className="erp-input"
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>New Password (min 6 chars) *</span>
            <input
              type="password"
              required
              minLength={6}
              className="erp-input"
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Confirm New Password *</span>
            <input
              type="password"
              required
              minLength={6}
              className="erp-input"
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPwModalOpen(false)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={pwBusy} className="erp-btn-primary">
              {pwBusy ? 'Updating…' : 'Update Password'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={pwModalOpen}
        title="Change My Password"
        subtitle={session.memberEmail}
        onClose={() => {
          setPwModalOpen(false);
          setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        }}
        maxWidth="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (pwForm.newPassword.length < 6) {
              notify('New password must be at least 6 characters.', 'error');
              return;
            }
            if (pwForm.newPassword !== pwForm.confirmPassword) {
              notify('New passwords do not match.', 'error');
              return;
            }
            setPwBusy(true);
            try {
              await changeMyPassword(authUser, pwForm.currentPassword, pwForm.newPassword, session.schoolId);
              setPwModalOpen(false);
              setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
              notify('Your password has been updated.');
            } catch (err: any) {
              notify(err?.message || 'Unable to change password.', 'error');
            } finally {
              setPwBusy(false);
            }
          }}
          className="space-y-3"
        >
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Current Password *</span>
            <input
              type="password"
              required
              className="erp-input"
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>New Password (min 6 chars) *</span>
            <input
              type="password"
              required
              minLength={6}
              className="erp-input"
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Confirm New Password *</span>
            <input
              type="password"
              required
              minLength={6}
              className="erp-input"
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPwModalOpen(false)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={pwBusy} className="erp-btn-primary">
              {pwBusy ? 'Updating…' : 'Update Password'}
            </button>
          </div>
        </form>
      </Modal>

      {toast && <FeedbackToast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}
