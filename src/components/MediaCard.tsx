import React from 'react';
import { Check, Play } from 'lucide-react';
import { MediaItem } from '../types/jellyfin';
import { formatRemaining, getProgressPercent } from '../utils/format';
import { MediaArtwork } from './MediaArtwork';

interface MediaCardProps {
  item: MediaItem;
  variant?: 'poster' | 'continue' | 'square';
  showRatings?: boolean;
  showWatchedMarks?: boolean;
  onOpenDetails: (item: MediaItem) => void;
  onQuickPlay?: (item: MediaItem) => void;
}

export const MediaCard: React.FC<MediaCardProps> = ({
  item,
  variant = 'poster',
  showRatings = true,
  showWatchedMarks = true,
  onOpenDetails,
  onQuickPlay,
}) => {
  const progress = getProgressPercent(item.playedSeconds, item.durationSec);

  if (variant === 'continue') {
    return (
      <article className="group flex flex-col gap-2.5 min-w-0">
        <div
          onClick={() => (onQuickPlay ? onQuickPlay(item) : onOpenDetails(item))}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (onQuickPlay) onQuickPlay(item);
              else onOpenDetails(item);
            }
          }}
          className="tv-focusable glass-card relative aspect-video rounded-xl overflow-hidden cursor-pointer"
        >
          <MediaArtwork
            item={item}
            variant="backdrop"
            className="transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />

          <div className="absolute inset-0 bg-black/25 group-hover:bg-black/45 transition-colors flex items-center justify-center">
            <div className="w-11 h-11 rounded-full neon-button flex items-center justify-center opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </div>
          </div>

          {progress > 0 && (
            <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20">
              <div
                className="h-full bg-gradient-to-r from-[#00E5FF] to-[#00FF9D]"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenDetails(item)}
          className="text-left min-w-0 focus:outline-none"
        >
          <h3 className="text-sm font-medium text-white truncate group-hover:text-[#00E5FF] transition-colors">
            {item.seriesName ? `${item.seriesName} — ${item.title}` : item.title}
          </h3>
          <p className="text-xs text-slate-300 font-mono-tabular truncate mt-0.5">
            {item.seasonNumber && item.episodeNumber
              ? `S${String(item.seasonNumber).padStart(2, '0')} · E${String(item.episodeNumber).padStart(2, '0')} · `
              : ''}
            {formatRemaining(item.durationSec, item.playedSeconds)}
          </p>
        </button>
      </article>
    );
  }

  const aspectClass = variant === 'square' ? 'aspect-square' : 'aspect-[2/3]';

  return (
    <article className="group flex flex-col gap-2 min-w-0">
      <div
        onClick={() => onOpenDetails(item)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenDetails(item);
          }
        }}
        className={`tv-focusable glass-card relative ${aspectClass} rounded-xl overflow-hidden cursor-pointer`}
      >
        <MediaArtwork
          item={item}
          variant={variant === 'square' ? 'square' : 'poster'}
          className="transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />

        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center">
          {onQuickPlay && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickPlay(item);
              }}
              aria-label={`Воспроизвести ${item.title}`}
              className="w-11 h-11 rounded-full neon-button flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200"
            >
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </button>
          )}
        </div>

        {showWatchedMarks && item.isPlayed && (
          <div
            title="Просмотрено"
            className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/75 border border-[#00FF9D]/50 flex items-center justify-center text-[#00FF9D]"
          >
            <Check className="w-3.5 h-3.5" />
          </div>
        )}

        {progress > 0 && !item.isPlayed && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20">
            <div
              className="h-full bg-gradient-to-r from-[#00E5FF] to-[#00FF9D]"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onOpenDetails(item)}
        className="text-left min-w-0 focus:outline-none"
      >
        <h3 className="text-sm font-medium text-slate-100 truncate group-hover:text-[#00E5FF] transition-colors">
          {item.title}
        </h3>
        <p className="text-xs text-slate-400 truncate mt-0.5">
          {[
            item.year ? String(item.year) : null,
            item.genres[0] || (item.type === 'MusicAlbum' ? 'Альбом' : null),
            showRatings && item.communityRating ? item.communityRating.toFixed(1) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </button>
    </article>
  );
};
