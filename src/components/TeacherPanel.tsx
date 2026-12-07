import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookPlus,
  Check,
  CloudUpload,
  Download,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  Layers,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  getBuiltinQuestions,
  GRADES,
  GradeLevel,
  SUBJECT_THEMES,
  SubjectId,
} from '../data/quizBank';
import {
  adminCreateTeacher,
  adminDeleteTeacher,
  adminUpdateTeacher,
  AppSettings,
  bootstrapAdminAccount,
  changeMyPin,
  clearSessionToken,
  CloudQuestion,
  CloudSubject,
  createSubject,
  DEFAULT_APP_SETTINGS,
  deleteCloudQuestion,
  deleteSubject,
  fetchAdminOverview,
  fetchBootstrapStatus,
  fetchCurrentUser,
  fetchQuestionsByGrade,
  fetchStudentResultsForGrade,
  fetchSubjects,
  importQuestionsFromGsheet,
  loginWithUsernamePin,
  mergeSubjects,
  registerTeacherAccount,
  saveAppSettings,
  saveCloudQuestion,
  saveGsheetWebhookUrl,
  StudentResultRecord,
  syncResultsToGsheet,
  TeacherProfile,
} from '../services/apiService';

interface TeacherPanelProps {
  onClose: () => void;
  initialLoginMode?: 'teacher' | 'admin';
  appSettings: AppSettings;
  onSettingsUpdated: (next: AppSettings) => void;
}

const LETTERS = ['A', 'B', 'C', 'D'] as const;

export const TeacherPanel: React.FC<TeacherPanelProps> = ({
  onClose,
  initialLoginMode = 'teacher',
  appSettings,
  onSettingsUpdated,
}) => {
  const [profile, setProfile] = useState<TeacherProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'setupAdmin'>(
    initialLoginMode === 'admin' ? 'login' : 'login'
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Login form (Username + PIN)
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPin, setLoginPin] = useState('');

  // Teacher registration form
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPin, setRegPin] = useState('');
  const [regSchool, setRegSchool] = useState(
    appSettings.schoolName || DEFAULT_APP_SETTINGS.schoolName
  );
  const [regGrade, setRegGrade] = useState<GradeLevel>(1);

  // First-run Admin / Kepsek claim form
  const [admName, setAdmName] = useState('Kepala Sekolah');
  const [admUsername, setAdmUsername] = useState('kepsek');
  const [admPin, setAdmPin] = useState('');
  const [admSchool, setAdmSchool] = useState(
    appSettings.schoolName || DEFAULT_APP_SETTINGS.schoolName
  );

  // Active dashboard state
  const [activeTab, setActiveTab] = useState<
    'questions' | 'subjects' | 'scores' | 'settings' | 'admin'
  >(initialLoginMode === 'admin' ? 'admin' : 'questions');
  const [activeGrade, setActiveGrade] = useState<GradeLevel>(1);
  const [subject, setSubject] = useState<SubjectId>('Matematika');
  const [scoreFilterSubject, setScoreFilterSubject] = useState<'ALL' | SubjectId>('ALL');

  const [cloudSubjects, setCloudSubjects] = useState<CloudSubject[]>([]);
  const [cloudQuestions, setCloudQuestions] = useState<CloudQuestion[]>([]);
  const [studentResults, setStudentResults] = useState<StudentResultRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Change own PIN modal state
  const [showChangePin, setShowChangePin] = useState(false);
  const [oldPin, setOldPin] = useState('');
  const [newMyPin, setNewMyPin] = useState('');

  // Admin / Kepala Sekolah overview & account management
  const [allTeachers, setAllTeachers] = useState<TeacherProfile[]>([]);
  const [allQuestions, setAllQuestions] = useState<CloudQuestion[]>([]);
  const [allResults, setAllResults] = useState<StudentResultRecord[]>([]);
  const [adminFilterGrade, setAdminFilterGrade] = useState<0 | GradeLevel>(0);

  const [newTeacherName, setNewTeacherName] = useState('');
  const [newTeacherUsername, setNewTeacherUsername] = useState('');
  const [newTeacherPin, setNewTeacherPin] = useState('');
  const [newTeacherGrade, setNewTeacherGrade] = useState<GradeLevel>(1);
  const [newTeacherRole, setNewTeacherRole] = useState<'teacher' | 'admin'>('teacher');
  const [resetPinTarget, setResetPinTarget] = useState<TeacherProfile | null>(null);
  const [resetPinValue, setResetPinValue] = useState('');

  // Google Spreadsheet (.gs) integration
  const [gsheetUrl, setGsheetUrl] = useState('');
  const [envGsheetConfigured, setEnvGsheetConfigured] = useState(false);

  // Question form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [soal, setSoal] = useState('');
  const [pilihanA, setPilihanA] = useState('');
  const [pilihanB, setPilihanB] = useState('');
  const [pilihanC, setPilihanC] = useState('');
  const [pilihanD, setPilihanD] = useState('');
  const [jawaban, setJawaban] = useState<0 | 1 | 2 | 3>(0);
  const [pembahasan, setPembahasan] = useState('');
  const [saving, setSaving] = useState(false);

  // New subject form state
  const [newSubNama, setNewSubNama] = useState('');
  const [newSubPendek, setNewSubPendek] = useState('');
  const [newSubDesc, setNewSubDesc] = useState('');
  const [newSubThemeIdx, setNewSubThemeIdx] = useState(0);
  const [newSubScopeAll, setNewSubScopeAll] = useState(true);

  // App Title & School Settings form state
  const [cfgTitle, setCfgTitle] = useState(appSettings.gameTitle);
  const [cfgByline, setCfgByline] = useState(appSettings.gameByline);
  const [cfgSchool, setCfgSchool] = useState(appSettings.schoolName);
  const [cfgFooter, setCfgFooter] = useState(appSettings.footerText);

  useEffect(() => {
    setCfgTitle(appSettings.gameTitle);
    setCfgByline(appSettings.gameByline);
    setCfgSchool(appSettings.schoolName);
    setCfgFooter(appSettings.footerText);
  }, [appSettings]);

  const notify = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3800);
  };

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [boot, current] = await Promise.all([
          fetchBootstrapStatus(),
          fetchCurrentUser(),
        ]);
        if (!active) return;
        setNeedsAdminSetup(boot.needsAdminSetup);
        if (boot.needsAdminSetup && initialLoginMode === 'admin') {
          setAuthTab('setupAdmin');
        }
        if (current) {
          setProfile(current);
          setActiveGrade(current.assignedGrade);
          setActiveTab(
            current.role === 'admin' && initialLoginMode === 'admin' ? 'admin' : 'questions'
          );
        }
      } catch {
        // Keep ready state
      } finally {
        if (active) setAuthReady(true);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [initialLoginMode]);

  const isAdmin = profile?.role === 'admin';

  const loadClassData = async (targetGrade: GradeLevel, includeAdminOverview: boolean) => {
    setLoadingData(true);
    try {
      const basePromises = Promise.all([
        fetchQuestionsByGrade(targetGrade),
        fetchStudentResultsForGrade(targetGrade),
        fetchSubjects(),
      ]);

      if (includeAdminOverview) {
        const [[qs, res, subs], overview] = await Promise.all([
          basePromises,
          fetchAdminOverview(),
        ]);
        setCloudQuestions(qs);
        setStudentResults(res);
        setCloudSubjects(subs);
        setAllTeachers(overview.teachers);
        setAllQuestions(overview.questions);
        setAllResults(overview.results);
        setGsheetUrl(overview.gsheetWebhookUrl);
        setEnvGsheetConfigured(overview.envGsheetConfigured);
      } else {
        const [qs, res, subs] = await basePromises;
        setCloudQuestions(qs);
        setStudentResults(res);
        setCloudSubjects(subs);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memuat data kelas.');
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (profile) {
      void loadClassData(activeGrade, isAdmin);
    }
  }, [profile, activeGrade, isAdmin]);

  const allMergedSubjects = useMemo(() => mergeSubjects(cloudSubjects), [cloudSubjects]);

  const gradeSubjects = useMemo(
    () => allMergedSubjects.filter((s) => !s.scopeGrade || s.scopeGrade === activeGrade),
    [allMergedSubjects, activeGrade]
  );

  const subjectLookup = useMemo(() => {
    const map = new Map<string, (typeof allMergedSubjects)[number]>();
    for (const s of allMergedSubjects) {
      map.set(s.id, s);
    }
    return map;
  }, [allMergedSubjects]);

  useEffect(() => {
    if (gradeSubjects.length > 0 && !gradeSubjects.some((s) => s.id === subject)) {
      setSubject(gradeSubjects[0].id);
    }
  }, [gradeSubjects, subject]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const loggedIn = await loginWithUsernamePin(loginUsername, loginPin);
      setProfile(loggedIn);
      setActiveGrade(loggedIn.assignedGrade);
      setActiveTab(loggedIn.role === 'admin' ? 'admin' : 'questions');
      setLoginPin('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal login.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegisterTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const created = await registerTeacherAccount({
        username: regUsername,
        pin: regPin,
        displayName: regName,
        schoolName: regSchool,
        assignedGrade: regGrade,
      });
      setProfile(created);
      setActiveGrade(created.assignedGrade);
      setActiveTab('questions');
      setRegPin('');
      notify(`Akun Guru Kelas ${created.assignedGrade} aktif!`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal mendaftarkan guru.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const created = await bootstrapAdminAccount({
        username: admUsername,
        pin: admPin,
        displayName: admName,
        schoolName: admSchool,
      });
      setNeedsAdminSetup(false);
      setProfile(created);
      setActiveGrade(1);
      setActiveTab('admin');
      setAdmPin('');
      notify('Akun Kepala Sekolah / Admin berhasil diaktifkan!');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal mengaktifkan akun Admin.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = () => {
    clearSessionToken();
    setProfile(null);
    setAllTeachers([]);
    setAllQuestions([]);
    setAllResults([]);
    setCloudQuestions([]);
    setStudentResults([]);
    setAuthError(null);
  };

  const handleChangeMyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await changeMyPin(oldPin, newMyPin);
      setOldPin('');
      setNewMyPin('');
      setShowChangePin(false);
      notify('PIN berhasil diperbarui!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengganti PIN.');
    } finally {
      setSaving(false);
    }
  };

  const clearForm = () => {
    setEditingId(null);
    setSoal('');
    setPilihanA('');
    setPilihanB('');
    setPilihanC('');
    setPilihanD('');
    setJawaban(0);
    setPembahasan('');
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const opts: [string, string, string, string] = [
      pilihanA.trim(),
      pilihanB.trim(),
      pilihanC.trim(),
      pilihanD.trim(),
    ];
    if (soal.trim().length < 5 || opts.some((o) => !o)) {
      notify('Pertanyaan minimal 5 karakter dan keempat pilihan A–D harus diisi.');
      return;
    }

    setSaving(true);
    try {
      await saveCloudQuestion({
        questionId: editingId ?? undefined,
        subject,
        grade: activeGrade,
        soal,
        pilihan: opts,
        jawaban,
        pembahasan,
      });
      clearForm();
      await loadClassData(activeGrade, isAdmin);
      notify('Soal tersimpan di Database! Siswa langsung melihat soal baru tanpa deploy ulang.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan soal.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (q: CloudQuestion) => {
    setEditingId(q.id);
    setSubject(q.subject);
    setSoal(q.soal);
    setPilihanA(q.pilihan[0]);
    setPilihanB(q.pilihan[1]);
    setPilihanC(q.pilihan[2]);
    setPilihanD(q.pilihan[3]);
    setJawaban(q.jawaban);
    setPembahasan(q.pembahasan);
  };

  const handleDelete = async (qId: string) => {
    setSaving(true);
    try {
      await deleteCloudQuestion(qId);
      if (editingId === qId) clearForm();
      await loadClassData(activeGrade, isAdmin);
      notify('Soal berhasil dihapus.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menghapus soal.');
    } finally {
      setSaving(false);
    }
  };

  const handleImportGsheet = async () => {
    setSaving(true);
    try {
      const count = await importQuestionsFromGsheet();
      await loadClassData(activeGrade, isAdmin);
      notify(`Berhasil mengimpor ${count} soal dari tab Bank Soal Google Spreadsheet!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengimpor dari Spreadsheet.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (newSubNama.trim().length < 2) {
      notify('Nama mata pelajaran minimal 2 karakter.');
      return;
    }

    const theme = SUBJECT_THEMES[newSubThemeIdx] ?? SUBJECT_THEMES[0];
    setSaving(true);
    try {
      const created = await createSubject({
        nama: newSubNama,
        namaPendek: newSubPendek || newSubNama,
        deskripsi: newSubDesc,
        warnaAksen: theme.warnaAksen,
        warnaBadge: theme.warnaBadge,
        warnaGate: theme.warnaGate,
        scopeGrade: newSubScopeAll ? 0 : activeGrade,
      });
      setNewSubNama('');
      setNewSubPendek('');
      setNewSubDesc('');
      await loadClassData(activeGrade, isAdmin);
      setSubject(created.id);
      notify(`Mata pelajaran "${created.nama}" ditambahkan! Silakan isi soalnya di tab Kelola Soal.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menambahkan mata pelajaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSubject = async (subId: string, subName: string) => {
    setSaving(true);
    try {
      await deleteSubject(subId);
      await loadClassData(activeGrade, isAdmin);
      notify(`Mata pelajaran "${subName}" dihapus.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menghapus mata pelajaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAppSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (cfgTitle.trim().length < 2 || cfgSchool.trim().length < 2) {
      notify('Judul game dan nama sekolah wajib diisi (minimal 2 karakter).');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveAppSettings({
        gameTitle: cfgTitle,
        gameByline: cfgByline,
        schoolName: cfgSchool,
        footerText: cfgFooter,
      });
      onSettingsUpdated(saved);
      notify('Judul game & nama sekolah berhasil diperbarui dan langsung aktif!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan judul.');
    } finally {
      setSaving(false);
    }
  };

  const handleAdminCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminCreateTeacher({
        username: newTeacherUsername,
        pin: newTeacherPin,
        displayName: newTeacherName,
        schoolName: appSettings.schoolName || DEFAULT_APP_SETTINGS.schoolName,
        assignedGrade: newTeacherGrade,
        role: newTeacherRole,
      });
      setNewTeacherName('');
      setNewTeacherUsername('');
      setNewTeacherPin('');
      await loadClassData(activeGrade, true);
      notify('Akun guru baru berhasil dibuat!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat akun guru.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetTeacherPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPinTarget) return;
    setSaving(true);
    try {
      await adminUpdateTeacher(resetPinTarget.uid, { newPin: resetPinValue });
      setResetPinTarget(null);
      setResetPinValue('');
      notify(`PIN untuk ${resetPinTarget.displayName} berhasil direset!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mereset PIN.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangeTeacherGrade = async (teacher: TeacherProfile, grade: GradeLevel) => {
    setSaving(true);
    try {
      await adminUpdateTeacher(teacher.uid, { assignedGrade: grade });
      await loadClassData(activeGrade, true);
      notify(`Kelas ${teacher.displayName} diperbarui ke Kelas ${grade}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui kelas guru.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTeacher = async (teacher: TeacherProfile) => {
    setSaving(true);
    try {
      await adminDeleteTeacher(teacher.uid);
      await loadClassData(activeGrade, true);
      notify(`Akun ${teacher.displayName} telah dihapus.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menghapus akun.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGsheetUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const savedUrl = await saveGsheetWebhookUrl(gsheetUrl);
      setGsheetUrl(savedUrl);
      notify(
        savedUrl
          ? 'URL Web App Google Spreadsheet (.gs) tersimpan!'
          : 'URL Google Spreadsheet dinonaktifkan.'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'URL tidak valid.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncGsheet = async (forceAll: boolean) => {
    setSaving(true);
    try {
      const res = await syncResultsToGsheet(forceAll);
      await loadClassData(activeGrade, true);
      notify(
        res.message || `Berhasil menyinkronkan ${res.pushed} data nilai ke Google Spreadsheet!`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyinkronkan ke Spreadsheet.');
    } finally {
      setSaving(false);
    }
  };

  const currentSubjectQuestions = useMemo(
    () => cloudQuestions.filter((q) => q.subject === subject),
    [cloudQuestions, subject]
  );

  const defaultQuestions = useMemo(
    () => getBuiltinQuestions(subject, activeGrade),
    [subject, activeGrade]
  );

  const filteredScores = useMemo(() => {
    if (scoreFilterSubject === 'ALL') return studentResults;
    return studentResults.filter((r) => r.subject === scoreFilterSubject);
  }, [studentResults, scoreFilterSubject]);

  const adminFilteredScores = useMemo(() => {
    if (adminFilterGrade === 0) return allResults;
    return allResults.filter((r) => r.grade === adminFilterGrade);
  }, [allResults, adminFilterGrade]);

  const questionCountByTeacher = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of allQuestions) {
      counts.set(q.teacherUid, (counts.get(q.teacherUid) ?? 0) + 1);
    }
    return counts;
  }, [allQuestions]);

  const unsyncedCount = useMemo(
    () => allResults.filter((r) => !r.syncedToSheet).length,
    [allResults]
  );

  const downloadCsv = (rows: StudentResultRecord[], filename: string) => {
    const headers = [
      'Nama Siswa',
      'No Absen',
      'Sekolah',
      'Kelas',
      'Mata Pelajaran',
      'Skor',
      'Koin',
      'Gerbang',
      'Status',
      'Waktu',
    ];
    const csvRows = [
      headers.join(','),
      ...rows.map((r) =>
        [
          `"${r.studentName.replace(/"/g, '""')}"`,
          `"${r.absen.replace(/"/g, '""')}"`,
          `"${r.schoolName.replace(/"/g, '""')}"`,
          r.grade,
          `"${(subjectLookup.get(r.subject)?.nama ?? r.subject).replace(/"/g, '""')}"`,
          r.score,
          r.coins,
          `${r.gatesCleared}/5`,
          `"${r.status}"`,
          `"${new Date(r.createdAtMs).toLocaleString('id-ID')}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-slate-100">
      <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
        {/* Top Bar */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              {isAdmin ? <ShieldCheck className="h-6 w-6" /> : <GraduationCap className="h-6 w-6" />}
            </div>
            <div>
              <h1 className="font-display text-lg font-extrabold text-slate-900 sm:text-xl">
                {isAdmin
                  ? 'Portal Kepala Sekolah & Guru Kelas'
                  : 'Portal Guru Kelas · Bank Soal & Nilai'}
              </h1>
              <p className="text-xs text-slate-500">
                {profile
                  ? `${profile.displayName} (@${profile.username}) · ${
                      isAdmin ? 'Kepala Sekolah / Admin' : `Guru Kelas ${profile.assignedGrade}`
                    }`
                  : 'Login praktis menggunakan Username & PIN (Cloudflare D1 / SQLite + Spreadsheet)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {profile && (
              <>
                {profile.uid !== 'env-admin' && (
                  <button
                    type="button"
                    onClick={() => setShowChangePin((v) => !v)}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <KeyRound className="h-4 w-4 text-sky-700" />
                    <span>Ganti PIN</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadClassData(activeGrade, isAdmin)}
                  disabled={loadingData}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
                  <span>Segarkan</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Keluar</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali ke Game</span>
            </button>
          </div>
        </header>

        {statusMsg && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
            {statusMsg}
          </div>
        )}

        {/* Change Own PIN Inline Card */}
        {profile && showChangePin && (
          <form
            onSubmit={handleChangeMyPin}
            className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-sky-200 bg-white p-4 shadow-xs"
          >
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">PIN Lama</label>
              <input
                type="password"
                required
                value={oldPin}
                onChange={(e) => setOldPin(e.target.value)}
                placeholder="PIN saat ini"
                className="h-10 rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">PIN Baru (4–16 karakter)</label>
              <input
                type="password"
                required
                minLength={4}
                maxLength={16}
                value={newMyPin}
                onChange={(e) => setNewMyPin(e.target.value)}
                placeholder="PIN baru"
                className="h-10 rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-xl bg-sky-600 px-4 text-xs font-bold text-white hover:bg-sky-700"
            >
              Simpan PIN Baru
            </button>
            <button
              type="button"
              onClick={() => setShowChangePin(false)}
              className="h-10 rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-600"
            >
              Batal
            </button>
          </form>
        )}

        {/* Loading Auth State */}
        {!authReady ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
            Memeriksa status akun...
          </div>
        ) : !profile ? (
          /* Unauthenticated: Login (Username + PIN), Register Guru, or First-Run Admin Claim */
          <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            {needsAdminSetup && (
              <div className="mb-5 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-950">
                <div className="font-display font-bold">Aktivasi Kepala Sekolah / Admin Pertama</div>
                <p className="mt-1 leading-relaxed text-indigo-800">
                  Belum ada akun Kepala Sekolah yang terdaftar. Buat Username &amp; PIN Admin pertama Anda sekarang untuk mengelola guru, judul game, dan semua nilai sekolah.
                </p>
                {authTab !== 'setupAdmin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      setAuthTab('setupAdmin');
                    }}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Buat Akun Kepala Sekolah Sekarang</span>
                  </button>
                )}
              </div>
            )}

            <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setAuthTab('login');
                }}
                className={`flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold ${
                  authTab === 'login'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <LogIn className="h-4 w-4" />
                <span>Masuk Guru / Kepsek</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setAuthTab('register');
                }}
                className={`flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold ${
                  authTab === 'register'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <UserPlus className="h-4 w-4" />
                <span>Daftar Guru Baru</span>
              </button>
              {needsAdminSetup && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setAuthTab('setupAdmin');
                  }}
                  className={`flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold ${
                    authTab === 'setupAdmin'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Aktivasi Kepsek</span>
                </button>
              )}
            </div>

            {authError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
                {authError}
              </div>
            )}

            {authTab === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-slate-900">
                    Masuk dengan Username &amp; PIN
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Gunakan akun Guru Kelas atau Kepala Sekolah Anda. Soal dan nilai tersimpan otomatis tanpa deploy ulang.
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">Username *</label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="Contoh: guru4 atau kepsek"
                    className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">PIN *</label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={loginPin}
                    onChange={(e) => setLoginPin(e.target.value)}
                    placeholder="Masukkan PIN (4–16 karakter)"
                    className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="font-display flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{authBusy ? 'Memeriksa...' : 'Masuk ke Panel'}</span>
                </button>
              </form>
            )}

            {authTab === 'register' && (
              <form onSubmit={handleRegisterTeacher} className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-slate-900">
                    Pendaftaran Guru Kelas Baru
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Buat Username &amp; PIN pribadi Anda, lalu pilih kelas yang Anda ampu.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Nama Lengkap Guru *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Contoh: Ibu Siti Aminah, S.Pd.I"
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Nama Madrasah / Sekolah *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={regSchool}
                      onChange={(e) => setRegSchool(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Username Login (huruf kecil/angka) *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={32}
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="Contoh: siti_kelas4"
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Buat PIN (4–16 karakter) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      maxLength={16}
                      value={regPin}
                      onChange={(e) => setRegPin(e.target.value)}
                      placeholder="Contoh: 123456"
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold text-slate-700">
                    Pilih Kelas yang Diampu *
                  </label>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {GRADES.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setRegGrade(g)}
                        className={`min-h-[44px] rounded-xl border-2 text-xs font-bold ${
                          regGrade === g
                            ? 'border-amber-500 bg-amber-400 text-slate-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        Kelas {g}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="font-display flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{authBusy ? 'Mendaftarkan...' : 'Buat Akun Guru & Masuk'}</span>
                </button>
              </form>
            )}

            {authTab === 'setupAdmin' && needsAdminSetup && (
              <form onSubmit={handleBootstrapAdmin} className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-indigo-950">
                    Aktivasi Kepala Sekolah / Admin Pertama
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Langkah sekali saja untuk mengunci akses Kepala Sekolah dengan Username &amp; PIN pilihan Anda.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Nama Kepala Sekolah / Admin *
                    </label>
                    <input
                      type="text"
                      required
                      value={admName}
                      onChange={(e) => setAdmName(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Nama Sekolah *
                    </label>
                    <input
                      type="text"
                      required
                      value={admSchool}
                      onChange={(e) => setAdmSchool(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Username Admin *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={32}
                      value={admUsername}
                      onChange={(e) => setAdmUsername(e.target.value)}
                      placeholder="kepsek"
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      PIN Admin (4–16 karakter) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      maxLength={16}
                      value={admPin}
                      onChange={(e) => setAdmPin(e.target.value)}
                      placeholder="Buat PIN yang kuat"
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="font-display flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{authBusy ? 'Mengaktifkan...' : 'Aktifkan Akun Kepala Sekolah'}</span>
                </button>
              </form>
            )}
          </div>
        ) : (
          /* Authenticated Dashboard */
          <div>
            {/* Navigation Tabs + Admin Grade Switcher */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('admin')}
                    className={`font-display flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold ${
                      activeTab === 'admin'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>Data Guru &amp; Kepsek</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveTab('questions')}
                  className={`font-display flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold ${
                    activeTab === 'questions'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Layers className="h-4 w-4" />
                  <span>Kelola Soal · Kelas {activeGrade}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('subjects')}
                  className={`font-display flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold ${
                    activeTab === 'subjects'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <BookPlus className="h-4 w-4" />
                  <span>Mata Pelajaran ({allMergedSubjects.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('scores')}
                  className={`font-display flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold ${
                    activeTab === 'scores'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Users className="h-4 w-4" />
                  <span>Rekap Nilai ({studentResults.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className={`font-display flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold ${
                    activeTab === 'settings'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Settings className="h-4 w-4" />
                  <span>Pengaturan Judul</span>
                </button>
              </div>

              {isAdmin && (activeTab === 'questions' || activeTab === 'scores') && (
                <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-900">
                  <ShieldCheck className="h-4 w-4 text-indigo-700" />
                  <span>Lihat Kelas:</span>
                  <select
                    value={activeGrade}
                    onChange={(e) => setActiveGrade(Number(e.target.value) as GradeLevel)}
                    className="rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs font-bold text-slate-900"
                  >
                    {GRADES.map((g) => (
                      <option key={g} value={g}>
                        Kelas {g}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {activeTab === 'admin' && isAdmin ? (
              <div className="space-y-6">
                {/* School-Wide KPI Cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="text-xs font-semibold text-slate-500">Total Akun Guru</div>
                    <div className="font-display tabular-nums mt-1 text-2xl font-extrabold text-slate-900">
                      {allTeachers.length}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="text-xs font-semibold text-slate-500">Total Soal Sekolah</div>
                    <div className="font-display tabular-nums mt-1 text-2xl font-extrabold text-sky-700">
                      {allQuestions.length}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="text-xs font-semibold text-slate-500">Total Nilai Masuk</div>
                    <div className="font-display tabular-nums mt-1 text-2xl font-extrabold text-emerald-700">
                      {allResults.length}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="text-xs font-semibold text-slate-500">Belum Sinkron Sheet</div>
                    <div className="font-display tabular-nums mt-1 text-2xl font-extrabold text-amber-700">
                      {unsyncedCount}
                    </div>
                  </div>
                </div>

                {/* Teachers Account & PIN Management */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <form
                    onSubmit={handleAdminCreateTeacher}
                    className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-4 lg:self-start"
                  >
                    <h2 className="font-display flex items-center gap-2 border-b border-slate-100 pb-3 text-base font-bold text-slate-900">
                      <UserPlus className="h-4 w-4 text-indigo-700" />
                      <span>Tambah Akun Guru / Kepsek</span>
                    </h2>

                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Nama Lengkap *</label>
                      <input
                        type="text"
                        required
                        value={newTeacherName}
                        onChange={(e) => setNewTeacherName(e.target.value)}
                        placeholder="Contoh: Pak Ahmad, S.Pd"
                        className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">Username *</label>
                        <input
                          type="text"
                          required
                          minLength={3}
                          value={newTeacherUsername}
                          onChange={(e) => setNewTeacherUsername(e.target.value)}
                          placeholder="guru_kls3"
                          className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">PIN *</label>
                        <input
                          type="text"
                          required
                          minLength={4}
                          value={newTeacherPin}
                          onChange={(e) => setNewTeacherPin(e.target.value)}
                          placeholder="123456"
                          className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">Kelas</label>
                        <select
                          value={newTeacherGrade}
                          onChange={(e) => setNewTeacherGrade(Number(e.target.value) as GradeLevel)}
                          className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
                        >
                          {GRADES.map((g) => (
                            <option key={g} value={g}>
                              Kelas {g}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">Peran</label>
                        <select
                          value={newTeacherRole}
                          onChange={(e) =>
                            setNewTeacherRole(e.target.value as 'teacher' | 'admin')
                          }
                          className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
                        >
                          <option value="teacher">Guru Kelas</option>
                          <option value="admin">Kepsek / Admin</option>
                        </select>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={saving}
                      className="font-display flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Simpan Akun Baru</span>
                    </button>
                  </form>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-8">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Daftar Guru Kelas &amp; Kepala Sekolah ({allTeachers.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Kelola akses kelas, reset PIN jika guru lupa, atau pantau jumlah soal per guru.
                    </p>

                    {resetPinTarget && (
                      <form
                        onSubmit={handleResetTeacherPin}
                        className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs"
                      >
                        <span className="font-bold text-amber-950">
                          Reset PIN untuk {resetPinTarget.displayName}:
                        </span>
                        <input
                          type="text"
                          required
                          minLength={4}
                          maxLength={16}
                          value={resetPinValue}
                          onChange={(e) => setResetPinValue(e.target.value)}
                          placeholder="PIN baru (min 4 karakter)"
                          className="h-9 rounded-lg border border-amber-300 bg-white px-3 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={saving}
                          className="h-9 rounded-lg bg-amber-600 px-3 font-bold text-white hover:bg-amber-700"
                        >
                          Simpan PIN
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetPinTarget(null);
                            setResetPinValue('');
                          }}
                          className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-700"
                        >
                          Batal
                        </button>
                      </form>
                    )}

                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs font-bold text-slate-500">
                            <th className="py-2 pr-3">Nama &amp; Username</th>
                            <th className="py-2 pr-3">Kelas</th>
                            <th className="py-2 pr-3">Soal</th>
                            <th className="py-2 pr-3">Peran</th>
                            <th className="py-2">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {allTeachers.map((t) => {
                            const count = questionCountByTeacher.get(t.uid) ?? 0;
                            return (
                              <tr key={t.uid} className="hover:bg-slate-50">
                                <td className="py-2.5 pr-3">
                                  <div className="font-semibold text-slate-900">{t.displayName}</div>
                                  <div className="text-[11px] text-slate-500">@{t.username}</div>
                                </td>
                                <td className="py-2.5 pr-3">
                                  <select
                                    value={t.assignedGrade}
                                    onChange={(e) =>
                                      void handleChangeTeacherGrade(
                                        t,
                                        Number(e.target.value) as GradeLevel
                                      )
                                    }
                                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                                  >
                                    {GRADES.map((g) => (
                                      <option key={g} value={g}>
                                        Kelas {g}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="tabular-nums py-2.5 pr-3 font-bold text-sky-700">
                                  {count}
                                </td>
                                <td className="py-2.5 pr-3">
                                  <span
                                    className={`text-xs font-bold ${
                                      t.role === 'admin' ? 'text-indigo-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    {t.role === 'admin' ? 'Kepsek' : 'Guru'}
                                  </span>
                                </td>
                                <td className="py-2.5">
                                  <div className="flex flex-wrap gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setResetPinTarget(t);
                                        setResetPinValue('');
                                      }}
                                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                      Reset PIN
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveGrade(t.assignedGrade);
                                        setActiveTab('questions');
                                      }}
                                      className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                                    >
                                      Soal Kls {t.assignedGrade}
                                    </button>
                                    {t.uid !== profile.uid && (
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteTeacher(t)}
                                        className="rounded-lg border border-rose-200 bg-white px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                      >
                                        Hapus
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Google Spreadsheet (Code.gs) Sync Card */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900">
                          Integrasi Google Spreadsheet (Code.gs)
                        </h2>
                        <p className="text-xs text-slate-500">
                          Setiap nilai siswa tersimpan cepat di D1/SQLite lalu otomatis disalin ke tab &ldquo;Rekap Nilai&rdquo; Google Spreadsheet.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSyncGsheet(false)}
                        disabled={saving || (!gsheetUrl && !envGsheetConfigured)}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                      >
                        <CloudUpload className="h-4 w-4" />
                        <span>Sinkron Nilai Baru ({unsyncedCount})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSyncGsheet(true)}
                        disabled={saving || (!gsheetUrl && !envGsheetConfigured)}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <span>Kirim Ulang Semua</span>
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleSaveGsheetUrl} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                    <input
                      type="url"
                      value={gsheetUrl}
                      onChange={(e) => setGsheetUrl(e.target.value)}
                      placeholder="https://script.google.com/macros/s/AKfy.../exec"
                      className="h-11 flex-1 rounded-xl border border-slate-300 px-3.5 text-sm focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="h-11 rounded-xl bg-slate-900 px-5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      Simpan URL Web App
                    </button>
                  </form>
                  <p className="mt-2 text-[11px] text-slate-500">
                    Script siap pakai tersedia di file <code>cloudflare/Code.gs</code> dalam proyek ini.
                  </p>
                </div>

                {/* School-Wide Student Scorebook */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Rekap Nilai Seluruh Kelas (Kelas 1–6)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Pantau capaian seluruh siswa sekolah atau filter per tingkatan kelas.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={adminFilterGrade}
                        onChange={(e) => setAdminFilterGrade(Number(e.target.value) as 0 | GradeLevel)}
                        className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
                      >
                        <option value={0}>Semua Kelas (1–6)</option>
                        {GRADES.map((g) => (
                          <option key={g} value={g}>
                            Kelas {g}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          downloadCsv(
                            adminFilteredScores,
                            `rekap-nilai-sekolah-${
                              adminFilterGrade === 0 ? 'semua-kelas' : `kelas-${adminFilterGrade}`
                            }.csv`
                          )
                        }
                        disabled={adminFilteredScores.length === 0}
                        className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                      >
                        <Download className="h-4 w-4" />
                        <span>Unduh CSV</span>
                      </button>
                    </div>
                  </div>

                  {adminFilteredScores.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                      Belum ada data nilai siswa untuk filter ini.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs font-bold text-slate-500">
                            <th className="py-2.5 pr-3">Nama Siswa</th>
                            <th className="py-2.5 pr-3">Kelas</th>
                            <th className="py-2.5 pr-3">Mapel</th>
                            <th className="py-2.5 pr-3">Skor</th>
                            <th className="py-2.5 pr-3">Gerbang</th>
                            <th className="py-2.5 pr-3">Status</th>
                            <th className="py-2.5">Waktu</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {adminFilteredScores.slice(0, 120).map((r) => (
                            <tr key={r.id} className="hover:bg-slate-50">
                              <td className="py-2.5 pr-3 font-semibold text-slate-900">
                                {r.studentName}
                                <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                                  (Absen {r.absen})
                                </span>
                              </td>
                              <td className="tabular-nums py-2.5 pr-3 font-semibold text-slate-700">
                                Kls {r.grade}
                              </td>
                              <td className="py-2.5 pr-3 text-slate-700">
                                {subjectLookup.get(r.subject)?.namaPendek ?? r.subject}
                              </td>
                              <td className="tabular-nums py-2.5 pr-3 font-bold text-amber-700">
                                {r.score}
                              </td>
                              <td className="tabular-nums py-2.5 pr-3 text-slate-700">
                                {r.gatesCleared}/5
                              </td>
                              <td className="py-2.5 pr-3">
                                <span
                                  className={`font-semibold ${
                                    r.status === 'Selesai' ? 'text-emerald-700' : 'text-rose-700'
                                  }`}
                                >
                                  {r.status}
                                </span>
                              </td>
                              <td className="tabular-nums py-2.5 text-xs text-slate-500">
                                {new Date(r.createdAtMs).toLocaleString('id-ID', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : activeTab === 'questions' ? (
              <div className="space-y-6">
                {/* Subject Tabs + Quick Import */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {gradeSubjects.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSubject(s.id);
                          clearForm();
                        }}
                        className={`min-h-[40px] rounded-xl border-2 px-4 text-xs font-bold transition-colors ${
                          subject === s.id
                            ? 'border-sky-600 bg-sky-50 text-sky-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {s.nama}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setActiveTab('subjects')}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-dashed border-sky-400 bg-sky-50/60 px-3.5 text-xs font-bold text-sky-700 hover:bg-sky-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Tambah Mapel</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleImportGsheet()}
                    disabled={saving}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    <span>Impor dari Sheet (.gs)</span>
                  </button>
                </div>

                {/* Form + Question List */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <form
                    onSubmit={handleSaveQuestion}
                    className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 lg:self-start"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        {editingId
                          ? 'Edit Soal'
                          : `Tambah Soal ${subjectLookup.get(subject)?.namaPendek ?? subject} · Kls ${activeGrade}`}
                      </h2>
                      {editingId && (
                        <button
                          type="button"
                          onClick={clearForm}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                        >
                          Batal Edit
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-700">
                        Pertanyaan Kuis
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={soal}
                        onChange={(e) => setSoal(e.target.value)}
                        placeholder="Tuliskan pertanyaan jelas untuk siswa..."
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {[
                        { val: pilihanA, set: setPilihanA, label: 'Pilihan A' },
                        { val: pilihanB, set: setPilihanB, label: 'Pilihan B' },
                        { val: pilihanC, set: setPilihanC, label: 'Pilihan C' },
                        { val: pilihanD, set: setPilihanD, label: 'Pilihan D' },
                      ].map((opt) => (
                        <div key={opt.label}>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            {opt.label}
                          </label>
                          <input
                            type="text"
                            required
                            value={opt.val}
                            onChange={(e) => opt.set(e.target.value)}
                            className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-sky-500 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-700">
                        Kunci Jawaban Benar
                      </label>
                      <div className="grid grid-cols-4 gap-2">
                        {LETTERS.map((l, idx) => (
                          <button
                            key={l}
                            type="button"
                            onClick={() => setJawaban(idx as 0 | 1 | 2 | 3)}
                            className={`min-h-[40px] rounded-xl border-2 text-xs font-bold ${
                              jawaban === idx
                                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {l}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-700">
                        Pembahasan Singkat
                      </label>
                      <input
                        type="text"
                        value={pembahasan}
                        onChange={(e) => setPembahasan(e.target.value)}
                        placeholder="Penjelasan singkat ketika siswa menjawab..."
                        className="h-10 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={saving}
                      className="font-display flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                    >
                      {editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      <span>
                        {saving
                          ? 'Menyimpan...'
                          : editingId
                            ? 'Perbarui Soal'
                            : 'Simpan Soal ke Database'}
                      </span>
                    </button>
                  </form>

                  <div className="space-y-5 lg:col-span-7">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        Soal Guru ({currentSubjectQuestions.length} soal aktif)
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Diprioritaskan muncul di 5 gerbang siswa untuk Kelas {activeGrade}.
                      </p>

                      {currentSubjectQuestions.length === 0 ? (
                        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                          Belum ada soal buatan guru untuk{' '}
                          {subjectLookup.get(subject)?.nama ?? subject} Kelas {activeGrade}.
                        </div>
                      ) : (
                        <div className="mt-4 space-y-3">
                          {currentSubjectQuestions.map((q, idx) => (
                            <div
                              key={q.id}
                              className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <p className="text-sm font-semibold text-slate-900">
                                  {idx + 1}. {q.soal}
                                </p>
                                {(isAdmin || q.teacherUid === profile.uid) && (
                                  <div className="flex shrink-0 gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleEdit(q)}
                                      className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100"
                                      title="Edit"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDelete(q.id)}
                                      className="rounded-lg border border-rose-200 bg-white p-2 text-rose-700 hover:bg-rose-50"
                                      title="Hapus"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>
                              <div className="mt-2 grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                                {q.pilihan.map((opt, oIdx) => (
                                  <div
                                    key={oIdx}
                                    className={`rounded-lg px-2.5 py-1.5 ${
                                      oIdx === q.jawaban
                                        ? 'bg-emerald-100 font-bold text-emerald-900'
                                        : 'bg-white text-slate-700'
                                    }`}
                                  >
                                    {LETTERS[oIdx]}. {opt}
                                  </div>
                                ))}
                              </div>
                              <div className="mt-2 text-[11px] text-slate-500">
                                Oleh: {q.teacherName}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {defaultQuestions.length > 0 && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-5">
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          Soal Bawaan Kurikulum SD/MI ({defaultQuestions.length} soal cadangan)
                        </h3>
                        <ul className="mt-3 space-y-2">
                          {defaultQuestions.map((dq, idx) => (
                            <li
                              key={dq.id}
                              className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-700"
                            >
                              <span className="font-bold">{idx + 1}.</span> {dq.soal}{' '}
                              <span className="font-semibold text-emerald-700">
                                (Kunci: {LETTERS[dq.jawaban]})
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : activeTab === 'subjects' ? (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleCreateSubject}
                  className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 lg:self-start"
                >
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <BookPlus className="h-5 w-5 text-sky-600" />
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Tambah Mata Pelajaran Baru
                    </h2>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Nama Mata Pelajaran *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={newSubNama}
                      onChange={(e) => setNewSubNama(e.target.value)}
                      placeholder="Contoh: Bahasa Arab, SKI, Fikih, Bahasa Indonesia"
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Singkatan HUD (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={24}
                      value={newSubPendek}
                      onChange={(e) => setNewSubPendek(e.target.value)}
                      placeholder="Contoh: B. Arab, SKI, Fikih"
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Deskripsi Singkat (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={newSubDesc}
                      onChange={(e) => setNewSubDesc(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-bold text-slate-700">
                      Berlaku Untuk Kelas
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setNewSubScopeAll(true)}
                        className={`min-h-[42px] rounded-xl border-2 px-3 text-xs font-bold ${
                          newSubScopeAll
                            ? 'border-sky-600 bg-sky-50 text-sky-900'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        Semua Kelas (1–6)
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewSubScopeAll(false)}
                        className={`min-h-[42px] rounded-xl border-2 px-3 text-xs font-bold ${
                          !newSubScopeAll
                            ? 'border-sky-600 bg-sky-50 text-sky-900'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        Khusus Kelas {activeGrade}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-bold text-slate-700">
                      Warna Tema &amp; Gerbang 3D
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {SUBJECT_THEMES.map((t, idx) => (
                        <button
                          key={t.label}
                          type="button"
                          onClick={() => setNewSubThemeIdx(idx)}
                          className={`flex min-h-[40px] items-center gap-2 rounded-xl border-2 px-2.5 text-xs font-semibold ${
                            newSubThemeIdx === idx
                              ? 'border-slate-900 bg-slate-50 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          <span
                            className="h-4 w-4 shrink-0 rounded-md"
                            style={{ backgroundColor: t.warnaAksen }}
                          />
                          <span className="truncate">{t.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="font-display flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Simpan Mata Pelajaran</span>
                  </button>
                </form>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Daftar Mata Pelajaran Aktif ({allMergedSubjects.length})
                  </h3>
                  <div className="mt-4 space-y-3">
                    {allMergedSubjects.map((s) => {
                      const canManageQuestions = !s.scopeGrade || s.scopeGrade === activeGrade;
                      const canDelete = s.isCustom && (isAdmin || s.teacherUid === profile.uid);
                      return (
                        <div
                          key={s.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center"
                        >
                          <div className="flex items-start gap-3">
                            <span
                              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold"
                              style={{ backgroundColor: s.warnaBadge, color: s.warnaAksen }}
                            >
                              {s.namaPendek.slice(0, 3).toUpperCase()}
                            </span>
                            <div>
                              <div className="font-display text-sm font-bold text-slate-900">
                                {s.nama}{' '}
                                <span className="text-xs font-normal text-slate-500">
                                  ({s.namaPendek})
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-slate-600">{s.deskripsi}</p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {canManageQuestions && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSubject(s.id);
                                  clearForm();
                                  setActiveTab('questions');
                                }}
                                className="flex min-h-[36px] items-center gap-1 rounded-lg border border-sky-200 bg-white px-3 text-xs font-bold text-sky-700 hover:bg-sky-50"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Isi Soal</span>
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteSubject(s.id, s.nama)}
                                disabled={saving}
                                className="flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : activeTab === 'settings' ? (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleSaveAppSettings}
                  className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7"
                >
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Settings className="h-5 w-5 text-sky-600" />
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Pengaturan Judul Game &amp; Identitas Sekolah
                    </h2>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Judul / Nama Game Utama *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={cfgTitle}
                      onChange={(e) => setCfgTitle(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Sub-judul / Keterangan (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={50}
                      value={cfgByline}
                      onChange={(e) => setCfgByline(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Nama Sekolah Bawaan *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={cfgSchool}
                      onChange={(e) => setCfgSchool(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Teks Footer (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={cfgFooter}
                      onChange={(e) => setCfgFooter(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="font-display flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" />
                    <span>Simpan Pengaturan Tampilan</span>
                  </button>
                </form>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 lg:self-start">
                  <h3 className="font-display text-sm font-bold text-slate-800">
                    Pratinjau Halaman Siswa
                  </h3>
                  <div className="mt-4 rounded-xl border border-slate-200 bg-sky-50 p-5">
                    <p className="text-[11px] font-semibold text-sky-700">
                      Mabar Edukasi 3D · Kurikulum SD/MI Indonesia
                    </p>
                    <div className="font-display mt-1 text-lg font-extrabold text-slate-900">
                      {cfgTitle || DEFAULT_APP_SETTINGS.gameTitle}{' '}
                      {cfgByline.trim() && (
                        <span className="font-semibold text-sky-700">| {cfgByline.trim()}</span>
                      )}
                    </div>
                    <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                      Sekolah: <strong>{cfgSchool || DEFAULT_APP_SETTINGS.schoolName}</strong>
                    </div>
                    {cfgFooter.trim() && (
                      <div className="mt-4 border-t border-slate-200 pt-2.5 text-center text-[11px] font-medium text-slate-500">
                        {cfgFooter}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* Class Scorebook Tab */
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Rekap Hasil Nilai Siswa · Kelas {activeGrade}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Tercatat otomatis di Database dan dapat diunduh sebagai CSV.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={scoreFilterSubject}
                      onChange={(e) => setScoreFilterSubject(e.target.value)}
                      className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
                    >
                      <option value="ALL">Semua Mapel</option>
                      {gradeSubjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nama}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(filteredScores, `rekap-nilai-kelas-${activeGrade}.csv`)
                      }
                      disabled={filteredScores.length === 0}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                    >
                      <Download className="h-4 w-4" />
                      <span>Unduh Nilai (.CSV)</span>
                    </button>
                  </div>
                </div>

                {filteredScores.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                    Belum ada siswa Kelas {activeGrade} yang mengirimkan hasil permainan.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-bold text-slate-500">
                          <th className="py-2.5 pr-3">Nama Siswa</th>
                          <th className="py-2.5 pr-3">Absen</th>
                          <th className="py-2.5 pr-3">Mapel</th>
                          <th className="py-2.5 pr-3">Skor</th>
                          <th className="py-2.5 pr-3">Gerbang</th>
                          <th className="py-2.5 pr-3">Status</th>
                          <th className="py-2.5">Waktu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredScores.map((r) => (
                          <tr key={r.id} className="hover:bg-slate-50">
                            <td className="py-3 pr-3 font-semibold text-slate-900">
                              {r.studentName}
                              <div className="text-[11px] font-normal text-slate-500">
                                {r.schoolName}
                              </div>
                            </td>
                            <td className="tabular-nums py-3 pr-3 text-slate-700">{r.absen}</td>
                            <td className="py-3 pr-3 font-medium text-slate-700">
                              {subjectLookup.get(r.subject)?.namaPendek ?? r.subject}
                            </td>
                            <td className="tabular-nums py-3 pr-3 font-bold text-amber-700">
                              {r.score}
                            </td>
                            <td className="tabular-nums py-3 pr-3 text-slate-700">
                              {r.gatesCleared}/5
                            </td>
                            <td className="py-3 pr-3">
                              <span
                                className={`font-semibold ${
                                  r.status === 'Selesai' ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {r.status}
                              </span>
                            </td>
                            <td className="tabular-nums py-3 text-xs text-slate-500">
                              {new Date(r.createdAtMs).toLocaleString('id-ID', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {appSettings.footerText.trim() && (
          <footer className="mx-auto mt-8 max-w-6xl border-t border-slate-200 pt-4 text-center text-xs font-medium text-slate-500">
            {appSettings.footerText}
          </footer>
        )}
      </div>
    </div>
  );
};
