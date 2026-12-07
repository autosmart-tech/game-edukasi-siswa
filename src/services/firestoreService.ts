import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { GradeLevel, QuizQuestion, SUBJECTS, SubjectId, SubjectInfo } from '../data/quizBank';
import { auth, db } from '../firebaseConfig';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface TeacherProfile {
  uid: string;
  displayName: string;
  schoolName: string;
  assignedGrade: GradeLevel;
  role: 'teacher' | 'admin';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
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

export interface AdminEmailRecord {
  email: string;
  label: string;
  addedByUid: string;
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
  createdAtMs: number;
}

const ADMIN_EMAIL = 'pemudadigital8@gmail.com';

export function isAdminEmail(email?: string | null): boolean {
  return email?.toLowerCase() === ADMIN_EMAIL;
}

export async function checkAdminAccess(uid: string, email?: string | null): Promise<boolean> {
  if (isAdminEmail(email)) return true;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) return true;
  } catch {
    // Not in /admins
  }
  const normalized = email?.trim().toLowerCase();
  if (normalized) {
    try {
      const emailSnap = await getDoc(doc(db, 'adminEmails', normalized));
      if (emailSnap.exists()) return true;
    } catch {
      // Not in /adminEmails
    }
  }
  return false;
}

export async function getTeacherProfile(uid: string): Promise<TeacherProfile | null> {
  const path = `teachers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'teachers', uid));
    if (!snap.exists()) return null;
    return snap.data() as TeacherProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createOrUpdateTeacherProfile(input: {
  uid: string;
  displayName: string;
  schoolName: string;
  assignedGrade: GradeLevel;
  isExisting: boolean;
  email?: string | null;
  isAdminAuthorized?: boolean;
}): Promise<TeacherProfile> {
  const path = `teachers/${input.uid}`;
  const cleanName = input.displayName.trim().slice(0, 80) || 'Guru Kelas';
  const cleanSchool = input.schoolName.trim().slice(0, 100) || DEFAULT_APP_SETTINGS.schoolName;
  const role: 'teacher' | 'admin' =
    input.isAdminAuthorized || isAdminEmail(input.email) ? 'admin' : 'teacher';

  try {
    if (!input.isExisting) {
      const payload = {
        uid: input.uid,
        displayName: cleanName,
        schoolName: cleanSchool,
        assignedGrade: input.assignedGrade,
        role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'teachers', input.uid), payload);
      return {
        uid: input.uid,
        displayName: cleanName,
        schoolName: cleanSchool,
        assignedGrade: input.assignedGrade,
        role,
      };
    } else {
      await updateDoc(doc(db, 'teachers', input.uid), {
        displayName: cleanName,
        schoolName: cleanSchool,
        updatedAt: serverTimestamp(),
      });
      return {
        uid: input.uid,
        displayName: cleanName,
        schoolName: cleanSchool,
        assignedGrade: input.assignedGrade,
        role,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchQuestionsByGrade(grade: GradeLevel, subject?: SubjectId): Promise<CloudQuestion[]> {
  const path = 'questions';
  try {
    const constraints = subject
      ? [where('grade', '==', grade), where('subject', '==', subject), limit(100)]
      : [where('grade', '==', grade), limit(150)];
    const q = query(collection(db, path), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        subject: data.subject as SubjectId,
        grade: data.grade as GradeLevel,
        soal: String(data.soal),
        pilihan: data.pilihan as [string, string, string, string],
        jawaban: data.jawaban as 0 | 1 | 2 | 3,
        pembahasan: String(data.pembahasan),
        teacherUid: String(data.teacherUid),
        teacherName: String(data.teacherName),
        isCloud: true as const,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudQuestion(input: {
  questionId?: string;
  subject: SubjectId;
  grade: GradeLevel;
  soal: string;
  pilihan: [string, string, string, string];
  jawaban: 0 | 1 | 2 | 3;
  pembahasan: string;
  teacherUid: string;
  teacherName: string;
}): Promise<string> {
  const path = 'questions';
  const cleanSoal = input.soal.trim().slice(0, 500);
  const cleanOpts: [string, string, string, string] = [
    input.pilihan[0].trim().slice(0, 160),
    input.pilihan[1].trim().slice(0, 160),
    input.pilihan[2].trim().slice(0, 160),
    input.pilihan[3].trim().slice(0, 160),
  ];
  const cleanPembahasan =
    input.pembahasan.trim().slice(0, 300) ||
    `Jawaban benar: ${['A', 'B', 'C', 'D'][input.jawaban]}.`;
  const cleanTeacherName = input.teacherName.trim().slice(0, 80) || 'Guru Kelas';

  try {
    if (input.questionId) {
      await updateDoc(doc(db, path, input.questionId), {
        subject: input.subject,
        soal: cleanSoal,
        pilihan: cleanOpts,
        jawaban: input.jawaban,
        pembahasan: cleanPembahasan,
        teacherName: cleanTeacherName,
        updatedAt: serverTimestamp(),
      });
      return input.questionId;
    } else {
      const newId = `q_${input.grade}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await setDoc(doc(db, path, newId), {
        subject: input.subject,
        grade: input.grade,
        soal: cleanSoal,
        pilihan: cleanOpts,
        jawaban: input.jawaban,
        pembahasan: cleanPembahasan,
        teacherUid: input.teacherUid,
        teacherName: cleanTeacherName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return newId;
    }
  } catch (error) {
    handleFirestoreError(error, input.questionId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudQuestion(questionId: string): Promise<void> {
  const path = `questions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'questions', questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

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
}): Promise<string> {
  const path = 'studentResults';
  const resultId = `res_${input.grade}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, path, resultId), {
      studentName: input.studentName.trim().slice(0, 60) || 'Siswa',
      absen: input.absen.trim().slice(0, 20) || '-',
      schoolName: input.schoolName.trim().slice(0, 80) || DEFAULT_APP_SETTINGS.schoolName,
      grade: input.grade,
      subject: input.subject,
      score: Math.max(0, Math.min(5000, Math.round(input.score))),
      coins: Math.max(0, Math.min(100, Math.round(input.coins))),
      livesLeft: Math.max(0, Math.min(3, Math.round(input.livesLeft))),
      gatesCleared: Math.max(0, Math.min(5, Math.round(input.gatesCleared))),
      status: input.status,
      createdAt: serverTimestamp(),
    });
    return resultId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${resultId}`);
  }
}

export async function fetchStudentResultsForGrade(grade: GradeLevel): Promise<StudentResultRecord[]> {
  const path = 'studentResults';
  try {
    const q = query(
      collection(db, path),
      where('grade', '==', grade),
      limit(150)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as Timestamp | undefined;
      return {
        id: d.id,
        studentName: String(data.studentName ?? ''),
        absen: String(data.absen ?? ''),
        schoolName: String(data.schoolName ?? ''),
        grade: Number(data.grade) as GradeLevel,
        subject: data.subject as SubjectId,
        score: Number(data.score ?? 0),
        coins: Number(data.coins ?? 0),
        livesLeft: Number(data.livesLeft ?? 0),
        gatesCleared: Number(data.gatesCleared ?? 0),
        status: (data.status as 'Selesai' | 'Belum Selesai') ?? 'Belum Selesai',
        createdAtMs: ts ? ts.toMillis() : Date.now(),
      };
    });
    return list.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function buildSubjectId(nama: string): string {
  const base = nama
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const safeBase = base.length >= 2 ? base : 'mapel';
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${safeBase}-${suffix}`.slice(0, 40);
}

export async function fetchSubjects(): Promise<CloudSubject[]> {
  const path = 'subjects';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as Timestamp | undefined;
      return {
        id: String(data.id ?? d.id),
        nama: String(data.nama ?? ''),
        namaPendek: String(data.namaPendek ?? ''),
        deskripsi: String(data.deskripsi ?? ''),
        warnaAksen: String(data.warnaAksen ?? '#0284C7'),
        warnaBadge: String(data.warnaBadge ?? '#E0F2FE'),
        warnaGate: Number(data.warnaGate ?? 0x0ea5e9),
        scopeGrade: (Number(data.scopeGrade ?? 0) as 0 | GradeLevel),
        teacherUid: String(data.teacherUid ?? ''),
        teacherName: String(data.teacherName ?? 'Guru Kelas'),
        isCustom: true as const,
        createdAtMs: ts ? ts.toMillis() : Date.now(),
      };
    });
    return list.sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSubject(input: {
  nama: string;
  namaPendek: string;
  deskripsi: string;
  warnaAksen: string;
  warnaBadge: string;
  warnaGate: number;
  scopeGrade: 0 | GradeLevel;
  teacherUid: string;
  teacherName: string;
}): Promise<CloudSubject> {
  const cleanNama = input.nama.trim().slice(0, 60);
  const cleanPendek = (input.namaPendek.trim() || cleanNama).slice(0, 24);
  const cleanDesc =
    input.deskripsi.trim().slice(0, 160) || `Latihan soal ${cleanNama} SD/MI.`;
  const cleanTeacher = input.teacherName.trim().slice(0, 80) || 'Guru Kelas';
  const subjectId = buildSubjectId(cleanNama);
  const path = `subjects/${subjectId}`;

  try {
    await setDoc(doc(db, 'subjects', subjectId), {
      id: subjectId,
      nama: cleanNama,
      namaPendek: cleanPendek,
      deskripsi: cleanDesc,
      warnaAksen: input.warnaAksen,
      warnaBadge: input.warnaBadge,
      warnaGate: Math.max(0, Math.min(16777215, Math.round(input.warnaGate))),
      scopeGrade: input.scopeGrade,
      teacherUid: input.teacherUid,
      teacherName: cleanTeacher,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: subjectId,
      nama: cleanNama,
      namaPendek: cleanPendek,
      deskripsi: cleanDesc,
      warnaAksen: input.warnaAksen,
      warnaBadge: input.warnaBadge,
      warnaGate: Math.max(0, Math.min(16777215, Math.round(input.warnaGate))),
      scopeGrade: input.scopeGrade,
      teacherUid: input.teacherUid,
      teacherName: cleanTeacher,
      isCustom: true,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSubject(subjectId: string): Promise<void> {
  const path = `subjects/${subjectId}`;
  try {
    await deleteDoc(doc(db, 'subjects', subjectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function mergeSubjects(cloudSubjects: CloudSubject[]): SubjectInfo[] {
  const map = new Map<string, SubjectInfo>();
  for (const s of SUBJECTS) {
    map.set(s.id, s);
  }
  for (const cs of cloudSubjects) {
    if (!map.has(cs.id)) {
      map.set(cs.id, cs);
    }
  }
  return Array.from(map.values());
}

export async function fetchAppSettings(): Promise<AppSettings> {
  const path = 'settings/appConfig';
  try {
    const snap = await getDoc(doc(db, 'settings', 'appConfig'));
    if (!snap.exists()) return DEFAULT_APP_SETTINGS;
    const data = snap.data();
    return {
      gameTitle: String(data.gameTitle ?? DEFAULT_APP_SETTINGS.gameTitle),
      gameByline: String(data.gameByline ?? DEFAULT_APP_SETTINGS.gameByline),
      schoolName: String(data.schoolName ?? DEFAULT_APP_SETTINGS.schoolName),
      footerText: String(data.footerText ?? DEFAULT_APP_SETTINGS.footerText),
      updatedByName: data.updatedByName ? String(data.updatedByName) : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAppSettings(input: AppSettings & { updatedByName: string }): Promise<AppSettings> {
  const path = 'settings/appConfig';
  const payload = {
    gameTitle: input.gameTitle.trim().slice(0, 80) || DEFAULT_APP_SETTINGS.gameTitle,
    gameByline: input.gameByline.trim().slice(0, 50),
    schoolName: input.schoolName.trim().slice(0, 100) || DEFAULT_APP_SETTINGS.schoolName,
    footerText: input.footerText.trim().slice(0, 100),
    updatedByName: input.updatedByName.trim().slice(0, 80) || 'Guru / Admin',
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'settings', 'appConfig'), payload);
    return {
      gameTitle: payload.gameTitle,
      gameByline: payload.gameByline,
      schoolName: payload.schoolName,
      footerText: payload.footerText,
      updatedByName: payload.updatedByName,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllTeachers(): Promise<TeacherProfile[]> {
  const path = 'teachers';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as TeacherProfile);
    return list.sort((a, b) => a.assignedGrade - b.assignedGrade || a.displayName.localeCompare(b.displayName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllQuestions(): Promise<CloudQuestion[]> {
  const path = 'questions';
  try {
    const q = query(collection(db, path), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        subject: data.subject as SubjectId,
        grade: data.grade as GradeLevel,
        soal: String(data.soal),
        pilihan: data.pilihan as [string, string, string, string],
        jawaban: data.jawaban as 0 | 1 | 2 | 3,
        pembahasan: String(data.pembahasan),
        teacherUid: String(data.teacherUid),
        teacherName: String(data.teacherName),
        isCloud: true as const,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllStudentResults(): Promise<StudentResultRecord[]> {
  const path = 'studentResults';
  try {
    const q = query(collection(db, path), limit(300));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as Timestamp | undefined;
      return {
        id: d.id,
        studentName: String(data.studentName ?? ''),
        absen: String(data.absen ?? ''),
        schoolName: String(data.schoolName ?? ''),
        grade: Number(data.grade) as GradeLevel,
        subject: data.subject as SubjectId,
        score: Number(data.score ?? 0),
        coins: Number(data.coins ?? 0),
        livesLeft: Number(data.livesLeft ?? 0),
        gatesCleared: Number(data.gatesCleared ?? 0),
        status: (data.status as 'Selesai' | 'Belum Selesai') ?? 'Belum Selesai',
        createdAtMs: ts ? ts.toMillis() : Date.now(),
      };
    });
    return list.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminEmails(): Promise<AdminEmailRecord[]> {
  const path = 'adminEmails';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as Timestamp | undefined;
      return {
        email: String(data.email ?? d.id),
        label: String(data.label ?? 'Kepala Sekolah / Admin'),
        addedByUid: String(data.addedByUid ?? ''),
        createdAtMs: ts ? ts.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAdminEmail(input: {
  email: string;
  label: string;
  addedByUid: string;
}): Promise<AdminEmailRecord> {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanLabel = input.label.trim().slice(0, 80) || 'Kepala Sekolah';
  const path = `adminEmails/${cleanEmail}`;
  try {
    await setDoc(doc(db, 'adminEmails', cleanEmail), {
      email: cleanEmail,
      label: cleanLabel,
      addedByUid: input.addedByUid,
      createdAt: serverTimestamp(),
    });
    return {
      email: cleanEmail,
      label: cleanLabel,
      addedByUid: input.addedByUid,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminEmail(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const path = `adminEmails/${cleanEmail}`;
  try {
    await deleteDoc(doc(db, 'adminEmails', cleanEmail));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


