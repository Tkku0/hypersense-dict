import React from 'react';
import {
  Search,
  Camera,
  Bookmark,
  History,
  Layers,
  Settings,
  Sun,
  Moon,
  Sparkles
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'lookup', label: 'Search', icon: Search },
  { id: 'scan', label: 'Scan', icon: Camera, highlight: true },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'revise', label: 'Revise', icon: Layers },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings }
];

export default function Navbar({
  activeTab,
  onSelectTab,
  savedCount,
  historyCount,
  dueCount,
  aiActive,
  isDark,
  onToggleTheme
}) {
  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 z-30 w-64 flex-col border-r border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0f0f1b]/90 backdrop-blur-xl px-4 py-6">
        {/* Brand */}
        <button
          onClick={() => onSelectTab('lookup')}
          className="flex items-center gap-3 px-2 mb-8 text-left group"
        >
          <div className="w-10 h-10 rounded-2xl brand-gradient flex items-center justify-center shadow-glow shrink-0">
            <img src="./icon.svg" alt="HyperSense" className="w-10 h-10 rounded-2xl" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-lg tracking-tight text-slate-900 dark:text-white">
                HyperSense
              </span>
            </div>
            <p className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 tracking-wide uppercase">
              EN ↔ HI Visual Dict
            </p>
          </div>
        </button>

        {/* Nav Links */}
        <nav className="flex-1 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge =
              item.id === 'saved'
                ? savedCount
                : item.id === 'history'
                  ? historyCount
                  : item.id === 'revise'
                    ? dueCount
                    : 0;

            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all ${
                  active
                    ? item.highlight
                      ? 'brand-gradient text-white shadow-soft'
                      : 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.4 : 2} />
                  {item.label}
                </span>
                {badge > 0 && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      active
                        ? 'bg-white/25 text-current'
                        : item.id === 'revise'
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Status & Theme Footer */}
        <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2.5">
          <button
            onClick={() => onSelectTab('settings')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
              aiActive
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{aiActive ? 'AI Power Mode ON' : 'Free Mode · Add API Key'}</span>
          </button>

          <button
            onClick={onToggleTheme}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
          >
            <span>{isDark ? 'Dark Theme' : 'Light Theme'}</span>
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-brand-600" />}
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/85 dark:bg-[#0b0b14]/85 backdrop-blur-xl">
        <button onClick={() => onSelectTab('lookup')} className="flex items-center gap-2.5">
          <img src="./icon.svg" alt="HyperSense" className="w-8 h-8 rounded-xl shadow-sm" />
          <div className="leading-tight text-left">
            <div className="font-extrabold text-[15px] tracking-tight text-slate-900 dark:text-white">
              HyperSense
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
              EN ↔ HI Visual Dict
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onSelectTab('settings')}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold transition-colors ${
              aiActive
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
            title="API & Settings"
          >
            <Sparkles className="w-3 h-3" />
            {aiActive ? 'AI' : 'Free'}
          </button>
          <button
            onClick={onToggleTheme}
            className="p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Toggle theme"
          >
            {isDark ? <Sun className="w-[18px] h-[18px] text-amber-400" /> : <Moon className="w-[18px] h-[18px] text-brand-600" />}
          </button>
          <button
            onClick={() => onSelectTab('settings')}
            className={`p-2 rounded-full transition-colors ${
              activeTab === 'settings'
                ? 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            aria-label="Settings"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/92 dark:bg-[#0f0f1b]/92 backdrop-blur-xl pb-safe">
        <div className="grid grid-cols-5 items-center px-2 pt-2">
          {NAV_ITEMS.filter((i) => i.id !== 'settings').map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge =
              item.id === 'saved' ? savedCount : item.id === 'revise' ? dueCount : 0;

            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-all ${
                  active
                    ? 'text-brand-600 dark:text-brand-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.highlight ? (
                  <div
                    className={`w-10 h-10 -mt-5 rounded-2xl flex items-center justify-center shadow-lg transition-transform ${
                      active ? 'brand-gradient text-white scale-105 shadow-glow' : 'brand-gradient text-white opacity-95'
                    }`}
                  >
                    <Icon className="w-5 h-5" strokeWidth={2.3} />
                  </div>
                ) : (
                  <div className="relative">
                    <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 1.9} />
                    {badge > 0 && (
                      <span
                        className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center ${
                          item.id === 'revise'
                            ? 'bg-amber-500 text-white'
                            : 'bg-brand-600 text-white'
                        }`}
                      >
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </div>
                )}
                <span className={`text-[10px] font-semibold ${item.highlight ? 'mt-0.5' : ''}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
