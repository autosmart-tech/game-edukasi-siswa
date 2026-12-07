import React from 'react';
import { BookOpen, Calculator, ClipboardList, Download, FlaskConical, Play, ShieldCheck, Users } from 'lucide-react';
import { GRADES, GradeLevel, SubjectId, SubjectInfo } from '../data/quizBank';
import { AppSettings } from '../services/apiService';
import { PWAInstallButton } from './PWAInstallButton';

export interface StudentSessionInfo {
  studentName: string;
  absen: string;
  schoolName: string;
  roomCode: string;
}

interface StartScreenProps {
  studentInfo: StudentSessionInfo;
  onChangeStudentInfo: (info: StudentSessionInfo) => void;
  subjects: SubjectInfo[];
  selectedSubject: SubjectId | null;
  selectedGrade: GradeLevel | null;
  onSelectSubject: (subject: SubjectId) => void;
  onSelectGrade: (grade: GradeLevel) => void;
  onStart: () => void;
  onOpenTeacherPanel: () => void;
  onOpenAdminPanel: () => void;
  onDownloadSingleHtml: () => void;
  loadingQuestions: boolean;
  appSettings: AppSettings;
}

function getSubjectIcon(id: SubjectId): React.ReactNode {
  if (id === 'Matematika') return <Calculator className="h-5 w-5" />;
  if (id === 'IPA') return <FlaskConical className="h-5 w-5" />;
  return <BookOpen className="h-5 w-5" />;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  studentInfo,
  onChangeStudentInfo,
  subjects,
  selectedSubject,
  selectedGrade,
  onSelectSubject,
  onSelectGrade,
  onStart,
  onOpenTeacherPanel,
  onOpenAdminPanel,
  onDownloadSingleHtml,
  loadingQuestions,
  appSettings,
}) => {
  const hasStudentData =
    studentInfo.studentName.trim().length >= 2 && studentInfo.absen.trim().length >= 1;
  const visibleSubjects = selectedGrade
    ? subjects.filter((s) => !s.scopeGrade || s.scopeGrade === selectedGrade)
    : subjects;
  const canStart = selectedSubject !== null && selectedGrade !== null && hasStudentData && !loadingQuestions;

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center overflow-y-auto bg-slate-950/35 p-4 sm:p-6">
      <div className="my-auto w-full max-w-2xl rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-2xl sm:p-7">
        {/* Title & Subtitle */}
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-sky-700">
              Mabar Edukasi 3D · Kurikulum SD/MI Indonesia
            </p>
            <h1 className="font-display mt-1 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              {appSettings.gameTitle}
              {appSettings.gameByline.trim() ? (
                <>
                  {' '}
                  <span className="font-semibold text-sky-700">| {appSettings.gameByline}</span>
                </>
              ) : null}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
              Isi data dirimu, pilih kelas dan mata pelajaran, lalu main bareng teman sekelas menaklukkan 5 gerbang kuis!
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <Users className="h-4 w-4" />
              <span>Mode Mabar Aktif</span>
            </div>
            <PWAInstallButton />
          </div>
        </div>

        {/* Step 1: Data Diri Murid */}
        <div className="mb-5">
          <label className="font-display mb-2 block text-sm font-bold text-slate-800">
            1. Isi Data Diri Murid (Wajib)
          </label>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <input
                type="text"
                maxLength={60}
                value={studentInfo.studentName}
                onChange={(e) =>
                  onChangeStudentInfo({ ...studentInfo, studentName: e.target.value })
                }
                placeholder="Nama Lengkap Siswa *"
                aria-label="Nama Lengkap Siswa"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <input
                type="text"
                maxLength={20}
                value={studentInfo.absen}
                onChange={(e) =>
                  onChangeStudentInfo({ ...studentInfo, absen: e.target.value })
                }
                placeholder="No. Absen *"
                aria-label="Nomor Absen"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-4">
              <input
                type="text"
                maxLength={80}
                value={studentInfo.schoolName}
                onChange={(e) =>
                  onChangeStudentInfo({ ...studentInfo, schoolName: e.target.value })
                }
                placeholder="Nama Sekolah (SD/MI)"
                aria-label="Nama Sekolah"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Step 2: Tingkatan Kelas (Menentukan Soal & Ruang Mabar) */}
        <div className="mb-5">
          <label className="font-display mb-2 block text-sm font-bold text-slate-800">
            2. Pilih Kelas (Soal & Ruang Mabar Menyesuaikan Kelas)
          </label>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {GRADES.map((grade) => {
              const active = selectedGrade === grade;
              return (
                <button
                  key={grade}
                  type="button"
                  onClick={() => onSelectGrade(grade)}
                  className={`font-display flex min-h-[46px] items-center justify-center rounded-xl border-2 px-3 py-2 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                    active
                      ? 'border-amber-500 bg-amber-400 text-slate-950 shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Kelas {grade}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 3: Mata Pelajaran (Bawaan + Tambahan Guru) */}
        <div className="mb-5">
          <label className="font-display mb-2 block text-sm font-bold text-slate-800">
            3. Pilih Mata Pelajaran
          </label>
          <div className="grid max-h-56 grid-cols-1 gap-2.5 overflow-y-auto pr-0.5 sm:grid-cols-3">
            {visibleSubjects.map((sub) => {
              const active = selectedSubject === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSelectSubject(sub.id)}
                  className={`flex min-h-[68px] flex-col items-start justify-between rounded-xl border-2 p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                    active
                      ? 'border-sky-600 bg-sky-50 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: sub.warnaBadge,
                        color: sub.warnaAksen,
                      }}
                    >
                      {getSubjectIcon(sub.id)}
                    </span>
                    {active ? (
                      <span className="text-xs font-bold text-sky-700">Dipilih</span>
                    ) : sub.scopeGrade && sub.scopeGrade > 0 ? (
                      <span className="text-[11px] font-semibold text-slate-400">
                        Kls {sub.scopeGrade}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1.5 font-display text-sm font-bold leading-tight text-slate-900">
                    {sub.nama}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Mabar Room Code */}
        <div className="mb-5 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
          <label className="text-xs font-semibold text-slate-600">
            Kode Ruang Mabar (Opsional — kosongkan untuk ruang otomatis per kelas):
          </label>
          <input
            type="text"
            maxLength={30}
            value={studentInfo.roomCode}
            onChange={(e) =>
              onChangeStudentInfo({ ...studentInfo, roomCode: e.target.value })
            }
            placeholder={
              selectedGrade && selectedSubject
                ? `Auto: kelas-${selectedGrade}-${selectedSubject.toLowerCase()}`
                : 'Contoh: sdn01-4a'
            }
            className="h-9 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs text-slate-800 focus:border-sky-500 focus:outline-none sm:w-56"
          />
        </div>

        {/* Primary CTA + Teacher Portal + Single-File HTML Export */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <button
            type="button"
            disabled={!canStart}
            onClick={onStart}
            className={`font-display flex min-h-[52px] flex-1 items-center justify-center gap-2.5 rounded-xl px-5 py-3 text-base font-extrabold tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
              canStart
                ? 'bg-emerald-500 text-white shadow-md hover:bg-emerald-600 active:bg-emerald-700'
                : 'cursor-not-allowed bg-slate-200 text-slate-500'
            }`}
          >
            <Play className="h-5 w-5 fill-current" />
            <span>{loadingQuestions ? 'MEMUAT SOAL...' : 'MULAI PETUALANGAN'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenTeacherPanel}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <ClipboardList className="h-4 w-4 shrink-0 text-sky-700" />
            <span className="whitespace-nowrap">Login Guru Kelas</span>
          </button>

          <button
            type="button"
            onClick={onOpenAdminPanel}
            title="Login Kepala Sekolah / Admin"
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-3 text-xs font-bold text-indigo-900 transition-colors hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
          >
            <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-700" />
            <span className="whitespace-nowrap">Kepsek / Admin</span>
          </button>

          <button
            type="button"
            onClick={onDownloadSingleHtml}
            title="Unduh versi satu file HTML mandiri"
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">HTML</span>
          </button>
        </div>

        {!canStart && !loadingQuestions && (
          <p className="mt-2.5 text-center text-xs font-medium text-slate-500 sm:text-left">
            Lengkapi Nama Siswa, Nomor Absen, Kelas, dan Mata Pelajaran terlebih dahulu.
          </p>
        )}

        {appSettings.footerText.trim() && (
          <footer className="mt-4 border-t border-slate-100 pt-3 text-center text-xs font-medium text-slate-500">
            {appSettings.footerText}
          </footer>
        )}
      </div>
    </div>
  );
};
