import React, { useState, useMemo } from 'react';
import {
  History as HistoryIcon,
  Search,
  Trash2,
  Bookmark,
  BookmarkCheck,
  Camera,
  Mic,
  MessageSquareQuote,
  Sparkles,
  Flame,
  Clock
} from 'lucide-react';
import ConfirmModal from './ConfirmModal.jsx';

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getDateGroup(ts) {
  const d = new Date(ts);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = today - 86400000;
  if (ts >= today) return 'Today';
  if (ts >= yesterday) return 'Yesterday';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

const SOURCE_META = {
  search: { label: 'Search', icon: Search, class: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  camera: { label: 'Scanner', icon: Camera, class: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300' },
  voice: { label: 'Voice', icon: Mic, class: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300' },
  context: { label: 'Context', icon: MessageSquareQuote, class: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300' },
  wotd: { label: 'Daily Word', icon: Sparkles, class: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  tap: { label: 'Word Tap', icon: Search, class: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-500/20 dark:text-fuchsia-300' }
};

export default function HistoryView({
  history,
  savedWords,
  streak,
  onOpenTerm,
  onQuickSaveFromHistory,
  onRemoveItem,
  onClearAll
}) {
  const [filterText, setFilterText] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return history.filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (q) {
        const hay = `${item.word} ${item.hindiMeaning || ''} ${item.shortMeaning || ''} ${item.contextSentence || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [history, filterText, sourceFilter]);

  const grouped = useMemo(() => {
    const map = {};
    filtered.forEach((item) => {
      const label = getDateGroup(item.timestamp);
      if (!map[label]) map[label] = [];
      map[label].push(item);
    });
    return Object.entries(map);
  }, [filtered]);

  const todayCount = history.filter((h) => getDateGroup(h.timestamp) === 'Today').length;

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <HistoryIcon className="w-6 h-6 text-sky-600 dark:text-sky-400" />
            Search History
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Every word, phrase & scanned lookup is logged here — completely separate from Saved Vocab.
          </p>
        </div>

        {history.length > 0 && (
          <button
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-300 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear History
          </button>
        )}
      </div>

      {/* Analytics Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 p-3.5 text-center">
          <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {streak?.totalLookups || history.length}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Lookups</div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 p-3.5 text-center">
          <div className="text-xl sm:text-2xl font-extrabold text-sky-600 dark:text-sky-400">
            {todayCount}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Today</div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 p-3.5 text-center">
          <div className="inline-flex items-center gap-1 text-xl sm:text-2xl font-extrabold text-amber-600 dark:text-amber-400">
            <Flame className="w-4 h-4 fill-amber-500 text-amber-500" />
            {streak?.count || 0}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Day Streak</div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Search inside your lookup history..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl text-sm bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 outline-none focus:border-brand-500 text-slate-900 dark:text-white"
          />
        </div>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-2xl text-xs font-semibold bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 outline-none"
        >
          <option value="all">All Sources</option>
          <option value="search">Search</option>
          <option value="camera">Scanner</option>
          <option value="context">Context</option>
          <option value="voice">Voice</option>
          <option value="tap">Word Tap</option>
          <option value="wotd">Word of the Day</option>
        </select>
      </div>

      {/* Grouped History List */}
      {grouped.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#151526] border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <Clock className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="font-bold text-slate-800 dark:text-white">No history yet</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Any English or Hindi word, phrase, or sentence you search will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([dateLabel, items]) => (
            <div key={dateLabel}>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 px-1">
                {dateLabel}
              </h3>
              <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80 shadow-sm">
                {items.map((item) => {
                  const isSaved = savedWords.some((w) => w.id === item.id);
                  const src = SOURCE_META[item.source] || SOURCE_META.search;
                  const SrcIcon = src.icon;

                  return (
                    <div
                      key={item.id + '_' + item.timestamp}
                      onClick={() => onOpenTerm(item.word, item.contextSentence)}
                      className="flex items-start justify-between gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`font-bold text-[15px] text-slate-900 dark:text-white ${item.language === 'hi' ? 'font-deva' : ''}`}>
                            {item.word}
                          </span>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${src.class}`}>
                            <SrcIcon className="w-2.5 h-2.5" /> {src.label}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatTime(item.timestamp)}
                          </span>
                        </div>

                        {item.hindiMeaning && (
                          <div className="font-deva text-xs font-semibold text-fuchsia-700 dark:text-fuchsia-300 mt-0.5">
                            {item.hindiMeaning}
                          </div>
                        )}
                        {item.shortMeaning && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                            {item.shortMeaning}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => onQuickSaveFromHistory(item)}
                          className={`p-2 rounded-xl transition-colors ${
                            isSaved
                              ? 'text-brand-600 bg-brand-50 dark:bg-brand-500/15 dark:text-brand-400'
                              : 'text-slate-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-500/15'
                          }`}
                          title={isSaved ? 'Saved' : 'Save to Vocabulary'}
                        >
                          {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => onRemoveItem(item.id)}
                          className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors"
                          title="Delete from history"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={confirmClear}
        title="Clear all search history?"
        message="This will remove all recent lookup logs. Your Saved Vocabulary and custom collections will NOT be touched."
        confirmLabel="Clear History"
        onConfirm={() => {
          onClearAll();
          setConfirmClear(false);
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
