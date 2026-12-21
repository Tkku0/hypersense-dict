import React, { useState, useMemo } from 'react';
import {
  Layers,
  Volume2,
  RotateCcw,
  Sparkles,
  Trophy,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Flame
} from 'lucide-react';
import { OFFLINE_ENTRIES } from '../data/offlineDictionary.js';
import { speakText } from '../services/audio.js';

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function ReviseView({ savedWords, streak, onReviewWord }) {
  const [mode, setMode] = useState('flashcards'); // 'flashcards' | 'quiz'
  const [deckSource, setDeckSource] = useState(savedWords.length > 0 ? 'saved' : 'curated');
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  // Quiz state
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [pickedOption, setPickedOption] = useState(null);
  const [quizFinished, setQuizFinished] = useState(false);
  const [quizSeed, setQuizSeed] = useState(1);

  const deck = useMemo(() => {
    if (deckSource === 'saved' && savedWords.length > 0) {
      const now = Date.now();
      const due = savedWords.filter((w) => (w.srs?.nextReviewAt || 0) <= now);
      const list = due.length > 0 ? due : savedWords;
      return list.map((item) => ({
        id: item.id,
        saved: true,
        word: item.word,
        syllables: item.entry?.syllables || item.word,
        phonetic: item.entry?.phonetic || '',
        language: item.language || 'en',
        hindiMeaning: item.entry?.hindiMeaning || '',
        quickTake: item.entry?.quickTake || item.entry?.shortMeaning || '',
        hinglishTip: item.entry?.hinglishTip || '',
        synonyms: item.entry?.synonyms || [],
        antonyms: item.entry?.antonyms || [],
        example: item.entry?.meanings?.[0]?.definitions?.[0]?.example || ''
      }));
    }
    return OFFLINE_ENTRIES.filter((e) => e.hindiMeaning).map((e) => ({
      id: e.word.toLowerCase(),
      saved: false,
      word: e.word,
      syllables: e.syllables || e.word,
      phonetic: e.phonetic || '',
      language: e.language || 'en',
      hindiMeaning: e.hindiMeaning || '',
      quickTake: e.quickTake || '',
      hinglishTip: e.hinglishTip || '',
      synonyms: e.synonyms || [],
      antonyms: e.antonyms || [],
      example: e.meanings?.[0]?.definitions?.[0]?.example || ''
    }));
  }, [deckSource, savedWords]);

  // Quiz questions generated from pool
  const quizQuestions = useMemo(() => {
    const pool = deck.length >= 4 ? deck : OFFLINE_ENTRIES;
    const picked = shuffle(pool).slice(0, Math.min(8, pool.length));
    return picked.map((target) => {
      const distractors = shuffle(
        OFFLINE_ENTRIES.filter((e) => e.word.toLowerCase() !== target.word.toLowerCase() && e.hindiMeaning)
      ).slice(0, 3);
      const options = shuffle([
        { text: target.hindiMeaning, correct: true },
        ...distractors.map((d) => ({ text: d.hindiMeaning, correct: false }))
      ]);
      return { target, options };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, quizSeed]);

  const currentCard = deck[cardIdx % Math.max(1, deck.length)];

  const handleRate = (quality) => {
    if (currentCard?.saved) {
      onReviewWord(currentCard.id, quality);
    }
    setReviewedCount((c) => c + 1);
    setFlipped(false);
    if (cardIdx + 1 >= deck.length) {
      setSessionDone(true);
    } else {
      setTimeout(() => setCardIdx((i) => i + 1), 120);
    }
  };

  const restartFlashcards = () => {
    setCardIdx(0);
    setFlipped(false);
    setSessionDone(false);
    setReviewedCount(0);
  };

  const restartQuiz = () => {
    setQuizIdx(0);
    setQuizScore(0);
    setPickedOption(null);
    setQuizFinished(false);
    setQuizSeed((s) => s + 1);
  };

  const currentQ = quizQuestions[quizIdx];

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-6 h-6 text-brand-600 dark:text-brand-400" />
            Revision Studio
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Spaced-repetition flashcards & quick EN↔HI quizzes.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold">
          <Flame className="w-4 h-4 fill-amber-500 text-amber-500" />
          {streak?.count || 0} day streak
        </div>
      </div>

      {/* Mode & Deck Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80">
          <button
            onClick={() => setMode('flashcards')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              mode === 'flashcards'
                ? 'bg-white dark:bg-[#151526] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            3D Flashcards
          </button>
          <button
            onClick={() => setMode('quiz')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              mode === 'quiz'
                ? 'bg-white dark:bg-[#151526] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Smart Quiz
          </button>
        </div>

        <div className="inline-flex p-1 rounded-2xl bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800">
          <button
            onClick={() => {
              setDeckSource('saved');
              restartFlashcards();
            }}
            disabled={savedWords.length === 0}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all disabled:opacity-40 ${
              deckSource === 'saved'
                ? 'brand-gradient text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            My Saved ({savedWords.length})
          </button>
          <button
            onClick={() => {
              setDeckSource('curated');
              restartFlashcards();
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              deckSource === 'curated'
                ? 'brand-gradient text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Practice Deck
          </button>
        </div>
      </div>

      {/* FLASHCARDS MODE */}
      {mode === 'flashcards' && (
        <div className="max-w-xl mx-auto">
          {sessionDone ? (
            <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 shadow-card p-8 text-center animate-slide-up">
              <div className="w-16 h-16 rounded-3xl brand-gradient text-white flex items-center justify-center mx-auto mb-4 shadow-glow">
                <Trophy className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Session Complete!
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                You revised <strong>{reviewedCount}</strong> words. Your spaced-repetition schedule has been updated.
              </p>
              <div className="flex justify-center gap-3 mt-6">
                <button
                  onClick={restartFlashcards}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl brand-gradient text-white text-sm font-bold shadow-soft"
                >
                  <RotateCcw className="w-4 h-4" /> Revise Again
                </button>
                <button
                  onClick={() => {
                    setMode('quiz');
                    restartQuiz();
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-bold"
                >
                  Take Quiz <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : currentCard ? (
            <div className="space-y-4">
              {/* Progress */}
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 px-1">
                <span>
                  Card {cardIdx + 1} of {deck.length}
                </span>
                <span>{Math.round(((cardIdx + 1) / deck.length) * 100)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full brand-gradient transition-all duration-300"
                  style={{ width: `${((cardIdx + 1) / deck.length) * 100}%` }}
                />
              </div>

              {/* 3D Flip Card */}
              <div
                className="perspective-1000 cursor-pointer h-[330px] sm:h-[360px]"
                onClick={() => setFlipped((f) => !f)}
              >
                <div
                  className={`relative w-full h-full transform-style-3d transition-transform duration-500 ${
                    flipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Front */}
                  <div className="backface-hidden absolute inset-0 rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-6 sm:p-8 flex flex-col items-center justify-center text-center">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 mb-4">
                      {currentCard.language === 'hi' ? 'Hindi → English' : 'English → Hindi'}
                    </span>
                    <h2 className={`font-extrabold text-3xl sm:text-5xl text-slate-900 dark:text-white tracking-tight ${currentCard.language === 'hi' ? 'font-deva' : ''}`}>
                      {currentCard.word}
                    </h2>
                    {currentCard.syllables && currentCard.syllables !== currentCard.word && (
                      <div className="text-sm font-semibold text-brand-600 dark:text-brand-400 mt-2">
                        {currentCard.syllables}
                      </div>
                    )}
                    {currentCard.phonetic && (
                      <div className="font-mono text-xs text-slate-400 mt-1">
                        {currentCard.phonetic}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakText(currentCard.word, {
                          lang: currentCard.language === 'hi' ? 'hi-IN' : 'en-US'
                        });
                      }}
                      className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:text-brand-600 transition-colors"
                    >
                      <Volume2 className="w-4 h-4" /> Hear Pronunciation
                    </button>

                    <span className="absolute bottom-5 text-xs font-medium text-slate-400">
                      Tap card to reveal meaning
                    </span>
                  </div>

                  {/* Back */}
                  <div className="backface-hidden rotate-y-180 absolute inset-0 rounded-3xl bg-gradient-to-br from-brand-600 via-violet-600 to-fuchsia-600 text-white shadow-glow p-6 sm:p-8 flex flex-col justify-between overflow-y-auto">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-white/75">
                          {currentCard.word}
                        </span>
                        <Sparkles className="w-4 h-4 text-white/80" />
                      </div>
                      <div className="font-deva text-2xl sm:text-3xl font-extrabold leading-snug">
                        {currentCard.hindiMeaning || '—'}
                      </div>
                      {currentCard.quickTake && (
                        <p className="text-sm text-white/90 mt-3 leading-relaxed">
                          {currentCard.quickTake}
                        </p>
                      )}
                      {currentCard.hinglishTip && (
                        <div className="mt-3 p-3 rounded-2xl bg-white/15 backdrop-blur-sm text-xs text-white/95 leading-relaxed">
                          <strong>Hinglish:</strong> {currentCard.hinglishTip}
                        </div>
                      )}
                    </div>

                    {currentCard.synonyms?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-3 border-t border-white/20 mt-3">
                        {currentCard.synonyms.slice(0, 4).map((s, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/20"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* SM-2 Rating Buttons */}
              {flipped ? (
                <div className="grid grid-cols-4 gap-2 animate-slide-up">
                  <button
                    onClick={() => handleRate('again')}
                    className="py-3 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold hover:scale-[1.02] transition-transform"
                  >
                    Again
                    <div className="text-[10px] opacity-75 font-medium">5m</div>
                  </button>
                  <button
                    onClick={() => handleRate('hard')}
                    className="py-3 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold hover:scale-[1.02] transition-transform"
                  >
                    Hard
                    <div className="text-[10px] opacity-75 font-medium">1d</div>
                  </button>
                  <button
                    onClick={() => handleRate('good')}
                    className="py-3 rounded-2xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 text-sky-700 dark:text-sky-300 text-xs font-bold hover:scale-[1.02] transition-transform"
                  >
                    Good
                    <div className="text-[10px] opacity-75 font-medium">3d</div>
                  </button>
                  <button
                    onClick={() => handleRate('easy')}
                    className="py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:scale-[1.02] transition-transform"
                  >
                    Easy
                    <div className="text-[10px] opacity-75 font-medium">7d+</div>
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setFlipped(true)}
                  className="w-full py-3.5 rounded-2xl brand-gradient text-white text-sm font-bold shadow-soft hover:opacity-95 transition-opacity"
                >
                  Show Meaning
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* QUIZ MODE */}
      {mode === 'quiz' && (
        <div className="max-w-xl mx-auto">
          {quizFinished ? (
            <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 shadow-card p-8 text-center animate-slide-up">
              <div className="w-16 h-16 rounded-3xl brand-gradient text-white flex items-center justify-center mx-auto mb-4 shadow-glow">
                <Trophy className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Score: {quizScore} / {quizQuestions.length}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                {quizScore === quizQuestions.length
                  ? 'Flawless run! Every single meaning nailed.'
                  : quizScore >= quizQuestions.length * 0.7
                    ? 'Strong recall! A couple more reviews and these are locked in.'
                    : 'Great warm-up! Flip through flashcards once and run it back.'}
              </p>
              <button
                onClick={restartQuiz}
                className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl brand-gradient text-white text-sm font-bold shadow-soft"
              >
                <RotateCcw className="w-4 h-4" /> New Quiz
              </button>
            </div>
          ) : currentQ ? (
            <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-6 space-y-5 animate-slide-up">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                <span>
                  Question {quizIdx + 1} / {quizQuestions.length}
                </span>
                <span className="text-emerald-600 dark:text-emerald-400">Score: {quizScore}</span>
              </div>

              <div className="text-center py-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 mb-2">
                  Pick the correct meaning for
                </div>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
                  {currentQ.target.word}
                </h2>
                <button
                  onClick={() => speakText(currentQ.target.word, { lang: 'en-US' })}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-brand-600"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Listen
                </button>
              </div>

              <div className="space-y-2.5">
                {currentQ.options.map((opt, idx) => {
                  const answered = pickedOption !== null;
                  const isPicked = pickedOption === idx;
                  let style =
                    'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-brand-400';
                  if (answered) {
                    if (opt.correct) {
                      style = 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 text-emerald-800 dark:text-emerald-200';
                    } else if (isPicked && !opt.correct) {
                      style = 'bg-rose-50 dark:bg-rose-500/20 border-rose-500 text-rose-800 dark:text-rose-200';
                    } else {
                      style = 'opacity-50 bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-500';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      disabled={answered}
                      onClick={() => {
                        setPickedOption(idx);
                        if (opt.correct) setQuizScore((s) => s + 1);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border text-left font-deva text-sm font-semibold transition-all ${style}`}
                    >
                      <span>{opt.text}</span>
                      {answered && opt.correct && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
                      {answered && isPicked && !opt.correct && <XCircle className="w-5 h-5 text-rose-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {pickedOption !== null && (
                <button
                  onClick={() => {
                    if (quizIdx + 1 >= quizQuestions.length) {
                      setQuizFinished(true);
                    } else {
                      setQuizIdx((i) => i + 1);
                      setPickedOption(null);
                    }
                  }}
                  className="w-full py-3 rounded-2xl brand-gradient text-white text-sm font-bold shadow-soft flex items-center justify-center gap-2"
                >
                  {quizIdx + 1 >= quizQuestions.length ? 'See Final Score' : 'Next Question'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
