import React from 'react';
import { Menu, Search, Server, X } from 'lucide-react';
import { DeviceLayoutMode, JellyfinConnection } from '../types/jellyfin';

interface TopBarProps {
  title: string;
  searchQuery: string;
  layoutMode: DeviceLayoutMode;
  onSearchChange: (value: string) => void;
  onOpenMobileMenu: () => void;
  onOpenServerModal: () => void;
  connection: JellyfinConnection | null;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  searchQuery,
  layoutMode,
  onSearchChange,
  onOpenMobileMenu,
  onOpenServerModal,
  connection,
}) => {
  return (
    <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 flex items-center justify-between gap-4 sm:gap-8 glass-panel border-b border-white/10">
      {/* Zone 1: Contextual Section Title + Mobile Menu Trigger */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className={`${layoutMode === 'phone' ? '' : 'lg:hidden'} p-2 -ml-2 text-slate-300 hover:text-white rounded-md`}
          aria-label="Открыть меню"
        >
          <Menu className="w-5 h-5" />
        </button>
        <h1 className="font-display font-semibold text-base sm:text-lg text-white truncate max-w-[180px] sm:max-w-xs">
          {title}
        </h1>
      </div>

      {/* Zone 2: Live Search Input */}
      <div className="flex-1 max-w-md">
        <div className="relative">
          <Search className="w-4 h-4 text-[#00E5FF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Поиск фильмов, сериалов, музыки..."
            aria-label="Поиск по медиатеке"
            className="tv-focusable w-full h-10 pl-10 pr-9 rounded-xl bg-black/35 border border-white/14 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00E5FF] transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Очистить поиск"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Zone 3: Single Primary Action */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onOpenServerModal}
          className="tv-focusable flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all neon-button"
        >
          <Server className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">
            {connection ? connection.serverName : 'Подключить сервер'}
          </span>
          <span className="sm:hidden">Сервер</span>
        </button>
      </div>
    </header>
  );
};
