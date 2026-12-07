import {
  hashPin,
  isValidPin,
  isValidUsername,
  normalizeUsername,
  SessionTokenPayload,
  signSessionToken,
  validateGsheetWebhookUrl,
  verifyPin,
  verifySessionToken,
} from './authCrypto';
import { DbAdapter } from './dbAdapter';

export interface ApiEnv {
  SESSION_SECRET?: string;
  ADMIN_USERNAME?: string;
  ADMIN_PIN?: string;
  GSHEET_WEBHOOK_URL?: string;
  GSHEET_WEBHOOK_SECRET?: string;
}

export interface ApiUser {
  uid: string;
  username: string;
  displayName: string;
  schoolName: string;
  assignedGrade: number;
  role: 'teacher' | 'admin';
  createdAtMs?: number;
}

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  school_name: string;
  assigned_grade: number;
  role: 'teacher' | 'admin';
  pin_hash: string;
  created_at: number;
  updated_at: number;
}

interface SubjectRow {
  id: string;
  nama: string;
  nama_pendek: string;
  deskripsi: string;
  warna_aksen: string;
  warna_badge: string;
  warna_gate: number;
  scope_grade: number;
  teacher_id: string;
  teacher_name: string;
  created_at: number;
}

interface QuestionRow {
  id: string;
  subject: string;
  grade: number;
  soal: string;
  pilihan_json: string;
  jawaban: number;
  pembahasan: string;
  teacher_id: string;
  teacher_name: string;
  created_at: number;
  updated_at: number;
}

interface ResultRow {
  id: string;
  student_name: string;
  absen: string;
  school_name: string;
  grade: number;
  subject: string;
  score: number;
  coins: number;
  lives_left: number;
  gates_cleared: number;
  status: 'Selesai' | 'Belum Selesai';
  synced_to_sheet: number;
  created_at: number;
}

interface SettingsRow {
  id: string;
  game_title: string;
  game_byline: string;
  school_name: string;
  footer_text: string;
  gsheet_webhook_url: string;
  updated_by_name: string;
  updated_at: number;
}

const DEFAULT_SETTINGS = {
  gameTitle: "MIS UNGGULAN AL-QUR'AN",
  gameByline: 'by Mijan-tech',
  schoolName: "MIS UNGGULAN AL-QUR'AN",
  footerText: 'Copyright2026 by MIJAN GROUP',
  updatedByName: '',
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function makeId(prefix: string): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(6));
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${Date.now().toString(36)}_${hex}`;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function cleanStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().slice(0, maxLen);
  return trimmed || fallback;
}

function slugifySubjectId(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  const rand = makeId('s').slice(-4);
  return `${base || 'mapel'}_${rand}`;
}

function safeTimingEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function getSettingsRow(db: DbAdapter): Promise<SettingsRow> {
  const row = await db.first<SettingsRow>('SELECT * FROM app_settings WHERE id = ?', ['appConfig']);
  if (row) return row;
  return {
    id: 'appConfig',
    game_title: DEFAULT_SETTINGS.gameTitle,
    game_byline: DEFAULT_SETTINGS.gameByline,
    school_name: DEFAULT_SETTINGS.schoolName,
    footer_text: DEFAULT_SETTINGS.footerText,
    gsheet_webhook_url: '',
    updated_by_name: '',
    updated_at: 0,
  };
}

function mapUserRow(row: UserRow): ApiUser {
  return {
    uid: row.id,
    username: row.username,
    displayName: row.display_name,
    schoolName: row.school_name,
    assignedGrade: row.assigned_grade,
    role: row.role,
    createdAtMs: row.created_at,
  };
}

function mapQuestionRow(row: QuestionRow) {
  let pilihan: [string, string, string, string] = ['', '', '', ''];
  try {
    const parsed = JSON.parse(row.pilihan_json);
    if (Array.isArray(parsed) && parsed.length === 4) {
      pilihan = [
        String(parsed[0] ?? ''),
        String(parsed[1] ?? ''),
        String(parsed[2] ?? ''),
        String(parsed[3] ?? ''),
      ];
    }
  } catch {
    // Keep empty defaults
  }
  return {
    id: row.id,
    subject: row.subject,
    grade: row.grade,
    soal: row.soal,
    pilihan,
    jawaban: Math.max(0, Math.min(3, row.jawaban)) as 0 | 1 | 2 | 3,
    pembahasan: row.pembahasan,
    teacherUid: row.teacher_id,
    teacherName: row.teacher_name,
    isCloud: true as const,
  };
}

function mapSubjectRow(row: SubjectRow) {
  return {
    id: row.id,
    nama: row.nama,
    namaPendek: row.nama_pendek,
    deskripsi: row.deskripsi,
    warnaAksen: row.warna_aksen,
    warnaBadge: row.warna_badge,
    warnaGate: row.warna_gate,
    scopeGrade: row.scope_grade,
    teacherUid: row.teacher_id,
    teacherName: row.teacher_name,
    isCustom: true as const,
    createdAtMs: row.created_at,
  };
}

function mapResultRow(row: ResultRow) {
  return {
    id: row.id,
    studentName: row.student_name,
    absen: row.absen,
    schoolName: row.school_name,
    grade: row.grade,
    subject: row.subject,
    score: row.score,
    coins: row.coins,
    livesLeft: row.lives_left,
    gatesCleared: row.gates_cleared,
    status: row.status,
    syncedToSheet: row.synced_to_sheet === 1,
    createdAtMs: row.created_at,
  };
}

async function safeFetchAppsScript(
  targetUrl: string,
  init: RequestInit
): Promise<{ ok: boolean; status: number; text: string }> {
  let currentUrl = targetUrl;
  let currentInit: RequestInit = { ...init, redirect: 'manual' };

  for (let hop = 0; hop < 4; hop++) {
    const check = validateGsheetWebhookUrl(currentUrl);
    if (!check.ok) {
      throw new Error(check.error);
    }
    const resp = await fetch(check.url, currentInit);
    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('Location');
      if (!location) break;
      const resolved = new URL(location, check.url).toString();
      const nextCheck = validateGsheetWebhookUrl(resolved);
      if (!nextCheck.ok) {
        throw new Error('Redirect Google Apps Script keluar dari domain yang diizinkan.');
      }
      currentUrl = nextCheck.url;
      // Google Apps Script 302 after POST redirects to GET on googleusercontent.com
      if (resp.status === 302 || resp.status === 303) {
        currentInit = { method: 'GET', redirect: 'manual' };
      }
      continue;
    }
    const text = await resp.text();
    return { ok: resp.ok, status: resp.status, text };
  }

  throw new Error('Terlalu banyak pengalihan URL dari Google Apps Script.');
}

async function resolveAuth(
  request: Request,
  db: DbAdapter,
  sessionSecret: string,
  env: ApiEnv
): Promise<ApiUser | null> {
  const header = request.headers.get('Authorization') || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;

  const payload: SessionTokenPayload | null = await verifySessionToken(token, sessionSecret);
  if (!payload) return null;

  if (payload.uid === 'env-admin' && env.ADMIN_PIN?.trim()) {
    const settings = await getSettingsRow(db);
    return {
      uid: 'env-admin',
      username: payload.username,
      displayName: 'Kepala Sekolah / Admin',
      schoolName: settings.school_name,
      assignedGrade: 1,
      role: 'admin',
    };
  }

  const row = await db.first<UserRow>('SELECT * FROM users WHERE id = ?', [payload.uid]);
  if (!row) return null;
  return mapUserRow(row);
}

async function pushResultsToGsheet(
  db: DbAdapter,
  webhookUrl: string,
  secret: string,
  rows: ResultRow[]
): Promise<{ pushed: number; error?: string }> {
  const check = validateGsheetWebhookUrl(webhookUrl);
  if (!check.ok || !check.url) {
    return { pushed: 0, error: check.ok ? 'URL Spreadsheet belum diatur.' : check.error };
  }
  if (rows.length === 0) return { pushed: 0 };

  try {
    const payload = {
      action: rows.length === 1 ? 'recordResult' : 'syncAllResults',
      secret,
      results: rows.map((r) => ({
        id: r.id,
        studentName: r.student_name,
        absen: r.absen,
        schoolName: r.school_name,
        grade: r.grade,
        subject: r.subject,
        score: r.score,
        coins: r.coins,
        livesLeft: r.lives_left,
        gatesCleared: r.gates_cleared,
        status: r.status,
        createdAtMs: r.created_at,
      })),
    };
    const resp = await safeFetchAppsScript(check.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      return { pushed: 0, error: `Google Apps Script mengembalikan HTTP ${resp.status}.` };
    }
    for (const r of rows) {
      await db.run('UPDATE student_results SET synced_to_sheet = 1 WHERE id = ?', [r.id]);
    }
    return { pushed: rows.length };
  } catch (err) {
    return { pushed: 0, error: err instanceof Error ? err.message : 'Gagal mengirim ke Spreadsheet.' };
  }
}

export async function handleApiRequest(
  request: Request,
  db: DbAdapter,
  env: ApiEnv,
  sessionSecret: string,
  waitUntil?: (promise: Promise<unknown>) => void
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === '/api/health' && method === 'GET') {
    return jsonResponse({ ok: true });
  }

  // --- AUTH & BOOTSTRAP ---
  if (path === '/api/auth/bootstrap-status' && method === 'GET') {
    const envAdminConfigured = Boolean(env.ADMIN_PIN && env.ADMIN_PIN.trim().length >= 4);
    const existingAdmin = await db.first<{ id: string }>(
      "SELECT id FROM users WHERE role = 'admin' LIMIT 1"
    );
    return jsonResponse({
      needsAdminSetup: !envAdminConfigured && !existingAdmin,
      envAdminConfigured,
    });
  }

  if (path === '/api/auth/bootstrap-admin' && method === 'POST') {
    if (env.ADMIN_PIN && env.ADMIN_PIN.trim().length >= 4) {
      return jsonResponse({ error: 'Akun Admin sudah dikunci melalui variabel server.' }, 409);
    }
    const existingAdmin = await db.first<{ id: string }>(
      "SELECT id FROM users WHERE role = 'admin' LIMIT 1"
    );
    if (existingAdmin) {
      return jsonResponse({ error: 'Akun Kepala Sekolah / Admin pertama sudah dibuat.' }, 409);
    }

    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Body JSON tidak valid.' }, 400);

    const username = normalizeUsername(body.username);
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
    const displayName = cleanStr(body.displayName, 60, 'Kepala Sekolah');
    const settings = await getSettingsRow(db);
    const schoolName = cleanStr(body.schoolName, 100, settings.school_name);

    if (!isValidUsername(username)) {
      return jsonResponse(
        { error: 'Username harus 3–32 karakter (huruf kecil, angka, titik, atau garis bawah).' },
        400
      );
    }
    if (!isValidPin(pin)) {
      return jsonResponse({ error: 'PIN harus terdiri dari 4–16 karakter.' }, 400);
    }
    if (displayName.length < 2) {
      return jsonResponse({ error: 'Nama lengkap minimal 2 karakter.' }, 400);
    }

    const existingUser = await db.first<{ id: string }>(
      'SELECT id FROM users WHERE username = ?',
      [username]
    );
    if (existingUser) {
      return jsonResponse({ error: 'Username sudah dipakai.' }, 409);
    }

    const now = Date.now();
    const uid = makeId('adm');
    const pinHash = await hashPin(pin);

    await db.run(
      `INSERT INTO users (id, username, display_name, school_name, assigned_grade, role, pin_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'admin', ?, ?, ?)`,
      [uid, username, displayName, schoolName, 1, pinHash, now, now]
    );

    const user: ApiUser = {
      uid,
      username,
      displayName,
      schoolName,
      assignedGrade: 1,
      role: 'admin',
      createdAtMs: now,
    };
    const token = await signSessionToken(user, sessionSecret);
    return jsonResponse({ token, user }, 201);
  }

  if (path === '/api/auth/register-teacher' && method === 'POST') {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Body JSON tidak valid.' }, 400);

    const username = normalizeUsername(body.username);
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
    const displayName = cleanStr(body.displayName, 60);
    const settings = await getSettingsRow(db);
    const schoolName = cleanStr(body.schoolName, 100, settings.school_name);
    const assignedGrade = clampInt(body.assignedGrade, 1, 6, 1);

    if (!isValidUsername(username)) {
      return jsonResponse(
        { error: 'Username harus 3–32 karakter (huruf kecil, angka, titik, _ atau -).' },
        400
      );
    }
    if (!isValidPin(pin)) {
      return jsonResponse({ error: 'PIN harus 4–16 karakter.' }, 400);
    }
    if (displayName.length < 2) {
      return jsonResponse({ error: 'Nama lengkap guru minimal 2 karakter.' }, 400);
    }

    const envAdminUsername = normalizeUsername(env.ADMIN_USERNAME || 'kepsek');
    if (env.ADMIN_PIN?.trim() && username === envAdminUsername) {
      return jsonResponse({ error: 'Username tersebut khusus untuk akun Admin.' }, 409);
    }

    const existing = await db.first<{ id: string }>('SELECT id FROM users WHERE username = ?', [
      username,
    ]);
    if (existing) {
      return jsonResponse({ error: 'Username sudah terdaftar. Gunakan username lain.' }, 409);
    }

    const now = Date.now();
    const uid = makeId('usr');
    const pinHash = await hashPin(pin);

    await db.run(
      `INSERT INTO users (id, username, display_name, school_name, assigned_grade, role, pin_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'teacher', ?, ?, ?)`,
      [uid, username, displayName, schoolName, assignedGrade, pinHash, now, now]
    );

    const user: ApiUser = {
      uid,
      username,
      displayName,
      schoolName,
      assignedGrade,
      role: 'teacher',
      createdAtMs: now,
    };
    const token = await signSessionToken(user, sessionSecret);
    return jsonResponse({ token, user }, 201);
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Body JSON tidak valid.' }, 400);

    const username = normalizeUsername(body.username);
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

    if (!username || !pin) {
      return jsonResponse({ error: 'Username dan PIN wajib diisi.' }, 400);
    }

    const envAdminPin = env.ADMIN_PIN?.trim() || '';
    const envAdminUser = normalizeUsername(env.ADMIN_USERNAME || 'kepsek');
    if (envAdminPin && username === envAdminUser) {
      if (!safeTimingEqualStr(pin, envAdminPin)) {
        return jsonResponse({ error: 'Username atau PIN salah.' }, 401);
      }
      const settings = await getSettingsRow(db);
      const user: ApiUser = {
        uid: 'env-admin',
        username: envAdminUser,
        displayName: 'Kepala Sekolah / Admin',
        schoolName: settings.school_name,
        assignedGrade: 1,
        role: 'admin',
      };
      const token = await signSessionToken(user, sessionSecret);
      return jsonResponse({ token, user });
    }

    const row = await db.first<UserRow>('SELECT * FROM users WHERE username = ?', [username]);
    if (!row) {
      return jsonResponse({ error: 'Username atau PIN salah.' }, 401);
    }
    const ok = await verifyPin(pin, row.pin_hash);
    if (!ok) {
      return jsonResponse({ error: 'Username atau PIN salah.' }, 401);
    }

    const user = mapUserRow(row);
    const token = await signSessionToken(user, sessionSecret);
    return jsonResponse({ token, user });
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const authUser = await resolveAuth(request, db, sessionSecret, env);
    if (!authUser) return jsonResponse({ error: 'Sesi tidak valid atau sudah berakhir.' }, 401);
    return jsonResponse({ user: authUser });
  }

  if (path === '/api/auth/change-pin' && method === 'POST') {
    const authUser = await resolveAuth(request, db, sessionSecret, env);
    if (!authUser) return jsonResponse({ error: 'Silakan login terlebih dahulu.' }, 401);
    if (authUser.uid === 'env-admin') {
      return jsonResponse(
        { error: 'PIN Admin dari environment server diubah melalui pengaturan Secrets server.' },
        400
      );
    }

    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Body JSON tidak valid.' }, 400);
    const currentPin = typeof body.currentPin === 'string' ? body.currentPin.trim() : '';
    const newPin = typeof body.newPin === 'string' ? body.newPin.trim() : '';
    if (!isValidPin(newPin)) {
      return jsonResponse({ error: 'PIN baru harus 4–16 karakter.' }, 400);
    }

    const row = await db.first<UserRow>('SELECT * FROM users WHERE id = ?', [authUser.uid]);
    if (!row) return jsonResponse({ error: 'Akun tidak ditemukan.' }, 404);
    if (!(await verifyPin(currentPin, row.pin_hash))) {
      return jsonResponse({ error: 'PIN lama tidak sesuai.' }, 401);
    }

    const nextHash = await hashPin(newPin);
    await db.run('UPDATE users SET pin_hash = ?, updated_at = ? WHERE id = ?', [
      nextHash,
      Date.now(),
      authUser.uid,
    ]);
    return jsonResponse({ ok: true });
  }

  // --- PUBLIC SETTINGS, SUBJECTS, QUESTIONS, RESULTS ---
  if (path === '/api/settings' && method === 'GET') {
    const row = await getSettingsRow(db);
    return jsonResponse({
      gameTitle: row.game_title,
      gameByline: row.game_byline,
      schoolName: row.school_name,
      footerText: row.footer_text,
      updatedByName: row.updated_by_name,
    });
  }

  if (path === '/api/subjects' && method === 'GET') {
    const rows = await db.all<SubjectRow>('SELECT * FROM subjects ORDER BY created_at ASC');
    return jsonResponse({ subjects: rows.map(mapSubjectRow) });
  }

  if (path === '/api/questions' && method === 'GET') {
    const gradeParam = url.searchParams.get('grade');
    const subjectParam = url.searchParams.get('subject');

    if (gradeParam) {
      const grade = clampInt(gradeParam, 1, 6, 1);
      if (subjectParam) {
        const rows = await db.all<QuestionRow>(
          'SELECT * FROM questions WHERE grade = ? AND subject = ? ORDER BY created_at DESC',
          [grade, subjectParam]
        );
        return jsonResponse({ questions: rows.map(mapQuestionRow) });
      }
      const rows = await db.all<QuestionRow>(
        'SELECT * FROM questions WHERE grade = ? ORDER BY created_at DESC',
        [grade]
      );
      return jsonResponse({ questions: rows.map(mapQuestionRow) });
    }

    const rows = await db.all<QuestionRow>('SELECT * FROM questions ORDER BY created_at DESC LIMIT 500');
    return jsonResponse({ questions: rows.map(mapQuestionRow) });
  }

  if (path === '/api/results' && method === 'POST') {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Body JSON tidak valid.' }, 400);

    const studentName = cleanStr(body.studentName, 60);
    const absen = cleanStr(body.absen, 20, '-');
    const settings = await getSettingsRow(db);
    const schoolName = cleanStr(body.schoolName, 100, settings.school_name);
    const grade = clampInt(body.grade, 1, 6, 1);
    const subject = cleanStr(body.subject, 40, 'PAI');
    const score = clampInt(body.score, 0, 5000, 0);
    const coins = clampInt(body.coins, 0, 500, 0);
    const livesLeft = clampInt(body.livesLeft, 0, 3, 0);
    const gatesCleared = clampInt(body.gatesCleared, 0, 5, 0);
    const status = body.status === 'Selesai' ? 'Selesai' : 'Belum Selesai';

    if (studentName.length < 2) {
      return jsonResponse({ error: 'Nama siswa minimal 2 karakter.' }, 400);
    }

    const id = makeId('res');
    const now = Date.now();
    await db.run(
      `INSERT INTO student_results
       (id, student_name, absen, school_name, grade, subject, score, coins, lives_left, gates_cleared, status, synced_to_sheet, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [id, studentName, absen, schoolName, grade, subject, score, coins, livesLeft, gatesCleared, status, now]
    );

    const webhookUrl = settings.gsheet_webhook_url || env.GSHEET_WEBHOOK_URL || '';
    const webhookSecret = env.GSHEET_WEBHOOK_SECRET || '';
    if (webhookUrl) {
      const insertedRow: ResultRow = {
        id,
        student_name: studentName,
        absen,
        school_name: schoolName,
        grade,
        subject,
        score,
        coins,
        lives_left: livesLeft,
        gates_cleared: gatesCleared,
        status,
        synced_to_sheet: 0,
        created_at: now,
      };
      const syncPromise = pushResultsToGsheet(db, webhookUrl, webhookSecret, [insertedRow]);
      if (waitUntil) {
        waitUntil(syncPromise);
      } else {
        void syncPromise;
      }
    }

    return jsonResponse({ id, createdAtMs: now }, 201);
  }

  // --- PROTECTED TEACHER / ADMIN ROUTES ---
  if (path === '/api/results' && method === 'GET') {
    const authUser = await resolveAuth(request, db, sessionSecret, env);
    if (!authUser) return jsonResponse({ error: 'Login diperlukan untuk melihat rekap nilai.' }, 401);

    const gradeParam = url.searchParams.get('grade');
    if (authUser.role === 'teacher') {
      const rows = await db.all<ResultRow>(
        'SELECT * FROM student_results WHERE grade = ? ORDER BY created_at DESC LIMIT 200',
        [authUser.assignedGrade]
      );
      return jsonResponse({ results: rows.map(mapResultRow) });
    }

    if (gradeParam && Number(gradeParam) > 0) {
      const grade = clampInt(gradeParam, 1, 6, 1);
      const rows = await db.all<ResultRow>(
        'SELECT * FROM student_results WHERE grade = ? ORDER BY created_at DESC LIMIT 300',
        [grade]
      );
      return jsonResponse({ results: rows.map(mapResultRow) });
    }

    const rows = await db.all<ResultRow>(
      'SELECT * FROM student_results ORDER BY created_at DESC LIMIT 400'
    );
    return jsonResponse({ results: rows.map(mapResultRow) });
  }

  if (path === '/api/questions' && method === 'POST') {
    const authUser = await resolveAuth(request, db, sessionSecret, env);
    if (!authUser) return jsonResponse({ error: 'Login diperlukan untuk menyimpan soal.' }, 401);

    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Body JSON tidak valid.' }, 400);

    const requestedGrade = clampInt(body.grade, 1, 6, authUser.assignedGrade);
    const targetGrade = authUser.role === 'admin' ? requestedGrade : authUser.assignedGrade;
    const subject = cleanStr(body.subject, 40);
    const soal = cleanStr(body.soal, 500);
    const pembahasan = cleanStr(body.pembahasan, 500, 'Bagus sekali!');
    const jawaban = clampInt(body.jawaban, 0, 3, 0);
    const rawOpts = Array.isArray(body.pilihan) ? body.pilihan : [];
    const pilihan = [
      cleanStr(rawOpts[0], 200),
      cleanStr(rawOpts[1], 200),
      cleanStr(rawOpts[2], 200),
      cleanStr(rawOpts[3], 200),
    ];

    if (!subject || soal.length < 5 || pilihan.some((p) => !p)) {
      return jsonResponse(
        { error: 'Mata pelajaran, pertanyaan (min 5 karakter), dan 4 pilihan jawaban wajib diisi.' },
        400
      );
    }

    const questionId = cleanStr(body.questionId, 80);
    const now = Date.now();
    if (questionId) {
      const existing = await db.first<QuestionRow>('SELECT * FROM questions WHERE id = ?', [
        questionId,
      ]);
      if (!existing) return jsonResponse({ error: 'Soal tidak ditemukan.' }, 404);
      if (authUser.role !== 'admin' && existing.teacher_id !== authUser.uid) {
        return jsonResponse({ error: 'Anda hanya dapat mengubah soal yang Anda buat sendiri.' }, 403);
      }
      await db.run(
        `UPDATE questions SET subject = ?, grade = ?, soal = ?, pilihan_json = ?, jawaban = ?, pembahasan = ?, updated_at = ?
         WHERE id = ?`,
        [subject, targetGrade, soal, JSON.stringify(pilihan), jawaban, pembahasan, now, questionId]
      );
      return jsonResponse({ id: questionId });
    }

    const newId = makeId('q');
    await db.run(
      `INSERT INTO questions (id, subject, grade, soal, pilihan_json, jawaban, pembahasan, teacher_id, teacher_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId,
        subject,
        targetGrade,
        soal,
        JSON.stringify(pilihan),
        jawaban,
        pembahasan,
        authUser.uid,
        authUser.displayName,
        now,
        now,
      ]
    );
    return jsonResponse({ id: newId }, 201);
  }

  if (path.startsWith('/api/questions/') && method === 'DELETE') {
    const authUser = await resolveAuth(request, db, sessionSecret, env);
    if (!authUser) return jsonResponse({ error: 'Login diperlukan.' }, 401);

    const qId = decodeURIComponent(path.slice('/api/questions/'.length));
    const existing = await db.first<QuestionRow>('SELECT * FROM questions WHERE id = ?', [qId]);
    if (!existing) return jsonResponse({ error: 'Soal tidak ditemukan.' }, 404);
    if (authUser.role !== 'admin' && existing.teacher_id !== authUser.uid) {
      return jsonResponse({ error: 'Anda tidak memiliki izin menghapus soal ini.' }, 403);
    }

    await db.run('DELETE FROM questions WHERE id = ?', [qId]);
    return jsonResponse({ ok: true });
  }

  if (path === '/api/subjects' && method === 'POST') {
    const authUser = await resolveAuth(request, db, sessionSecret, env);
    if (!authUser) return jsonResponse({ error: 'Login diperlukan untuk menambah mapel.' }, 401);

    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Body JSON tidak valid.' }, 400);

    const nama = cleanStr(body.nama, 60);
    if (nama.length < 2) {
      return jsonResponse({ error: 'Nama mata pelajaran minimal 2 karakter.' }, 400);
    }
    const namaPendek = cleanStr(body.namaPendek, 24, nama.slice(0, 14));
    const deskripsi = cleanStr(
      body.deskripsi,
      160,
      `Kuis interaktif ${nama} tingkat SD/MI.`
    );
    const warnaAksen = cleanStr(body.warnaAksen, 20, '#0284c7');
    const warnaBadge = cleanStr(body.warnaBadge, 20, '#e0f2fe');
    const warnaGate = clampInt(body.warnaGate, 0, 0xffffff, 0x0284c7);

    const requestedScope = clampInt(body.scopeGrade, 0, 6, 0);
    const scopeGrade =
      authUser.role === 'admin'
        ? requestedScope
        : requestedScope === 0
          ? 0
          : authUser.assignedGrade;

    const id = slugifySubjectId(namaPendek || nama);
    const now = Date.now();
    await db.run(
      `INSERT INTO subjects (id, nama, nama_pendek, deskripsi, warna_aksen, warna_badge, warna_gate, scope_grade, teacher_id, teacher_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        nama,
        namaPendek,
        deskripsi,
        warnaAksen,
        warnaBadge,
        warnaGate,
        scopeGrade,
        authUser.uid,
        authUser.displayName,
        now,
      ]
    );

    return jsonResponse(
      {
        subject: {
          id,
          nama,
          namaPendek,
          deskripsi,
          warnaAksen,
          warnaBadge,
          warnaGate,
          scopeGrade,
          teacherUid: authUser.uid,
          teacherName: authUser.displayName,
          isCustom: true,
          createdAtMs: now,
        },
      },
      201
    );
  }

  if (path.startsWith('/api/subjects/') && method === 'DELETE') {
    const authUser = await resolveAuth(request, db, sessionSecret, env);
    if (!authUser) return jsonResponse({ error: 'Login diperlukan.' }, 401);

    const subId = decodeURIComponent(path.slice('/api/subjects/'.length));
    const existing = await db.first<SubjectRow>('SELECT * FROM subjects WHERE id = ?', [subId]);
    if (!existing) return jsonResponse({ error: 'Mata pelajaran tidak ditemukan.' }, 404);
    if (authUser.role !== 'admin' && existing.teacher_id !== authUser.uid) {
      return jsonResponse({ error: 'Anda tidak memiliki izin menghapus mata pelajaran ini.' }, 403);
    }

    await db.run('DELETE FROM subjects WHERE id = ?', [subId]);
    return jsonResponse({ ok: true });
  }

  if (path === '/api/settings' && method === 'PUT') {
    const authUser = await resolveAuth(request, db, sessionSecret, env);
    if (!authUser) return jsonResponse({ error: 'Login diperlukan untuk mengubah judul.' }, 401);

    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Body JSON tidak valid.' }, 400);

    const gameTitle = cleanStr(body.gameTitle, 80, DEFAULT_SETTINGS.gameTitle);
    const gameByline = cleanStr(body.gameByline, 50, '');
    const schoolName = cleanStr(body.schoolName, 100, DEFAULT_SETTINGS.schoolName);
    const footerText = cleanStr(body.footerText, 100, '');

    if (gameTitle.length < 2 || schoolName.length < 2) {
      return jsonResponse({ error: 'Judul game dan nama sekolah minimal 2 karakter.' }, 400);
    }

    const current = await getSettingsRow(db);
    const now = Date.now();
    await db.run(
      `INSERT INTO app_settings (id, game_title, game_byline, school_name, footer_text, gsheet_webhook_url, updated_by_name, updated_at)
       VALUES ('appConfig', ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         game_title = excluded.game_title,
         game_byline = excluded.game_byline,
         school_name = excluded.school_name,
         footer_text = excluded.footer_text,
         updated_by_name = excluded.updated_by_name,
         updated_at = excluded.updated_at`,
      [
        gameTitle,
        gameByline,
        schoolName,
        footerText,
        current.gsheet_webhook_url,
        authUser.displayName,
        now,
      ]
    );

    return jsonResponse({
      settings: {
        gameTitle,
        gameByline,
        schoolName,
        footerText,
        updatedByName: authUser.displayName,
      },
    });
  }

  if (path === '/api/teacher/import-gsheet' && method === 'POST') {
    const authUser = await resolveAuth(request, db, sessionSecret, env);
    if (!authUser) return jsonResponse({ error: 'Login diperlukan.' }, 401);

    const settings = await getSettingsRow(db);
    const webhookUrl = settings.gsheet_webhook_url || env.GSHEET_WEBHOOK_URL || '';
    const check = validateGsheetWebhookUrl(webhookUrl);
    if (!check.ok || !check.url) {
      return jsonResponse(
        { error: check.ok ? 'URL Web App Google Apps Script belum diatur oleh Admin.' : check.error },
        400
      );
    }

    const importUrl = new URL(check.url);
    importUrl.searchParams.set('action', 'exportQuestions');
    if (env.GSHEET_WEBHOOK_SECRET) {
      importUrl.searchParams.set('secret', env.GSHEET_WEBHOOK_SECRET);
    }

    try {
      const resp = await safeFetchAppsScript(importUrl.toString(), { method: 'GET' });
      if (!resp.ok) {
        return jsonResponse(
          { error: `Gagal membaca Spreadsheet (HTTP ${resp.status}).` },
          502
        );
      }
      const data = JSON.parse(resp.text) as { ok?: boolean; error?: string; questions?: unknown[] };
      if (data.ok === false) {
        return jsonResponse({ error: data.error || 'Google Apps Script menolak permintaan.' }, 400);
      }
      const rows = Array.isArray(data.questions) ? data.questions : [];
      let imported = 0;
      const now = Date.now();

      for (const rawItem of rows.slice(0, 200)) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const item = rawItem as Record<string, unknown>;
        const soal = cleanStr(item.soal, 500);
        const subject = cleanStr(item.subject, 40, 'Matematika');
        const rawGrade = clampInt(item.grade, 1, 6, authUser.assignedGrade);
        const grade = authUser.role === 'admin' ? rawGrade : authUser.assignedGrade;
        const rawOpts = Array.isArray(item.pilihan) ? item.pilihan : [];
        const pilihan = [
          cleanStr(rawOpts[0], 200),
          cleanStr(rawOpts[1], 200),
          cleanStr(rawOpts[2], 200),
          cleanStr(rawOpts[3], 200),
        ];
        const jawaban = clampInt(item.jawaban, 0, 3, 0);
        const pembahasan = cleanStr(item.pembahasan, 500, 'Hebat!');
        if (soal.length < 5 || pilihan.some((p) => !p)) continue;

        await db.run(
          `INSERT INTO questions (id, subject, grade, soal, pilihan_json, jawaban, pembahasan, teacher_id, teacher_name, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            makeId('q'),
            subject,
            grade,
            soal,
            JSON.stringify(pilihan),
            jawaban,
            pembahasan,
            authUser.uid,
            authUser.displayName,
            now,
            now,
          ]
        );
        imported += 1;
      }

      return jsonResponse({ imported });
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Gagal mengimpor soal dari Spreadsheet.' },
        502
      );
    }
  }

  // --- ADMIN / KEPSEK ROUTES ---
  if (path.startsWith('/api/admin/')) {
    const authUser = await resolveAuth(request, db, sessionSecret, env);
    if (!authUser) return jsonResponse({ error: 'Silakan login terlebih dahulu.' }, 401);
    if (authUser.role !== 'admin') {
      return jsonResponse({ error: 'Akses khusus Kepala Sekolah / Admin.' }, 403);
    }

    if (path === '/api/admin/overview' && method === 'GET') {
      const [users, questions, results, settings] = await Promise.all([
        db.all<UserRow>('SELECT * FROM users ORDER BY assigned_grade ASC, display_name ASC'),
        db.all<QuestionRow>('SELECT * FROM questions ORDER BY created_at DESC LIMIT 500'),
        db.all<ResultRow>('SELECT * FROM student_results ORDER BY created_at DESC LIMIT 500'),
        getSettingsRow(db),
      ]);

      return jsonResponse({
        teachers: users.map(mapUserRow),
        questions: questions.map(mapQuestionRow),
        results: results.map(mapResultRow),
        gsheetWebhookUrl: settings.gsheet_webhook_url || '',
        envGsheetConfigured: Boolean(env.GSHEET_WEBHOOK_URL?.trim()),
      });
    }

    if (path === '/api/admin/teachers' && method === 'POST') {
      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Body JSON tidak valid.' }, 400);

      const username = normalizeUsername(body.username);
      const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
      const displayName = cleanStr(body.displayName, 60);
      const settings = await getSettingsRow(db);
      const schoolName = cleanStr(body.schoolName, 100, settings.school_name);
      const assignedGrade = clampInt(body.assignedGrade, 1, 6, 1);
      const role = body.role === 'admin' ? 'admin' : 'teacher';

      if (!isValidUsername(username)) {
        return jsonResponse({ error: 'Username harus 3–32 karakter (a-z, 0-9, ., _, -).' }, 400);
      }
      if (!isValidPin(pin)) {
        return jsonResponse({ error: 'PIN harus 4–16 karakter.' }, 400);
      }
      if (displayName.length < 2) {
        return jsonResponse({ error: 'Nama guru minimal 2 karakter.' }, 400);
      }

      const dup = await db.first<{ id: string }>('SELECT id FROM users WHERE username = ?', [
        username,
      ]);
      if (dup) {
        return jsonResponse({ error: `Username "${username}" sudah digunakan.` }, 409);
      }

      const now = Date.now();
      const uid = makeId(role === 'admin' ? 'adm' : 'usr');
      const pinHash = await hashPin(pin);
      await db.run(
        `INSERT INTO users (id, username, display_name, school_name, assigned_grade, role, pin_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [uid, username, displayName, schoolName, assignedGrade, role, pinHash, now, now]
      );

      return jsonResponse(
        {
          teacher: {
            uid,
            username,
            displayName,
            schoolName,
            assignedGrade,
            role,
            createdAtMs: now,
          },
        },
        201
      );
    }

    if (path.startsWith('/api/admin/teachers/') && method === 'PATCH') {
      const targetId = decodeURIComponent(path.slice('/api/admin/teachers/'.length));
      const existing = await db.first<UserRow>('SELECT * FROM users WHERE id = ?', [targetId]);
      if (!existing) return jsonResponse({ error: 'Akun guru tidak ditemukan.' }, 404);

      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Body JSON tidak valid.' }, 400);

      const displayName = cleanStr(body.displayName, 60, existing.display_name);
      const schoolName = cleanStr(body.schoolName, 100, existing.school_name);
      const assignedGrade = clampInt(body.assignedGrade, 1, 6, existing.assigned_grade);
      const role = body.role === 'admin' ? 'admin' : body.role === 'teacher' ? 'teacher' : existing.role;

      let nextPinHash = existing.pin_hash;
      if (typeof body.newPin === 'string' && body.newPin.trim().length > 0) {
        if (!isValidPin(body.newPin)) {
          return jsonResponse({ error: 'PIN baru harus 4–16 karakter.' }, 400);
        }
        nextPinHash = await hashPin(body.newPin);
      }

      await db.run(
        `UPDATE users SET display_name = ?, school_name = ?, assigned_grade = ?, role = ?, pin_hash = ?, updated_at = ?
         WHERE id = ?`,
        [displayName, schoolName, assignedGrade, role, nextPinHash, Date.now(), targetId]
      );
      return jsonResponse({ ok: true });
    }

    if (path.startsWith('/api/admin/teachers/') && method === 'DELETE') {
      const targetId = decodeURIComponent(path.slice('/api/admin/teachers/'.length));
      if (targetId === authUser.uid) {
        return jsonResponse({ error: 'Anda tidak dapat menghapus akun yang sedang digunakan.' }, 400);
      }
      await db.run('DELETE FROM users WHERE id = ?', [targetId]);
      return jsonResponse({ ok: true });
    }

    if (path === '/api/admin/gsheet' && method === 'PUT') {
      const body = await readJsonBody(request);
      if (!body) return jsonResponse({ error: 'Body JSON tidak valid.' }, 400);
      const check = validateGsheetWebhookUrl(body.gsheetWebhookUrl);
      if (!check.ok) {
        return jsonResponse({ error: check.error }, 400);
      }
      await db.run('UPDATE app_settings SET gsheet_webhook_url = ?, updated_at = ? WHERE id = ?', [
        check.url,
        Date.now(),
        'appConfig',
      ]);
      return jsonResponse({ gsheetWebhookUrl: check.url });
    }

    if (path === '/api/admin/sync-gsheet' && method === 'POST') {
      const body = await readJsonBody(request);
      const forceAll = Boolean(body?.forceAll);
      const settings = await getSettingsRow(db);
      const webhookUrl = settings.gsheet_webhook_url || env.GSHEET_WEBHOOK_URL || '';
      const rows = forceAll
        ? await db.all<ResultRow>('SELECT * FROM student_results ORDER BY created_at ASC LIMIT 500')
        : await db.all<ResultRow>(
            'SELECT * FROM student_results WHERE synced_to_sheet = 0 ORDER BY created_at ASC LIMIT 500'
          );

      if (rows.length === 0) {
        return jsonResponse({ pushed: 0, message: 'Semua nilai sudah tersinkron ke Spreadsheet.' });
      }
      const res = await pushResultsToGsheet(
        db,
        webhookUrl,
        env.GSHEET_WEBHOOK_SECRET || '',
        rows
      );
      if (res.error) {
        return jsonResponse({ error: res.error }, 502);
      }
      return jsonResponse({ pushed: res.pushed });
    }
  }

  return jsonResponse({ error: 'Endpoint API tidak ditemukan.' }, 404);
}
