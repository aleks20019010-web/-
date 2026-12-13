import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  EpisodeItem,
  JellyfinAppSettings,
  JellyfinConnection,
  MediaItem,
  PlaybackSession,
} from '../types/jellyfin';
import {
  getVideoStreamUrl,
  reportJellyfinPlayback,
} from '../services/jellyfinClient';
import { formatTimecode } from '../utils/format';
import { LiquidWaveBackground } from './LiquidWaveBackground';

interface VideoPlayerModalProps {
  session: PlaybackSession;
  connection: JellyfinConnection | null;
  appSettings?: JellyfinAppSettings;
  onClose: (lastPositionSec: number) => void;
  onSaveProgress: (item: MediaItem, positionSec: number, episode?: EpisodeItem) => void;
  onNextEpisode?: (nextEp: EpisodeItem) => void;
}

const DEMO_SUBTITLES: Array<{ start: number; end: number; rus: string; eng: string }> = [
  {
    start: 2,
    end: 8,
    rus: 'Орбитальный сектор 04. Телеметрия стабильна, задержка сигнала — 14 минут.',
    eng: 'Orbital Sector 04. Telemetry nominal, signal latency 14 minutes.',
  },
  {
    start: 10,
    end: 17,
    rus: 'Мы фиксируем низкочастотный импульс из верхних слоёв атмосферы.',
    eng: 'Detecting a low-frequency pulse from the upper atmosphere.',
  },
  {
    start: 19,
    end: 26,
    rus: 'Переключаю оптический канал на резервный контур записи.',
    eng: 'Routing optical feed to the backup recording array.',
  },
];

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  session,
  connection,
  appSettings,
  onClose,
  onSaveProgress,
  onNextEpisode,
}) => {
  const { item, episode, startSeconds } = session;
  const activeId = episode?.id || item.id;
  const totalDuration = episode?.durationSec || item.durationSec || 3600;
  const displayTitle = episode
    ? `${item.title} — S${String(episode.seasonNumber).padStart(2, '0')}E${String(
        episode.episodeNumber
      ).padStart(2, '0')} · ${episode.title}`
    : item.title;

  const seekStep = appSettings?.seekStepSec || 10;

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(
    startSeconds > 0 && startSeconds < totalDuration - 10 ? startSeconds : 0
  );
  const [duration, setDuration] = useState(totalDuration);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSettings, setShowSettings] = useState(false);
  const [subtitlesOn, setSubtitlesOn] = useState(
    appSettings ? appSettings.subtitleMode !== 'none' && appSettings.preferredSubLang !== 'off' : true
  );
  const [selectedQuality, setSelectedQuality] = useState<'direct' | '1080p' | '720p'>(
    appSettings?.videoQuality === '720p' || appSettings?.videoQuality === '480p'
      ? '720p'
      : appSettings?.videoQuality === '1080p' || appSettings?.videoQuality === '1080p_high'
        ? '1080p'
        : 'direct'
  );
  const [selectedAudioIdx, setSelectedAudioIdx] = useState<number>(
    appSettings?.preferredAudioLang === 'eng' ? 2 : 1
  );
  const [selectedSubIdx, setSelectedSubIdx] = useState<number>(
    appSettings?.preferredSubLang === 'eng' ? 4 : 3
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [streamError, setStreamError] = useState<string | null>(null);

  const audioStreams = useMemo(() => {
    const list = (episode?.mediaStreams || item.mediaStreams || []).filter(
      (s) => s.type === 'Audio'
    );
    if (list.length > 0) return list;
    return [
      { index: 1, type: 'Audio' as const, displayTitle: 'Русский · Дубляж 5.1', language: 'rus' },
      { index: 2, type: 'Audio' as const, displayTitle: 'Original · 5.1', language: 'eng' },
    ];
  }, [item, episode]);

  const subtitleStreams = useMemo(() => {
    const list = (episode?.mediaStreams || item.mediaStreams || []).filter(
      (s) => s.type === 'Subtitle'
    );
    if (list.length > 0) return list;
    return [
      { index: 3, type: 'Subtitle' as const, displayTitle: 'Русские (SRT)', language: 'rus' },
      { index: 4, type: 'Subtitle' as const, displayTitle: 'English (SDH)', language: 'eng' },
    ];
  }, [item, episode]);

  const nextEpisode = useMemo(() => {
    if (!episode || !item.seasons) return undefined;
    const allEps = item.seasons.flatMap((s) => s.episodes);
    const idx = allEps.findIndex((e) => e.id === episode.id);
    return idx >= 0 && idx + 1 < allEps.length ? allEps[idx + 1] : undefined;
  }, [item.seasons, episode]);

  const videoSrc = useMemo(() => {
    if (!connection) return null;
    const maxBitrate =
      selectedQuality === '1080p'
        ? 15_000_000
        : selectedQuality === '720p'
          ? 6_000_000
          : undefined;
    return getVideoStreamUrl(connection, activeId, {
      maxBitrate,
      audioStreamIndex: selectedAudioIdx,
      subtitleStreamIndex: subtitlesOn ? selectedSubIdx : undefined,
    });
  }, [connection, activeId, selectedQuality, selectedAudioIdx, selectedSubIdx, subtitlesOn]);

  // Report start & periodic progress to Jellyfin + local save
  useEffect(() => {
    if (connection) {
      reportJellyfinPlayback(connection, 'start', activeId, currentTime, false);
    }
    const timer = window.setInterval(() => {
      onSaveProgress(item, currentTime, episode);
      if (connection) {
        reportJellyfinPlayback(connection, 'progress', activeId, currentTime, !isPlaying);
      }
    }, 5000);
    return () => {
      window.clearInterval(timer);
      onSaveProgress(item, currentTime, episode);
      if (connection) {
        reportJellyfinPlayback(connection, 'stop', activeId, currentTime, true);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, connection]);

  // Real HTML5 Video sync when connected to Jellyfin
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !videoSrc) return;
    vid.volume = muted ? 0 : volume;
    vid.playbackRate = playbackRate;
    if (isPlaying) {
      vid.play().catch(() => {
        // Autoplay restriction handled cleanly
      });
    } else {
      vid.pause();
    }
  }, [videoSrc, isPlaying, volume, muted, playbackRate]);

  // Interactive Showcase Cinema Canvas Reel (when no external server is connected)
  useEffect(() => {
    if (videoSrc) return;
    let rafId = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;

      if (isPlaying) {
        setCurrentTime((prev) => {
          const next = prev + dt * playbackRate;
          if (next >= duration) {
            setIsPlaying(false);
            return duration;
          }
          return next;
        });
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const t = now * 0.0005;
          const accent = item.accentHex || '#00E5FF';

          // Clear canvas so live LiquidWaveBackground shader shows directly inside player
          ctx.clearRect(0, 0, w, h);

          // Soft luminous core glow matching media accent
          const grad = ctx.createRadialGradient(
            w * (0.5 + Math.sin(t * 0.7) * 0.14),
            h * (0.48 + Math.cos(t * 0.5) * 0.08),
            30,
            w * 0.5,
            h * 0.5,
            w * 0.48
          );
          grad.addColorStop(0, `${accent}30`);
          grad.addColorStop(0.55, `${accent}10`);
          grad.addColorStop(1, 'rgba(5, 8, 17, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);

          // Subtle cinematic anamorphic horizon rings
          ctx.strokeStyle = `${accent}77`;
          ctx.lineWidth = 1.75;
          ctx.beginPath();
          ctx.ellipse(
            w * 0.5,
            h * 0.5,
            w * 0.28 + Math.sin(t) * 14,
            h * 0.12 + Math.cos(t * 0.8) * 6,
            -0.12,
            0,
            Math.PI * 2
          );
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.5, h * 0.19, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.stroke();

          // Moving starlight / dust particles
          ctx.fillStyle = 'rgba(255,255,255,0.52)';
          for (let i = 0; i < 36; i++) {
            const px = ((i * 197 + t * (18 + (i % 5) * 6)) % w + w) % w;
            const py = ((i * 113 + Math.sin(t + i) * 12) % h + h) % h;
            const r = (i % 3) * 0.6 + 0.6;
            ctx.beginPath();
            ctx.arc(px, py, r, 0, Math.PI * 2);
            ctx.fill();
          }

          // Translucent glass letterbox cinema bars
          const barH = Math.round(h * 0.09);
          ctx.fillStyle = 'rgba(4, 6, 12, 0.38)';
          ctx.fillRect(0, 0, w, barH);
          ctx.fillRect(0, h - barH, w, barH);
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [videoSrc, isPlaying, playbackRate, duration, item.accentHex]);

  // Auto-hide controls after inactivity
  useEffect(() => {
    let hideTimer: number;
    const bump = () => {
      setControlsVisible(true);
      window.clearTimeout(hideTimer);
      if (isPlaying && !showSettings) {
        hideTimer = window.setTimeout(() => setControlsVisible(false), 3200);
      }
    };
    bump();
    window.addEventListener('mousemove', bump);
    return () => {
      window.removeEventListener('mousemove', bump);
      window.clearTimeout(hideTimer);
    };
  }, [isPlaying, showSettings]);

  const seekTo = (sec: number) => {
    const clamped = Math.max(0, Math.min(duration, sec));
    setCurrentTime(clamped);
    if (videoRef.current && videoSrc) {
      videoRef.current.currentTime = clamped;
    }
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSaveProgress(item, currentTime, episode);
        onClose(currentTime);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft') {
        seekTo(currentTime - seekStep);
      } else if (e.key === 'ArrowRight') {
        seekTo(currentTime + seekStep);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTime, seekStep]);

  const activeSubtitle = useMemo(() => {
    if (!subtitlesOn || videoSrc) return null;
    const loopSec = Math.floor(currentTime) % 28;
    const cue = DEMO_SUBTITLES.find((c) => loopSec >= c.start && loopSec <= c.end);
    if (!cue) return null;
    const isEng = subtitleStreams.find((s) => s.index === selectedSubIdx)?.language === 'eng';
    return isEng ? cue.eng : cue.rus;
  }, [subtitlesOn, videoSrc, currentTime, subtitleStreams, selectedSubIdx]);

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;

  const videoFitClass =
    appSettings?.videoAspectRatio === 'cover'
      ? 'object-cover'
      : appSettings?.videoAspectRatio === 'fill'
        ? 'object-fill'
        : 'object-contain';

  const subtitleSizeClass =
    appSettings?.subtitleSize === 'small'
      ? 'text-xs sm:text-sm'
      : appSettings?.subtitleSize === 'large'
        ? 'text-base sm:text-xl'
        : appSettings?.subtitleSize === 'xlarge'
          ? 'text-lg sm:text-2xl'
          : 'text-sm sm:text-lg';

  const subtitleBgClass =
    appSettings?.subtitleBackdrop === 'none'
      ? 'bg-transparent drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]'
      : appSettings?.subtitleBackdrop === 'solid'
        ? 'bg-black/95'
        : 'bg-black/75';

  const shaderEnabled = appSettings?.enableShaderBackground !== false;
  const isLightTheme = appSettings?.themeMode === 'light';

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 z-[70] flex flex-col justify-between select-none ${
        shaderEnabled ? 'bg-transparent' : isLightTheme ? 'bg-[#F4F1EA]' : 'bg-[#05070E]'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`Плеер: ${displayTitle}`}
    >
      {shaderEnabled && (
        <LiquidWaveBackground isLightTheme={isLightTheme} className="absolute inset-0 z-0" />
      )}

      {/* Video / Canvas Stage */}
      <div
        className="absolute inset-0 z-[1] flex items-center justify-center bg-transparent"
        onClick={() => setIsPlaying((p) => !p)}
      >
        {videoSrc ? (
          <video
            ref={videoRef}
            src={videoSrc}
            className={`w-full h-full ${videoFitClass}`}
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              if (vid.duration && Number.isFinite(vid.duration)) {
                setDuration(Math.round(vid.duration));
              }
              if (startSeconds > 5) {
                vid.currentTime = startSeconds;
              }
            }}
            onTimeUpdate={(e) => {
              setCurrentTime(Math.floor(e.currentTarget.currentTime));
            }}
            onError={() => {
              setStreamError(
                'Браузер не смог декодировать прямой поток этого файла. Попробуйте переключить качество на 1080p или 720p (транскодирование).'
              );
            }}
          />
        ) : (
          <canvas
            ref={canvasRef}
            width={1280}
            height={720}
            className="w-full h-full object-contain"
          />
        )}

        {/* Live Subtitle Cue Overlay */}
        {activeSubtitle && (
          <div className="absolute bottom-24 inset-x-4 flex justify-center pointer-events-none">
            <p
              className={`px-4 py-1.5 rounded text-white font-medium text-center max-w-2xl ${subtitleSizeClass} ${subtitleBgClass}`}
            >
              {activeSubtitle}
            </p>
          </div>
        )}

        {streamError && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-4 max-w-md mx-auto p-5 rounded-xl bg-[#141821] border border-white/15 text-center space-y-3"
          >
            <p className="text-sm text-slate-200">{streamError}</p>
            <button
              type="button"
              onClick={() => {
                setStreamError(null);
                setSelectedQuality('1080p');
              }}
              className="px-4 py-2 rounded-lg bg-[#00A4DC] text-[#071018] text-xs font-semibold"
            >
              Включить транскодирование 1080p
            </button>
          </div>
        )}
      </div>

      {/* Top Overlay Bar */}
      <div
        className={`relative z-10 flex items-center justify-between gap-4 px-5 sm:px-8 py-5 bg-gradient-to-b from-[#050811]/75 via-[#050811]/35 to-transparent backdrop-blur-sm transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="min-w-0">
          <div className="text-xs text-[#00E5FF]/85">
            {connection ? connection.serverName : 'Джеллик · Интерактивный предпросмотр'}
          </div>
          <h2 className="font-display font-semibold text-base sm:text-lg text-white truncate">
            {displayTitle}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            onSaveProgress(item, currentTime, episode);
            onClose(currentTime);
          }}
          aria-label="Закрыть плеер"
          className="w-10 h-10 rounded-full glass-card text-white flex items-center justify-center transition-colors shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Bottom Controls Overlay */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 px-5 sm:px-8 pb-6 pt-10 bg-gradient-to-t from-[#050811]/85 via-[#050811]/45 to-transparent backdrop-blur-sm transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Seek Bar */}
        <div className="mb-4 flex items-center gap-3">
          <span className="text-xs font-mono-tabular text-slate-200 w-14 text-right shrink-0">
            {formatTimecode(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            value={currentTime}
            onChange={(e) => seekTo(Number(e.target.value))}
            aria-label="Позиция воспроизведения"
            className="flex-1 h-1.5 accent-[#00A4DC] cursor-pointer bg-white/20 rounded-lg"
            style={{
              background: `linear-gradient(to right, #00A4DC ${progressPct}%, rgba(255,255,255,0.22) ${progressPct}%)`,
            }}
          />
          <span className="text-xs font-mono-tabular text-slate-400 w-14 shrink-0">
            {formatTimecode(duration)}
          </span>
        </div>

        {/* Control Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
              className="w-11 h-11 rounded-full bg-[#00A4DC] hover:bg-[#19B5EB] text-[#071018] flex items-center justify-center transition-colors"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => seekTo(currentTime - 10)}
              aria-label="Назад на 10 секунд"
              className="p-2.5 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
            >
              <RotateCcw className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => seekTo(currentTime + 10)}
              aria-label="Вперёд на 10 секунд"
              className="p-2.5 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
            >
              <RotateCw className="w-5 h-5" />
            </button>

            {nextEpisode && onNextEpisode && (
              <button
                type="button"
                onClick={() => {
                  onSaveProgress(item, currentTime, episode);
                  onNextEpisode(nextEpisode);
                }}
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/16 text-xs font-medium text-white transition-colors whitespace-nowrap"
              >
                <SkipForward className="w-4 h-4" />
                <span>Следующая серия</span>
              </button>
            )}

            {/* Volume */}
            <div className="hidden sm:flex items-center gap-2 ml-2">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Включить звук' : 'Выключить звук'}
                className="p-2 text-slate-200 hover:text-white"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-5 h-5" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  setMuted(false);
                  setVolume(Number(e.target.value));
                }}
                aria-label="Громкость"
                className="w-20 h-1 accent-[#00A4DC] cursor-pointer"
              />
            </div>
          </div>

          {/* Right Settings Cluster */}
          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubtitlesOn((s) => !s)}
              aria-label="Переключить субтитры"
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                subtitlesOn
                  ? 'bg-[#00A4DC]/20 text-[#00A4DC] border border-[#00A4DC]/40'
                  : 'bg-white/8 text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              <Captions className="w-4 h-4" />
              <span className="hidden sm:inline">Субтитры</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              aria-label="Параметры потока"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/8 hover:bg-white/14 text-slate-200 text-xs font-medium border border-white/10 transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="font-mono-tabular">{playbackRate}x</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
              className="p-2.5 rounded-lg bg-white/8 hover:bg-white/14 text-slate-200 border border-white/10 transition-colors"
            >
              {isFullscreen ? (
                <Minimize className="w-4 h-4" />
              ) : (
                <Maximize className="w-4 h-4" />
              )}
            </button>

            {/* Stream Settings Popover */}
            {showSettings && (
              <div className="absolute bottom-14 right-0 w-72 p-4 rounded-xl glass-panel space-y-4 text-xs">
                <div>
                  <div className="text-slate-400 mb-1.5">Качество потока</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'direct', label: 'Оригинал' },
                        { id: '1080p', label: '1080p' },
                        { id: '720p', label: '720p' },
                      ] as const
                    ).map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setSelectedQuality(q.id)}
                        className={`py-1.5 px-2 rounded-md font-medium transition-colors ${
                          selectedQuality === q.id
                            ? 'bg-[#00A4DC] text-[#071018]'
                            : 'bg-white/8 text-slate-300 hover:text-white'
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-slate-400 mb-1.5">Скорость</div>
                  <div className="grid grid-cols-5 gap-1">
                    {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setPlaybackRate(rate)}
                        className={`py-1.5 rounded-md font-mono-tabular transition-colors ${
                          playbackRate === rate
                            ? 'bg-[#00A4DC] text-[#071018] font-semibold'
                            : 'bg-white/8 text-slate-300 hover:text-white'
                        }`}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1" htmlFor="audio-track-select">
                    Аудиодорожка
                  </label>
                  <select
                    id="audio-track-select"
                    value={selectedAudioIdx}
                    onChange={(e) => setSelectedAudioIdx(Number(e.target.value))}
                    className="w-full h-8 px-2 rounded-md bg-[#1B1F2B] border border-white/10 text-slate-200"
                  >
                    {audioStreams.map((s) => (
                      <option key={s.index} value={s.index}>
                        {s.displayTitle}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1" htmlFor="sub-track-select">
                    Дорожка субтитров
                  </label>
                  <select
                    id="sub-track-select"
                    value={selectedSubIdx}
                    onChange={(e) => setSelectedSubIdx(Number(e.target.value))}
                    className="w-full h-8 px-2 rounded-md bg-[#1B1F2B] border border-white/10 text-slate-200"
                  >
                    {subtitleStreams.map((s) => (
                      <option key={s.index} value={s.index}>
                        {s.displayTitle}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
