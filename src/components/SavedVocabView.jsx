import React, { useState, useMemo } from 'react';
import {
  Bookmark,
  Search,
  Plus,
  Volume2,
  Trash2,
  FolderPlus,
  Layers,
  StickyNote,
  X,
  Edit3
} from 'lucide-react';
import { speakText } from '../services/audio.js';
import ConfirmModal from './ConfirmModal.jsx';

const MASTERY_META = [
  { label: 'New', class: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  { label: 'Learning', class: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  { label: 'Familiar', class: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300' },
  { label: 'Mastered', class: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' }
];

export default function SavedVocabView({
  savedWords,
  collections,
  onOpenWord,
  onEditSaveModal,
  onRemoveWord,
  onAddCustomWord,
  onCreateCollection,
  onDeleteCollection,
  onGoToRevise,
  onNotify
}) {
  const [selectedCol, setSelectedCol] = useState('all');
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState('newest'); // newest | alpha | mastery | due
  const [typeFilter, setTypeFilter] = useState('all'); // all | en | hi | phrase
  const [showNewCol, setShowNewCol] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [showAddWord, setShowAddWord] = useState(false);
  const [manualWord, setManualWord] = useState({ word: '', hindiMeaning: '', quickTake: '', note: '' });
  const [deleteTarget, setDeleteTarget] = useState(null);

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const now = Date.now();
    let items = savedWords.filter((item) => {
      if (selectedCol === 'due') {
        if ((item.srs?.nextReviewAt || 0) > now) return false;
      } else if (selectedCol === 'mastered') {
        if ((item.srs?.level || 0) < 3) return false;
      } else if (selectedCol !== 'all') {
        if (!(item.collections || []).includes(selectedCol)) return false;
      }

      if (typeFilter === 'en' && item.language !== 'en') return false;
      if (typeFilter === 'hi' && item.language !== 'hi') return false;
      if (typeFilter === 'phrase' && !item.isPhrase) return false;

      if (q) {
        const hay = `${item.word} ${item.entry?.hindiMeaning || ''} ${item.entry?.quickTake || ''} ${item.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    items = [...items];
    if (sortBy === 'alpha') items.sort((a, b) => a.word.localeCompare(b.word));
    else if (sortBy === 'mastery') items.sort((a, b) => (b.srs?.level || 0) - (a.srs?.level || 0));
    else if (sortBy === 'due') items.sort((a, b) => (a.srs?.nextReviewAt || 0) - (b.srs?.nextReviewAt || 0));
    else items.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));

    return items;
  }, [savedWords, selectedCol, filterText, sortBy, typeFilter]);

  const dueCount = savedWords.filter((w) => (w.srs?.nextReviewAt || 0) <= Date.now()).length;
  const masteredCount = savedWords.filter((w) => (w.srs?.level || 0) >= 3).length;

  const handleCreateList = () => {
    if (!newColName.trim()) return;
    onCreateCollection(newColName.trim());
    setNewColName('');
    setShowNewCol(false);
    onNotify('Created new collection!', 'success');
  };

  const handleAddManual = (e) => {
    e.preventDefault();
    if (!manualWord.word.trim()) return;
    onAddCustomWord({
      word: manualWord.word.trim(),
      hindiMeaning: manualWord.hindiMeaning.trim(),
      quickTake: manualWord.quickTake.trim() || manualWord.hindiMeaning.trim(),
      language: /[\u0900-\u097F]/.test(manualWord.word) ? 'hi' : 'en',
      isPhrase: manualWord.word.trim().split(/\s+/).length > 1,
      register: 'Custom Note',
      meanings: manualWord.quickTake.trim()
        ? [{ partOfSpeech: 'note', definitions: [{ definition: manualWord.quickTake.trim(), hindi: manualWord.hindiMeaning.trim(), example: '' }] }]
        : [],
      synonyms: [],
      antonyms: []
    }, manualWord.note.trim());
    setManualWord({ word: '', hindiMeaning: '', quickTake: '', note: '' });
    setShowAddWord(false);
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Bookmark className="w-6 h-6 text-brand-600 dark:text-brand-400" />
            Saved Vocabulary
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Your personal revision library — separate from Search History.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAddWord(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-brand-400"
          >
            <Plus className="w-4 h-4" /> Add Word
          </button>
          <button
            onClick={onGoToRevise}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold brand-gradient text-white shadow-soft"
          >
            <Layers className="w-4 h-4" /> Revise ({dueCount})
          </button>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 p-3.5 text-center">
          <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {savedWords.length}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Saved</div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 p-3.5 text-center">
          <div className="text-xl sm:text-2xl font-extrabold text-amber-600 dark:text-amber-400">
            {dueCount}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Due to Revise</div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 p-3.5 text-center">
          <div className="text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {masteredCount}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Mastered</div>
        </div>
      </div>

      {/* Collection Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          onClick={() => setSelectedCol('all')}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
            selectedCol === 'all'
              ? 'brand-gradient text-white'
              : 'bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          All ({savedWords.length})
        </button>
        <button
          onClick={() => setSelectedCol('due')}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
            selectedCol === 'due'
              ? 'bg-amber-500 text-white'
              : 'bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          Due ({dueCount})
        </button>
        <button
          onClick={() => setSelectedCol('mastered')}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
            selectedCol === 'mastered'
              ? 'bg-emerald-600 text-white'
              : 'bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          Mastered ({masteredCount})
        </button>

        {collections.map((col) => {
          const count = savedWords.filter((w) => (w.collections || []).includes(col.id)).length;
          const active = selectedCol === col.id;
          return (
            <div key={col.id} className="relative shrink-0 flex items-center">
              <button
                onClick={() => setSelectedCol(col.id)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                  active
                    ? 'brand-gradient text-white'
                    : 'bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: active ? '#fff' : col.color || '#8b5cf6' }}
                />
                {col.name} ({count})
              </button>
              {!col.builtin && active && (
                <button
                  onClick={() => {
                    onDeleteCollection(col.id);
                    setSelectedCol('all');
                  }}
                  className="ml-1 p-1 rounded-full text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                  title="Delete custom list"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        <button
          onClick={() => setShowNewCol((v) => !v)}
          className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border border-dashed border-brand-400 text-brand-600 dark:text-brand-400"
        >
          <FolderPlus className="w-3.5 h-3.5" /> New List
        </button>
      </div>

      {showNewCol && (
        <div className="flex gap-2 p-3 rounded-2xl bg-white dark:bg-[#151526] border border-brand-200 dark:border-brand-700 animate-slide-up">
          <input
            type="text"
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreateList()}
            placeholder="Collection name (e.g. Novels, Interviews, UPSC)"
            className="flex-1 px-3 py-2 rounded-xl text-sm bg-slate-100 dark:bg-slate-800 outline-none text-slate-900 dark:text-white"
          />
          <button
            onClick={handleCreateList}
            className="px-4 py-2 rounded-xl text-xs font-bold brand-gradient text-white"
          >
            Create
          </button>
        </div>
      )}

      {/* Search & Sort Toolbar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter saved words, meanings, or notes..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl text-sm bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 outline-none focus:border-brand-500 text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2.5 rounded-2xl text-xs font-semibold bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 outline-none"
          >
            <option value="all">All Types</option>
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="phrase">Phrases</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-2.5 rounded-2xl text-xs font-semibold bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 outline-none"
          >
            <option value="newest">Newest</option>
            <option value="alpha">A → Z</option>
            <option value="mastery">Mastery</option>
            <option value="due">Due First</option>
          </select>
        </div>
      </div>

      {/* Saved Word List */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#151526] border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <Bookmark className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="font-bold text-slate-800 dark:text-white">No saved words here yet</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Bookmark any word from Search or Scanner to build your revision deck — separate from your lookup history.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((item) => {
            const mastery = MASTERY_META[Math.min(3, item.srs?.level || 0)];
            return (
              <div
                key={item.id}
                onClick={() => onOpenWord(item.entry || { word: item.word })}
                className="group cursor-pointer rounded-2xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 hover:border-brand-400 dark:hover:border-brand-600 p-4 shadow-sm hover:shadow-card transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className={`font-bold text-lg text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors ${item.language === 'hi' ? 'font-deva' : ''}`}>
                        {item.word}
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${mastery.class}`}>
                        {mastery.label}
                      </span>
                    </div>
                    {item.entry?.hindiMeaning && (
                      <div className="font-deva text-sm font-semibold text-fuchsia-700 dark:text-fuchsia-300 mt-0.5">
                        {item.entry.hindiMeaning}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => speakText(item.word, { lang: item.language === 'hi' ? 'hi-IN' : 'en-US' })}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-500/15"
                      title="Speak"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onEditSaveModal(item.entry || { word: item.word })}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-500/15"
                      title="Edit lists / note"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(item)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                      title="Remove from saved"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {item.entry?.quickTake && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                    {item.entry.quickTake}
                  </p>
                )}

                {item.note && (
                  <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-500/10 px-2.5 py-1.5 rounded-xl">
                    <StickyNote className="w-3 h-3 shrink-0" />
                    <span className="truncate">{item.note}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 mt-3">
                  {(item.collections || []).map((cid) => {
                    const col = collections.find((c) => c.id === cid);
                    if (!col) return null;
                    return (
                      <span
                        key={cid}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: col.color }} />
                        {col.name}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Manual Word Modal */}
      {showAddWord && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm animate-fade-in">
          <form
            onSubmit={handleAddManual}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-3.5 animate-slide-up"
          >
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">Add Custom Word / Phrase</h3>
              <button
                type="button"
                onClick={() => setShowAddWord(false)}
                className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              required
              value={manualWord.word}
              onChange={(e) => setManualWord((p) => ({ ...p, word: e.target.value }))}
              placeholder="Word or phrase (English or हिंदी)"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brand-500"
            />
            <input
              type="text"
              value={manualWord.hindiMeaning}
              onChange={(e) => setManualWord((p) => ({ ...p, hindiMeaning: e.target.value }))}
              placeholder="Hindi / English meaning"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm font-deva bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brand-500"
            />
            <textarea
              rows={2}
              value={manualWord.quickTake}
              onChange={(e) => setManualWord((p) => ({ ...p, quickTake: e.target.value }))}
              placeholder="Explanation or example sentence"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brand-500 resize-none"
            />
            <input
              type="text"
              value={manualWord.note}
              onChange={(e) => setManualWord((p) => ({ ...p, note: e.target.value }))}
              placeholder="Memory tip or source note (optional)"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brand-500"
            />

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-sm font-bold brand-gradient text-white shadow-soft"
            >
              Save to Vocabulary
            </button>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove saved word?"
        message={`Remove "${deleteTarget?.word}" from your Saved Vocabulary? (It will not affect your Search History.)`}
        confirmLabel="Remove"
        onConfirm={() => {
          onRemoveWord(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
