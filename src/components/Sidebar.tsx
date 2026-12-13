import React from 'react';
import {
  Code2,
  Film,
  Heart,
  Home,
  Library,
  Monitor,
  Music,
  Server,
  Settings,
  Smartphone,
  Tv,
  X,
} from 'lucide-react';
import {
  DeviceLayoutMode,
  JellyfinConnection,
  LibraryView,
  NavSection,
} from '../types/jellyfin';

interface SidebarProps {
  activeSection: NavSection;
  activeLibraryId: string | null;
  libraries: LibraryView[];
  connection: JellyfinConnection | null;
  layoutMode: DeviceLayoutMode;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (section: NavSection, libraryId?: string | null) => void;
  onChangeLayoutMode: (mode: DeviceLayoutMode) => void;
  onOpenServerModal: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  activeLibraryId,
  libraries,
  connection,
  layoutMode,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onChangeLayoutMode,
  onOpenServerModal,
}) => {
  const primaryItems: Array<{ id: NavSection; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Главная', icon: <Home className="w-4 h-4" /> },
    { id: 'movies', label: 'Фильмы', icon: <Film className="w-4 h-4" /> },
    { id: 'series', label: 'Сериалы', icon: <Tv className="w-4 h-4" /> },
    { id: 'music', label: 'Музыка', icon: <Music className="w-4 h-4" /> },
    { id: 'favorites', label: 'Избранное', icon: <Heart className="w-4 h-4" /> },
    { id: 'settings', label: 'Настройки', icon: <Settings className="w-4 h-4" /> },
    { id: 'kotlin', label: 'Код Kotlin', icon: <Code2 className="w-4 h-4" /> },
  ];

  const handleSelect = (section: NavSection, libId: string | null = null) => {
    onNavigate(section, libId);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full glass-panel border-r border-white/12 select-none">
      {/* Brand Zone */}
      <div className="flex items-center justify-between h-16 px-5 border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('home', null)}
          className="tv-focusable flex items-center gap-2.5 text-left rounded-lg px-1 py-1"
        >
          <img
            src="/assets/aistudio/file_00000000410081f4a178db6a5da97c13_08857cdd.png"
            alt="Джеллик"
            className="w-8 h-8 rounded-lg object-cover shrink-0 shadow-[0_0_16px_rgba(0,229,255,0.3)]"
          />
          <span className="font-display font-semibold text-lg tracking-tight text-white whitespace-nowrap">
            Джеллик
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-2 text-slate-400 hover:text-white rounded-md"
          aria-label="Закрыть меню"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Navigation */}
      <div className="flex-1 overflow-y-auto cinema-scroll px-3 py-5 space-y-6">
        <nav aria-label="Основная навигация" className="space-y-1">
          {primaryItems.map((item) => {
            const isActive = activeSection === item.id && !activeLibraryId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id, null)}
                className={`tv-focusable w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-[#00E5FF]/15 text-white border border-[#00E5FF]/45 shadow-[0_0_20px_rgba(0,229,255,0.14)]'
                    : 'text-slate-300 hover:text-white hover:bg-white/8 border border-transparent'
                }`}
              >
                <span className={isActive ? 'text-[#00E5FF]' : 'text-slate-400'}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Libraries Section */}
        <div className="pt-4 border-t border-white/10">
          <div className="px-3 mb-2 text-xs font-medium text-slate-400">
            Медиатеки
          </div>
          <div className="space-y-1">
            {libraries.map((lib) => {
              const isActive = activeSection === 'library' && activeLibraryId === lib.id;
              return (
                <button
                  key={lib.id}
                  type="button"
                  onClick={() => handleSelect('library', lib.id)}
                  className={`tv-focusable w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm transition-colors ${
                    isActive
                      ? 'bg-[#00E5FF]/15 text-white font-medium border border-[#00E5FF]/40'
                      : 'text-slate-300 hover:text-white hover:bg-white/8 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Library className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#00E5FF]' : 'text-slate-400'}`} />
                    <span className="truncate">{lib.name}</span>
                  </span>
                  {lib.itemCount !== undefined && (
                    <span className="text-xs font-mono-tabular text-slate-400 shrink-0">
                      {lib.itemCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Adaptive Screen Mode & Server Footer */}
      <div className="p-3 border-t border-white/10 space-y-2.5 shrink-0">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/30 border border-white/10">
          {(
            [
              { id: 'auto', label: 'Авто', icon: <Monitor className="w-3.5 h-3.5" /> },
              { id: 'tv', label: 'ТВ', icon: <Tv className="w-3.5 h-3.5" /> },
              { id: 'phone', label: 'Тел', icon: <Smartphone className="w-3.5 h-3.5" /> },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onChangeLayoutMode(mode.id)}
              className={`tv-focusable flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                layoutMode === mode.id
                  ? 'bg-[#00E5FF]/20 text-[#00E5FF] border border-[#00E5FF]/40'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {mode.icon}
              <span>{mode.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenServerModal();
            onCloseMobile();
          }}
          className="tv-focusable w-full flex items-center gap-3 p-3 rounded-xl glass-card text-left"
        >
          <div className="w-8 h-8 rounded-lg bg-white/8 flex items-center justify-center shrink-0">
            <Server className={`w-4 h-4 ${connection ? 'text-[#00FF9D]' : 'text-[#00E5FF]'}`} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-white truncate">
              {connection ? connection.serverName : 'Локальная витрина'}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {connection ? `${connection.username} · Настроить` : 'Подключить Jellyfin'}
            </div>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {layoutMode !== 'phone' && (
        <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 z-20">
          {sidebarContent}
        </aside>
      )}

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
