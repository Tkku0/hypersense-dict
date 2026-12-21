import React, { useState } from 'react';
import {
  Volume2,
  Bookmark,
  BookmarkCheck,
  Sparkles,
  Copy,
  Check,
  ArrowLeft,
  Lightbulb,
  BookOpen,
  History as HistoryIcon,
  MessageSquareQuote,
  StickyNote,
  Layers,
  Gauge,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { speakText } from '../services/audio.js';

function ClickableText({ text, onLookupWord }) {
  if (!text) return null;
  const parts = text.split(/(\s+)/);
  return (
    <>
      {parts.map((part, idx) => {
        const clean = part.replace(/^[^\w\u0900-\u097F'-]+|[^\w\u0900-\u097F'-]+$/g, '');
        if (!clean || clean.length < 3 || /^\s+$/.test(part)) {
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        }
        return (
          <span
            key={idx}
            onClick={() => onLookupWord && onLookupWord(clean, text)}
            className="word-token"
            title={`Look up "${clean}"`}
          >
            {part}
          </span>
        );
      })}
    </>
  );
}

export default function WordResultView({
  entry,
  savedItem,
  settings,
  onBack,
  onLookupWord,
  onOpenSaveModal,
  onQuickToggleSave,
  onEnhanceWithAi,
  aiLoading,
  onNotify,
  compact = false
}) {
  const [copied, setCopied] = useState(false);
  const [speakingTag, setSpeakingTag] = useState(null);
  const [activePosIdx, setActivePosIdx] = useState(0);

  if (!entry) return null;

  const isSaved = Boolean(savedItem);
  const meanings = entry.meanings || [];
  const safePosIdx = activePosIdx < meanings.length ? activePosIdx : 0;
  const hasAiKey = Boolean(settings?.aiApiKey?.trim());

  const playAudio = (tag, text, lang, rate, audioUrl = null) => {
    setSpeakingTag(tag);
    speakText(text, {
      lang,
      rate,
      audioUrl,
      onEnd: () => setSpeakingTag(null)
    });
  };

  const handleCopy = async () => {
    const snippet = [
      `${entry.word}${entry.phonetic ? ` ${entry.phonetic}` : ''}`,
      entry.hindiMeaning ? `Hindi: ${entry.hindiMeaning}` : '',
      entry.quickTake ? `\n${entry.quickTake}` : '',
      entry.hinglishTip ? `\nHinglish: ${entry.hinglishTip}` : '',
      entry.synonyms?.length ? `\nSynonyms: ${entry.synonyms.join(', ')}` : '',
      entry.antonyms?.length ? `\nAntonyms: ${entry.antonyms.join(', ')}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      onNotify && onNotify('Copied word card to clipboard!', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify && onNotify('Could not copy to clipboard.', 'error');
    }
  };

    return (
    <div className={`animate-slide-up ${compact ? '' : 'space-y-4'}`}>
      {/* Top Action Bar */}
      {!compact && (
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 hover:border-brand-300 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>

          <div className="flex items-center gap-2">
            {hasAiKey && !entry.aiEnhanced && (
              <button
                onClick={() => onEnhanceWithAi && onEnhanceWithAi(entry.word, entry.contextSentence)}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold brand-gradient text-white shadow-soft hover:opacity-95 disabled:opacity-60 transition-opacity"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
                {aiLoading ? 'Deepening...' : 'AI Deep Dive'}
              </button>
            )}
            <button
              onClick={handleCopy}
              className="p-2 rounded-full bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-brand-600 transition-colors"
              title="Copy card"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
            </button>
            <button
              onClick={() => onOpenSaveModal(entry)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition-all ${
                isSaved
                  ? 'bg-brand-600 border-brand-600 text-white shadow-soft'
                  : 'bg-white dark:bg-[#151526] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-brand-400'
              }`}
            >
              {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
              {isSaved ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {/* AI warning banner if fallback happened */}
      {entry.aiWarning && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-medium bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/30">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{entry.aiWarning}</span>
        </div>
      )}

      {/* Hero Word Card */}
      <div className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-5 sm:p-7">
        <div className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-brand-500/10 blur-3xl" />

        <div className="relative">
          {/* Meta Badges */}
          <div className="flex flex-wrap items-center gap-2 mb-3">
            {entry.register && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                {entry.register}
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {entry.language === 'hi' ? '🇮🇳 Hindi → EN' : '🇬🇧 EN ↔ 🇮🇳 HI'}
            </span>
            {entry.aiEnhanced && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                <Sparkles className="w-3 h-3" /> {entry.engine || 'AI Enhanced'}
              </span>
            )}
          </div>

          {/* Main Word + Save (compact) */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className={`font-extrabold tracking-tight text-slate-900 dark:text-white break-words ${entry.language === 'hi' ? 'font-deva text-3xl sm:text-5xl leading-tight' : 'text-3xl sm:text-5xl'}`}>
                {entry.word}
              </h1>

              {/* Syllables & Phonetics */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-sm">
                {entry.syllables && entry.syllables !== entry.word && (
                  <span className="font-semibold text-brand-600 dark:text-brand-400 tracking-wide">
                    {entry.syllables}
                  </span>
                )}
                {entry.phonetic && (
                  <span className="font-mono text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    {entry.phonetic}
                  </span>
                )}
              </div>
            </div>

            {compact && (
              <button
                onClick={() => (onQuickToggleSave ? onQuickToggleSave(entry) : onOpenSaveModal(entry))}
                className={`p-2.5 rounded-2xl border shrink-0 transition-all ${
                  isSaved
                    ? 'bg-brand-600 border-brand-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {isSaved ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
              </button>
            )}
          </div>

          {/* Hindi / English Primary Meaning Banner */}
          {entry.hindiMeaning && (
            <div className="mt-4 p-4 rounded-2xl brand-gradient-soft border border-brand-200/60 dark:border-brand-500/25">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300 mb-0.5">
                    {entry.language === 'hi' ? 'English Meaning' : 'हिंदी में मतलब'}
                  </div>
                  <div className="font-deva text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                    {entry.hindiMeaning}
                  </div>
                  {entry.transliteration && (
                    <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mt-0.5">
                      {entry.transliteration}
                    </div>
                  )}
                </div>
                <button
                  onClick={() =>
                    playAudio(
                      'hi',
                      entry.language === 'hi' ? entry.word : entry.hindiMeaning.split(',')[0],
                      entry.language === 'hi' ? 'hi-IN' : 'hi-IN',
                      0.9
                    )
                  }
                  className={`p-2.5 rounded-xl shrink-0 transition-all ${
                    speakingTag === 'hi'
                      ? 'brand-gradient text-white scale-105'
                      : 'bg-white dark:bg-slate-800 text-brand-700 dark:text-brand-300 shadow-sm hover:scale-105'
                  }`}
                  title="Listen in Hindi"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Pronunciation Controls */}
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <button
              onClick={() =>
                playAudio(
                  'us',
                  entry.word,
                  entry.language === 'hi' ? 'hi-IN' : 'en-US',
                  settings?.speechRate || 0.95,
                  entry.language === 'en' ? entry.audioUrl : null
                )
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                speakingTag === 'us'
                  ? 'brand-gradient text-white border-transparent'
                  : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand-400'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              {entry.language === 'hi' ? 'Hindi Voice' : 'US English'}
            </button>

            {entry.language === 'en' && (
              <button
                onClick={() =>
                  playAudio(
                    'uk',
                    entry.word,
                    'en-GB',
                    settings?.speechRate || 0.95,
                    entry.audioUrlUk || null
                  )
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  speakingTag === 'uk'
                    ? 'brand-gradient text-white border-transparent'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand-400'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" /> UK
              </button>
            )}

            <button
              onClick={() =>
                playAudio('slow', entry.word, entry.language === 'hi' ? 'hi-IN' : 'en-US', 0.65, null)
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                speakingTag === 'slow'
                  ? 'brand-gradient text-white border-transparent'
                  : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand-400'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" /> Slow
            </button>
          </div>

          {/* Vocabulary.com Style "Quick Take" */}
          {entry.quickTake && (
            <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                  <BookOpen className="w-3.5 h-3.5" /> The Quick Take
                </div>
                {hasAiKey && !entry.aiEnhanced && onEnhanceWithAi && (
                  <button
                    onClick={() => onEnhanceWithAi(entry.word, entry.contextSentence)}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold brand-gradient text-white shadow-sm disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${aiLoading ? 'animate-spin' : ''}`} />
                    {aiLoading ? 'Enhancing...' : 'AI Deep Dive'}
                  </button>
                )}
              </div>
              <p className="font-serif text-[17px] sm:text-[19px] leading-relaxed text-slate-800 dark:text-slate-100">
                <ClickableText text={entry.quickTake} onLookupWord={onLookupWord} />
              </p>
            </div>
          )}

          {/* Hinglish Memory Explanation */}
          {settings?.showHinglish !== false && entry.hinglishTip && (
            <div className="mt-4 p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 mb-1">
                <Lightbulb className="w-3.5 h-3.5" /> Easy Hinglish Feel
              </div>
              <p className="text-sm text-amber-950/90 dark:text-amber-100/90 leading-relaxed">
                {entry.hinglishTip}
              </p>
            </div>
          )}

          {/* Personal Note (if saved with note) */}
          {savedItem?.note && (
            <div className="mt-3 p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200/70 dark:border-sky-500/20 flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300 mb-1">
                  <StickyNote className="w-3.5 h-3.5" /> Your Note
                </div>
                <p className="text-sm text-sky-950 dark:text-sky-100">{savedItem.note}</p>
              </div>
              <button
                onClick={() => onOpenSaveModal(entry)}
                className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline shrink-0"
              >
                Edit
              </button>
            </div>
          )}
        </div>
      </div>

      {/* "In This Context" Card */}
      {(entry.inContext || entry.contextSentence) && (
        <div className="mt-4 rounded-3xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-500/30 p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 mb-2">
            <MessageSquareQuote className="w-4 h-4" /> In This Context
          </div>
          {entry.contextSentence && (
            <p className="text-sm italic text-slate-700 dark:text-slate-300 bg-white/70 dark:bg-slate-900/50 rounded-xl px-3.5 py-2.5 mb-2.5 border border-indigo-100 dark:border-indigo-500/20">
              “<ClickableText text={entry.contextSentence} onLookupWord={onLookupWord} />”
            </p>
          )}
          {entry.inContext && (
            <p className="text-sm font-medium text-indigo-950 dark:text-indigo-100 leading-relaxed">
              {entry.inContext}
            </p>
          )}
        </div>
      )}

      {/* Detailed Meanings & Usage */}
      {meanings.length > 0 && (
        <div className="mt-4 rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <Layers className="w-4 h-4 text-brand-500" /> Meanings & Examples
            </h2>

            {meanings.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {meanings.map((m, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActivePosIdx(idx)}
                    className={`px-3 py-1 rounded-full text-xs font-bold capitalize transition-all whitespace-nowrap ${
                      safePosIdx === idx
                        ? 'brand-gradient text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {m.partOfSpeech}
                  </button>
                ))}
              </div>
            )}
          </div>

          {meanings[safePosIdx] && (
            <div>
              <div className="inline-block px-2.5 py-0.5 mb-3 rounded-lg text-xs font-bold capitalize bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                {meanings[safePosIdx].partOfSpeech}
              </div>

              <ol className="space-y-4">
                {(meanings[safePosIdx].definitions || []).map((def, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
                        <ClickableText text={def.definition} onLookupWord={onLookupWord} />
                      </p>
                      {def.hindi && (
                        <p className="font-deva text-sm font-medium text-brand-700 dark:text-brand-300 mt-1">
                          {def.hindi}
                        </p>
                      )}
                      {def.example && (
                        <div className="mt-2 pl-3 border-l-2 border-brand-300 dark:border-brand-700">
                          <p className="text-sm italic text-slate-600 dark:text-slate-400">
                            “<ClickableText text={def.example} onLookupWord={onLookupWord} />”
                          </p>
                          {settings?.showHindiExamples !== false && def.hindiExample && (
                            <p className="font-deva text-xs text-slate-500 dark:text-slate-400 mt-1">
                              {def.hindiExample}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <p className="mt-4 text-[11px] text-slate-400 dark:text-slate-500">
            Tip: Tap any word inside a definition or example to jump straight to its meaning.
          </p>
        </div>
      )}

      {/* Synonyms & Antonyms */}
      {(entry.synonyms?.length > 0 || entry.antonyms?.length > 0) && (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {entry.synonyms?.length > 0 && (
            <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-card dark:shadow-card-dark">
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-3">
                Synonyms · समानार्थी
              </h3>
              <div className="flex flex-wrap gap-2">
                {entry.synonyms.map((syn, idx) => (
                  <button
                    key={idx}
                    onClick={() => onLookupWord(syn)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25 border border-emerald-200/60 dark:border-emerald-500/25 transition-colors"
                  >
                    {syn}
                  </button>
                ))}
              </div>
            </div>
          )}

          {entry.antonyms?.length > 0 && (
            <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 p-5 shadow-card dark:shadow-card-dark">
              <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-3">
                Antonyms · विलोम
              </h3>
              <div className="flex flex-wrap gap-2">
                {entry.antonyms.map((ant, idx) => (
                  <button
                    key={idx}
                    onClick={() => onLookupWord(ant)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25 border border-rose-200/60 dark:border-rose-500/25 transition-colors"
                  >
                    {ant}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Usage, Collocations, Word Family, Etymology & Mnemonic */}
      {(entry.collocations?.length > 0 ||
        entry.wordFamily?.length > 0 ||
        entry.etymology ||
        entry.mnemonic ||
        entry.usageNote) && (
        <div className="mt-4 rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 p-5 sm:p-6 shadow-card dark:shadow-card-dark space-y-4">
          {entry.mnemonic && (
            <div className="p-3.5 rounded-2xl bg-fuchsia-50/80 dark:bg-fuchsia-500/10 border border-fuchsia-200/60 dark:border-fuchsia-500/20">
              <div className="text-[11px] font-bold uppercase tracking-wider text-fuchsia-700 dark:text-fuchsia-300 mb-1">
                🧠 Memory Trick
              </div>
              <p className="text-sm font-medium text-fuchsia-950 dark:text-fuchsia-100">
                {entry.mnemonic}
              </p>
            </div>
          )}

          {entry.collocations?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Common Pairings (Collocations)
              </h4>
              <div className="flex flex-wrap gap-2">
                {entry.collocations.map((col, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1 rounded-xl text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {col}
                  </span>
                ))}
              </div>
            </div>
          )}

          {entry.wordFamily?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Word Family
              </h4>
              <div className="flex flex-wrap gap-2">
                {entry.wordFamily.map((wf, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1 rounded-xl text-xs font-semibold bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                  >
                    {wf}
                  </span>
                ))}
              </div>
            </div>
          )}

          {entry.etymology && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1.5">
                <HistoryIcon className="w-3.5 h-3.5" /> Word Origin (Etymology)
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {entry.etymology}
              </p>
            </div>
          )}

          {entry.usageNote && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                <strong className="text-slate-700 dark:text-slate-200">Usage note:</strong>{' '}
                {entry.usageNote}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
