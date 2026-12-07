import { GradeLevel, QuizQuestion, SUBJECTS, SubjectId, SubjectInfo } from '../data/quizBank';

export interface TeacherProfile {
  uid: string;
  username: string;
  displayName: string;
  schoolName: string;
  assignedGrade: GradeLevel;
  role: 'teacher' | 'admin';
  createdAtMs?: number;
}

export interface CloudQuestion extends QuizQuestion {
  subject: SubjectId;
  grade: GradeLevel;
  teacherUid: string;
  teacherName: string;
  isCloud: true;
}

export interface CloudSubject extends SubjectInfo {
  scopeGrade: 0 | GradeLevel;
  teacherUid: string;
  teacherName: string;
  isCustom: true;
  createdAtMs: number;
}

export interface AppSettings {
  gameTitle: string;
  gameByline: string;
  schoolName: string;
  footerText: string;
  updatedByName?: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  gameTitle: "MIS UNGGULAN AL-QUR'AN",
  gameByline: 'by Mijan-tech',
  schoolName: "MIS UNGGULAN AL-QUR'AN",
  footerText: 'Copyright2026 by MIJAN GROUP',
};

export interface StudentResultRecord {
  id: string;
  studentName: string;
  absen: string;
  schoolName: string;
  grade: GradeLevel;
  subject: SubjectId;
  score: number;
  coins: number;
  livesLeft: number;
  gatesCleared: number;
  status: 'Selesai' | 'Belum Selesai';
  syncedToSheet?: boolean;
  createdAtMs: number;
}

export interface AdminOverviewData {
  teachers: TeacherProfile[];
  questions: CloudQuestion[];
  results: StudentResultRecord[];
  gsheetWebhookUrl: string;
  envGsheetConfigured: boolean;
}

// Keep auth token strictly in JS memory (never localStorage/sessionStorage)
let memoryToken: string | null = null;

export function getSessionToken(): string | null {
  return memoryToken;
}

export function clearSessionToken(): void {
  memoryToken = null;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.auth && memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const resp = await fetch(path, {
    ...options,
    headers,
  });

  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    const message =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Permintaan gagal (HTTP ${resp.status})`;
    throw new Error(message);
  }
  return data as T;
}

// --- AUTH (USERNAME + PIN) ---

export async function fetchBootstrapStatus(): Promise<{
  needsAdminSetup: boolean;
  envAdminConfigured: boolean;
}> {
  return apiFetch('/api/auth/bootstrap-status');
}

export async function bootstrapAdminAccount(input: {
  username: string;
  pin: string;
  displayName: string;
  schoolName: string;
}): Promise<TeacherProfile> {
  const res = await apiFetch<{ token: string; user: TeacherProfile }>('/api/auth/bootstrap-admin', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  memoryToken = res.token;
  return res.user;
}

export async function registerTeacherAccount(input: {
  username: string;
  pin: string;
  displayName: string;
  schoolName: string;
  assignedGrade: GradeLevel;
}): Promise<TeacherProfile> {
  const res = await apiFetch<{ token: string; user: TeacherProfile }>(
    '/api/auth/register-teacher',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  memoryToken = res.token;
  return res.user;
}

export async function loginWithUsernamePin(
  username: string,
  pin: string
): Promise<TeacherProfile> {
  const res = await apiFetch<{ token: string; user: TeacherProfile }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, pin }),
  });
  memoryToken = res.token;
  return res.user;
}

export async function fetchCurrentUser(): Promise<TeacherProfile | null> {
  if (!memoryToken) return null;
  try {
    const res = await apiFetch<{ user: TeacherProfile }>('/api/auth/me', { auth: true });
    return res.user;
  } catch {
    memoryToken = null;
    return null;
  }
}

export async function changeMyPin(currentPin: string, newPin: string): Promise<void> {
  await apiFetch('/api/auth/change-pin', {
    method: 'POST',
    auth: true,
    body: JSON.stringify({ currentPin, newPin }),
  });
}

// --- SETTINGS ---

export async function fetchAppSettings(): Promise<AppSettings> {
  try {
    const res = await apiFetch<AppSettings>('/api/settings');
    return {
      gameTitle: res.gameTitle || DEFAULT_APP_SETTINGS.gameTitle,
      gameByline: res.gameByline ?? DEFAULT_APP_SETTINGS.gameByline,
      schoolName: res.schoolName || DEFAULT_APP_SETTINGS.schoolName,
      footerText: res.footerText ?? DEFAULT_APP_SETTINGS.footerText,
      updatedByName: res.updatedByName || '',
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export async function saveAppSettings(input: {
  gameTitle: string;
  gameByline: string;
  schoolName: string;
  footerText: string;
}): Promise<AppSettings> {
  const res = await apiFetch<{ settings: AppSettings }>('/api/settings', {
    method: 'PUT',
    auth: true,
    body: JSON.stringify(input),
  });
  return res.settings;
}

// --- SUBJECTS ---

export async function fetchSubjects(): Promise<CloudSubject[]> {
  const res = await apiFetch<{ subjects: CloudSubject[] }>('/api/subjects');
  return Array.isArray(res.subjects) ? res.subjects : [];
}

export function mergeSubjects(cloudSubjects: CloudSubject[]): SubjectInfo[] {
  const map = new Map<string, SubjectInfo>();
  for (const s of SUBJECTS) {
    map.set(s.id, s);
  }
  for (const cs of cloudSubjects) {
    map.set(cs.id, cs);
  }
  return Array.from(map.values());
}

export async function createSubject(input: {
  nama: string;
  namaPendek: string;
  deskripsi: string;
  warnaAksen: string;
  warnaBadge: string;
  warnaGate: number;
  scopeGrade: 0 | GradeLevel;
}): Promise<CloudSubject> {
  const res = await apiFetch<{ subject: CloudSubject }>('/api/subjects', {
    method: 'POST',
    auth: true,
    body: JSON.stringify(input),
  });
  return res.subject;
}

export async function deleteSubject(subjectId: string): Promise<void> {
  await apiFetch(`/api/subjects/${encodeURIComponent(subjectId)}`, {
    method: 'DELETE',
    auth: true,
  });
}

// --- QUESTIONS ---

export async function fetchQuestionsByGrade(
  grade: GradeLevel,
  subject?: SubjectId
): Promise<CloudQuestion[]> {
  const params = new URLSearchParams({ grade: String(grade) });
  if (subject) params.set('subject', subject);
  const res = await apiFetch<{ questions: CloudQuestion[] }>(`/api/questions?${params.toString()}`);
  return Array.isArray(res.questions) ? res.questions : [];
}

export async function saveCloudQuestion(input: {
  questionId?: string;
  subject: SubjectId;
  grade: GradeLevel;
  soal: string;
  pilihan: [string, string, string, string];
  jawaban: 0 | 1 | 2 | 3;
  pembahasan: string;
}): Promise<string> {
  const res = await apiFetch<{ id: string }>('/api/questions', {
    method: 'POST',
    auth: true,
    body: JSON.stringify(input),
  });
  return res.id;
}

export async function deleteCloudQuestion(questionId: string): Promise<void> {
  await apiFetch(`/api/questions/${encodeURIComponent(questionId)}`, {
    method: 'DELETE',
    auth: true,
  });
}

export async function importQuestionsFromGsheet(): Promise<number> {
  const res = await apiFetch<{ imported: number }>('/api/teacher/import-gsheet', {
    method: 'POST',
    auth: true,
    body: JSON.stringify({}),
  });
  return res.imported;
}

// --- STUDENT RESULTS ---

export async function submitStudentResult(input: {
  studentName: string;
  absen: string;
  schoolName: string;
  grade: GradeLevel;
  subject: SubjectId;
  score: number;
  coins: number;
  livesLeft: number;
  gatesCleared: number;
  status: 'Selesai' | 'Belum Selesai';
}): Promise<void> {
  await apiFetch('/api/results', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchStudentResultsForGrade(
  grade: GradeLevel
): Promise<StudentResultRecord[]> {
  const res = await apiFetch<{ results: StudentResultRecord[] }>(
    `/api/results?grade=${grade}`,
    { auth: true }
  );
  return Array.isArray(res.results) ? res.results : [];
}

// --- ADMIN / KEPSEK ---

export async function fetchAdminOverview(): Promise<AdminOverviewData> {
  return apiFetch<AdminOverviewData>('/api/admin/overview', { auth: true });
}

export async function adminCreateTeacher(input: {
  username: string;
  pin: string;
  displayName: string;
  schoolName: string;
  assignedGrade: GradeLevel;
  role: 'teacher' | 'admin';
}): Promise<TeacherProfile> {
  const res = await apiFetch<{ teacher: TeacherProfile }>('/api/admin/teachers', {
    method: 'POST',
    auth: true,
    body: JSON.stringify(input),
  });
  return res.teacher;
}

export async function adminUpdateTeacher(
  uid: string,
  input: {
    displayName?: string;
    schoolName?: string;
    assignedGrade?: GradeLevel;
    role?: 'teacher' | 'admin';
    newPin?: string;
  }
): Promise<void> {
  await apiFetch(`/api/admin/teachers/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    auth: true,
    body: JSON.stringify(input),
  });
}

export async function adminDeleteTeacher(uid: string): Promise<void> {
  await apiFetch(`/api/admin/teachers/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
    auth: true,
  });
}

export async function saveGsheetWebhookUrl(gsheetWebhookUrl: string): Promise<string> {
  const res = await apiFetch<{ gsheetWebhookUrl: string }>('/api/admin/gsheet', {
    method: 'PUT',
    auth: true,
    body: JSON.stringify({ gsheetWebhookUrl }),
  });
  return res.gsheetWebhookUrl;
}

export async function syncResultsToGsheet(forceAll = false): Promise<{
  pushed: number;
  message?: string;
}> {
  return apiFetch('/api/admin/sync-gsheet', {
    method: 'POST',
    auth: true,
    body: JSON.stringify({ forceAll }),
  });
}
