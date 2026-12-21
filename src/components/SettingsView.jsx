import React, { useState, useRef } from 'react';
import {
  Settings as SettingsIcon,
  KeyRound,
  Eye,
  EyeOff,
  Sparkles,
  Volume2,
  Sun,
  Moon,
  Monitor,
  Download,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Database
} from 'lucide-react';
import { testAiConnection } from '../services/dictionaryService.js';
import { exportBackupData, importBackupData, clearLookupCache } from '../services/storage.js';
import ConfirmModal from './ConfirmModal.jsx';

export default function SettingsView({
  settings,
  onUpdateSettings,
  onDataRestored,
  onResetAll,
  onNotify
}) {
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef(null);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const msg = await testAiConnection(settings);
      onUpdateSettings({ aiEnabled: true });
      setTestResult({ ok: true, msg: `${msg} AI Power Mode is now ON.` });
      onNotify('API Key verified & AI Mode turned ON!', 'success');
    } catch (err) {
      setTestResult({ ok: false, msg: err.message || 'Connection failed.' });
      onNotify('API Key check failed.', 'error');
    } finally {
      setTesting(false);
    }
  };

  const handleExport = () => {
    const json = exportBackupData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hypersense-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Backup exported (API key excluded for safety).', 'success');
  };

  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const res = importBackupData(reader.result);
        onDataRestored();
        onNotify(`Restored ${res.savedCount} saved words & ${res.historyCount} history items!`, 'success');
      } catch (err) {
        onNotify(err.message || 'Invalid backup file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5 max-w-2xl mx-auto animate-fade-in">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
          <SettingsIcon className="w-6 h-6 text-brand-600 dark:text-brand-400" />
          Settings & API Power
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Personalize theme, audio, and plug in any AI API key for next-level explanations & OCR.
        </p>
      </div>

      {/* AI API Key Studio */}
      <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl brand-gradient text-white flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-base text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                AI Power Mode (Optional API Key)
                {settings.aiApiKey?.trim() && settings.aiEnabled && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    Active
                  </span>
                )}
                {settings.aiApiKey?.trim() && !settings.aiEnabled && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                    Paused
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Unlocks deep Vocabulary.com stories, Hindi examples, exact context meaning & AI Vision OCR.
              </p>
            </div>
          </div>

          <button
            onClick={() => onUpdateSettings({ aiEnabled: !settings.aiEnabled })}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
              settings.aiEnabled ? 'brand-gradient' : 'bg-slate-300 dark:bg-slate-700'
            }`}
            aria-label="Toggle AI Mode"
          >
            <span
              className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                settings.aiEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Provider Tabs */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() =>
              onUpdateSettings({
                aiProvider: 'gemini',
                aiModel: settings.aiModel?.includes('gpt') ? 'gemini-2.5-flash' : settings.aiModel || 'gemini-2.5-flash'
              })
            }
            className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
              settings.aiProvider === 'gemini'
                ? 'bg-brand-50 border-brand-500 text-brand-700 dark:bg-brand-500/20 dark:border-brand-400 dark:text-brand-200'
                : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            Google Gemini (Recommended)
          </button>
          <button
            onClick={() =>
              onUpdateSettings({
                aiProvider: 'openai-compat',
                aiModel: settings.aiModel?.includes('gemini') ? 'gpt-4o-mini' : settings.aiModel || 'gpt-4o-mini'
              })
            }
            className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
              settings.aiProvider === 'openai-compat'
                ? 'bg-brand-50 border-brand-500 text-brand-700 dark:bg-brand-500/20 dark:border-brand-400 dark:text-brand-200'
                : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            OpenAI / Custom API
          </button>
        </div>

        {/* Key Input */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              {settings.aiProvider === 'gemini' ? 'Gemini API Key' : 'API Key'}
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={settings.aiApiKey || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateSettings({
                    aiApiKey: val,
                    ...(val.trim().length > 8 ? { aiEnabled: true } : { aiEnabled: false })
                  });
                }}
                placeholder={settings.aiProvider === 'gemini' ? 'AIzaSy...' : 'sk-...'}
                className="w-full pl-3.5 pr-11 py-2.5 rounded-xl text-sm font-mono bg-slate-100 dark:bg-[#0e0e19] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-brand-500"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {settings.aiProvider === 'openai-compat' && (
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                Base URL (OpenAI, OpenRouter, Groq, DeepSeek, etc.)
              </label>
              <input
                type="text"
                value={settings.aiBaseUrl || ''}
                onChange={(e) => onUpdateSettings({ aiBaseUrl: e.target.value })}
                placeholder="https://api.openai.com/v1"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm font-mono bg-slate-100 dark:bg-[#0e0e19] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-brand-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Model Name
            </label>
            <input
              type="text"
              value={settings.aiModel || ''}
              onChange={(e) => onUpdateSettings({ aiModel: e.target.value })}
              placeholder={settings.aiProvider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini'}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm font-mono bg-slate-100 dark:bg-[#0e0e19] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-brand-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.aiAutoEnhance !== false}
                onChange={(e) => onUpdateSettings({ aiAutoEnhance: e.target.checked })}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Auto-enhance every lookup with AI when enabled
            </label>

            <button
              onClick={handleTest}
              disabled={testing || !settings.aiApiKey?.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold brand-gradient text-white disabled:opacity-50"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Test API Key
            </button>
          </div>

          {testResult && (
            <div
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold ${
                testResult.ok
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
              }`}
            >
              {testResult.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{testResult.msg}</span>
            </div>
          )}

          <div className="flex items-start gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              Your API key is stored <strong>only inside this browser’s localStorage</strong> for your personal use. It is never sent to any intermediate server and is automatically excluded from JSON backups.
            </span>
          </div>
        </div>
      </div>

      {/* Appearance & Reading Preferences */}
      <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-5 sm:p-6 space-y-4">
        <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-brand-500" /> Appearance & Learning
        </h2>

        {/* Theme */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'light', label: 'Light', icon: Sun },
            { id: 'dark', label: 'Dark', icon: Moon },
            { id: 'system', label: 'System', icon: Monitor }
          ].map((t) => {
            const Icon = t.icon;
            const active = settings.theme === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onUpdateSettings({ theme: t.id })}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold border transition-all ${
                  active
                    ? 'bg-brand-50 border-brand-500 text-brand-700 dark:bg-brand-500/20 dark:border-brand-400 dark:text-brand-200'
                    : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                <Icon className="w-4 h-4" /> {t.label}
              </button>
            );
          })}
        </div>

        {/* Toggles */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">Show Hinglish Tips</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Easy everyday explanations inside word cards</div>
            </div>
            <input
              type="checkbox"
              checked={settings.showHinglish !== false}
              onChange={(e) => onUpdateSettings({ showHinglish: e.target.checked })}
              className="w-5 h-5 rounded accent-brand-600"
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">Show Hindi Example Translations</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Display Devanagari translations beneath example sentences</div>
            </div>
            <input
              type="checkbox"
              checked={settings.showHindiExamples !== false}
              onChange={(e) => onUpdateSettings({ showHindiExamples: e.target.checked })}
              className="w-5 h-5 rounded accent-brand-600"
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">Auto-Pronounce on Lookup</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Speak the word aloud automatically when opened</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(settings.autoPronounce)}
              onChange={(e) => onUpdateSettings({ autoPronounce: e.target.checked })}
              className="w-5 h-5 rounded accent-brand-600"
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <div>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">Speech Speed</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{(settings.speechRate || 0.95).toFixed(2)}x</div>
            </div>
            <input
              type="range"
              min="0.65"
              max="1.25"
              step="0.05"
              value={settings.speechRate || 0.95}
              onChange={(e) => onUpdateSettings({ speechRate: parseFloat(e.target.value) })}
              className="w-36 accent-brand-600"
            />
          </div>
        </div>
      </div>

      {/* Data & Backup */}
      <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-5 sm:p-6 space-y-3">
        <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
          <Database className="w-4 h-4 text-brand-500" /> Backup & Storage
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Export your Saved Vocabulary, Collections, History, and Revision progress as a JSON file anytime.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            onClick={handleExport}
            className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="w-4 h-4" /> Export Backup JSON
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 hover:bg-brand-100"
          >
            <Upload className="w-4 h-4" /> Restore Backup JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json" onChange={handleImport} className="hidden" />
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={() => {
              clearLookupCache();
              onNotify('Cleared lookup cache.', 'info');
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200"
          >
            Clear Lookup Cache
          </button>
          <button
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300 hover:bg-rose-100"
          >
            <Trash2 className="w-3.5 h-3.5" /> Reset All Data
          </button>
        </div>
      </div>

      <ConfirmModal
        open={confirmReset}
        title="Reset everything?"
        message="This will erase all saved words, custom collections, lookup history, streak, and settings from this browser."
        confirmLabel="Erase All"
        onConfirm={() => {
          onResetAll();
          setConfirmReset(false);
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
