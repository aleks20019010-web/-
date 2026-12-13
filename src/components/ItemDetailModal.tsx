import React, { useEffect, useState } from 'react';
import {
  Check,
  Eye,
  Heart,
  Play,
  X,
} from 'lucide-react';
import {
  EpisodeItem,
  JellyfinConnection,
  MediaItem,
  MediaTrack,
  SeasonItem,
} from '../types/jellyfin';
import {
  fetchAlbumTracks,
  fetchSeriesSeasonsAndEpisodes,
} from '../services/jellyfinClient';
import { formatDuration, formatTimecode, getProgressPercent } from '../utils/format';
import { MediaArtwork } from './MediaArtwork';

interface ItemDetailModalProps {
  item: MediaItem;
  connection: JellyfinConnection | null;
  activeTrackId?: string | null;
  isAudioPlaying?: boolean;
  onClose: () => void;
  onPlayVideo: (item: MediaItem, episode?: EpisodeItem) => void;
  onPlayTrack: (album: MediaItem, track: MediaTrack, allTracks: MediaTrack[]) => void;
  onToggleFavorite: (item: MediaItem) => void;
  onTogglePlayed: (item: MediaItem) => void;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  connection,
  activeTrackId,
  isAudioPlaying,
  onClose,
  onPlayVideo,
  onPlayTrack,
  onToggleFavorite,
  onTogglePlayed,
}) => {
  const [seasons, setSeasons] = useState<SeasonItem[]>(item.seasons || []);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(
    item.seasons?.[0]?.id || ''
  );
  const [tracks, setTracks] = useState<MediaTrack[]>(item.tracks || []);
  const [loadingChildren, setLoadingChildren] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  useEffect(() => {
    if (!connection) {
      setSeasons(item.seasons || []);
      setSelectedSeasonId(item.seasons?.[0]?.id || '');
      setTracks(item.tracks || []);
      return;
    }

    let cancelled = false;
    if (item.type === 'Series') {
      setLoadingChildren(true);
      fetchSeriesSeasonsAndEpisodes(connection, item.id)
        .then((loaded) => {
          if (!cancelled) {
            setSeasons(loaded);
            if (loaded[0]) setSelectedSeasonId(loaded[0].id);
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingChildren(false);
        });
    } else if (item.type === 'MusicAlbum') {
      setLoadingChildren(true);
      fetchAlbumTracks(connection, item.id)
        .then((loaded) => {
          if (!cancelled) setTracks(loaded);
        })
        .finally(() => {
          if (!cancelled) setLoadingChildren(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [item, connection]);

  const activeSeason = seasons.find((s) => s.id === selectedSeasonId) || seasons[0];
  const hasResume = item.playedSeconds > 30 && item.playedSeconds < item.durationSec;

  const handlePrimaryPlay = () => {
    if (item.type === 'Series') {
      const allEpisodes = seasons.flatMap((s) => s.episodes);
      const nextEp =
        allEpisodes.find((e) => e.playedSeconds > 0 && !e.isPlayed) ||
        allEpisodes.find((e) => !e.isPlayed) ||
        allEpisodes[0];
      if (nextEp) {
        onPlayVideo(item, nextEp);
      }
      return;
    }
    if (item.type === 'MusicAlbum') {
      if (tracks[0]) {
        onPlayTrack(item, tracks[0], tracks);
      }
      return;
    }
    onPlayVideo(item);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-6 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl h-full sm:h-auto sm:max-h-[90vh] overflow-y-auto cinema-scroll glass-panel sm:rounded-2xl"
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть окно"
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-[#0B0D12]/80 hover:bg-[#0B0D12] border border-white/15 text-slate-200 hover:text-white flex items-center justify-center transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Backdrop header */}
        <div className="relative h-64 sm:h-80 w-full overflow-hidden bg-[#141821]">
          <MediaArtwork item={item} variant="backdrop" />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#101218] via-[#101218]/65 to-transparent"
            aria-hidden="true"
          />
        </div>

        {/* Main Detail Content */}
        <div className="relative -mt-28 px-5 sm:px-8 pb-8">
          <div className="flex flex-col sm:flex-row gap-6 items-start">
            {/* Poster */}
            <div
              className={`w-32 sm:w-40 shrink-0 rounded-lg overflow-hidden border border-white/12 bg-[#161A24] ${
                item.type === 'MusicAlbum' ? 'aspect-square' : 'aspect-[2/3]'
              }`}
            >
              <MediaArtwork
                item={item}
                variant={item.type === 'MusicAlbum' ? 'square' : 'poster'}
              />
            </div>

            {/* Title & Actions */}
            <div className="flex-1 min-w-0 pt-2 sm:pt-10">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-400 mb-1.5">
                {item.year && <span className="font-mono-tabular">{item.year}</span>}
                {item.genres.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{item.genres.join(', ')}</span>
                  </>
                )}
                {item.durationSec > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{formatDuration(item.durationSec)}</span>
                  </>
                )}
                {item.officialRating && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{item.officialRating}</span>
                  </>
                )}
                {item.communityRating && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-[#00A4DC]">
                      {item.communityRating.toFixed(1)}
                    </span>
                  </>
                )}
              </div>

              <h2 className="font-display font-bold text-2xl sm:text-3xl text-white tracking-tight text-balance">
                {item.title}
              </h2>
              {item.originalTitle && item.originalTitle !== item.title && (
                <p className="text-sm text-slate-400 mt-0.5">{item.originalTitle}</p>
              )}

              {/* Action Row */}
              <div className="flex flex-wrap items-center gap-3 mt-5">
                <button
                  type="button"
                  onClick={handlePrimaryPlay}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#00A4DC] hover:bg-[#19B5EB] text-[#071018] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {item.type === 'MusicAlbum'
                      ? 'Слушать альбом'
                      : hasResume
                        ? 'Продолжить просмотр'
                        : 'Смотреть'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleFavorite(item)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    item.isFavorite
                      ? 'bg-[#00A4DC]/16 border-[#00A4DC]/50 text-[#00A4DC]'
                      : 'bg-white/6 border-white/10 text-slate-200 hover:bg-white/12'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${item.isFavorite ? 'fill-current' : ''}`} />
                  <span>{item.isFavorite ? 'В избранном' : 'В избранное'}</span>
                </button>

                {item.type !== 'MusicAlbum' && (
                  <button
                    type="button"
                    onClick={() => onTogglePlayed(item)}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      item.isPlayed
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-white/6 border-white/10 text-slate-200 hover:bg-white/12'
                    }`}
                  >
                    {item.isPlayed ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                    <span>{item.isPlayed ? 'Просмотрено' : 'Отметить просмотр'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Synopsis & Credits */}
          <div className="mt-8 pt-6 border-t border-white/8 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 space-y-3">
              <h3 className="text-sm font-medium text-slate-300">Описание</h3>
              <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed">
                {item.overview}
              </p>
            </div>

            <div className="space-y-3 text-sm">
              {item.director && (
                <div>
                  <span className="text-slate-500 block text-xs">
                    {item.type === 'MusicAlbum' ? 'Исполнитель' : 'Режиссёр'}
                  </span>
                  <span className="text-slate-200">{item.director}</span>
                </div>
              )}
              {item.cast && item.cast.length > 0 && (
                <div>
                  <span className="text-slate-500 block text-xs">В ролях</span>
                  <span className="text-slate-300 leading-snug block">
                    {item.cast.join(', ')}
                  </span>
                </div>
              )}
              {item.studio && (
                <div>
                  <span className="text-slate-500 block text-xs">
                    {item.type === 'MusicAlbum' ? 'Лейбл' : 'Студия'}
                  </span>
                  <span className="text-slate-300">{item.studio}</span>
                </div>
              )}
            </div>
          </div>

          {/* Technical Media Info */}
          {(item.resolution || item.videoCodec || item.audioCodec || item.container) && (
            <div className="mt-6 pt-6 border-t border-white/8">
              <h3 className="text-sm font-medium text-slate-300 mb-3">
                Параметры медиапотока
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                {item.container && (
                  <div className="p-3 rounded-lg bg-[#141720] border border-white/8">
                    <div className="text-slate-500 mb-1">Контейнер</div>
                    <div className="font-mono-tabular text-slate-200">{item.container}</div>
                  </div>
                )}
                {(item.resolution || item.videoCodec) && (
                  <div className="p-3 rounded-lg bg-[#141720] border border-white/8">
                    <div className="text-slate-500 mb-1">Видеопоток</div>
                    <div className="font-mono-tabular text-slate-200">
                      {[item.resolution, item.videoCodec].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                )}
                {item.audioCodec && (
                  <div className="p-3 rounded-lg bg-[#141720] border border-white/8">
                    <div className="text-slate-500 mb-1">Аудио</div>
                    <div className="font-mono-tabular text-slate-200">{item.audioCodec}</div>
                  </div>
                )}
                {item.bitrateMbps && (
                  <div className="p-3 rounded-lg bg-[#141720] border border-white/8">
                    <div className="text-slate-500 mb-1">Битрейт</div>
                    <div className="font-mono-tabular text-slate-200">
                      {item.bitrateMbps} Мбит/с
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Series Seasons & Episodes */}
          {item.type === 'Series' && (
            <div className="mt-8 pt-6 border-t border-white/8">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <h3 className="font-display font-semibold text-lg text-white">Эпизоды</h3>
                {seasons.length > 0 && (
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#161923] border border-white/8 overflow-x-auto">
                    {seasons.map((season) => {
                      const active = season.id === activeSeason?.id;
                      return (
                        <button
                          key={season.id}
                          type="button"
                          onClick={() => setSelectedSeasonId(season.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                            active
                              ? 'bg-[#00A4DC] text-[#071018]'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {season.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {loadingChildren ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-20 rounded-lg bg-[#161923] animate-pulse border border-white/6"
                    />
                  ))}
                </div>
              ) : activeSeason && activeSeason.episodes.length > 0 ? (
                <div className="divide-y divide-white/8 border border-white/8 rounded-lg overflow-hidden bg-[#13161F]">
                  {activeSeason.episodes.map((ep) => {
                    const epProgress = getProgressPercent(ep.playedSeconds, ep.durationSec);
                    return (
                      <div
                        key={ep.id}
                        className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 hover:bg-white/[0.03] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onPlayVideo(item, ep)}
                          className="relative w-full sm:w-40 aspect-video rounded-md overflow-hidden bg-[#191D28] shrink-0 group text-left"
                        >
                          <MediaArtwork
                            item={{
                              title: ep.title,
                              type: 'Episode',
                              backdropUrl: ep.backdropUrl || item.backdropUrl,
                              motif: item.motif,
                              accentHex: item.accentHex,
                              year: ep.episodeNumber,
                            }}
                            variant="backdrop"
                          />
                          <div className="absolute inset-0 bg-black/30 group-hover:bg-black/50 transition-colors flex items-center justify-center">
                            <div className="w-9 h-9 rounded-full bg-[#00A4DC] text-[#071018] flex items-center justify-center">
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            </div>
                          </div>
                          {epProgress > 0 && !ep.isPlayed && (
                            <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20">
                              <div className="h-full bg-[#00A4DC]" style={{ width: `${epProgress}%` }} />
                            </div>
                          )}
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onPlayVideo(item, ep)}
                              className="text-left font-medium text-sm text-white hover:text-[#00A4DC] transition-colors truncate"
                            >
                              <span className="font-mono-tabular text-slate-400 mr-2">
                                {String(ep.episodeNumber).padStart(2, '0')}.
                              </span>
                              {ep.title}
                            </button>
                            <div className="flex items-center gap-2 shrink-0 text-xs font-mono-tabular text-slate-400">
                              {ep.isPlayed && (
                                <Check className="w-3.5 h-3.5 text-[#00A4DC]" aria-label="Просмотрено" />
                              )}
                              <span>{formatDuration(ep.durationSec)}</span>
                            </div>
                          </div>
                          <p className="text-xs text-slate-400 leading-relaxed line-clamp-2 mt-1">
                            {ep.overview}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-400">Эпизоды не найдены.</p>
              )}
            </div>
          )}

          {/* Music Album Tracklist */}
          {item.type === 'MusicAlbum' && (
            <div className="mt-8 pt-6 border-t border-white/8">
              <h3 className="font-display font-semibold text-lg text-white mb-4">
                Список композиций
              </h3>
              {loadingChildren ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-11 rounded-lg bg-[#161923] animate-pulse border border-white/6"
                    />
                  ))}
                </div>
              ) : tracks.length > 0 ? (
                <div className="divide-y divide-white/8 border border-white/8 rounded-lg overflow-hidden bg-[#13161F]">
                  {tracks.map((track) => {
                    const isActive = activeTrackId === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => onPlayTrack(item, track, tracks)}
                        className={`w-full flex items-center justify-between gap-4 px-4 py-3 text-left transition-colors ${
                          isActive ? 'bg-[#00A4DC]/12' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-6 text-xs font-mono-tabular text-slate-400 shrink-0">
                            {isActive && isAudioPlaying ? (
                              <span className="text-[#00A4DC]">▶</span>
                            ) : (
                              String(track.indexNumber).padStart(2, '0')
                            )}
                          </span>
                          <div className="min-w-0">
                            <div
                              className={`text-sm font-medium truncate ${
                                isActive ? 'text-[#00A4DC]' : 'text-white'
                              }`}
                            >
                              {track.title}
                            </div>
                            <div className="text-xs text-slate-400 truncate">{track.artist}</div>
                          </div>
                        </div>
                        <span className="text-xs font-mono-tabular text-slate-400 shrink-0">
                          {formatTimecode(track.durationSec)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-400">Треки не найдены.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
