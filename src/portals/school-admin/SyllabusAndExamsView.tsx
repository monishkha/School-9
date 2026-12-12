import React, { useEffect, useMemo, useState } from 'react';
import type { User } from '../../lib/authTypes';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  Trophy,
} from 'lucide-react';
import {
  createSchoolRecord,
  deleteSchoolRecord,
  listSchoolSubcollection,
  updateSchoolRecord,
} from '../../lib/erpDb';
import type { PortalSession, SchoolEntityDoc } from '../../lib/types';
import { formatDateIN } from '../../lib/dateFormat';
import { useSchoolModules } from '../../lib/ModuleAccessContext';
import {
  ConfirmDialog,
  CreatableSelect,
  EmptyState,
  ExportMenu,
  IndianDateInput,
  KebabActionMenu,
  Modal,
  SearchableSelect,
  SkeletonLoader,
  StatusBadge,
} from '../../components/UiPrimitives';

interface MarkEntry {
  studentId: string;
  studentName: string;
  fatherName?: string;
  rollNo?: string;
  marksObtained: string;
  absent: boolean;
  remarks: string;
}

const DEFAULT_TEST_TYPES = [
  'Unit Test 1',
  'Unit Test 2',
  'Unit Test 3',
  'Weekly Test',
  'Monthly Test',
  'Class Test',
  'Half-Yearly Exam',
  'Pre-Board Exam',
  'Annual Exam',
  'Practical / Oral',
];

function computeGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 33) return 'D';
  return 'F';
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function SyllabusAndExamsView({
  session,
  authUser,
  notify,
  initialTab = 'syllabus',
  restrictedClassIds,
  teacherStaffId,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
  initialTab?: 'syllabus' | 'exams';
  restrictedClassIds?: string[];
  teacherStaffId?: string;
}) {
  const { isSubcollectionEnabled, hasAccess, actorPermissions } = useSchoolModules();
  const isAdmin =
    session.roleKey === 'school_admin' ||
    session.roleKey === 'principal' ||
    session.permissions.includes('*') ||
    actorPermissions.includes('*');
  const isTeacher =
    session.roleKey === 'teacher' || String(session.roleName || '').toLowerCase().includes('teacher');
  const canEdit =
    isAdmin ||
    isTeacher ||
    hasAccess('academics', 'create') ||
    hasAccess('academics', 'edit') ||
    hasAccess('classes', 'edit');
  const canDelete = isAdmin || hasAccess('academics', 'delete');

  const [tab, setTab] = useState<'syllabus' | 'exams'>(initialTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [classes, setClasses] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [subjects, setSubjects] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [staff, setStaff] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [students, setStudents] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [syllabusRows, setSyllabusRows] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [examRows, setExamRows] = useState<Array<SchoolEntityDoc<any>>>([]);

  // Shared filters
  const [classFilter, setClassFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [teacherFilter, setTeacherFilter] = useState('');
  const [search, setSearch] = useState('');

  // Syllabus modal state
  const [syllabusModalOpen, setSyllabusModalOpen] = useState(false);
  const [editingSyllabus, setEditingSyllabus] = useState<SchoolEntityDoc<any> | null>(null);
  const [sylForm, setSylForm] = useState({
    classId: '',
    subjectName: '',
    teacherId: '',
    totalLessons: '10',
    completedLessons: '0',
    currentTopic: '',
    lastUpdatedDate: new Date().toISOString().slice(0, 10),
    remarks: '',
  });

  // Exam create/edit modal state
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<SchoolEntityDoc<any> | null>(null);
  const [examForm, setExamForm] = useState({
    testName: '',
    testType: 'Unit Test 1',
    testDate: new Date().toISOString().slice(0, 10),
    classId: '',
    subjectName: '',
    teacherId: '',
    maxMarks: '50',
    remarks: '',
  });

  // Marks entry / view modal
  const [marksExam, setMarksExam] = useState<SchoolEntityDoc<any> | null>(null);
  const [marksDraft, setMarksDraft] = useState<MarkEntry[]>([]);
  const [marksSearch, setMarksSearch] = useState('');

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<{
    subcollection: 'syllabus_progress' | 'exam_marks';
    doc: SchoolEntityDoc<any>;
    label: string;
  } | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  async function loadAll() {
    setLoading(true);
    try {
      const [cl, su, sf, st, sy, ex] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'classes', authUser).catch(() => []),
        listSchoolSubcollection(session.schoolId, 'subjects', authUser).catch(() => []),
        listSchoolSubcollection(session.schoolId, 'staff', authUser).catch(() => []),
        isSubcollectionEnabled('students')
          ? listSchoolSubcollection(session.schoolId, 'students', authUser).catch(() => [])
          : Promise.resolve([]),
        listSchoolSubcollection(session.schoolId, 'syllabus_progress', authUser).catch(() => []),
        listSchoolSubcollection(session.schoolId, 'exam_marks', authUser).catch(() => []),
      ]);
      setClasses(cl);
      setSubjects(su);
      setStaff(sf.filter((s) => s.status === 'ACTIVE'));
      setStudents(st.filter((s) => s.status !== 'ARCHIVED' && s.status !== 'TRANSFERRED'));
      setSyllabusRows(sy);
      setExamRows(ex);
    } catch (err: any) {
      notify(err?.message || 'Unable to load syllabus and exam records.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [session.schoolId]);

  const currentTeacherDoc = useMemo(() => {
    if (teacherStaffId) {
      const found = staff.find((s) => s.id === teacherStaffId);
      if (found) return found;
    }
    const email = (authUser.email || '').trim().toLowerCase();
    return staff.find((s) => String(s.payload?.email || s.userEmail || '').trim().toLowerCase() === email) || null;
  }, [staff, teacherStaffId, authUser.email]);

  const restrictedSet = useMemo(
    () => (restrictedClassIds && restrictedClassIds.length > 0 ? new Set(restrictedClassIds) : null),
    [restrictedClassIds],
  );

  const visibleClasses = useMemo(() => {
    if (!restrictedSet || isAdmin) return classes;
    return classes.filter((c) => restrictedSet.has(c.id));
  }, [classes, restrictedSet, isAdmin]);

  const classLabelById = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach((c) => {
      const nm = `${c.payload?.name || 'Class'}${c.payload?.section ? ` - ${c.payload.section}` : ''}`;
      map.set(c.id, nm);
    });
    return map;
  }, [classes]);

  const teacherOptions = useMemo(
    () =>
      staff
        .filter((s) => {
          const rk = String(s.payload?.roleKey || '').toLowerCase();
          const rn = String(s.payload?.roleName || s.payload?.designation || '').toLowerCase();
          return rk === 'teacher' || rn.includes('teacher') || rn.includes('faculty') || rn.includes('hod') || rn.includes('principal');
        })
        .map((s) => ({ value: s.id, label: s.payload?.name || s.userEmail || s.id })),
    [staff],
  );

  const subjectPresetOptions = useMemo(() => {
    const names = new Set<string>();
    subjects.forEach((s) => {
      if (s.payload?.name) names.add(String(s.payload.name).trim());
    });
    syllabusRows.forEach((r) => {
      if (r.payload?.subjectName) names.add(String(r.payload.subjectName).trim());
    });
    examRows.forEach((r) => {
      if (r.payload?.subjectName) names.add(String(r.payload.subjectName).trim());
    });
    ['Mathematics', 'Science', 'English', 'Hindi', 'Social Science', 'Computer Science', 'Physics', 'Chemistry', 'Biology'].forEach((n) =>
      names.add(n),
    );
    return Array.from(names).sort();
  }, [subjects, syllabusRows, examRows]);

  const filteredSyllabus = useMemo(() => {
    const q = search.trim().toLowerCase();
    return syllabusRows
      .filter((r) => {
        const p = r.payload || {};
        if (restrictedSet && !isAdmin && p.classId && !restrictedSet.has(p.classId)) {
          if (!currentTeacherDoc || p.teacherId !== currentTeacherDoc.id) return false;
        }
        if (classFilter && p.classId !== classFilter) return false;
        if (subjectFilter && String(p.subjectName || '').toLowerCase() !== subjectFilter.toLowerCase()) return false;
        if (teacherFilter && p.teacherId !== teacherFilter) return false;
        if (!q) return true;
        return (
          String(p.subjectName || '').toLowerCase().includes(q) ||
          String(p.className || '').toLowerCase().includes(q) ||
          String(p.teacherName || '').toLowerCase().includes(q) ||
          String(p.currentTopic || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => String(b.payload?.lastUpdatedDate || '').localeCompare(String(a.payload?.lastUpdatedDate || '')));
  }, [syllabusRows, restrictedSet, isAdmin, currentTeacherDoc, classFilter, subjectFilter, teacherFilter, search]);

  const syllabusStats = useMemo(() => {
    const totalLessons = filteredSyllabus.reduce((s, r) => s + Math.max(0, Number(r.payload?.totalLessons || 0)), 0);
    const completedLessons = filteredSyllabus.reduce(
      (s, r) => s + Math.min(Math.max(0, Number(r.payload?.totalLessons || 0)), Math.max(0, Number(r.payload?.completedLessons || 0))),
      0,
    );
    const pct = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
    return {
      subjectsTracked: filteredSyllabus.length,
      totalLessons,
      completedLessons,
      remainingLessons: Math.max(0, totalLessons - completedLessons),
      pct,
    };
  }, [filteredSyllabus]);

  const filteredExams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return examRows
      .filter((r) => {
        const p = r.payload || {};
        if (restrictedSet && !isAdmin && p.classId && !restrictedSet.has(p.classId)) {
          if (!currentTeacherDoc || p.teacherId !== currentTeacherDoc.id) return false;
        }
        if (classFilter && p.classId !== classFilter) return false;
        if (subjectFilter && String(p.subjectName || '').toLowerCase() !== subjectFilter.toLowerCase()) return false;
        if (teacherFilter && p.teacherId !== teacherFilter) return false;
        if (!q) return true;
        return (
          String(p.testName || '').toLowerCase().includes(q) ||
          String(p.testType || '').toLowerCase().includes(q) ||
          String(p.subjectName || '').toLowerCase().includes(q) ||
          String(p.className || '').toLowerCase().includes(q) ||
          String(p.teacherName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => String(b.payload?.testDate || '').localeCompare(String(a.payload?.testDate || '')));
  }, [examRows, restrictedSet, isAdmin, currentTeacherDoc, classFilter, subjectFilter, teacherFilter, search]);

  // --- Syllabus CRUD ---
  function openCreateSyllabus() {
    setEditingSyllabus(null);
    setSylForm({
      classId: classFilter || visibleClasses[0]?.id || '',
      subjectName: subjectFilter || '',
      teacherId: currentTeacherDoc?.id || teacherFilter || '',
      totalLessons: '10',
      completedLessons: '0',
      currentTopic: '',
      lastUpdatedDate: new Date().toISOString().slice(0, 10),
      remarks: '',
    });
    setSyllabusModalOpen(true);
  }

  function openEditSyllabus(doc: SchoolEntityDoc<any>) {
    const p = doc.payload || {};
    setEditingSyllabus(doc);
    setSylForm({
      classId: p.classId || '',
      subjectName: p.subjectName || '',
      teacherId: p.teacherId || '',
      totalLessons: String(p.totalLessons ?? 10),
      completedLessons: String(p.completedLessons ?? 0),
      currentTopic: p.currentTopic || '',
      lastUpdatedDate: p.lastUpdatedDate || new Date().toISOString().slice(0, 10),
      remarks: p.remarks || '',
    });
    setSyllabusModalOpen(true);
  }

  async function saveSyllabus(e: React.FormEvent) {
    e.preventDefault();
    if (!sylForm.classId || !sylForm.subjectName.trim()) {
      notify('Please select a class and subject.', 'error');
      return;
    }
    const total = Math.max(1, Math.round(Number(sylForm.totalLessons) || 1));
    const completed = Math.min(total, Math.max(0, Math.round(Number(sylForm.completedLessons) || 0)));
    const status = completed >= total ? 'COMPLETED' : completed > 0 ? 'IN_PROGRESS' : 'NOT_STARTED';
    const chosenTeacher = staff.find((s) => s.id === sylForm.teacherId);
    const payload = {
      classId: sylForm.classId,
      className: classLabelById.get(sylForm.classId) || 'Class',
      subjectName: sylForm.subjectName.trim(),
      teacherId: chosenTeacher?.id || currentTeacherDoc?.id || '',
      teacherName: chosenTeacher?.payload?.name || currentTeacherDoc?.payload?.name || authUser.displayName || authUser.email || 'Teacher',
      totalLessons: total,
      completedLessons: completed,
      currentTopic: sylForm.currentTopic.trim(),
      lastUpdatedDate: sylForm.lastUpdatedDate || new Date().toISOString().slice(0, 10),
      remarks: sylForm.remarks.trim(),
    };

    setBusy(true);
    try {
      if (editingSyllabus) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'syllabus_progress',
          docId: editingSyllabus.id,
          fullPayload: payload,
          status,
          authUser,
        });
        notify('Syllabus progress updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'syllabus_progress',
          recordType: 'syllabus_progress',
          payload,
          status,
          userEmail: authUser.email || null,
          authUser,
        });
        notify('Syllabus tracker added.');
      }
      setSyllabusModalOpen(false);
      await loadAll();
    } catch (err: any) {
      notify(err?.message || 'Unable to save syllabus progress.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function incrementLesson(doc: SchoolEntityDoc<any>) {
    const p = doc.payload || {};
    const total = Math.max(1, Number(p.totalLessons || 1));
    const nextCompleted = Math.min(total, Math.max(0, Number(p.completedLessons || 0)) + 1);
    const nextStatus = nextCompleted >= total ? 'COMPLETED' : 'IN_PROGRESS';
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'syllabus_progress',
        docId: doc.id,
        payloadPatch: {
          completedLessons: nextCompleted,
          lastUpdatedDate: new Date().toISOString().slice(0, 10),
        },
        status: nextStatus,
        authUser,
      });
      notify(`${p.subjectName}: ${nextCompleted}/${total} lessons completed.`);
      await loadAll();
    } catch (err: any) {
      notify(err?.message || 'Unable to increment completed lessons.', 'error');
    } finally {
      setBusy(false);
    }
  }

  // --- Exam / Test CRUD ---
  function openCreateExam() {
    setEditingExam(null);
    setExamForm({
      testName: '',
      testType: 'Unit Test 1',
      testDate: new Date().toISOString().slice(0, 10),
      classId: classFilter || visibleClasses[0]?.id || '',
      subjectName: subjectFilter || '',
      teacherId: currentTeacherDoc?.id || teacherFilter || '',
      maxMarks: '50',
      remarks: '',
    });
    setExamModalOpen(true);
  }

  function openEditExam(doc: SchoolEntityDoc<any>) {
    const p = doc.payload || {};
    setEditingExam(doc);
    setExamForm({
      testName: p.testName || '',
      testType: p.testType || 'Unit Test 1',
      testDate: p.testDate || new Date().toISOString().slice(0, 10),
      classId: p.classId || '',
      subjectName: p.subjectName || '',
      teacherId: p.teacherId || '',
      maxMarks: String(p.maxMarks ?? 50),
      remarks: p.remarks || '',
    });
    setExamModalOpen(true);
  }

  async function saveExam(e: React.FormEvent) {
    e.preventDefault();
    if (!examForm.classId || !examForm.subjectName.trim() || !examForm.testType.trim()) {
      notify('Please select class, subject, and test type.', 'error');
      return;
    }
    const maxMarks = Math.max(1, Number(examForm.maxMarks) || 50);
    const chosenTeacher = staff.find((s) => s.id === examForm.teacherId);
    const className = classLabelById.get(examForm.classId) || 'Class';
    const existingEntries = Array.isArray(editingExam?.payload?.entries) ? editingExam!.payload.entries : [];
    const payload = {
      testName: examForm.testName.trim() || `${examForm.testType.trim()} — ${examForm.subjectName.trim()}`,
      testType: examForm.testType.trim(),
      testDate: examForm.testDate || new Date().toISOString().slice(0, 10),
      classId: examForm.classId,
      className,
      subjectName: examForm.subjectName.trim(),
      teacherId: chosenTeacher?.id || currentTeacherDoc?.id || '',
      teacherName: chosenTeacher?.payload?.name || currentTeacherDoc?.payload?.name || authUser.displayName || authUser.email || 'Teacher',
      maxMarks,
      remarks: examForm.remarks.trim(),
      entries: existingEntries,
    };

    setBusy(true);
    try {
      if (editingExam) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'exam_marks',
          docId: editingExam.id,
          fullPayload: payload,
          authUser,
        });
        notify('Test details updated.');
      } else {
        const created = await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'exam_marks',
          recordType: 'exam_marks',
          payload,
          status: 'PENDING_MARKS',
          userEmail: authUser.email || null,
          authUser,
        });
        notify('Test created. Now enter student marks.');
        setExamModalOpen(false);
        await loadAll();
        if (created) openMarksSheet(created);
        return;
      }
      setExamModalOpen(false);
      await loadAll();
    } catch (err: any) {
      notify(err?.message || 'Unable to save test.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function openMarksSheet(examDoc: SchoolEntityDoc<any>) {
    const p = examDoc.payload || {};
    const savedEntries: MarkEntry[] = Array.isArray(p.entries) ? p.entries : [];
    const savedById = new Map(savedEntries.map((e) => [e.studentId, e]));
    const classStudents = students
      .filter((s) => s.payload?.classId === p.classId)
      .sort((a, b) => {
        const ra = Number(a.payload?.rollNo);
        const rb = Number(b.payload?.rollNo);
        if (!Number.isNaN(ra) && !Number.isNaN(rb) && ra !== rb) return ra - rb;
        return String(a.payload?.name || '').localeCompare(String(b.payload?.name || ''));
      });

    const merged: MarkEntry[] = classStudents.map((st) => {
      const sp = st.payload || {};
      const existing = savedById.get(st.id);
      return {
        studentId: st.id,
        studentName: sp.name || 'Student',
        fatherName: sp.fatherName || sp.guardianName || '',
        rollNo: sp.rollNo || '',
        marksObtained: existing ? String(existing.marksObtained ?? '') : '',
        absent: Boolean(existing?.absent),
        remarks: existing?.remarks || '',
      };
    });

    // Preserve any historical entries for students no longer in the class
    savedEntries.forEach((se) => {
      if (!merged.some((m) => m.studentId === se.studentId)) {
        merged.push({
          studentId: se.studentId,
          studentName: se.studentName || 'Student',
          fatherName: se.fatherName || '',
          rollNo: se.rollNo || '',
          marksObtained: String(se.marksObtained ?? ''),
          absent: Boolean(se.absent),
          remarks: se.remarks || '',
        });
      }
    });

    setMarksSearch('');
    setMarksDraft(merged);
    setMarksExam(examDoc);
  }

  async function saveMarksSheet() {
    if (!marksExam) return;
    const p = marksExam.payload || {};
    const maxMarks = Math.max(1, Number(p.maxMarks || 50));
    for (const row of marksDraft) {
      if (!row.absent && row.marksObtained.trim() !== '') {
        const num = Number(row.marksObtained);
        if (Number.isNaN(num) || num < 0 || num > maxMarks) {
          notify(`Marks for ${row.studentName} must be between 0 and ${maxMarks}.`, 'error');
          return;
        }
      }
    }
    const gradedCount = marksDraft.filter((r) => r.absent || r.marksObtained.trim() !== '').length;
    const status =
      marksDraft.length > 0 && gradedCount === marksDraft.length
        ? 'COMPLETED'
        : gradedCount > 0
        ? 'IN_PROGRESS'
        : 'PENDING_MARKS';

    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'exam_marks',
        docId: marksExam.id,
        payloadPatch: {
          entries: marksDraft,
        },
        status,
        authUser,
      });
      notify(`Saved marks for ${gradedCount} of ${marksDraft.length} student(s).`);
      setMarksExam(null);
      await loadAll();
    } catch (err: any) {
      notify(err?.message || 'Unable to save student marks.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteSchoolRecord({
        schoolId: session.schoolId,
        subcollection: deleteTarget.subcollection,
        docId: deleteTarget.doc.id,
        authUser,
      });
      notify(`${deleteTarget.label} deleted.`);
      setDeleteTarget(null);
      await loadAll();
    } catch (err: any) {
      notify(err?.message || 'Unable to delete record.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const marksSummary = useMemo(() => {
    const maxMarks = Math.max(1, Number(marksExam?.payload?.maxMarks || 50));
    const scored = marksDraft
      .filter((r) => !r.absent && r.marksObtained.trim() !== '' && !Number.isNaN(Number(r.marksObtained)))
      .map((r) => Number(r.marksObtained));
    const absent = marksDraft.filter((r) => r.absent).length;
    const avg = scored.length ? (scored.reduce((a, b) => a + b, 0) / scored.length).toFixed(1) : '—';
    const highest = scored.length ? Math.max(...scored) : '—';
    const passed = scored.filter((m) => (m / maxMarks) * 100 >= 33).length;
    const passPct = scored.length ? `${Math.round((passed / scored.length) * 100)}%` : '—';
    return { appeared: scored.length, absent, avg, highest, passPct };
  }, [marksDraft, marksExam]);

  const visibleMarksRows = useMemo(() => {
    const q = marksSearch.trim().toLowerCase();
    if (!q) return marksDraft;
    return marksDraft.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        (r.fatherName || '').toLowerCase().includes(q) ||
        (r.rollNo || '').toLowerCase().includes(q),
    );
  }, [marksDraft, marksSearch]);

  return (
    <div className="space-y-4">
      {/* Header + Tabs */}
      <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              {tab === 'syllabus' ? (
                <BookOpen className="w-5 h-5 text-cyan-400" />
              ) : (
                <ClipboardCheck className="w-5 h-5 text-indigo-400" />
              )}
              {tab === 'syllabus' ? 'Syllabus & Lesson Progress' : 'Tests & Exam Marks'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAdmin
                ? 'Track teacher-wise chapter completion and student test marks across classes.'
                : 'Update lessons completed per subject and enter student test/exam marks.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#24497d] bg-[#081530] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab('syllabus')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  tab === 'syllabus'
                    ? 'bg-gradient-to-r from-[#0ba7ff] to-[#6d45f5] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" /> Syllabus Progress
              </button>
              <button
                type="button"
                onClick={() => setTab('exams')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  tab === 'exams'
                    ? 'bg-gradient-to-r from-[#0ba7ff] to-[#6d45f5] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" /> Tests &amp; Marks
              </button>
            </div>
            <ExportMenu
              label="Export"
              items={[
                {
                  label: tab === 'syllabus' ? 'Export Syllabus CSV' : 'Export Tests Summary CSV',
                  icon: FileSpreadsheet,
                  iconClassName: 'text-emerald-400',
                  onClick: () => {
                    if (tab === 'syllabus') {
                      downloadCsvFile(
                        'syllabus-progress-report.csv',
                        ['Class', 'Subject', 'Teacher', 'Completed Lessons', 'Total Lessons', 'Completion %', 'Current Topic', 'Last Updated', 'Status'],
                        filteredSyllabus.map((r) => {
                          const p = r.payload || {};
                          const total = Math.max(1, Number(p.totalLessons || 1));
                          const done = Math.min(total, Math.max(0, Number(p.completedLessons || 0)));
                          return [
                            p.className || '',
                            p.subjectName || '',
                            p.teacherName || '',
                            done,
                            total,
                            `${Math.round((done / total) * 100)}%`,
                            p.currentTopic || '',
                            formatDateIN(p.lastUpdatedDate),
                            r.status || 'IN_PROGRESS',
                          ];
                        }),
                      );
                    } else {
                      downloadCsvFile(
                        'exam-tests-summary.csv',
                        ['Test Name', 'Type', 'Date', 'Class', 'Subject', 'Teacher', 'Max Marks', 'Students Graded', 'Average', 'Status'],
                        filteredExams.map((r) => {
                          const p = r.payload || {};
                          const entries: MarkEntry[] = Array.isArray(p.entries) ? p.entries : [];
                          const scored = entries
                            .filter((e) => !e.absent && e.marksObtained !== '' && !Number.isNaN(Number(e.marksObtained)))
                            .map((e) => Number(e.marksObtained));
                          const avg = scored.length ? (scored.reduce((a, b) => a + b, 0) / scored.length).toFixed(1) : '—';
                          return [
                            p.testName || '',
                            p.testType || '',
                            formatDateIN(p.testDate),
                            p.className || '',
                            p.subjectName || '',
                            p.teacherName || '',
                            p.maxMarks ?? 50,
                            entries.filter((e) => e.absent || e.marksObtained !== '').length,
                            avg,
                            r.status || 'PENDING_MARKS',
                          ];
                        }),
                      );
                    }
                  },
                },
              ]}
            />
            {canEdit && (
              <button
                type="button"
                onClick={tab === 'syllabus' ? openCreateSyllabus : openCreateExam}
                className="erp-btn-primary text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {tab === 'syllabus' ? 'Add Subject Syllabus' : 'Create Test / Exam'}
              </button>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3 border-t border-[#1c396b]/80">
          <SearchableSelect
            value={classFilter}
            onChange={setClassFilter}
            placeholder="All Classes"
            emptyOptionLabel="All Classes"
            options={visibleClasses.map((c) => ({
              value: c.id,
              label: `${c.payload?.name || 'Class'}${c.payload?.section ? ` - ${c.payload.section}` : ''}`,
            }))}
          />
          <SearchableSelect
            value={subjectFilter}
            onChange={setSubjectFilter}
            placeholder="All Subjects"
            emptyOptionLabel="All Subjects"
            options={subjectPresetOptions.map((s) => ({ value: s, label: s }))}
          />
          {isAdmin && (
            <SearchableSelect
              value={teacherFilter}
              onChange={setTeacherFilter}
              placeholder="All Teachers"
              emptyOptionLabel="All Teachers"
              options={teacherOptions}
            />
          )}
          <div className={`relative flex items-center ${!isAdmin ? 'sm:col-span-2' : ''}`}>
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'syllabus' ? 'Search subject, topic, teacher…' : 'Search test name, type, subject…'}
              className="erp-input text-xs h-10 !pl-9"
            />
          </div>
        </div>
      </div>

      {/* TAB 1: SYLLABUS PROGRESS */}
      {tab === 'syllabus' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="erp-glass rounded-xl p-3.5">
              <p className="text-[11px] text-slate-400">Subjects Tracked</p>
              <p className="text-xl font-bold text-white tabular-nums mt-0.5">{syllabusStats.subjectsTracked}</p>
            </div>
            <div className="erp-glass-cyan rounded-xl p-3.5">
              <p className="text-[11px] text-cyan-300">Total Lessons</p>
              <p className="text-xl font-bold text-white tabular-nums mt-0.5">{syllabusStats.totalLessons}</p>
            </div>
            <div className="erp-glass-emerald rounded-xl p-3.5">
              <p className="text-[11px] text-emerald-300">Completed Lessons</p>
              <p className="text-xl font-bold text-white tabular-nums mt-0.5">{syllabusStats.completedLessons}</p>
            </div>
            <div className="erp-glass-amber rounded-xl p-3.5">
              <p className="text-[11px] text-amber-300">Overall Completion</p>
              <p className="text-xl font-bold text-white tabular-nums mt-0.5">{syllabusStats.pct}%</p>
            </div>
          </div>

          <div className="erp-glass rounded-2xl p-4 sm:p-5">
            {loading ? (
              <SkeletonLoader variant="table" rows={5} />
            ) : filteredSyllabus.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No syllabus progress entries yet"
                description="Add a class & subject with total lessons so teachers can track completion and admins can view live progress."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#1f3e6e]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#0c2047] border-b border-[#1f3e6e] text-slate-300">
                      <th className="px-3.5 py-3 font-semibold uppercase tracking-wider">Subject &amp; Class</th>
                      <th className="px-3.5 py-3 font-semibold uppercase tracking-wider">Teacher</th>
                      <th className="px-3.5 py-3 font-semibold uppercase tracking-wider min-w-[180px]">Lessons Progress</th>
                      <th className="px-3.5 py-3 font-semibold uppercase tracking-wider">Current Lesson / Topic</th>
                      <th className="px-3.5 py-3 font-semibold uppercase tracking-wider whitespace-nowrap">Updated</th>
                      <th className="px-3.5 py-3 font-semibold uppercase tracking-wider">Status</th>
                      <th className="px-3.5 py-3 font-semibold uppercase tracking-wider text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#173059] bg-[#07132b]/75">
                    {filteredSyllabus.map((doc) => {
                      const p = doc.payload || {};
                      const total = Math.max(1, Number(p.totalLessons || 1));
                      const done = Math.min(total, Math.max(0, Number(p.completedLessons || 0)));
                      const pct = Math.round((done / total) * 100);
                      return (
                        <tr key={doc.id} className="hover:bg-[#0e2349]/65">
                          <td className="px-3.5 py-3">
                            <p className="font-bold text-white text-[13px]">{p.subjectName || 'Subject'}</p>
                            <p className="text-[11px] text-slate-400 mt-0.5">{p.className || classLabelById.get(p.classId) || '—'}</p>
                          </td>
                          <td className="px-3.5 py-3 text-slate-200">{p.teacherName || '—'}</td>
                          <td className="px-3.5 py-3">
                            <div className="flex items-center justify-between text-[11px] mb-1 tabular-nums">
                              <span className="font-semibold text-white">
                                {done} / {total} lessons
                              </span>
                              <span className={pct >= 100 ? 'text-emerald-300 font-bold' : 'text-cyan-300 font-semibold'}>
                                {pct}%
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-700/60 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  pct >= 100 ? 'bg-emerald-500' : pct >= 50 ? 'bg-cyan-500' : 'bg-amber-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-slate-300 max-w-[240px]">
                            <p className="truncate">{p.currentTopic || '—'}</p>
                            {p.remarks && <p className="text-[11px] text-slate-400 truncate mt-0.5">{p.remarks}</p>}
                          </td>
                          <td className="px-3.5 py-3 text-slate-300 whitespace-nowrap tabular-nums">
                            {formatDateIN(p.lastUpdatedDate)}
                          </td>
                          <td className="px-3.5 py-3">
                            <StatusBadge status={(doc.status || 'IN_PROGRESS').replace(/_/g, ' ')} />
                          </td>
                          <td className="px-3.5 py-3 text-right whitespace-nowrap">
                            <KebabActionMenu
                              buttonText="Actions"
                              label={`Actions for ${p.subjectName}`}
                              items={[
                                ...(canEdit && done < total
                                  ? [
                                      {
                                        label: '+1 Lesson Completed',
                                        tone: 'success' as const,
                                        onClick: () => incrementLesson(doc),
                                      },
                                    ]
                                  : []),
                                ...(canEdit
                                  ? [
                                      {
                                        label: 'Update Progress',
                                        onClick: () => openEditSyllabus(doc),
                                      },
                                    ]
                                  : []),
                                ...(canDelete
                                  ? [
                                      {
                                        label: 'Delete',
                                        danger: true,
                                        onClick: () =>
                                          setDeleteTarget({
                                            subcollection: 'syllabus_progress',
                                            doc,
                                            label: `${p.subjectName} (${p.className})`,
                                          }),
                                      },
                                    ]
                                  : []),
                              ]}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* TAB 2: TESTS & EXAM MARKS */}
      {tab === 'exams' && (
        <div className="erp-glass rounded-2xl p-4 sm:p-5">
          {loading ? (
            <SkeletonLoader variant="table" rows={5} />
          ) : filteredExams.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No tests or exams created yet"
              description="Create Unit Test 1, Test 2, Half-Yearly, Annual, or any custom test to enter student marks and view performance."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#1f3e6e]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0c2047] border-b border-[#1f3e6e] text-slate-300">
                    <th className="px-3.5 py-3 font-semibold uppercase tracking-wider">Test / Exam</th>
                    <th className="px-3.5 py-3 font-semibold uppercase tracking-wider">Class &amp; Subject</th>
                    <th className="px-3.5 py-3 font-semibold uppercase tracking-wider">Teacher</th>
                    <th className="px-3.5 py-3 font-semibold uppercase tracking-wider whitespace-nowrap">Date</th>
                    <th className="px-3.5 py-3 font-semibold uppercase tracking-wider whitespace-nowrap">Max Marks</th>
                    <th className="px-3.5 py-3 font-semibold uppercase tracking-wider whitespace-nowrap">Avg / Graded</th>
                    <th className="px-3.5 py-3 font-semibold uppercase tracking-wider">Status</th>
                    <th className="px-3.5 py-3 font-semibold uppercase tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#173059] bg-[#07132b]/75">
                  {filteredExams.map((doc) => {
                    const p = doc.payload || {};
                    const entries: MarkEntry[] = Array.isArray(p.entries) ? p.entries : [];
                    const graded = entries.filter((e) => e.absent || String(e.marksObtained ?? '').trim() !== '').length;
                    const scored = entries
                      .filter((e) => !e.absent && String(e.marksObtained ?? '').trim() !== '' && !Number.isNaN(Number(e.marksObtained)))
                      .map((e) => Number(e.marksObtained));
                    const avg = scored.length ? (scored.reduce((a, b) => a + b, 0) / scored.length).toFixed(1) : '—';
                    return (
                      <tr key={doc.id} className="hover:bg-[#0e2349]/65">
                        <td className="px-3.5 py-3">
                          <p className="font-bold text-white text-[13px]">{p.testName || p.testType || 'Test'}</p>
                          <p className="text-[11px] text-cyan-300 mt-0.5">{p.testType || 'Test'}</p>
                        </td>
                        <td className="px-3.5 py-3">
                          <p className="font-semibold text-white">{p.className || classLabelById.get(p.classId) || '—'}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">{p.subjectName || '—'}</p>
                        </td>
                        <td className="px-3.5 py-3 text-slate-200">{p.teacherName || '—'}</td>
                        <td className="px-3.5 py-3 text-slate-300 whitespace-nowrap tabular-nums">{formatDateIN(p.testDate)}</td>
                        <td className="px-3.5 py-3 font-semibold text-white tabular-nums">{p.maxMarks ?? 50}</td>
                        <td className="px-3.5 py-3 tabular-nums">
                          <span className="font-semibold text-emerald-300">{avg}</span>
                          <span className="text-slate-400 ml-1.5 text-[11px]">({graded} marked)</span>
                        </td>
                        <td className="px-3.5 py-3">
                          <StatusBadge status={(doc.status || 'PENDING_MARKS').replace(/_/g, ' ')} />
                        </td>
                        <td className="px-3.5 py-3 text-right whitespace-nowrap">
                          <KebabActionMenu
                            buttonText="Actions"
                            label={`Actions for ${p.testName}`}
                            items={[
                              {
                                label: canEdit ? 'Enter / View Marks' : 'View Marks Sheet',
                                tone: 'accent',
                                onClick: () => openMarksSheet(doc),
                              },
                              {
                                label: 'Export Marks CSV',
                                onClick: () => {
                                  const maxM = Math.max(1, Number(p.maxMarks || 50));
                                  downloadCsvFile(
                                    `${String(p.testName || 'test').replace(/[^a-z0-9]+/gi, '_')}_marks.csv`,
                                    ['Roll No', 'Student Name', 'Father Name', 'Status', 'Marks Obtained', 'Max Marks', 'Percentage', 'Grade', 'Remarks'],
                                    entries.map((e) => {
                                      const num = Number(e.marksObtained);
                                      const valid = !e.absent && e.marksObtained !== '' && !Number.isNaN(num);
                                      const pct = valid ? Math.round((num / maxM) * 100) : 0;
                                      return [
                                        e.rollNo || '',
                                        e.studentName || '',
                                        e.fatherName || '',
                                        e.absent ? 'Absent' : valid ? 'Present' : 'Not Marked',
                                        e.absent ? 'AB' : e.marksObtained,
                                        maxM,
                                        valid ? `${pct}%` : '—',
                                        valid ? computeGrade(pct) : '—',
                                        e.remarks || '',
                                      ];
                                    }),
                                  );
                                },
                              },
                              ...(canEdit
                                ? [{ label: 'Edit Test Details', onClick: () => openEditExam(doc) }]
                                : []),
                              ...(canDelete
                                ? [
                                    {
                                      label: 'Delete Test',
                                      danger: true,
                                      onClick: () =>
                                        setDeleteTarget({
                                          subcollection: 'exam_marks',
                                          doc,
                                          label: p.testName || 'Test',
                                        }),
                                    },
                                  ]
                                : []),
                            ]}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal: Add / Edit Syllabus Progress */}
      <Modal
        open={syllabusModalOpen}
        onClose={() => setSyllabusModalOpen(false)}
        title={editingSyllabus ? 'Update Syllabus Progress' : 'Add Subject Syllabus'}
        subtitle="Track total lessons vs. completed lessons for this class and subject."
        maxWidth="max-w-lg"
      >
        <form onSubmit={saveSyllabus} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-slate-300 font-medium block">Class *</label>
              <SearchableSelect
                value={sylForm.classId}
                onChange={(v) => setSylForm((f) => ({ ...f, classId: v }))}
                placeholder="Select class…"
                options={visibleClasses.map((c) => ({
                  value: c.id,
                  label: `${c.payload?.name || 'Class'}${c.payload?.section ? ` - ${c.payload.section}` : ''}`,
                }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-300 font-medium block">Subject *</label>
              <CreatableSelect
                storageKey="syllabus_subject_name"
                value={sylForm.subjectName}
                onChange={(v) => setSylForm((f) => ({ ...f, subjectName: v }))}
                options={subjectPresetOptions}
                placeholder="Select or add subject…"
              />
            </div>
          </div>
          {isAdmin && (
            <div className="space-y-1">
              <label className="text-slate-300 font-medium block">Assigned Teacher</label>
              <SearchableSelect
                value={sylForm.teacherId}
                onChange={(v) => setSylForm((f) => ({ ...f, teacherId: v }))}
                placeholder="Select teacher…"
                emptyOptionLabel="Unassigned"
                options={teacherOptions}
              />
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 block">
              <span className="text-slate-300 font-medium">Total Lessons *</span>
              <input
                type="number"
                min={1}
                max={500}
                required
                value={sylForm.totalLessons}
                onChange={(e) => setSylForm((f) => ({ ...f, totalLessons: e.target.value }))}
                className="erp-input"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-300 font-medium">Completed Lessons *</span>
              <input
                type="number"
                min={0}
                max={Number(sylForm.totalLessons) || 500}
                required
                value={sylForm.completedLessons}
                onChange={(e) => setSylForm((f) => ({ ...f, completedLessons: e.target.value }))}
                className="erp-input"
              />
            </label>
            <div className="space-y-1">
              <label className="text-slate-300 font-medium block">Last Updated</label>
              <IndianDateInput
                value={sylForm.lastUpdatedDate}
                onChange={(v) => setSylForm((f) => ({ ...f, lastUpdatedDate: v }))}
              />
            </div>
          </div>
          <label className="space-y-1 block">
            <span className="text-slate-300 font-medium">Current Lesson / Topic Being Taught</span>
            <input
              type="text"
              value={sylForm.currentTopic}
              onChange={(e) => setSylForm((f) => ({ ...f, currentTopic: e.target.value }))}
              placeholder="e.g. Chapter 4 — Quadratic Equations"
              className="erp-input"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-slate-300 font-medium">Notes / Remarks</span>
            <textarea
              rows={2}
              value={sylForm.remarks}
              onChange={(e) => setSylForm((f) => ({ ...f, remarks: e.target.value }))}
              placeholder="Optional revision notes or schedule update…"
              className="erp-input !h-auto py-2"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSyllabusModalOpen(false)} className="erp-btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">
              <CheckCircle2 className="w-3.5 h-3.5" /> {busy ? 'Saving…' : 'Save Progress'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Create / Edit Test */}
      <Modal
        open={examModalOpen}
        onClose={() => setExamModalOpen(false)}
        title={editingExam ? 'Edit Test / Exam' : 'Create New Test / Exam'}
        subtitle="Add Unit Test 1, Test 2, Half-Yearly, Annual, or type your own custom test name."
        maxWidth="max-w-lg"
      >
        <form onSubmit={saveExam} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-slate-300 font-medium block">Test Type *</label>
              <CreatableSelect
                storageKey="exam_test_type"
                value={examForm.testType}
                onChange={(v) => setExamForm((f) => ({ ...f, testType: v }))}
                options={DEFAULT_TEST_TYPES}
                placeholder="Select or add test type…"
              />
            </div>
            <label className="space-y-1 block">
              <span className="text-slate-300 font-medium">Test Title</span>
              <input
                type="text"
                value={examForm.testName}
                onChange={(e) => setExamForm((f) => ({ ...f, testName: e.target.value }))}
                placeholder="e.g. Test 1 — Ch. 1 & 2"
                className="erp-input"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-slate-300 font-medium block">Class *</label>
              <SearchableSelect
                value={examForm.classId}
                onChange={(v) => setExamForm((f) => ({ ...f, classId: v }))}
                placeholder="Select class…"
                options={visibleClasses.map((c) => ({
                  value: c.id,
                  label: `${c.payload?.name || 'Class'}${c.payload?.section ? ` - ${c.payload.section}` : ''}`,
                }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-300 font-medium block">Subject *</label>
              <CreatableSelect
                storageKey="syllabus_subject_name"
                value={examForm.subjectName}
                onChange={(v) => setExamForm((f) => ({ ...f, subjectName: v }))}
                options={subjectPresetOptions}
                placeholder="Select or add subject…"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-slate-300 font-medium block">Test Date</label>
              <IndianDateInput
                value={examForm.testDate}
                onChange={(v) => setExamForm((f) => ({ ...f, testDate: v }))}
              />
            </div>
            <label className="space-y-1 block">
              <span className="text-slate-300 font-medium">Maximum Marks *</span>
              <input
                type="number"
                min={1}
                max={1000}
                required
                value={examForm.maxMarks}
                onChange={(e) => setExamForm((f) => ({ ...f, maxMarks: e.target.value }))}
                className="erp-input"
              />
            </label>
          </div>
          {isAdmin && (
            <div className="space-y-1">
              <label className="text-slate-300 font-medium block">Conducting Teacher</label>
              <SearchableSelect
                value={examForm.teacherId}
                onChange={(v) => setExamForm((f) => ({ ...f, teacherId: v }))}
                placeholder="Select teacher…"
                emptyOptionLabel="Unassigned"
                options={teacherOptions}
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setExamModalOpen(false)} className="erp-btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs">
              <CheckCircle2 className="w-3.5 h-3.5" /> {busy ? 'Saving…' : editingExam ? 'Save Changes' : 'Create & Enter Marks'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Enter / View Student Marks Sheet */}
      <Modal
        open={Boolean(marksExam)}
        onClose={() => setMarksExam(null)}
        title={marksExam?.payload?.testName || 'Student Marks Sheet'}
        subtitle={
          marksExam
            ? `${marksExam.payload?.className || ''} · ${marksExam.payload?.subjectName || ''} · Max Marks: ${marksExam.payload?.maxMarks ?? 50} · Date: ${formatDateIN(marksExam.payload?.testDate)}`
            : ''
        }
        maxWidth="max-w-4xl"
      >
        {marksExam && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
              <div className="rounded-xl border border-[#24497d] bg-[#081530] p-2">
                <p className="text-[10px] text-slate-400">Appeared</p>
                <p className="text-sm font-bold text-white tabular-nums">{marksSummary.appeared}</p>
              </div>
              <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-2">
                <p className="text-[10px] text-rose-300">Absent</p>
                <p className="text-sm font-bold text-white tabular-nums">{marksSummary.absent}</p>
              </div>
              <div className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 p-2">
                <p className="text-[10px] text-cyan-300">Average</p>
                <p className="text-sm font-bold text-white tabular-nums">{marksSummary.avg}</p>
              </div>
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-2">
                <p className="text-[10px] text-emerald-300">Highest</p>
                <p className="text-sm font-bold text-white tabular-nums">{marksSummary.highest}</p>
              </div>
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-2 col-span-2 sm:col-span-1">
                <p className="text-[10px] text-amber-300">Pass %</p>
                <p className="text-sm font-bold text-white tabular-nums">{marksSummary.passPct}</p>
              </div>
            </div>

            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={marksSearch}
                onChange={(e) => setMarksSearch(e.target.value)}
                placeholder="Search student name or roll no…"
                className="erp-input text-xs h-9 !pl-9"
              />
            </div>

            {visibleMarksRows.length === 0 ? (
              <p className="text-center text-slate-400 py-8">No students enrolled in this class yet.</p>
            ) : (
              <div className="overflow-x-auto max-h-[380px] overflow-y-auto rounded-xl border border-[#1f3e6e]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-[#0c2047] border-b border-[#1f3e6e] text-slate-300">
                      <th className="px-3 py-2.5 font-semibold">Student</th>
                      <th className="px-3 py-2.5 font-semibold text-center w-20">Absent</th>
                      <th className="px-3 py-2.5 font-semibold w-32">
                        Marks / {marksExam.payload?.maxMarks ?? 50}
                      </th>
                      <th className="px-3 py-2.5 font-semibold text-center w-24">% / Grade</th>
                      <th className="px-3 py-2.5 font-semibold">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#173059] bg-[#07132b]/80">
                    {visibleMarksRows.map((row) => {
                      const maxM = Math.max(1, Number(marksExam.payload?.maxMarks || 50));
                      const num = Number(row.marksObtained);
                      const valid = !row.absent && row.marksObtained.trim() !== '' && !Number.isNaN(num) && num >= 0 && num <= maxM;
                      const pct = valid ? Math.round((num / maxM) * 100) : null;
                      return (
                        <tr key={row.studentId} className="hover:bg-[#0e2349]/60">
                          <td className="px-3 py-2">
                            <p className="font-semibold text-white">
                              {row.studentName}
                              {row.rollNo ? <span className="ml-1.5 text-[10px] text-cyan-300">#{row.rollNo}</span> : null}
                            </p>
                            {row.fatherName && <p className="text-[11px] text-slate-400">Father: {row.fatherName}</p>}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              disabled={!canEdit}
                              checked={row.absent}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setMarksDraft((prev) =>
                                  prev.map((m) =>
                                    m.studentId === row.studentId
                                      ? { ...m, absent: checked, marksObtained: checked ? '' : m.marksObtained }
                                      : m,
                                  ),
                                );
                              }}
                              className="w-4 h-4 accent-rose-500 cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              max={maxM}
                              disabled={!canEdit || row.absent}
                              value={row.absent ? '' : row.marksObtained}
                              onChange={(e) => {
                                const val = e.target.value;
                                setMarksDraft((prev) =>
                                  prev.map((m) => (m.studentId === row.studentId ? { ...m, marksObtained: val } : m)),
                                );
                              }}
                              placeholder={row.absent ? 'AB' : `0–${maxM}`}
                              className="erp-input !h-8 text-xs tabular-nums disabled:opacity-45"
                            />
                          </td>
                          <td className="px-3 py-2 text-center tabular-nums">
                            {row.absent ? (
                              <span className="text-rose-300 font-semibold">AB</span>
                            ) : pct !== null ? (
                              <span className={pct >= 33 ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-bold'}>
                                {pct}% ({computeGrade(pct)})
                              </span>
                            ) : (
                              <span className="text-slate-500">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              disabled={!canEdit}
                              value={row.remarks}
                              onChange={(e) => {
                                const val = e.target.value;
                                setMarksDraft((prev) =>
                                  prev.map((m) => (m.studentId === row.studentId ? { ...m, remarks: val } : m)),
                                );
                              }}
                              placeholder="Optional remark…"
                              className="erp-input !h-8 text-xs disabled:opacity-45"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const p = marksExam.payload || {};
                  const maxM = Math.max(1, Number(p.maxMarks || 50));
                  downloadCsvFile(
                    `${String(p.testName || 'test').replace(/[^a-z0-9]+/gi, '_')}_marks.csv`,
                    ['Roll No', 'Student Name', 'Father Name', 'Status', 'Marks Obtained', 'Max Marks', 'Percentage', 'Grade', 'Remarks'],
                    marksDraft.map((e) => {
                      const num = Number(e.marksObtained);
                      const valid = !e.absent && e.marksObtained.trim() !== '' && !Number.isNaN(num);
                      const pct = valid ? Math.round((num / maxM) * 100) : 0;
                      return [
                        e.rollNo || '',
                        e.studentName || '',
                        e.fatherName || '',
                        e.absent ? 'Absent' : valid ? 'Present' : 'Not Marked',
                        e.absent ? 'AB' : e.marksObtained,
                        maxM,
                        valid ? `${pct}%` : '—',
                        valid ? computeGrade(pct) : '—',
                        e.remarks || '',
                      ];
                    }),
                  );
                }}
                className="erp-btn-secondary text-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setMarksExam(null)} className="erp-btn-secondary text-xs">
                  Close
                </button>
                {canEdit && (
                  <button type="button" disabled={busy} onClick={saveMarksSheet} className="erp-btn-primary text-xs">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {busy ? 'Saving…' : 'Save Marks'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Record?"
        message={`Permanently delete "${deleteTarget?.label || ''}"?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
