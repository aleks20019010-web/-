import React from 'react';
import { Check, Heart, Info, Play } from 'lucide-react';
import { MediaItem } from '../types/jellyfin';
import { formatDuration } from '../utils/format';
import { MediaArtwork } from './MediaArtwork';

interface HeroSpotlightProps {
  item: MediaItem;
  onPlay: (item: MediaItem) => void;
  onOpenDetails: (item: MediaItem) => void;
  onToggleFavorite: (item: MediaItem) => void;
}

export const HeroSpotlight: React.FC<HeroSpotlightProps> = ({
  item,
  onPlay,
  onOpenDetails,
  onToggleFavorite,
}) => {
  const hasProgress = item.playedSeconds > 30 && item.playedSeconds < item.durationSec;

  return (
    <section className="relative w-full rounded-2xl overflow-hidden glass-panel border border-white/15">
      <div className="relative aspect-[16/10] sm:aspect-[21/9] min-h-[340px] max-h-[480px] w-full">
        <MediaArtwork item={item} variant="backdrop" className="object-center" />

        {/* Measured scrims over photography for high contrast */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#050811] via-[#050811]/55 to-transparent"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#050811]/92 via-[#050811]/45 to-transparent"
          aria-hidden="true"
        />

        <div className="absolute inset-0 flex flex-col justify-end p-6 sm:p-10 max-w-2xl">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-300 mb-2.5">
            {item.year && <span className="font-mono-tabular">{item.year}</span>}
            {item.genres.length > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>{item.genres.slice(0, 2).join(', ')}</span>
              </>
            )}
            {item.durationSec > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="font-mono-tabular">{formatDuration(item.durationSec)}</span>
              </>
            )}
            {item.resolution && (
              <>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="font-mono-tabular text-slate-200">{item.resolution}</span>
              </>
            )}
            {item.communityRating && (
              <>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="font-mono-tabular text-[#00E5FF]">
                  {item.communityRating.toFixed(1)}
                </span>
              </>
            )}
          </div>

          <h2 className="font-display font-bold text-2xl sm:text-4xl text-white tracking-tight leading-tight text-balance mb-3">
            {item.title}
          </h2>

          <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed line-clamp-2 sm:line-clamp-3 mb-6 max-w-xl">
            {item.overview}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onPlay(item)}
              className="tv-focusable flex items-center gap-2 px-5 py-2.5 rounded-xl neon-button text-sm font-semibold transition-all whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{hasProgress ? 'Продолжить' : 'Смотреть'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenDetails(item)}
              className="tv-focusable flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/18 backdrop-blur-md text-white text-sm font-medium border border-white/15 transition-colors whitespace-nowrap shrink-0"
            >
              <Info className="w-4 h-4" />
              <span>Подробнее</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(item)}
              aria-label={item.isFavorite ? 'Убрать из избранного' : 'В избранное'}
              className={`tv-focusable p-2.5 rounded-xl border backdrop-blur-md transition-colors ${
                item.isFavorite
                  ? 'bg-[#00E5FF]/20 border-[#00E5FF]/55 text-[#00E5FF]'
                  : 'bg-white/10 border-white/15 text-slate-200 hover:text-white hover:bg-white/18'
              }`}
            >
              {item.isFavorite ? <Check className="w-4 h-4" /> : <Heart className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
