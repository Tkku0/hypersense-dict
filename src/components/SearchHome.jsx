import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Camera,
  Mic,
  MicOff,
  X,
  Sparkles,
  Volume2,
  Bookmark,
  BookmarkCheck,
  ArrowRight,
  Flame,
  BookOpenCheck,
  MessageSquareQuote,
  Loader2,
  Clock
} from 'lucide-react';
import { OFFLINE_ENTRIES, EXPLORE_CATEGORIES } from '../data/offlineDictionary.js';
import { getSuggestions } from '../services/dictionaryService.js';
import { speakText, supportsVoiceInput, startVoiceRecognition } from '../services/audio.js';

export default function SearchHome({
  wotd,
  streak,
  savedWords,
  history,
  aiActive,
  loading,
  error,
  onSearch,
  onOpenScanner,
  onOpenSaved,
  onOpenHistory,
  onQuickSave,
  onNotify
}) {
  const [query, setQuery] = useState('');
  const [contextMode, setContextMode] = useState(false);
  const [contextSentence, setContextSentence] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSug, setShowSug] = useState(false);
  const [listening, setListening] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all');
  const recognitionRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const results = await getSuggestions(trimmed);
      if (!cancelled) setSuggestions(results);
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setShowSug(false);
    onSearch(trimmed, {
      source: contextMode && contextSentence.trim() ? 'context' : 'search',
      contextSentence: contextMode ? contextSentence.trim() : ''
    });
  };

  const handleVoiceToggle = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    if (!supportsVoiceInput()) {
      onNotify('Voice input is not supported on this browser.', 'error');
      return;
    }
    setListening(true);
    recognitionRef.current = startVoiceRecognition({
      lang: 'en-IN',
      onResult: (transcript) => {
        setQuery(transcript);
        setShowSug(false);
        onSearch(transcript, { source: 'voice' });
      },
      onError: () => {
        setListening(false);
        onNotify('Could not hear clearly. Try again.', 'error');
      },
      onEnd: () => setListening(false)
    });
  };

  const isWotdSaved = savedWords.some((w) => w.id === wotd?.word?.toLowerCase());
  const filteredExplore = OFFLINE_ENTRIES.filter((e) =>
    activeCategory === 'all' ? true : e.category === activeCategory
  ).slice(0, 9);

  const recentPreview = history.slice(0, 5);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Hero Greeting & Search */}
      <div className="relative rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-5 sm:p-8 overflow-visible">
        <div className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-brand-500/10 blur-3xl overflow-hidden" />

        <div className="relative">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Look up any <span className="text-brand-600 dark:text-brand-400">English</span> or{' '}
                <span className="font-deva text-fuchsia-600 dark:text-fuchsia-400">हिंदी</span> word
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Deep Vocabulary.com-style explanations, Hinglish clarity, camera OCR & smart revision.
              </p>
            </div>

            {streak?.count > 0 && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold shrink-0">
                <Flame className="w-4 h-4 fill-amber-500 text-amber-500" />
                {streak.count} day streak
              </div>
            )}
          </div>

          {/* Search Form */}
          <form onSubmit={handleSubmit} className="relative z-20">
            <div className="flex items-center gap-2 p-2 rounded-2xl bg-slate-100/90 dark:bg-[#0e0e19] border border-slate-200 dark:border-slate-700/80 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10 transition-all">
              <Search className="w-5 h-5 text-slate-400 ml-2 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowSug(true);
                }}
                onFocus={() => setShowSug(true)}
                onBlur={() => setTimeout(() => setShowSug(false), 180)}
                placeholder="Type word, phrase, or हिंदी शब्द..."
                className="flex-1 min-w-0 bg-transparent text-[15px] font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none py-1.5"
              />

              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSuggestions([]);
                    inputRef.current?.focus();
                  }}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={handleVoiceToggle}
                className={`p-2 rounded-xl transition-colors ${
                  listening
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'text-slate-500 hover:bg-white dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
                title="Voice search"
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={onOpenScanner}
                className="p-2 rounded-xl bg-brand-100 text-brand-700 hover:bg-brand-200 dark:bg-brand-500/20 dark:text-brand-300 dark:hover:bg-brand-500/30 transition-colors"
                title="Camera Word Scanner"
              >
                <Camera className="w-4 h-4" />
              </button>

              <button
                type="submit"
                disabled={loading || !query.trim()}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold brand-gradient text-white shadow-sm hover:opacity-95 disabled:opacity-50 transition-opacity shrink-0"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
              </button>
            </div>

            {/* Autocomplete Dropdown */}
            {showSug && suggestions.length > 0 && (
              <div className="absolute inset-x-0 top-full mt-2 rounded-2xl bg-white dark:bg-[#1a1a2e] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden z-30 animate-fade-in">
                {suggestions.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onMouseDown={() => {
                      setQuery(item.word);
                      setShowSug(false);
                      onSearch(item.word, {
                        source: 'search',
                        contextSentence: contextMode ? contextSentence.trim() : ''
                      });
                    }}
                    className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-brand-50 dark:hover:bg-brand-500/15 transition-colors border-b last:border-b-0 border-slate-100 dark:border-slate-800/80"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {item.word}
                      </span>
                      {item.local && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                          Rich
                        </span>
                      )}
                    </span>
                    {item.hint && (
                      <span className="font-deva text-xs text-slate-500 dark:text-slate-400 truncate max-w-[42%]">
                        {item.hint}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </form>

          {/* Optional Sentence Context Toggle */}
          <div className="mt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setContextMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-colors ${
                  contextMode
                    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                    : 'text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <MessageSquareQuote className="w-3.5 h-3.5" />
                {contextMode ? 'Hide sentence context' : 'Add sentence for "In this context" meaning'}
              </button>

              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 flex items-center gap-1">
                <Sparkles className={`w-3 h-3 ${aiActive ? 'text-emerald-500' : 'text-slate-400'}`} />
                {aiActive ? 'AI Power Mode Active' : 'Free Hybrid Mode'}
              </span>
            </div>

            {contextMode && (
              <div className="mt-2.5 animate-slide-up">
                <textarea
                  value={contextSentence}
                  onChange={(e) => setContextSentence(e.target.value)}
                  rows={2}
                  placeholder="Paste the full sentence where you saw this word (e.g. 'The desert bloom was ephemeral, vanishing before noon.')"
                  className="w-full px-3.5 py-2.5 rounded-2xl text-sm bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-500/30 text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-indigo-500 resize-none"
                />
              </div>
            )}
          </div>

          {error && (
            <div className="mt-3 px-4 py-2.5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-medium">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Quick Action Cards (Scan + Saved + History) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          onClick={onOpenScanner}
          className="group flex items-center gap-3.5 p-4 rounded-2xl brand-gradient text-white shadow-soft hover:shadow-glow transition-all text-left"
        >
          <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-sm">Scan a Page</div>
            <div className="text-[11px] text-white/80">Point camera & tap any word</div>
          </div>
        </button>

        <button
          onClick={onOpenSaved}
          className="group flex items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 hover:border-brand-300 dark:hover:border-brand-700 transition-all text-left shadow-card dark:shadow-card-dark"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400 flex items-center justify-center">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm text-slate-900 dark:text-white">Saved Vocab</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {savedWords.length} words saved
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
        </button>

        <button
          onClick={onOpenHistory}
          className="group flex items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 hover:border-brand-300 dark:hover:border-brand-700 transition-all text-left shadow-card dark:shadow-card-dark"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm text-slate-900 dark:text-white">Search History</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {history.length} recent lookups
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>

      {/* Word of the Day */}
      {wotd && (
        <div className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-5 sm:p-6">
          <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-brand-500/10 to-transparent" />
          <div className="relative">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                <Sparkles className="w-3 h-3" /> Word of the Day
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => speakText(wotd.word, { lang: 'en-US', rate: 0.92 })}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-brand-600 transition-colors"
                  title="Listen"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onQuickSave(wotd)}
                  className={`p-2 rounded-xl transition-colors ${
                    isWotdSaved
                      ? 'bg-brand-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-brand-600'
                  }`}
                  title={isWotdSaved ? 'Saved' : 'Save word'}
                >
                  {isWotdSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                {wotd.word}
              </h2>
              <span className="text-sm font-semibold text-brand-600 dark:text-brand-400">
                {wotd.syllables}
              </span>
              <span className="font-mono text-xs text-slate-400">{wotd.phonetic}</span>
            </div>

            <div className="font-deva text-base font-bold text-fuchsia-700 dark:text-fuchsia-300 mt-1">
              {wotd.hindiMeaning}
            </div>

            <p className="font-serif text-[15px] sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed mt-2 max-w-2xl">
              {wotd.quickTake}
            </p>

            <button
              onClick={() => onSearch(wotd.word, { source: 'wotd' })}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-brand-600 dark:text-brand-400 hover:gap-2.5 transition-all"
            >
              Read full breakdown <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Recent Lookups Strip */}
      {recentPreview.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2.5 px-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Jump back in
            </h3>
            <button
              onClick={onOpenHistory}
              className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              View all history
            </button>
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {recentPreview.map((item) => (
              <button
                key={item.id}
                onClick={() => onSearch(item.word, { source: 'search', contextSentence: item.contextSentence })}
                className="shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 hover:border-brand-400 transition-colors"
              >
                <span className="font-semibold text-sm text-slate-800 dark:text-slate-100">
                  {item.word}
                </span>
                {item.hindiMeaning && (
                  <span className="font-deva text-xs text-slate-400 truncate max-w-[110px]">
                    {item.hindiMeaning}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Explore Rich Offline Word Bank */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-3 px-1">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Explore Curated Gems (EN ↔ HI)
          </h3>
          <span className="text-[11px] font-semibold text-slate-400">
            Instant · Works Offline
          </span>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-2">
          {EXPLORE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                activeCategory === cat.id
                  ? 'brand-gradient text-white shadow-sm'
                  : 'bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {cat.emoji} {cat.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredExplore.map((entry) => {
            const saved = savedWords.some((w) => w.id === entry.word.toLowerCase());
            return (
              <div
                key={entry.word}
                onClick={() => onSearch(entry.word, { source: 'search' })}
                className="group cursor-pointer rounded-2xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 hover:border-brand-400 dark:hover:border-brand-600 p-4 transition-all shadow-sm hover:shadow-card flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className={`font-bold text-base text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate ${entry.language === 'hi' ? 'font-deva' : ''}`}>
                        {entry.word}
                      </h4>
                      <div className="text-[11px] font-medium text-slate-400 mt-0.5">
                        {entry.register}
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickSave(entry);
                      }}
                      className={`p-1.5 rounded-lg transition-colors ${
                        saved
                          ? 'text-brand-600 bg-brand-50 dark:bg-brand-500/15 dark:text-brand-400'
                          : 'text-slate-300 hover:text-brand-500 dark:text-slate-600'
                      }`}
                    >
                      {saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                    </button>
                  </div>

                  <p className="font-deva text-sm font-semibold text-fuchsia-700 dark:text-fuchsia-300 mt-2 line-clamp-1">
                    {entry.hindiMeaning}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                    {entry.quickTake}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
