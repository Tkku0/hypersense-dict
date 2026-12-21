import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Navbar from './components/Navbar.jsx';
import SearchHome from './components/SearchHome.jsx';
import WordResultView from './components/WordResultView.jsx';
import ScannerView from './components/ScannerView.jsx';
import SavedVocabView from './components/SavedVocabView.jsx';
import HistoryView from './components/HistoryView.jsx';
import ReviseView from './components/ReviseView.jsx';
import SettingsView from './components/SettingsView.jsx';
import CollectionModal from './components/CollectionModal.jsx';
import Toast from './components/Toast.jsx';
import { getWordOfTheDay } from './data/offlineDictionary.js';
import { lookupTerm } from './services/dictionaryService.js';
import { speakText } from './services/audio.js';
import {
  getSettings,
  saveSettings,
  getSavedWords,
  saveWord,
  removeSavedWord,
  reviewSavedWord,
  getCollections,
  addCollection,
  deleteCollection,
  getHistory,
  addToHistory,
  removeHistoryItem,
  clearHistory,
  getStreak,
  resetAllData
} from './services/storage.js';

export default function App() {
  const [activeTab, setActiveTab] = useState('lookup'); // 'lookup' | 'scan' | 'saved' | 'revise' | 'history' | 'settings'
  // Also remove stale free-mode hint banner if user opens a word when AI is active
  const [settings, setSettings] = useState(() => {
    const loaded = getSettings();
    if (loaded.aiApiKey?.trim() && !loaded.aiEnabled) {
      return saveSettings({ aiEnabled: true });
    }
    return loaded;
  });
  const [savedWords, setSavedWords] = useState(() => getSavedWords());
  const [collections, setCollections] = useState(() => getCollections());
  const [history, setHistory] = useState(() => getHistory());
  const [streak, setStreak] = useState(() => getStreak());

  // Lookup view state
  const [currentEntry, setCurrentEntry] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  // Modals & toast
  const [saveModalEntry, setSaveModalEntry] = useState(null);
  const [toast, setToast] = useState(null);

  const wotd = useMemo(() => getWordOfTheDay(), []);

  // Theme management
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (e) => setSystemDark(e.matches);
    mq.addEventListener?.('change', listener);
    return () => mq.removeEventListener?.('change', listener);
  }, []);

  const isDark = settings.theme === 'dark' || (settings.theme === 'system' && systemDark);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  const notify = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2600 ? null : prev));
    }, 2700);
  }, []);

  const refreshState = () => {
    setSettings(getSettings());
    setSavedWords(getSavedWords());
    setCollections(getCollections());
    setHistory(getHistory());
    setStreak(getStreak());
  };

  // Also auto-detect saved API key on startup if user pasted one earlier while toggle was off
  const handleUpdateSettings = (partial) => {
    const next = saveSettings(partial);
    setSettings(next);
  };

  const handleToggleTheme = () => {
    handleUpdateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  const dueCount = useMemo(
    () => savedWords.filter((w) => (w.srs?.nextReviewAt || 0) <= Date.now()).length,
    [savedWords]
  );

  const aiActive = Boolean(settings.aiEnabled && settings.aiApiKey?.trim());

  // Core lookup handler (logs every lookup to History automatically!)
  const performLookup = useCallback(
    async (term, opts = {}) => {
      const {
        source = 'search',
        contextSentence = '',
        openView = true,
        forceAi = false,
        forceFree = false,
        recordHistory = true
      } = opts;
      if (!term || !term.trim()) return null;

      if (openView) {
        setLookupLoading(true);
        setLookupError('');
        setActiveTab('lookup');
      }

      try {
        const result = await lookupTerm(term, {
          contextSentence,
          settings,
          forceAi,
          forceFree,
          skipCache: forceAi
        });
        if (recordHistory) {
          const nextHistory = addToHistory(result, source, contextSentence);
          setHistory(nextHistory);
          setStreak(getStreak());
        }

        if (openView) {
          setCurrentEntry(result);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          if (settings.autoPronounce) {
            speakText(result.word, {
              lang: result.language === 'hi' ? 'hi-IN' : settings.accent || 'en-US',
              rate: settings.speechRate || 0.95,
              audioUrl: result.audioUrl
            });
          }
        }
        return result;
      } catch (err) {
        if (openView) {
          setLookupError(err.message || 'Lookup failed. Check internet connection.');
        }
        throw err;
      } finally {
        if (openView) setLookupLoading(false);
      }
    },
    [settings]
  );

  const handleEnhanceWithAi = async (word, contextSentence) => {
    setAiLoading(true);
    try {
      const enhanced = await lookupTerm(word, {
        contextSentence,
        settings,
        forceAi: true,
        skipCache: true
      });
      setCurrentEntry(enhanced);
      setHistory(addToHistory(enhanced, 'search', contextSentence));
      notify('Deep AI explanation ready!', 'success');
    } catch (err) {
      notify(err.message || 'AI enhancement failed.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  // Save / Bookmark helpers
  const handleQuickToggleSave = (entry) => {
    if (!entry?.word) return;
    const id = entry.word.trim().toLowerCase();
    const exists = savedWords.some((w) => w.id === id);
    if (exists) {
      setSavedWords(removeSavedWord(id));
      notify(`Removed "${entry.word}" from Saved`, 'info');
    } else {
      setSavedWords(saveWord(entry, ['favorites'], ''));
      notify(`Saved "${entry.word}" to Vocabulary!`, 'success');
    }
  };

  const handleQuickSaveFromHistory = async (histItem) => {
    const exists = savedWords.some((w) => w.id === histItem.id);
    if (exists) {
      setSavedWords(removeSavedWord(histItem.id));
      notify(`Removed "${histItem.word}" from Saved`, 'info');
      return;
    }
    try {
      const entry = await lookupTerm(histItem.word, {
        contextSentence: histItem.contextSentence,
        settings
      });
      setSavedWords(saveWord(entry, ['favorites'], ''));
      notify(`Saved "${histItem.word}" to Vocabulary!`, 'success');
    } catch {
      setSavedWords(
        saveWord(
          {
            word: histItem.word,
            language: histItem.language,
            hindiMeaning: histItem.hindiMeaning,
            quickTake: histItem.shortMeaning
          },
          ['favorites'],
          ''
        )
      );
      notify(`Saved "${histItem.word}"!`, 'success');
    }
  };

  const handleModalSave = (entry, cols, note) => {
    setSavedWords(saveWord(entry, cols, note));
    notify(`Saved "${entry.word}"!`, 'success');
  };

  const handleCreateCollection = (name) => {
    const colors = ['#ec4899', '#8b5cf6', '#10b981', '#f59e0b', '#3b82f6', '#06b6d4', '#f43f5e'];
    const color = colors[collections.length % colors.length];
    const next = addCollection(name, color);
    setCollections(next);
    return next;
  };

  const handleDeleteCollection = (id) => {
    setCollections(deleteCollection(id));
    setSavedWords(getSavedWords());
    notify('Collection deleted.', 'info');
  };

  const handleSelectTab = (tab) => {
    if (tab === 'lookup' && activeTab === 'lookup' && currentEntry) {
      setCurrentEntry(null);
      setLookupError('');
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#0b0b14] bg-dots-dark' : 'bg-slate-50 bg-dots-light'} text-slate-900 dark:text-slate-100 transition-colors duration-200`}>
      <Navbar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        savedCount={savedWords.length}
        historyCount={history.length}
        dueCount={dueCount}
        aiActive={aiActive}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
      />

      <main className="lg:pl-64 pb-28 lg:pb-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8">
          {activeTab === 'lookup' && (
            <>
              {lookupLoading && (
                <div className="mb-4 p-4 rounded-2xl bg-white dark:bg-[#151526] border border-brand-200 dark:border-brand-700/60 flex items-center gap-3 shadow-sm animate-fade-in">
                  <div className="w-5 h-5 rounded-full border-2 border-brand-600 border-t-transparent animate-spin" />
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Looking up word, Hindi meaning, synonyms & usage...
                  </span>
                </div>
              )}

              {currentEntry ? (
                <WordResultView
                  entry={currentEntry}
                  savedItem={savedWords.find((w) => w.id === currentEntry.word.toLowerCase())}
                  settings={settings}
                  onBack={() => {
                    setCurrentEntry(null);
                    setLookupError('');
                  }}
                  onLookupWord={(w, ctx) =>
                    performLookup(w, { source: 'tap', contextSentence: ctx || '' })
                  }
                  onOpenSaveModal={(entry) => setSaveModalEntry(entry)}
                  onQuickToggleSave={handleQuickToggleSave}
                  onEnhanceWithAi={handleEnhanceWithAi}
                  aiLoading={aiLoading}
                  onNotify={notify}
                />
              ) : (
                <SearchHome
                  wotd={wotd}
                  streak={streak}
                  savedWords={savedWords}
                  history={history}
                  aiActive={aiActive}
                  loading={lookupLoading}
                  error={lookupError}
                  onSearch={(q, opts) => performLookup(q, opts)}
                  onOpenScanner={() => setActiveTab('scan')}
                  onOpenSaved={() => setActiveTab('saved')}
                  onOpenHistory={() => setActiveTab('history')}
                  onQuickSave={handleQuickToggleSave}
                  onNotify={notify}
                />
              )}
            </>
          )}

          {activeTab === 'scan' && (
            <ScannerView
              settings={settings}
              savedWords={savedWords}
              onLookupWord={(word, opts) =>
                performLookup(word, { ...opts, openView: false })
              }
              onOpenFullWord={(entry) => {
                setHistory(addToHistory(entry, 'camera', entry.contextSentence || ''));
                setStreak(getStreak());
                setCurrentEntry(entry);
                setActiveTab('lookup');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onQuickSave={handleQuickToggleSave}
              onOpenSaveModal={(entry) => setSaveModalEntry(entry)}
              onNotify={notify}
            />
          )}

          {activeTab === 'saved' && (
            <SavedVocabView
              savedWords={savedWords}
              collections={collections}
              onOpenWord={(entry) => {
                if (entry?.meanings?.length) {
                  setCurrentEntry(entry);
                  setActiveTab('lookup');
                } else {
                  performLookup(entry.word, { source: 'search' });
                }
              }}
              onEditSaveModal={(entry) => setSaveModalEntry(entry)}
              onRemoveWord={(id) => {
                setSavedWords(removeSavedWord(id));
                notify('Removed from Saved Vocabulary.', 'info');
              }}
              onAddCustomWord={(entry, note) => {
                setSavedWords(saveWord(entry, ['favorites'], note));
                notify(`Added "${entry.word}" to Saved!`, 'success');
              }}
              onCreateCollection={handleCreateCollection}
              onDeleteCollection={handleDeleteCollection}
              onGoToRevise={() => setActiveTab('revise')}
              onNotify={notify}
            />
          )}

          {activeTab === 'revise' && (
            <ReviseView
              savedWords={savedWords}
              streak={streak}
              onReviewWord={(id, quality) => {
                setSavedWords(reviewSavedWord(id, quality));
                setStreak(getStreak());
              }}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              history={history}
              savedWords={savedWords}
              streak={streak}
              onOpenTerm={(word, ctx) =>
                performLookup(word, { source: 'search', contextSentence: ctx || '' })
              }
              onQuickSaveFromHistory={handleQuickSaveFromHistory}
              onRemoveItem={(id) => {
                setHistory(removeHistoryItem(id));
                notify('Deleted from History.', 'info');
              }}
              onClearAll={() => {
                setHistory(clearHistory());
                notify('Search history cleared.', 'info');
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onDataRestored={refreshState}
              onResetAll={() => {
                resetAllData();
                setCurrentEntry(null);
                refreshState();
                notify('All local data reset.', 'info');
              }}
              onNotify={notify}
            />
          )}
        </div>
      </main>

      <CollectionModal
        open={Boolean(saveModalEntry)}
        wordEntry={saveModalEntry}
        existingSaved={
          saveModalEntry
            ? savedWords.find((w) => w.id === (saveModalEntry.word || '').toLowerCase())
            : null
        }
        collections={collections}
        onSave={handleModalSave}
        onCreateCollection={handleCreateCollection}
        onRemove={(id) => {
          setSavedWords(removeSavedWord(id));
          notify('Removed from Saved Vocabulary.', 'info');
        }}
        onClose={() => setSaveModalEntry(null)}
      />

      <Toast toast={toast} />
    </div>
  );
}
