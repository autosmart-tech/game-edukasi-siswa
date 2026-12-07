-- Skema Database Cloudflare D1 & SQLite Lokal
-- Game Edukasi 3D MIS UNGGULAN AL-QUR'AN

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  school_name TEXT NOT NULL,
  assigned_grade INTEGER NOT NULL CHECK (assigned_grade BETWEEN 1 AND 6),
  role TEXT NOT NULL CHECK (role IN ('teacher', 'admin')),
  pin_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  nama_pendek TEXT NOT NULL,
  deskripsi TEXT NOT NULL,
  warna_aksen TEXT NOT NULL,
  warna_badge TEXT NOT NULL,
  warna_gate INTEGER NOT NULL,
  scope_grade INTEGER NOT NULL DEFAULT 0 CHECK (scope_grade BETWEEN 0 AND 6),
  teacher_id TEXT NOT NULL,
  teacher_name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 6),
  soal TEXT NOT NULL,
  pilihan_json TEXT NOT NULL,
  jawaban INTEGER NOT NULL CHECK (jawaban BETWEEN 0 AND 3),
  pembahasan TEXT NOT NULL,
  teacher_id TEXT NOT NULL,
  teacher_name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS student_results (
  id TEXT PRIMARY KEY,
  student_name TEXT NOT NULL,
  absen TEXT NOT NULL,
  school_name TEXT NOT NULL,
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 6),
  subject TEXT NOT NULL,
  score INTEGER NOT NULL,
  coins INTEGER NOT NULL,
  lives_left INTEGER NOT NULL,
  gates_cleared INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Selesai', 'Belum Selesai')),
  synced_to_sheet INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  id TEXT PRIMARY KEY,
  game_title TEXT NOT NULL,
  game_byline TEXT NOT NULL,
  school_name TEXT NOT NULL,
  footer_text TEXT NOT NULL,
  gsheet_webhook_url TEXT NOT NULL DEFAULT '',
  updated_by_name TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_questions_grade_subject ON questions (grade, subject);
CREATE INDEX IF NOT EXISTS idx_results_grade_created ON student_results (grade, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_subjects_created ON subjects (created_at ASC);

INSERT OR IGNORE INTO app_settings (
  id,
  game_title,
  game_byline,
  school_name,
  footer_text,
  gsheet_webhook_url,
  updated_by_name,
  updated_at
) VALUES (
  'appConfig',
  'MIS UNGGULAN AL-QUR''AN',
  'by Mijan-tech',
  'MIS UNGGULAN AL-QUR''AN',
  'Copyright2026 by MIJAN GROUP',
  '',
  'System',
  0
);
