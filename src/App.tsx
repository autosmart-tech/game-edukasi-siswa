import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Gamepad2, Heart, Home, MessageCircle, RotateCcw, Trophy, Users, Volume2, VolumeX } from 'lucide-react';
import {
  getBuiltinQuestions,
  GradeLevel,
  QUIZ_BANK,
  QuizQuestion,
  SUBJECTS,
  SubjectId,
  SubjectInfo,
} from './data/quizBank';
import { ObbyEngine } from './game/ObbyEngine';
import { soundFx } from './game/soundEffects';
import { StartScreen, StudentSessionInfo } from './components/StartScreen';
import { QuizModal } from './components/QuizModal';
import { TouchControls } from './components/TouchControls';
import { TeacherPanel } from './components/TeacherPanel';
import { OfflineIndicator } from './components/PWAInstallButton';
import { buildStandaloneHtml } from './utils/exportSingleHtml';
import {
  AppSettings,
  DEFAULT_APP_SETTINGS,
  fetchAppSettings,
  fetchQuestionsByGrade,
  fetchSubjects,
  mergeSubjects,
  submitStudentResult,
} from './services/apiService';
import { EmoteMessage, MabarClient, MabarConnectionStatus, RemotePlayerState } from './services/mabarClient';

type GamePhase = 'menu' | 'playing' | 'victory' | 'gameover' | 'teacher';

const QUICK_EMOTES = ['Semangat!', 'Ayo lompat!', 'Tunggu aku!', 'Hore, gerbang terbuka!'];

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-slate-100 p-6">
          <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-lg">
            <h2 className="font-display text-lg font-bold text-rose-700">Terjadi Kendala Aplikasi</h2>
            <p className="mt-2 text-xs text-slate-600">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function NusantaraObbyApp() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ObbyEngine | null>(null);
  const mabarRef = useRef<MabarClient | null>(null);

  const [phase, setPhase] = useState<GamePhase>('menu');
  const [teacherLoginMode, setTeacherLoginMode] = useState<'teacher' | 'admin'>('teacher');
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [studentInfo, setStudentInfo] = useState<StudentSessionInfo>({
    studentName: '',
    absen: '',
    schoolName: DEFAULT_APP_SETTINGS.schoolName,
    roomCode: '',
  });
  const [availableSubjects, setAvailableSubjects] = useState<SubjectInfo[]>(SUBJECTS);
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | null>(null);
  const [selectedGrade, setSelectedGrade] = useState<GradeLevel | null>(null);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  const [score, setScore] = useState(0);
  const [coinsCollected, setCoinsCollected] = useState(0);
  const [lives, setLives] = useState(3);
  const [stage, setStage] = useState(1);
  const [gatesCleared, setGatesCleared] = useState(0);
  const [muted, setMuted] = useState(false);
  const [resultSaved, setResultSaved] = useState(false);

  const [mabarStatus, setMabarStatus] = useState<MabarConnectionStatus>('disconnected');
  const [peers, setPeers] = useState<RemotePlayerState[]>([]);
  const [emoteBanner, setEmoteBanner] = useState<EmoteMessage | null>(null);

  const [showTouch, setShowTouch] = useState(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 860;
  });

  const [activeQuiz, setActiveQuiz] = useState<{
    gateIndex: number;
    question: QuizQuestion;
  } | null>(null);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const emoteTimerRef = useRef<number | null>(null);
  const gateQuestionsRef = useRef<QuizQuestion[]>([]);

  // Refs for latest values inside engine callbacks
  const livesRef = useRef(3);
  const scoreRef = useRef(0);
  const coinsRef = useRef(0);
  const gatesClearedRef = useRef(0);
  const sessionMetaRef = useRef<{
    studentInfo: StudentSessionInfo;
    subject: SubjectId | null;
    grade: GradeLevel | null;
    saved: boolean;
  }>({ studentInfo, subject: null, grade: null, saved: false });

  sessionMetaRef.current.studentInfo = studentInfo;
  sessionMetaRef.current.subject = selectedSubject;
  sessionMetaRef.current.grade = selectedGrade;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2300);
  }, []);

  const persistStudentResult = useCallback(async (status: 'Selesai' | 'Belum Selesai') => {
    const meta = sessionMetaRef.current;
    if (meta.saved || !meta.subject || !meta.grade || !meta.studentInfo.studentName.trim()) return;
    meta.saved = true;
    try {
      await submitStudentResult({
        studentName: meta.studentInfo.studentName,
        absen: meta.studentInfo.absen,
        schoolName: meta.studentInfo.schoolName,
        grade: meta.grade,
        subject: meta.subject,
        score: scoreRef.current,
        coins: coinsRef.current,
        livesLeft: livesRef.current,
        gatesCleared: gatesClearedRef.current,
        status,
      });
      setResultSaved(true);
    } catch {
      // Non-blocking fallback if offline
    }
  }, []);

  const prevDefaultSchoolRef = useRef(DEFAULT_APP_SETTINGS.schoolName);

  const applyAppSettings = useCallback((next: AppSettings) => {
    setAppSettings(next);
    document.title = next.gameByline.trim()
      ? `${next.gameTitle} | ${next.gameByline}`
      : next.gameTitle;
    const prevSchool = prevDefaultSchoolRef.current;
    prevDefaultSchoolRef.current = next.schoolName;
    setStudentInfo((prev) => {
      if (!prev.schoolName.trim() || prev.schoolName === prevSchool) {
        return { ...prev, schoolName: next.schoolName };
      }
      return prev;
    });
  }, []);

  const refreshSubjects = useCallback(async () => {
    try {
      const cloudSubs = await fetchSubjects();
      setAvailableSubjects(mergeSubjects(cloudSubs));
    } catch {
      // Keep existing/built-in subjects if offline
    }
  }, []);

  const refreshAppSettings = useCallback(async () => {
    try {
      const loaded = await fetchAppSettings();
      applyAppSettings(loaded);
    } catch {
      // Keep defaults if offline
    }
  }, [applyAppSettings]);

  useEffect(() => {
    void refreshSubjects();
    void refreshAppSettings();
  }, [refreshSubjects, refreshAppSettings]);

  useEffect(() => {
    const mabar = new MabarClient({
      onStatusChange: (status) => setMabarStatus(status),
      onPeersSync: (nextPeers) => setPeers(nextPeers),
      onPeerMoved: (peer) => {
        engineRef.current?.upsertRemotePlayer(peer);
      },
      onPeerLeft: (playerId) => {
        engineRef.current?.removeRemotePlayer(playerId);
      },
      onEmote: (msg) => {
        setEmoteBanner(msg);
        if (emoteTimerRef.current) window.clearTimeout(emoteTimerRef.current);
        emoteTimerRef.current = window.setTimeout(() => setEmoteBanner(null), 2800);
      },
    });
    mabarRef.current = mabar;
    return () => {
      mabar.disconnect();
      mabarRef.current = null;
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new ObbyEngine(container, {
      onTriggerQuiz: (gateIndex) => {
        const question = gateQuestionsRef.current[gateIndex];
        if (question) {
          setActiveQuiz({ gateIndex, question });
        }
      },
      onCollectCoin: (points) => {
        scoreRef.current += points;
        coinsRef.current += 1;
        setScore(scoreRef.current);
        setCoinsCollected(coinsRef.current);
      },
      onReachFinish: () => {
        void persistStudentResult('Selesai');
        setPhase('victory');
      },
      onFallRespawn: () => {
        showToast('Terjatuh! Kembali ke pulau checkpoint terakhir.');
      },
      onStageProgress: (stageIndex) => {
        setStage(stageIndex);
      },
      onPlayerStateEmit: (state) => {
        mabarRef.current?.sendMove({
          ...state,
          score: scoreRef.current,
        });
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [persistStudentResult, showToast]);

  const activeSubjectInfo =
    availableSubjects.find((s) => s.id === selectedSubject) ?? availableSubjects[0] ?? SUBJECTS[0];

  const handleSelectGrade = (grade: GradeLevel) => {
    setSelectedGrade(grade);
    if (selectedSubject) {
      const currentSub = availableSubjects.find((s) => s.id === selectedSubject);
      if (currentSub?.scopeGrade && currentSub.scopeGrade > 0 && currentSub.scopeGrade !== grade) {
        setSelectedSubject(null);
      }
    }
  };

  const shuffleArray = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const handleStartAdventure = async () => {
    if (!selectedSubject || !selectedGrade || !engineRef.current) return;
    if (studentInfo.studentName.trim().length < 2 || studentInfo.absen.trim().length < 1) {
      showToast('Isi nama lengkap dan nomor absen terlebih dahulu.');
      return;
    }

    setLoadingQuestions(true);
    let cloudPool: QuizQuestion[] = [];
    try {
      cloudPool = await fetchQuestionsByGrade(selectedGrade, selectedSubject);
    } catch {
      cloudPool = [];
    } finally {
      setLoadingQuestions(false);
    }

    // Prioritize live teacher questions from Cloud Firestore, supplement with built-in SD/MI curriculum
    const shuffledCloud = shuffleArray(cloudPool);
    const shuffledBuiltin = shuffleArray(getBuiltinQuestions(selectedSubject, selectedGrade));
    const basePool = [...shuffledCloud, ...shuffledBuiltin];

    if (basePool.length === 0) {
      showToast(
        `Belum ada soal untuk ${activeSubjectInfo.namaPendek} Kelas ${selectedGrade}. Guru dapat menambahkannya di Login Guru Kelas.`
      );
      return;
    }

    const combined = [...shuffledCloud];
    for (const q of shuffledBuiltin) {
      if (combined.length >= 5) break;
      combined.push(q);
    }
    while (combined.length < 5) {
      combined.push(basePool[combined.length % basePool.length]);
    }
    gateQuestionsRef.current = combined.slice(0, 5);

    scoreRef.current = 0;
    coinsRef.current = 0;
    livesRef.current = 3;
    gatesClearedRef.current = 0;
    sessionMetaRef.current.saved = false;

    setScore(0);
    setCoinsCollected(0);
    setLives(3);
    setGatesCleared(0);
    setResultSaved(false);
    setStage(1);
    setActiveQuiz(null);
    setPhase('playing');

    engineRef.current.clearRemotePlayers();
    engineRef.current.startCourse(activeSubjectInfo.warnaGate);

    const roomId =
      studentInfo.roomCode.trim() ||
      `kelas-${selectedGrade}-${selectedSubject.toLowerCase()}`;
    mabarRef.current?.connect({
      roomId,
      name: studentInfo.studentName.trim(),
      absen: studentInfo.absen.trim(),
      grade: selectedGrade,
      subject: selectedSubject,
    });
  };

  const handleReturnToMenu = () => {
    if (phase === 'playing' && (gatesClearedRef.current > 0 || scoreRef.current > 0)) {
      void persistStudentResult('Belum Selesai');
    }
    mabarRef.current?.disconnect();
    setActiveQuiz(null);
    setPhase('menu');
    engineRef.current?.resetToPreview();
  };

  const handleQuizAnswer = (isCorrect: boolean) => {
    if (!activeQuiz || !engineRef.current) return;
    const { gateIndex } = activeQuiz;
    setActiveQuiz(null);
    engineRef.current.setPaused(false);
    engineRef.current.resolveGateQuiz(gateIndex, isCorrect);

    if (isCorrect) {
      scoreRef.current += 100;
      gatesClearedRef.current = Math.max(gatesClearedRef.current, gateIndex + 1);
      setScore(scoreRef.current);
      setGatesCleared(gatesClearedRef.current);
      showToast(`Gerbang ${gateIndex + 1} terbuka! Lanjut ke pulau berikutnya!`);
    } else {
      const nextLives = Math.max(0, livesRef.current - 1);
      livesRef.current = nextLives;
      setLives(nextLives);
      if (nextLives <= 0) {
        engineRef.current.setPaused(true);
        void persistStudentResult('Belum Selesai');
        setPhase('gameover');
      } else {
        showToast(`Kurang tepat! Nyawa tersisa ${nextLives}. Coba jawab lagi!`);
      }
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    soundFx.muted = next;
    setMuted(next);
  };

  const handleDownloadSingleHtml = () => {
    const html = buildStandaloneHtml(QUIZ_BANK, appSettings);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mis-unggulan-al-quran-3d.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('File HTML tunggal berhasil diunduh!');
  };

  const activeRoomLabel =
    studentInfo.roomCode.trim() ||
    (selectedGrade && selectedSubject ? `Kelas ${selectedGrade} · ${activeSubjectInfo.namaPendek}` : '');

  return (
    <div className="relative h-full w-full overflow-hidden bg-sky-200">
      {/* Isolated WebGL Viewport Container */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {/* Start Screen Overlay */}
      {phase === 'menu' && (
        <StartScreen
          studentInfo={studentInfo}
          onChangeStudentInfo={setStudentInfo}
          subjects={availableSubjects}
          selectedSubject={selectedSubject}
          selectedGrade={selectedGrade}
          onSelectSubject={setSelectedSubject}
          onSelectGrade={handleSelectGrade}
          onStart={() => void handleStartAdventure()}
          onOpenTeacherPanel={() => {
            setTeacherLoginMode('teacher');
            setPhase('teacher');
          }}
          onOpenAdminPanel={() => {
            setTeacherLoginMode('admin');
            setPhase('teacher');
          }}
          onDownloadSingleHtml={handleDownloadSingleHtml}
          loadingQuestions={loadingQuestions}
          appSettings={appSettings}
        />
      )}

      {/* Teacher & Admin Panel (Firebase Google Auth + Grade RBAC + Kepsek Overview + Live Title Settings) */}
      {phase === 'teacher' && (
        <TeacherPanel
          initialLoginMode={teacherLoginMode}
          appSettings={appSettings}
          onSettingsUpdated={applyAppSettings}
          onClose={() => {
            setPhase('menu');
            void refreshSubjects();
            void refreshAppSettings();
          }}
        />
      )}

      {/* In-Game HUD */}
      {phase !== 'menu' && phase !== 'teacher' && (
        <header className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3 sm:p-4">
          {/* Top-Left Status Panel */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-x-3.5 gap-y-1.5 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2 text-xs font-bold text-slate-800 shadow-lg sm:px-4 sm:py-2.5 sm:text-sm">
            <div className="flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: activeSubjectInfo.warnaAksen }}
              />
              <span>
                {studentInfo.studentName} · Kls {selectedGrade} ({activeSubjectInfo.namaPendek})
              </span>
            </div>

            <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
              |
            </span>

            <span className="tabular-nums text-sky-700">Gerbang {stage}/5</span>

            <span className="text-slate-300" aria-hidden="true">
              |
            </span>

            <span className="tabular-nums text-amber-700">Skor: {score}</span>

            <span className="text-slate-300" aria-hidden="true">
              |
            </span>

            <div className="flex items-center gap-1" aria-label={`Nyawa ${lives} dari 3`}>
              {[0, 1, 2].map((i) => (
                <Heart
                  key={i}
                  className={`h-4 w-4 ${
                    i < lives
                      ? 'fill-rose-500 text-rose-500'
                      : 'fill-slate-200 text-slate-300'
                  }`}
                />
              ))}
            </div>

            <span className="hidden text-slate-300 md:inline" aria-hidden="true">
              |
            </span>

            <span
              className="hidden items-center gap-1 text-xs font-semibold text-emerald-700 md:inline-flex"
              title={`Ruang Mabar: ${activeRoomLabel}`}
            >
              <Users className="h-3.5 w-3.5" />
              <span className="tabular-nums">
                {mabarStatus === 'connected'
                  ? `Mabar: ${peers.length + 1} pemain`
                  : mabarStatus === 'connecting'
                    ? 'Menghubungkan mabar...'
                    : 'Mode Solo'}
              </span>
            </span>
          </div>

          {/* Top-Right Controls */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTouch((v) => !v)}
              title="Tampilkan / Sembunyikan Kontrol Sentuh"
              className={`flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-lg transition-colors ${
                showTouch
                  ? 'border-sky-600 bg-sky-600 text-white'
                  : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Gamepad2 className="h-4 w-4" />
              <span className="hidden sm:inline">Sentuh</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
              className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 shadow-lg hover:bg-slate-50"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={handleReturnToMenu}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2 text-xs font-bold text-slate-800 shadow-lg hover:bg-slate-50"
            >
              <Home className="h-4 w-4" />
              <span className="whitespace-nowrap">Menu Utama</span>
            </button>
          </div>
        </header>
      )}

      {/* Mabar Quick Cheer Bar (only when connected to multiplayer room & playing) */}
      {phase === 'playing' && mabarStatus === 'connected' && !activeQuiz && (
        <div className="pointer-events-auto fixed top-16 right-3 z-10 hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-2.5 py-1.5 shadow-md sm:flex">
          <MessageCircle className="h-3.5 w-3.5 text-sky-600" />
          {QUICK_EMOTES.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => mabarRef.current?.sendEmote(text)}
              className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-sky-100 hover:text-sky-800"
            >
              {text}
            </button>
          ))}
        </div>
      )}

      {/* Emote Toast Banner */}
      {emoteBanner && (
        <div className="pointer-events-none fixed top-24 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-sky-300 bg-sky-600 px-4 py-1.5 text-xs font-bold text-white shadow-lg">
          {emoteBanner.name}: &ldquo;{emoteBanner.text}&rdquo;
        </div>
      )}

      {/* Toast Message */}
      {toastMsg && (
        <div className="pointer-events-none fixed top-16 left-1/2 z-20 -translate-x-1/2 rounded-xl bg-slate-900/95 px-4 py-2 text-xs font-semibold text-white shadow-lg sm:text-sm">
          {toastMsg}
        </div>
      )}

      {/* Desktop Controls Helper */}
      {phase === 'playing' && !showTouch && !activeQuiz && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-10 hidden -translate-x-1/2 rounded-xl bg-slate-900/80 px-4 py-2 text-xs font-medium text-slate-100 shadow-md sm:block">
          WASD / Panah: Gerak · Spasi: Lompat · Seret Layar / Q-E: Putar Kamera
        </div>
      )}

      {/* Mobile / Touch Virtual Controls */}
      {phase === 'playing' && showTouch && !activeQuiz && (
        <TouchControls
          onMove={(x, y) => engineRef.current?.setVirtualInput(x, y)}
          onJump={() => engineRef.current?.triggerJump()}
        />
      )}

      {/* Quiz Modal */}
      {phase === 'playing' && activeQuiz && selectedGrade && (
        <QuizModal
          question={activeQuiz.question}
          gateIndex={activeQuiz.gateIndex}
          subject={activeSubjectInfo}
          grade={selectedGrade}
          onAnswer={handleQuizAnswer}
        />
      )}

      {/* Victory Modal */}
      {phase === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
              <Trophy className="h-9 w-9" />
            </div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900">
              Selamat, {studentInfo.studentName}!
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Kamu berhasil menaklukkan seluruh 5 gerbang{' '}
              <span className="font-semibold text-slate-800">
                {activeSubjectInfo.namaPendek} Kelas {selectedGrade}
              </span>
              {resultSaved ? ' dan nilaimu sudah tersimpan ke rekap Guru Kelas!' : '!'}
            </p>

            <div className="my-5 grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-center">
              <div>
                <div className="text-xs text-slate-500">Skor Akhir</div>
                <div className="font-display tabular-nums text-xl font-extrabold text-amber-600">
                  {score}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Koin Emas</div>
                <div className="font-display tabular-nums text-xl font-extrabold text-sky-700">
                  {coinsCollected}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Gerbang</div>
                <div className="font-display tabular-nums text-xl font-extrabold text-emerald-600">
                  {gatesCleared}/5
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => void handleStartAdventure()}
                className="font-display flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-600"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Main Lagi</span>
              </button>
              <button
                type="button"
                onClick={handleReturnToMenu}
                className="font-display flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                <Home className="h-4 w-4" />
                <span>Menu Utama</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {phase === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-extrabold text-slate-900">
              Kesempatan Habis!
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Jangan menyerah, {studentInfo.studentName}! Skor kamu saat ini{' '}
              <span className="tabular-nums font-bold text-slate-900">{score}</span>
              {resultSaved ? ' (sudah tercatat di rekap Guru Kelas).' : '.'}
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => void handleStartAdventure()}
                className="font-display flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-600"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Ulangi Level</span>
              </button>
              <button
                type="button"
                onClick={handleReturnToMenu}
                className="font-display flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                <Home className="h-4 w-4" />
                <span>Menu Utama</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <NusantaraObbyApp />
    </AppErrorBoundary>
  );
}
