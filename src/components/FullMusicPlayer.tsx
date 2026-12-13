import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AudioPlayerSettings,
  EqPresetId,
  MediaItem,
  MediaTrack,
  RepeatMode,
} from '../types/jellyfin';
import { formatTimecode } from '../utils/format';
import { LiquidWaveBackground } from './LiquidWaveBackground';
import { MediaArtwork } from './MediaArtwork';

interface FullMusicPlayerProps {
  album: MediaItem;
  track: MediaTrack;
  queue: MediaTrack[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  settings: AudioPlayerSettings;
  sleepRemainingSec: number;
  onMinimize: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onSelectTrack: (track: MediaTrack) => void;
  onRemoveFromQueue: (trackId: string) => void;
  onPlayAllLibrary: () => void;
  onUpdateSettings: (patch: Partial<AudioPlayerSettings>) => void;
  isLightTheme?: boolean;
  enableShaderBackground?: boolean;
}

const EQ_PRESETS: Array<{
  id: EqPresetId;
  label: string;
  bands: [number, number, number, number, number];
}> = [
  { id: 'flat', label: 'Ровный', bands: [0, 0, 0, 0, 0] },
  { id: 'bass', label: 'Басы', bands: [6, 4, 0, 1, 2] },
  { id: 'vocal', label: 'Вокал', bands: [-2, 1, 5, 4, 1] },
  { id: 'neon', label: 'Неон-клуб', bands: [4, 2, -1, 3, 5] },
  { id: 'cinema', label: 'Кино', bands: [5, 3, 1, 2, 4] },
];

const EQ_FREQS = ['60 Гц', '230 Гц', '910 Гц', '3.6 кГц', '14 кГц'];

export const FullMusicPlayer: React.FC<FullMusicPlayerProps> = ({
  album,
  track,
  queue,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeatMode,
  settings,
  sleepRemainingSec,
  onMinimize,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onSelectTrack,
  onRemoveFromQueue,
  onPlayAllLibrary,
  onUpdateSettings,
  isLightTheme = false,
  enableShaderBackground = true,
}) => {
  const [rightTab, setRightTab] = useState<'queue' | 'settings'>('queue');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onMinimize();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onMinimize]);

  // Animated neon audio visualizer
  useEffect(() => {
    if (!settings.showVisualizer) return;
    let rafId = 0;
    const draw = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const bars = 36;
          const barW = w / bars;
          const t = now * 0.004;
          const speedMult = isPlaying ? settings.playbackSpeed : 0.15;

          for (let i = 0; i < bars; i++) {
            const bandIdx = Math.min(4, Math.floor((i / bars) * 5));
            const eqBoost = 1 + settings.eqBands[bandIdx] * 0.04;
            const amp = isPlaying
              ? (0.28 +
                  0.38 * Math.abs(Math.sin(t * speedMult + i * 0.45)) +
                  0.24 * Math.abs(Math.cos(t * 1.3 * speedMult - i * 0.25))) *
                eqBoost
              : 0.1;

            const barH = Math.max(4, Math.min(h - 4, amp * h * 0.85));
            const x = i * barW + 2;
            const y = h - barH;

            const grad = ctx.createLinearGradient(0, h, 0, y);
            grad.addColorStop(0, '#00E5FF');
            grad.addColorStop(0.6, '#00FF9D');
            grad.addColorStop(1, '#FF2E63');

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(x, y, Math.max(2, barW - 4), barH, 3);
            ctx.fill();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, settings.showVisualizer, settings.eqBands, settings.playbackSpeed]);

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col overflow-y-auto cinema-scroll ${
        enableShaderBackground
          ? isLightTheme
            ? 'bg-[#F4F1EA]/25'
            : 'bg-[#050811]/25'
          : isLightTheme
            ? 'bg-[#F4F1EA]'
            : 'bg-[#050811]'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Полноценный музыкальный плеер"
    >
      {enableShaderBackground && (
        <LiquidWaveBackground
          isLightTheme={isLightTheme}
          className="fixed inset-0 z-0"
        />
      )}

      <div className="relative z-10 flex flex-col flex-1 p-4 sm:p-8 backdrop-blur-[2px]">
        {/* Header */}
        <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4 mb-6">
          <button
            type="button"
            onClick={onMinimize}
            className="tv-focusable flex items-center gap-2 px-3.5 py-2 rounded-xl glass-card text-sm text-slate-200 hover:text-white whitespace-nowrap"
          >
            <ChevronDown className="w-4 h-4 text-[#00E5FF]" />
            <span>Свернуть плеер</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRightTab('queue')}
              className={`tv-focusable flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                rightTab === 'queue'
                  ? 'neon-button font-semibold'
                  : 'glass-card text-slate-200 hover:text-white'
              }`}
            >
              <ListMusic className="w-4 h-4" />
              <span>Очередь ({queue.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setRightTab('settings')}
              className={`tv-focusable flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                rightTab === 'settings'
                  ? 'neon-button font-semibold'
                  : 'glass-card text-slate-200 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Настройки звука</span>
            </button>
          </div>
        </div>

        {/* Main 2-Column Adaptive Deck (TV / Desktop side-by-side, Phone stacked) */}
        <div className="max-w-6xl w-full mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Cover, Visualizer, Transport */}
        <div className="lg:col-span-6 glass-panel rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-2xl overflow-hidden border border-[#00E5FF]/35 shadow-[0_0_36px_rgba(0,229,255,0.18)] shrink-0">
              <MediaArtwork item={album} variant="square" />
            </div>

            <div className="min-w-0 text-center sm:text-left space-y-2 flex-1">
              <div className="text-xs font-mono-tabular text-[#00E5FF]">
                {settings.quality === 'lossless'
                  ? 'FLAC · Lossless'
                  : settings.quality === 'high'
                    ? '320 кбит/с'
                    : '192 кбит/с'}
                {sleepRemainingSec > 0
                  ? ` · Сон ${formatTimecode(sleepRemainingSec)}`
                  : ''}
              </div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-white truncate">
                {track.title}
              </h2>
              <p className="text-sm sm:text-base text-slate-300 truncate">
                {track.artist}
              </p>
              <p className="text-xs text-slate-400 truncate">
                {track.albumTitle || album.title}
              </p>
            </div>
          </div>

          {/* Neon Spectrum Visualizer */}
          {settings.showVisualizer && (
            <div className="h-20 w-full rounded-xl bg-black/30 border border-white/8 px-3 py-2 flex items-end">
              <canvas
                ref={canvasRef}
                width={520}
                height={64}
                className="w-full h-full"
              />
            </div>
          )}

          {/* Seek Bar */}
          <div className="space-y-2">
            <input
              type="range"
              min={0}
              max={Math.max(1, duration)}
              value={currentTime}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Позиция трека"
              className="tv-focusable w-full h-2 rounded-lg appearance-none cursor-pointer accent-[#00E5FF]"
              style={{
                background: `linear-gradient(to right, #00E5FF ${progressPct}%, rgba(255,255,255,0.18) ${progressPct}%)`,
              }}
            />
            <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-400">
              <span>{formatTimecode(currentTime)}</span>
              <span>{formatTimecode(duration)}</span>
            </div>
          </div>

          {/* Primary Transport */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Перемешать очередь"
              className={`tv-focusable p-3 rounded-xl border transition-colors ${
                shuffle
                  ? 'bg-[#00FF9D]/15 border-[#00FF9D]/50 text-[#00FF9D]'
                  : 'border-white/10 text-slate-300 hover:text-white hover:bg-white/8'
              }`}
            >
              <Shuffle className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 sm:gap-5">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Предыдущий трек"
                className="tv-focusable p-3 rounded-xl glass-card text-white"
              >
                <SkipBack className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
                className="tv-focusable w-16 h-16 rounded-full neon-button flex items-center justify-center transition-transform active:scale-95"
              >
                {isPlaying ? (
                  <Pause className="w-7 h-7 fill-current" />
                ) : (
                  <Play className="w-7 h-7 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label="Следующий трек"
                className="tv-focusable p-3 rounded-xl glass-card text-white"
              >
                <SkipForward className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label="Режим повтора"
              title={
                repeatMode === 'all'
                  ? 'Повтор всей очереди подряд'
                  : repeatMode === 'one'
                    ? 'Повтор одного трека'
                    : 'Повтор выключен'
              }
              className={`tv-focusable p-3 rounded-xl border transition-colors ${
                repeatMode !== 'off'
                  ? 'bg-[#00E5FF]/15 border-[#00E5FF]/50 text-[#00E5FF]'
                  : 'border-white/10 text-slate-300 hover:text-white hover:bg-white/8'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-5 h-5" />
              ) : (
                <Repeat className="w-5 h-5" />
              )}
            </button>
          </div>

          {/* Volume Row */}
          <div className="flex items-center gap-3 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Включить звук' : 'Выключить звук'}
              className="tv-focusable p-2 text-slate-300 hover:text-white rounded-lg"
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-5 h-5" />
              ) : (
                <Volume2 className="w-5 h-5 text-[#00E5FF]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Громкость"
              className="tv-focusable flex-1 h-1.5 accent-[#00E5FF] cursor-pointer"
            />
            <span className="text-xs font-mono-tabular text-slate-300 w-10 text-right">
              {Math.round((muted ? 0 : volume) * 100)}%
            </span>
          </div>
        </div>

        {/* Right: Queue OR Audio Settings */}
        <div className="lg:col-span-6 glass-panel rounded-2xl p-6 flex flex-col min-h-[420px] max-h-[640px]">
          {rightTab === 'queue' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-white/10">
                <div>
                  <h3 className="font-display font-semibold text-lg text-white">
                    Все треки подряд
                  </h3>
                  <p className="text-xs text-slate-400">
                    Автопереход: {settings.gapless ? 'Бесшовный (Gapless)' : 'Стандартный'} · Повтор:{' '}
                    {repeatMode === 'all'
                      ? 'Вся очередь'
                      : repeatMode === 'one'
                        ? 'Один трек'
                        : 'Выкл'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onPlayAllLibrary}
                  className="tv-focusable px-3.5 py-2 rounded-xl bg-[#00E5FF]/15 hover:bg-[#00E5FF]/25 border border-[#00E5FF]/40 text-xs font-medium text-[#00E5FF] whitespace-nowrap"
                >
                  Загрузить всю музыку
                </button>
              </div>

              <div className="flex-1 overflow-y-auto cinema-scroll space-y-2 pr-1">
                {queue.map((qTrack, idx) => {
                  const isCurrent = qTrack.id === track.id;
                  return (
                    <div
                      key={`${qTrack.id}-${idx}`}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                        isCurrent
                          ? 'bg-[#00E5FF]/14 border-[#00E5FF]/55 shadow-[0_0_20px_rgba(0,229,255,0.16)]'
                          : 'bg-white/[0.03] border-white/8 hover:border-white/20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectTrack(qTrack)}
                        className="tv-focusable flex items-center gap-3 min-w-0 flex-1 text-left rounded-lg"
                      >
                        <span
                          className={`w-6 text-xs font-mono-tabular shrink-0 ${
                            isCurrent ? 'text-[#00E5FF] font-bold' : 'text-slate-400'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-sm font-medium truncate ${
                              isCurrent ? 'text-[#00E5FF]' : 'text-white'
                            }`}
                          >
                            {qTrack.title}
                          </div>
                          <div className="text-xs text-slate-400 truncate">
                            {qTrack.artist}
                            {qTrack.albumTitle ? ` · ${qTrack.albumTitle}` : ''}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono-tabular text-slate-400">
                          {formatTimecode(qTrack.durationSec)}
                        </span>
                        {queue.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onRemoveFromQueue(qTrack.id)}
                            aria-label={`Удалить ${qTrack.title} из очереди`}
                            className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto cinema-scroll space-y-6 pr-1">
              {/* EQ Presets */}
              <div>
                <h3 className="font-display font-semibold text-base text-white mb-3">
                  Эквалайзер (5 полос)
                </h3>
                <div className="flex flex-wrap gap-2 mb-4">
                  {EQ_PRESETS.map((preset) => {
                    const active = settings.eqPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            eqPreset: preset.id,
                            eqBands: [...preset.bands],
                          })
                        }
                        className={`tv-focusable px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'neon-button font-semibold'
                            : 'bg-white/6 border border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-3 bg-black/25 p-4 rounded-xl border border-white/8">
                  {settings.eqBands.map((db, idx) => (
                    <div key={EQ_FREQS[idx]} className="flex items-center gap-3">
                      <span className="w-16 text-xs font-mono-tabular text-slate-400 shrink-0">
                        {EQ_FREQS[idx]}
                      </span>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={db}
                        onChange={(e) => {
                          const next = [...settings.eqBands] as [
                            number,
                            number,
                            number,
                            number,
                            number,
                          ];
                          next[idx] = Number(e.target.value);
                          onUpdateSettings({ eqBands: next });
                        }}
                        aria-label={`Эквалайзер ${EQ_FREQS[idx]}`}
                        className="flex-1 h-1.5 accent-[#00FF9D] cursor-pointer"
                      />
                      <span className="w-12 text-right text-xs font-mono-tabular text-slate-200 shrink-0">
                        {db > 0 ? `+${db}` : db} дБ
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Speed, Crossfade, Quality */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-black/25 border border-white/8 space-y-2.5">
                  <div className="text-xs font-medium text-slate-300">
                    Скорость воспроизведения
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[0.75, 1, 1.15, 1.25, 1.5].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onUpdateSettings({ playbackSpeed: spd })}
                        className={`tv-focusable px-2.5 py-1.5 rounded-lg text-xs font-mono-tabular transition-colors ${
                          settings.playbackSpeed === spd
                            ? 'bg-[#00E5FF] text-[#051017] font-semibold'
                            : 'bg-white/8 text-slate-300 hover:text-white'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-black/25 border border-white/8 space-y-2.5">
                  <div className="text-xs font-medium text-slate-300">
                    Кроссфейд между треками
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[0, 2, 4, 6, 8].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdateSettings({ crossfadeSec: sec })}
                        className={`tv-focusable px-2.5 py-1.5 rounded-lg text-xs font-mono-tabular transition-colors ${
                          settings.crossfadeSec === sec
                            ? 'bg-[#00E5FF] text-[#051017] font-semibold'
                            : 'bg-white/8 text-slate-300 hover:text-white'
                        }`}
                      >
                        {sec === 0 ? 'Выкл' : `${sec}с`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sleep Timer & Audio Quality */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-black/25 border border-white/8 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <Timer className="w-3.5 h-3.5 text-[#00E5FF]" />
                    <span>Таймер сна</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[0, 15, 30, 45, 60].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => onUpdateSettings({ sleepTimerMin: mins })}
                        className={`tv-focusable px-2.5 py-1.5 rounded-lg text-xs font-mono-tabular transition-colors ${
                          settings.sleepTimerMin === mins
                            ? 'bg-[#00FF9D] text-[#051017] font-semibold'
                            : 'bg-white/8 text-slate-300 hover:text-white'
                        }`}
                      >
                        {mins === 0 ? 'Выкл' : `${mins}м`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-black/25 border border-white/8 space-y-2.5">
                  <div className="text-xs font-medium text-slate-300">
                    Качество потока Jellyfin
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'lossless', label: 'FLAC' },
                        { id: 'high', label: '320k' },
                        { id: 'balanced', label: '192k' },
                      ] as const
                    ).map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => onUpdateSettings({ quality: q.id })}
                        className={`tv-focusable px-3 py-1.5 rounded-lg text-xs font-mono-tabular transition-colors ${
                          settings.quality === q.id
                            ? 'bg-[#00E5FF] text-[#051017] font-semibold'
                            : 'bg-white/8 text-slate-300 hover:text-white'
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Toggles */}
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ gapless: !settings.gapless })}
                  className={`tv-focusable px-4 py-2 rounded-xl text-xs font-medium border transition-colors ${
                    settings.gapless
                      ? 'bg-[#00E5FF]/15 border-[#00E5FF]/50 text-[#00E5FF]'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  Бесшовное воспроизведение: {settings.gapless ? 'Вкл' : 'Выкл'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ showVisualizer: !settings.showVisualizer })
                  }
                  className={`tv-focusable px-4 py-2 rounded-xl text-xs font-medium border transition-colors ${
                    settings.showVisualizer
                      ? 'bg-[#00FF9D]/15 border-[#00FF9D]/50 text-[#00FF9D]'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  Неоновый визуализатор: {settings.showVisualizer ? 'Вкл' : 'Выкл'}
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};
