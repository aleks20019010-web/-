import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AudioPlayerSettings,
  MediaItem,
  MediaTrack,
  RepeatMode,
} from '../types/jellyfin';
import { formatTimecode } from '../utils/format';
import { FullMusicPlayer } from './FullMusicPlayer';
import { MediaArtwork } from './MediaArtwork';

interface AudioPlayerBarProps {
  album: MediaItem;
  track: MediaTrack;
  tracks: MediaTrack[];
  isPlaying: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  settings: AudioPlayerSettings;
  onTogglePlay: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onSelectTrack: (track: MediaTrack) => void;
  onRemoveFromQueue: (trackId: string) => void;
  onPlayAllLibrary: () => void;
  onUpdateSettings: (patch: Partial<AudioPlayerSettings>) => void;
  onClose: () => void;
  isLightTheme?: boolean;
  enableShaderBackground?: boolean;
}

const EQ_CENTER_FREQS = [60, 230, 910, 3600, 14000];

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  album,
  track,
  tracks,
  isPlaying,
  shuffle,
  repeatMode,
  settings,
  onTogglePlay,
  onToggleShuffle,
  onCycleRepeat,
  onSelectTrack,
  onRemoveFromQueue,
  onPlayAllLibrary,
  onUpdateSettings,
  onClose,
  isLightTheme = false,
  enableShaderBackground = true,
}) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const eqFiltersRef = useRef<BiquadFilterNode[]>([]);
  const oscNodesRef = useRef<OscillatorNode[]>([]);

  const [expanded, setExpanded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(track.durationSec || 240);
  const [volume, setVolume] = useState(0.65);
  const [muted, setMuted] = useState(false);
  const [sleepRemainingSec, setSleepRemainingSec] = useState(0);

  // Reset elapsed when track changes
  useEffect(() => {
    setCurrentTime(0);
    setDuration(track.durationSec || 240);
  }, [track]);

  // Sleep timer countdown
  useEffect(() => {
    if (settings.sleepTimerMin <= 0) {
      setSleepRemainingSec(0);
      return;
    }
    setSleepRemainingSec(settings.sleepTimerMin * 60);
    const id = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev <= 1) {
          if (isPlaying) onTogglePlay();
          onUpdateSettings({ sleepTimerMin: 0 });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.sleepTimerMin]);

  // Real HTML5 audio when connected to Jellyfin streamUrl
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !track.streamUrl) return;
    el.volume = muted ? 0 : volume;
    el.playbackRate = settings.playbackSpeed;
    if (isPlaying) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [track.streamUrl, isPlaying, volume, muted, settings.playbackSpeed]);

  // Web Audio ambient synthesizer + real 5-band BiquadFilter EQ for showcase tracks
  useEffect(() => {
    const stopSynth = () => {
      oscNodesRef.current.forEach((osc) => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // ignore
        }
      });
      oscNodesRef.current = [];
    };

    if (track.streamUrl || !isPlaying) {
      stopSynth();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : volume * 0.08;
    gainNodeRef.current = masterGain;

    // 5-band Equalizer chain
    const filters = EQ_CENTER_FREQS.map((freq, idx) => {
      const filter = ctx.createBiquadFilter();
      filter.type =
        idx === 0 ? 'lowshelf' : idx === 4 ? 'highshelf' : 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = 1.1;
      filter.gain.value = settings.eqBands[idx] || 0;
      return filter;
    });
    eqFiltersRef.current = filters;

    masterGain.connect(filters[0]);
    for (let i = 0; i < filters.length - 1; i++) {
      filters[i].connect(filters[i + 1]);
    }
    filters[filters.length - 1].connect(ctx.destination);

    const baseFreq = track.audioFreqHz || 220;
    const ratios = [1, 1.25, 1.5, 2];
    const oscs = ratios.map((ratio, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : idx === 1 ? 'triangle' : 'sine';
      osc.frequency.value = baseFreq * ratio;
      osc.connect(masterGain);
      osc.start();
      return osc;
    });
    oscNodesRef.current = oscs;

    return () => {
      stopSynth();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id, track.streamUrl, track.audioFreqHz, isPlaying]);

  // Live update volume & EQ bands without restarting oscillators
  useEffect(() => {
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = muted ? 0 : volume * 0.08;
    }
  }, [volume, muted]);

  useEffect(() => {
    eqFiltersRef.current.forEach((f, idx) => {
      if (f) f.gain.value = settings.eqBands[idx] || 0;
    });
  }, [settings.eqBands]);

  const currentIndex = tracks.findIndex((t) => t.id === track.id);

  const pickNextTrack = (manualSkip = false): MediaTrack | null => {
    if (tracks.length === 0) return null;
    if (!manualSkip && repeatMode === 'one') {
      return track;
    }
    if (shuffle && tracks.length > 1) {
      const candidates = tracks.filter((t) => t.id !== track.id);
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
    if (currentIndex + 1 < tracks.length) {
      return tracks[currentIndex + 1];
    }
    if (repeatMode === 'all' || manualSkip) {
      return tracks[0];
    }
    return null;
  };

  const handleNext = (manualSkip = true) => {
    const next = pickNextTrack(manualSkip);
    if (!next) {
      onTogglePlay();
      return;
    }
    if (next.id === track.id) {
      setCurrentTime(0);
      if (audioRef.current) audioRef.current.currentTime = 0;
    } else {
      onSelectTrack(next);
    }
  };

  const handlePrev = () => {
    if (currentTime > 4) {
      setCurrentTime(0);
      if (audioRef.current) audioRef.current.currentTime = 0;
      return;
    }
    if (tracks.length === 0) return;
    const prevIdx = currentIndex > 0 ? currentIndex - 1 : tracks.length - 1;
    onSelectTrack(tracks[prevIdx]);
  };

  // Timer progression for showcase tracks (supports playback speed & continuous auto-next)
  useEffect(() => {
    if (track.streamUrl || !isPlaying) return;
    const timer = window.setInterval(() => {
      setCurrentTime((prev) => {
        const nextPos = prev + settings.playbackSpeed;
        if (nextPos >= duration) {
          handleNext(false);
          return 0;
        }
        return nextPos;
      });
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id, track.streamUrl, isPlaying, duration, settings.playbackSpeed, repeatMode, shuffle, tracks]);

  const handleSeek = (sec: number) => {
    setCurrentTime(sec);
    if (audioRef.current && track.streamUrl) {
      audioRef.current.currentTime = sec;
    }
  };

  return (
    <>
      {track.streamUrl && (
        <audio
          ref={audioRef}
          src={track.streamUrl}
          onTimeUpdate={(e) => setCurrentTime(Math.floor(e.currentTarget.currentTime))}
          onLoadedMetadata={(e) => {
            if (e.currentTarget.duration && Number.isFinite(e.currentTarget.duration)) {
              setDuration(Math.round(e.currentTarget.duration));
            }
          }}
          onEnded={() => handleNext(false)}
        />
      )}

      {/* Docked Glassmorphism + Neon Mini Player */}
      <div className="fixed bottom-0 inset-x-0 z-40 glass-panel border-t border-[#00E5FF]/25 px-4 sm:px-8 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Track Info (click expands full player) */}
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="tv-focusable flex items-center gap-3 min-w-0 w-44 sm:w-64 text-left rounded-lg group"
          >
            <div className="w-11 h-11 rounded-lg overflow-hidden border border-[#00E5FF]/35 shrink-0">
              <MediaArtwork item={album} variant="square" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-white group-hover:text-[#00E5FF] transition-colors truncate">
                {track.title}
              </div>
              <div className="text-xs text-slate-400 truncate">
                {track.artist} · {currentIndex + 1}/{tracks.length}
              </div>
            </div>
          </button>

          {/* Transport & Scrubber */}
          <div className="flex-1 max-w-xl flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Перемешать"
                className={`hidden sm:inline-flex p-1.5 rounded-lg transition-colors ${
                  shuffle ? 'text-[#00FF9D]' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Shuffle className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handlePrev}
                aria-label="Предыдущий трек"
                className="tv-focusable p-1.5 text-slate-300 hover:text-white transition-colors rounded-lg"
              >
                <SkipBack className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
                className="tv-focusable w-9 h-9 rounded-full neon-button flex items-center justify-center transition-transform active:scale-95"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNext(true)}
                aria-label="Следующий трек"
                className="tv-focusable p-1.5 text-slate-300 hover:text-white transition-colors rounded-lg"
              >
                <SkipForward className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onCycleRepeat}
                aria-label="Повтор"
                className={`hidden sm:inline-flex p-1.5 rounded-lg transition-colors ${
                  repeatMode !== 'off' ? 'text-[#00E5FF]' : 'text-slate-400 hover:text-white'
                }`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="w-4 h-4" />
                ) : (
                  <Repeat className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="hidden sm:flex items-center gap-2.5 w-full">
              <span className="text-[11px] font-mono-tabular text-slate-400 w-10 text-right">
                {formatTimecode(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(1, duration)}
                value={currentTime}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="Прогресс трека"
                className="flex-1 h-1 accent-[#00E5FF] cursor-pointer"
              />
              <span className="text-[11px] font-mono-tabular text-slate-400 w-10">
                {formatTimecode(duration)}
              </span>
            </div>
          </div>

          {/* Settings, Expand, Volume & Dismiss */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-2 mr-1">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Включить звук' : 'Выключить звук'}
                className="p-1.5 text-slate-300 hover:text-white"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[#00E5FF]" />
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
                aria-label="Громкость аудио"
                className="w-20 h-1 accent-[#00E5FF] cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Настройки и очередь плеера"
              title="Настройки, эквалайзер и очередь"
              className="tv-focusable p-2 rounded-lg text-slate-300 hover:text-[#00E5FF] hover:bg-white/8 transition-colors"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Развернуть плеер"
              className="tv-focusable hidden sm:inline-flex p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/8 transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть аудиоплеер"
              className="tv-focusable p-2 text-slate-400 hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {expanded && (
        <FullMusicPlayer
          album={album}
          track={track}
          queue={tracks}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          muted={muted}
          shuffle={shuffle}
          repeatMode={repeatMode}
          settings={settings}
          sleepRemainingSec={sleepRemainingSec}
          onMinimize={() => setExpanded(false)}
          onTogglePlay={onTogglePlay}
          onPrev={handlePrev}
          onNext={() => handleNext(true)}
          onSeek={handleSeek}
          onVolumeChange={(v) => {
            setMuted(false);
            setVolume(v);
          }}
          onToggleMute={() => setMuted((m) => !m)}
          onToggleShuffle={onToggleShuffle}
          onCycleRepeat={onCycleRepeat}
          onSelectTrack={onSelectTrack}
          onRemoveFromQueue={onRemoveFromQueue}
          onPlayAllLibrary={onPlayAllLibrary}
          onUpdateSettings={onUpdateSettings}
          isLightTheme={isLightTheme}
          enableShaderBackground={enableShaderBackground}
        />
      )}
    </>
  );
};
