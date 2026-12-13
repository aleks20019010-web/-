import React, { useState } from 'react';
import { Check, Copy, FileCode2 } from 'lucide-react';

import mainActivityKt from '../../android/app/src/main/java/com/kinofin/app/MainActivity.kt?raw';
import liquidWaveKt from '../../android/app/src/main/java/com/kinofin/app/ui/theme/LiquidWaveBackgroundView.kt?raw';
import glassNeonKt from '../../android/app/src/main/java/com/kinofin/app/ui/theme/GlassNeonModifiers.kt?raw';
import musicServiceKt from '../../android/app/src/main/java/com/kinofin/app/player/MusicPlaybackService.kt?raw';
import musicScreenKt from '../../android/app/src/main/java/com/kinofin/app/ui/MusicPlayerScreen.kt?raw';
import videoScreenKt from '../../android/app/src/main/java/com/kinofin/app/ui/VideoPlayerScreen.kt?raw';
import jellyfinApiKt from '../../android/app/src/main/java/com/kinofin/app/data/JellyfinApiClient.kt?raw';
import jellyfinDiscoveryKt from '../../android/app/src/main/java/com/kinofin/app/data/JellyfinDiscovery.kt?raw';
import appSettingsKt from '../../android/app/src/main/java/com/kinofin/app/data/AppSettings.kt?raw';
import settingsScreenKt from '../../android/app/src/main/java/com/kinofin/app/ui/SettingsScreen.kt?raw';
import buildGradleKts from '../../android/app/build.gradle.kts?raw';
import manifestXml from '../../android/app/src/main/AndroidManifest.xml?raw';

interface KotlinFileItem {
  id: string;
  path: string;
  label: string;
  summary: string;
  code: string;
}

const KOTLIN_FILES: KotlinFileItem[] = [
  {
    id: 'discovery',
    path: 'android/app/src/main/java/com/kinofin/app/data/JellyfinDiscovery.kt',
    label: 'JellyfinDiscovery.kt',
    summary: 'Автопоиск серверов Jellyfin в локальной сети (UDP порт 7359)',
    code: jellyfinDiscoveryKt,
  },
  {
    id: 'appSettings',
    path: 'android/app/src/main/java/com/kinofin/app/data/AppSettings.kt',
    label: 'AppSettings.kt',
    summary: 'Все настройки оригинального Jellyfin (видео, звук, субтитры, тема, сеть)',
    code: appSettingsKt,
  },
  {
    id: 'settingsScreen',
    path: 'android/app/src/main/java/com/kinofin/app/ui/SettingsScreen.kt',
    label: 'SettingsScreen.kt',
    summary: 'Экран настроек и автопоиска для телефона и Android TV',
    code: settingsScreenKt,
  },
  {
    id: 'liquid',
    path: 'android/app/src/main/java/com/kinofin/app/ui/theme/LiquidWaveBackgroundView.kt',
    label: 'LiquidWaveBackgroundView.kt',
    summary: 'Шейдер AGSL Liquid Wave (Android 13+) и Compose-обёртка',
    code: liquidWaveKt,
  },
  {
    id: 'glass',
    path: 'android/app/src/main/java/com/kinofin/app/ui/theme/GlassNeonModifiers.kt',
    label: 'GlassNeonModifiers.kt',
    summary: 'Стекломорфизм, неоновое свечение и фокус D-Pad для ТВ',
    code: glassNeonKt,
  },
  {
    id: 'service',
    path: 'android/app/src/main/java/com/kinofin/app/player/MusicPlaybackService.kt',
    label: 'MusicPlaybackService.kt',
    summary: 'Media3 ExoPlayer: очередь подряд, эквалайзер, таймер сна',
    code: musicServiceKt,
  },
  {
    id: 'screen',
    path: 'android/app/src/main/java/com/kinofin/app/ui/MusicPlayerScreen.kt',
    label: 'MusicPlayerScreen.kt',
    summary: 'Адаптивный экран аудиоплеера с LiquidWave-фоном для телефона и Android TV',
    code: musicScreenKt,
  },
  {
    id: 'videoScreen',
    path: 'android/app/src/main/java/com/kinofin/app/ui/VideoPlayerScreen.kt',
    label: 'VideoPlayerScreen.kt',
    summary: 'Видеоплеер ExoPlayer со встроенным фоном LiquidWave и стекломорфизмом',
    code: videoScreenKt,
  },
  {
    id: 'api',
    path: 'android/app/src/main/java/com/kinofin/app/data/JellyfinApiClient.kt',
    label: 'JellyfinApiClient.kt',
    summary: 'Клиент Jellyfin API (авторизация, загрузка всех треков, стримы)',
    code: jellyfinApiKt,
  },
  {
    id: 'main',
    path: 'android/app/src/main/java/com/kinofin/app/MainActivity.kt',
    label: 'MainActivity.kt',
    summary: 'Определение TV / Телефон и единая навигация над фоном',
    code: mainActivityKt,
  },
  {
    id: 'gradle',
    path: 'android/app/build.gradle.kts',
    label: 'build.gradle.kts',
    summary: 'Зависимости Compose, TV Material, Media3 ExoPlayer, OkHttp',
    code: buildGradleKts,
  },
  {
    id: 'manifest',
    path: 'android/app/src/main/AndroidManifest.xml',
    label: 'AndroidManifest.xml',
    summary: 'Поддержка Phone + Leanback TV Launcher и MediaSessionService',
    code: manifestXml,
  },
];

export const KotlinCodeViewer: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>(KOTLIN_FILES[0].id);
  const [copied, setCopied] = useState(false);

  const activeFile = KOTLIN_FILES.find((f) => f.id === selectedId) || KOTLIN_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <section className="space-y-5">
      <div className="glass-panel rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-semibold text-xl text-white">
            Исходный код Android / Android TV (Kotlin)
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            Готовые модули Jetpack Compose + Media3 ExoPlayer + AGSL LiquidWave для телефона и телевизора.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="tv-focusable flex items-center gap-2 px-4 py-2 rounded-xl neon-button text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Скопировано' : 'Копировать файл'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* File List */}
        <div className="lg:col-span-4 glass-panel rounded-2xl p-3 space-y-1.5 h-fit">
          {KOTLIN_FILES.map((file) => {
            const active = file.id === activeFile.id;
            return (
              <button
                key={file.id}
                type="button"
                onClick={() => setSelectedId(file.id)}
                className={`tv-focusable w-full flex items-start gap-3 p-3 rounded-xl text-left transition-colors ${
                  active
                    ? 'bg-[#00E5FF]/15 border border-[#00E5FF]/50'
                    : 'hover:bg-white/6 border border-transparent'
                }`}
              >
                <FileCode2
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    active ? 'text-[#00E5FF]' : 'text-slate-400'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-medium text-white truncate">
                    {file.label}
                  </div>
                  <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                    {file.summary}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Code Viewer */}
        <div className="lg:col-span-8 glass-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-black/25">
            <span className="text-xs font-mono-tabular text-[#00E5FF] truncate">
              {activeFile.path}
            </span>
          </div>
          <pre className="p-4 sm:p-5 overflow-x-auto max-h-[620px] cinema-scroll text-xs font-mono-tabular leading-relaxed text-slate-200">
            <code>{activeFile.code}</code>
          </pre>
        </div>
      </div>
    </section>
  );
};
