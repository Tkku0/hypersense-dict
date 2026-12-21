import React, { useState, useEffect } from 'react';
import { X, Plus, Check, Bookmark, StickyNote } from 'lucide-react';

export default function CollectionModal({
  open,
  wordEntry,
  existingSaved,
  collections,
  onSave,
  onCreateCollection,
  onRemove,
  onClose
}) {
  const [selected, setSelected] = useState(['favorites']);
  const [note, setNote] = useState('');
  const [newListName, setNewListName] = useState('');
  const [showNew, setShowNew] = useState(false);

  useEffect(() => {
    if (open && wordEntry) {
      if (existingSaved) {
        setSelected(existingSaved.collections || ['favorites']);
        setNote(existingSaved.note || '');
      } else {
        const defaults = ['favorites'];
        if (wordEntry.isPhrase || (wordEntry.word || '').trim().split(/\s+/).length > 1) {
          defaults.push('phrases');
        }
        setSelected(defaults);
        setNote('');
      }
      setShowNew(false);
      setNewListName('');
    }
  }, [open, wordEntry, existingSaved]);

  if (!open || !wordEntry) return null;

  const toggle = (id) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddList = () => {
    const trimmed = newListName.trim();
    if (!trimmed) return;
    const updated = onCreateCollection(trimmed);
    const created = updated[updated.length - 1];
    if (created) {
      setSelected((prev) => [...prev, created.id]);
    }
    setNewListName('');
    setShowNew(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 animate-slide-up max-h-[88vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl brand-gradient text-white flex items-center justify-center shrink-0">
              <Bookmark className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                {existingSaved ? 'Edit Saved Word' : 'Save to Vocabulary'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[230px]">
                {wordEntry.word} {wordEntry.hindiMeaning ? `· ${wordEntry.hindiMeaning}` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Collections
            </span>
            <button
              onClick={() => setShowNew((v) => !v)}
              className="flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> New List
            </button>
          </div>

          {showNew && (
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddList()}
                placeholder="e.g. Novels, Interviews, Tough Words"
                className="flex-1 px-3 py-2 rounded-xl text-sm bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-brand-500 outline-none text-slate-900 dark:text-white"
              />
              <button
                onClick={handleAddList}
                className="px-3.5 py-2 rounded-xl text-xs font-bold brand-gradient text-white"
              >
                Add
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {collections.map((col) => {
              const active = selected.includes(col.id);
              return (
                <button
                  key={col.id}
                  onClick={() => toggle(col.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-brand-50 border-brand-500 text-brand-700 dark:bg-brand-500/20 dark:border-brand-400 dark:text-brand-200'
                      : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: col.color || '#8b5cf6' }}
                  />
                  {col.name}
                  {active && <Check className="w-3.5 h-3.5" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mb-5">
          <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            <StickyNote className="w-3.5 h-3.5" /> Personal Note / Where you found it
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Write a personal memory hook, book page, or example..."
            className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-brand-500 outline-none text-slate-900 dark:text-white resize-none"
          />
        </div>

        <div className="flex gap-2.5">
          {existingSaved && (
            <button
              onClick={() => {
                onRemove(existingSaved.id);
                onClose();
              }}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-300 transition-colors"
            >
              Remove
            </button>
          )}
          <button
            onClick={() => {
              onSave(wordEntry, selected.length ? selected : ['favorites'], note.trim());
              onClose();
            }}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold brand-gradient text-white shadow-soft hover:opacity-95 transition-opacity"
          >
            {existingSaved ? 'Save Changes' : 'Save Word'}
          </button>
        </div>
      </div>
    </div>
  );
}
