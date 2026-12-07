import React, { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import { GradeLevel, QuizQuestion, SubjectInfo } from '../data/quizBank';

interface QuizModalProps {
  question: QuizQuestion;
  gateIndex: number;
  subject: SubjectInfo;
  grade: GradeLevel;
  onAnswer: (isCorrect: boolean) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const QuizModal: React.FC<QuizModalProps> = ({
  question,
  gateIndex,
  subject,
  grade,
  onAnswer,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSelect = (idx: number) => {
    if (submitted) return;
    setSelectedIdx(idx);
    setSubmitted(true);
    const correct = idx === question.jawaban;
    window.setTimeout(() => {
      onAnswer(correct);
    }, 1250);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (submitted) return;
      const map: Record<string, number> = {
        Digit1: 0,
        KeyA: 0,
        Digit2: 1,
        KeyB: 1,
        Digit3: 2,
        KeyC: 2,
        Digit4: 3,
        KeyD: 3,
      };
      if (e.code in map) {
        e.preventDefault();
        handleSelect(map[e.code]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const isGuardianNpc = gateIndex === 1 || gateIndex === 3;
  const isCorrect = selectedIdx === question.jawaban;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quiz-question-title"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7">
        {/* Header Metadata (Zero-Pill clean text) */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <HelpCircle className="h-5 w-5" style={{ color: subject.warnaAksen }} />
            <span>
              {isGuardianNpc ? 'Penjaga Ilmu' : 'Batu Kuis'} · Gerbang {gateIndex + 1} dari 5
            </span>
          </div>
          <div className="text-xs font-medium text-slate-500">
            {subject.namaPendek} · Kelas {grade} SD/MI
          </div>
        </div>

        {/* Question */}
        <h2
          id="quiz-question-title"
          className="font-display mb-5 text-lg font-bold leading-snug text-slate-900 sm:text-xl"
        >
          {question.soal}
        </h2>

        {/* Choices A, B, C, D */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {question.pilihan.map((text, idx) => {
            const isPicked = selectedIdx === idx;
            const isAnswer = idx === question.jawaban;

            let btnStyle =
              'border-slate-200 bg-slate-50 text-slate-800 hover:border-sky-400 hover:bg-sky-50';
            if (submitted) {
              if (isAnswer) {
                btnStyle = 'border-emerald-500 bg-emerald-50 text-emerald-900';
              } else if (isPicked && !isAnswer) {
                btnStyle = 'border-rose-500 bg-rose-50 text-rose-900';
              } else {
                btnStyle = 'border-slate-200 bg-slate-50 text-slate-400 opacity-75';
              }
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={submitted}
                onClick={() => handleSelect(idx)}
                className={`flex min-h-[52px] items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${btnStyle}`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-bold text-slate-700 shadow-xs">
                  {OPTION_LETTERS[idx]}
                </span>
                <span className="leading-snug">{text}</span>
              </button>
            );
          })}
        </div>

        {/* Feedback Bar */}
        {submitted ? (
          <div
            className={`mt-4 flex items-start gap-3 rounded-xl border p-3.5 text-sm ${
              isCorrect
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {isCorrect ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            )}
            <div>
              <div className="font-display font-bold">
                {isCorrect
                  ? 'Benar! Gerbang terbuka +100 Skor'
                  : 'Kurang tepat! Karakter terpental mundur'}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed opacity-90">{question.pembahasan}</p>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-center text-xs text-slate-500">
            Pilih jawaban yang tepat atau tekan tombol A / B / C / D di keyboard.
          </p>
        )}
      </div>
    </div>
  );
};
