import React, { useState } from 'react';
import {
  Captions,
  Film,
  Monitor,
  Music,
  RotateCcw,
  Server,
  Trash2,
} from 'lucide-react';
import {
  AudioPlayerSettings,
  DeviceLayoutMode,
  EqPresetId,
  JellyfinAppSettings,
  JellyfinConnection,
} from '../types/jellyfin';

interface SettingsScreenProps {
  appSettings: JellyfinAppSettings;
  audioSettings: AudioPlayerSettings;
  layoutMode: DeviceLayoutMode;
  connection: JellyfinConnection | null;
  onUpdateAppSettings: (patch: Partial<JellyfinAppSettings>) => void;
  onUpdateAudioSettings: (patch: Partial<AudioPlayerSettings>) => void;
  onChangeLayoutMode: (mode: DeviceLayoutMode) => void;
  onOpenServerModal: () => void;
  onResetAllSettings: () => void;
  onClearLocalCache: () => void;
}

type SettingsTab = 'video' | 'subtitles' | 'music' | 'display' | 'network';

const EQ_PRESETS: Array<{
  id: EqPresetId;
  label: string;
  bands: [number, number, number, number, number];
}> = [
  { id: 'flat', label: 'Ровный', bands: [0, 0, 0, 0, 0] },
  { id: 'bass', label: 'Басы', bands: [6, 4, 0, 1, 2] },
  { id: 'vocal', label: 'Вокал', bands: [-2, 1, 5, 4, 1] },
  { id: 'neon', label: 'Неон', bands: [4, 2, -1, 3, 5] },
  { id: 'cinema', label: 'Кино', bands: [5, 3, 1, 2, 4] },
];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  appSettings,
  audioSettings,
  layoutMode,
  connection,
  onUpdateAppSettings,
  onUpdateAudioSettings,
  onChangeLayoutMode,
  onOpenServerModal,
  onResetAllSettings,
  onClearLocalCache,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('video');
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'video', label: 'Видеоплеер', icon: <Film className="w-4 h-4" /> },
    { id: 'subtitles', label: 'Звук и субтитры', icon: <Captions className="w-4 h-4" /> },
    { id: 'music', label: 'Музыка', icon: <Music className="w-4 h-4" /> },
    { id: 'display', label: 'Интерфейс и экран', icon: <Monitor className="w-4 h-4" /> },
    { id: 'network', label: 'Сервер и сеть', icon: <Server className="w-4 h-4" /> },
  ];

  const isLight = appSettings.themeMode === 'light';
  const headingColor = isLight ? 'text-slate-900' : 'text-white';
  const subColor = isLight ? 'text-slate-600' : 'text-slate-400';

  return (
    <section className="space-y-6">
      <div className="glass-panel rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className={`font-display font-semibold text-xl ${headingColor}`}>
            Настройки Jellyfin
          </h2>
          <p className={`text-sm mt-1 ${subColor}`}>
            Все параметры воспроизведения, субтитров, эквалайзера, отображения и автопоиска сервера.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetAllSettings}
          className="tv-focusable flex items-center gap-2 px-4 py-2 rounded-xl glass-card text-xs font-medium text-slate-200 hover:text-white whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#00E5FF]" />
          <span>Сбросить настройки</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Category Tabs */}
        <div className="lg:col-span-4 glass-panel rounded-2xl p-3 space-y-1">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`tv-focusable w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium text-left transition-all ${
                  active
                    ? 'bg-[#00E5FF]/15 text-white border border-[#00E5FF]/45 shadow-[0_0_20px_rgba(0,229,255,0.12)]'
                    : 'text-slate-300 hover:text-white hover:bg-white/6 border border-transparent'
                }`}
              >
                <span className={active ? 'text-[#00E5FF]' : 'text-slate-400'}>
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Settings Panel Content */}
        <div className="lg:col-span-8 glass-panel rounded-2xl p-6 space-y-6">
          {activeTab === 'video' && (
            <div className="space-y-6">
              <h3 className="font-display font-semibold text-lg text-white">
                Воспроизведение видео
              </h3>

              <SettingSelectRow
                label="Максимальное качество потока"
                description="Битрейт по умолчанию при воспроизведении с сервера Jellyfin"
                value={appSettings.videoQuality}
                onChange={(val) =>
                  onUpdateAppSettings({
                    videoQuality: val as JellyfinAppSettings['videoQuality'],
                  })
                }
                options={[
                  { value: 'direct', label: 'Авто / Direct Play (Оригинал)' },
                  { value: '4k', label: '4K · 60 Мбит/с' },
                  { value: '1080p_high', label: '1080p · 20 Мбит/с' },
                  { value: '1080p', label: '1080p · 10 Мбит/с' },
                  { value: '720p', label: '720p · 4 Мбит/с' },
                  { value: '480p', label: '480p · 1.5 Мбит/с' },
                ]}
              />

              <SettingSelectRow
                label="Режим декодирования"
                description="Предпочтительный способ передачи видеопотока"
                value={appSettings.playbackMethod}
                onChange={(val) =>
                  onUpdateAppSettings({
                    playbackMethod: val as JellyfinAppSettings['playbackMethod'],
                  })
                }
                options={[
                  { value: 'direct_play', label: 'Direct Play (без перекодировки)' },
                  { value: 'direct_stream', label: 'Direct Stream (смена контейнера)' },
                  { value: 'transcode', label: 'Транскодирование на сервере (H.264)' },
                ]}
              />

              <SettingSelectRow
                label="Пропуск вступлений и титров"
                description="Поведение кнопки Skip Intro во время просмотра сериалов"
                value={appSettings.skipIntroMode}
                onChange={(val) =>
                  onUpdateAppSettings({
                    skipIntroMode: val as JellyfinAppSettings['skipIntroMode'],
                  })
                }
                options={[
                  { value: 'button', label: 'Показывать кнопку пропуска' },
                  { value: 'auto', label: 'Пропускать автоматически' },
                  { value: 'off', label: 'Отключено' },
                ]}
              />

              <SettingSelectRow
                label="Шаг быстрой перемотки"
                description="Интервал перемотки стрелками или кнопками плеера"
                value={String(appSettings.seekStepSec)}
                onChange={(val) =>
                  onUpdateAppSettings({ seekStepSec: Number(val) as 10 | 15 | 30 })
                }
                options={[
                  { value: '10', label: '10 секунд' },
                  { value: '15', label: '15 секунд' },
                  { value: '30', label: '30 секунд' },
                ]}
              />

              <SettingSelectRow
                label="Соотношение сторон кадра"
                description="Масштабирование видео на экране телефона или ТВ"
                value={appSettings.videoAspectRatio}
                onChange={(val) =>
                  onUpdateAppSettings({
                    videoAspectRatio: val as JellyfinAppSettings['videoAspectRatio'],
                  })
                }
                options={[
                  { value: 'contain', label: 'Вписать целиком (оригинал)' },
                  { value: 'cover', label: 'Заполнить экран (обрезка полей)' },
                  { value: 'fill', label: 'Растянуть по экрану' },
                ]}
              />

              <SettingToggleRow
                label="Автозапуск следующей серии"
                description="Автоматически переключаться на следующий эпизод сериала"
                checked={appSettings.autoPlayNextEpisode}
                onChange={(v) => onUpdateAppSettings({ autoPlayNextEpisode: v })}
              />

              <SettingToggleRow
                label="Аппаратное ускорение декодера"
                description="Использовать аппаратный видеодекодер устройства (рекомендуется для 4K HEVC)"
                checked={appSettings.hardwareAcceleration}
                onChange={(v) => onUpdateAppSettings({ hardwareAcceleration: v })}
              />
            </div>
          )}

          {activeTab === 'subtitles' && (
            <div className="space-y-6">
              <h3 className="font-display font-semibold text-lg text-white">
                Аудиодорожки и субтитры
              </h3>

              <SettingSelectRow
                label="Предпочитаемый язык аудио"
                description="Выбирается автоматически при наличии в файле"
                value={appSettings.preferredAudioLang}
                onChange={(val) =>
                  onUpdateAppSettings({
                    preferredAudioLang: val as JellyfinAppSettings['preferredAudioLang'],
                  })
                }
                options={[
                  { value: 'rus', label: 'Русский (rus)' },
                  { value: 'eng', label: 'Английский (eng)' },
                  { value: 'orig', label: 'Оригинальная дорожка' },
                ]}
              />

              <SettingSelectRow
                label="Предпочитаемый язык субтитров"
                description="Дорожка субтитров по умолчанию"
                value={appSettings.preferredSubLang}
                onChange={(val) =>
                  onUpdateAppSettings({
                    preferredSubLang: val as JellyfinAppSettings['preferredSubLang'],
                  })
                }
                options={[
                  { value: 'rus', label: 'Русский (rus)' },
                  { value: 'eng', label: 'Английский (eng)' },
                  { value: 'off', label: 'Не выбирать' },
                ]}
              />

              <SettingSelectRow
                label="Режим показа субтитров"
                description="Правило включения субтитров при старте фильма"
                value={appSettings.subtitleMode}
                onChange={(val) =>
                  onUpdateAppSettings({
                    subtitleMode: val as JellyfinAppSettings['subtitleMode'],
                  })
                }
                options={[
                  { value: 'default', label: 'По умолчанию (если аудио на другом языке)' },
                  { value: 'always', label: 'Всегда включены' },
                  { value: 'forced', label: 'Только форсированные (надписи)' },
                  { value: 'none', label: 'Всегда выключены' },
                ]}
              />

              <SettingSelectRow
                label="Размер текста субтитров"
                description="Применяется в видеоплеере для удобного чтения на ТВ и телефоне"
                value={appSettings.subtitleSize}
                onChange={(val) =>
                  onUpdateAppSettings({
                    subtitleSize: val as JellyfinAppSettings['subtitleSize'],
                  })
                }
                options={[
                  { value: 'small', label: 'Мелкий' },
                  { value: 'normal', label: 'Обычный' },
                  { value: 'large', label: 'Крупный (для ТВ)' },
                  { value: 'xlarge', label: 'Очень крупный' },
                ]}
              />

              <SettingSelectRow
                label="Подложка под субтитрами"
                description="Контрастность фона за строкой субтитров"
                value={appSettings.subtitleBackdrop}
                onChange={(val) =>
                  onUpdateAppSettings({
                    subtitleBackdrop: val as JellyfinAppSettings['subtitleBackdrop'],
                  })
                }
                options={[
                  { value: 'translucent', label: 'Полупрозрачная' },
                  { value: 'solid', label: 'Тёмная плотная' },
                  { value: 'none', label: 'Без подложки (только тень)' },
                ]}
              />

              <SettingSelectRow
                label="Конфигурация аудиоканалов"
                description="Ограничение или проброс многоканального звука"
                value={appSettings.audioChannels}
                onChange={(val) =>
                  onUpdateAppSettings({
                    audioChannels: val as JellyfinAppSettings['audioChannels'],
                  })
                }
                options={[
                  { value: 'auto', label: 'Автоопределение' },
                  { value: 'stereo', label: 'Стерео 2.0 (для наушников/ТВ)' },
                  { value: 'surround51', label: '5.1 Surround' },
                ]}
              />

              <SettingToggleRow
                label="Выравнивание громкости (Night Mode)"
                description="Сглаживать резкие перепады между диалогами и спецэффектами"
                checked={appSettings.audioNormalization}
                onChange={(v) => onUpdateAppSettings({ audioNormalization: v })}
              />
            </div>
          )}

          {activeTab === 'music' && (
            <div className="space-y-6">
              <h3 className="font-display font-semibold text-lg text-white">
                Музыкальный плеер и звук
              </h3>

              <div className="space-y-2.5">
                <div className="text-sm font-medium text-white">Пресет эквалайзера</div>
                <div className="flex flex-wrap gap-2">
                  {EQ_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdateAudioSettings({
                          eqPreset: preset.id,
                          eqBands: [...preset.bands],
                        })
                      }
                      className={`tv-focusable px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
                        audioSettings.eqPreset === preset.id
                          ? 'neon-button font-semibold'
                          : 'glass-card text-slate-300 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <SettingSelectRow
                label="Качество потоковой музыки"
                description="Выбор между оригинальным FLAC и сжатым потоком"
                value={audioSettings.quality}
                onChange={(val) =>
                  onUpdateAudioSettings({
                    quality: val as AudioPlayerSettings['quality'],
                  })
                }
                options={[
                  { value: 'lossless', label: 'Lossless / FLAC (оригинал)' },
                  { value: 'high', label: 'Высокое · 320 кбит/с' },
                  { value: 'balanced', label: 'Экономия трафика · 192 кбит/с' },
                ]}
              />

              <SettingSelectRow
                label="Кроссфейд между треками"
                description="Плавное затухание и наложение при переключении"
                value={String(audioSettings.crossfadeSec)}
                onChange={(val) =>
                  onUpdateAudioSettings({ crossfadeSec: Number(val) })
                }
                options={[
                  { value: '0', label: 'Выключен' },
                  { value: '2', label: '2 секунды' },
                  { value: '4', label: '4 секунды' },
                  { value: '6', label: '6 секунд' },
                  { value: '8', label: '8 секунд' },
                ]}
              />

              <SettingToggleRow
                label="Бесшовное воспроизведение (Gapless)"
                description="Воспроизводить альбомы и все треки подряд без пауз между композициями"
                checked={audioSettings.gapless}
                onChange={(v) => onUpdateAudioSettings({ gapless: v })}
              />

              <SettingToggleRow
                label="Неоновый спектр в плеере"
                description="Отображать живой частотный анализатор на экране плеера"
                checked={audioSettings.showVisualizer}
                onChange={(v) => onUpdateAudioSettings({ showVisualizer: v })}
              />
            </div>
          )}

          {activeTab === 'display' && (
            <div className="space-y-6">
              <h3 className="font-display font-semibold text-lg text-white">
                Внешний вид и адаптация экрана
              </h3>

              <SettingSelectRow
                label="Тема фона Liquid Wave"
                description="Переключает тёмную неоновую или светлую палитру шейдерного фона"
                value={appSettings.themeMode}
                onChange={(val) =>
                  onUpdateAppSettings({ themeMode: val as 'dark' | 'light' })
                }
                options={[
                  { value: 'dark', label: 'Тёмная неоновая (по умолчанию)' },
                  { value: 'light', label: 'Светлая пастельная (из LiquidWave)' },
                ]}
              />

              <SettingSelectRow
                label="Режим интерфейса (Телефон / ТВ)"
                description="Адаптация сетки, навигации и размера элементов"
                value={layoutMode}
                onChange={(val) => onChangeLayoutMode(val as DeviceLayoutMode)}
                options={[
                  { value: 'auto', label: 'Автоматически по ширине экрана' },
                  { value: 'tv', label: 'Телевизор (Android TV / 10-foot UI)' },
                  { value: 'phone', label: 'Телефон (мобильный экран + нижнее меню)' },
                ]}
              />

              <SettingSelectRow
                label="Стартовый экран при запуске"
                description="Раздел, который открывается при запуске приложения"
                value={appSettings.startupSection}
                onChange={(val) =>
                  onUpdateAppSettings({
                    startupSection: val as JellyfinAppSettings['startupSection'],
                  })
                }
                options={[
                  { value: 'home', label: 'Главная' },
                  { value: 'movies', label: 'Фильмы' },
                  { value: 'series', label: 'Сериалы' },
                  { value: 'music', label: 'Музыка' },
                ]}
              />

              <SettingSelectRow
                label="Плотность сетки постеров"
                description="Количество карточек в строке на больших экранах"
                value={appSettings.gridDensity}
                onChange={(val) =>
                  onUpdateAppSettings({
                    gridDensity: val as JellyfinAppSettings['gridDensity'],
                  })
                }
                options={[
                  { value: 'compact', label: 'Компактная (больше карточек)' },
                  { value: 'normal', label: 'Стандартная' },
                  { value: 'tv', label: 'Крупная (для ТВ и пульта)' },
                ]}
              />

              <SettingToggleRow
                label="Живой шейдерный фон Liquid Wave"
                description="Плавные анимированные волны и каустика позади стеклянных карточек"
                checked={appSettings.enableShaderBackground}
                onChange={(v) => onUpdateAppSettings({ enableShaderBackground: v })}
              />

              <SettingToggleRow
                label="Показывать рейтинги фильмов"
                description="Отображать оценку сообщества на карточках и баннере"
                checked={appSettings.showRatings}
                onChange={(v) => onUpdateAppSettings({ showRatings: v })}
              />

              <SettingToggleRow
                label="Отметки просмотренного"
                description="Показывать индикатор на полностью просмотренных фильмах и сериях"
                checked={appSettings.showWatchedMarks}
                onChange={(v) => onUpdateAppSettings({ showWatchedMarks: v })}
              />
            </div>
          )}

          {activeTab === 'network' && (
            <div className="space-y-6">
              <h3 className="font-display font-semibold text-lg text-white">
                Сервер, автопоиск и кэш
              </h3>

              <div className="p-4 rounded-xl bg-black/30 border border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-white">
                    {connection
                      ? `Подключено: ${connection.serverName}`
                      : 'Сервер Jellyfin не подключён'}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {connection
                      ? `${connection.serverUrl} · Профиль: ${connection.username}`
                      : 'Используется локальная витрина. Нажмите для автопоиска или входа.'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenServerModal}
                  className="tv-focusable px-4 py-2 rounded-xl neon-button text-xs font-semibold whitespace-nowrap"
                >
                  {connection ? 'Сменить / Найти сервер' : 'Найти и подключить'}
                </button>
              </div>

              <SettingToggleRow
                label="Автопоиск сервера при запуске (UDP 7359)"
                description="Автоматически искать сервер Jellyfin в локальной сети, если подключение не сохранено"
                checked={appSettings.autoDiscoverOnStartup}
                onChange={(v) => onUpdateAppSettings({ autoDiscoverOnStartup: v })}
              />

              <SettingToggleRow
                label="Предпочитать защищённое соединение (HTTPS)"
                description="Использовать HTTPS при наличии сертификата на сервере"
                checked={appSettings.preferHttps}
                onChange={(v) => onUpdateAppSettings({ preferHttps: v })}
              />

              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-white">
                    Локальный кэш и прогресс витрины
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Очистить сохранённые позиции просмотра и локальное избранное
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClearLocalCache();
                    setCacheNotice('Локальный кэш и прогресс просмотра очищены.');
                    window.setTimeout(() => setCacheNotice(null), 3000);
                  }}
                  className="tv-focusable flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-xs font-medium text-rose-200 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Очистить кэш</span>
                </button>
              </div>
              {cacheNotice && (
                <p className="text-xs text-[#00FF9D]">{cacheNotice}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

interface SettingSelectRowProps {
  label: string;
  description: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}

const SettingSelectRow: React.FC<SettingSelectRowProps> = ({
  label,
  description,
  value,
  options,
  onChange,
}) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-b border-white/8 last:border-b-0">
    <div className="min-w-0">
      <div className="text-sm font-medium text-white">{label}</div>
      <div className="text-xs text-slate-400 mt-0.5">{description}</div>
    </div>
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="tv-focusable h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-xs sm:text-sm text-white focus:outline-none focus:border-[#00E5FF] sm:w-64 shrink-0"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value} className="bg-[#0B0F19] text-white">
          {opt.label}
        </option>
      ))}
    </select>
  </div>
);

interface SettingToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const SettingToggleRow: React.FC<SettingToggleRowProps> = ({
  label,
  description,
  checked,
  onChange,
}) => (
  <div className="flex items-center justify-between gap-4 py-2 border-b border-white/8 last:border-b-0">
    <div className="min-w-0">
      <div className="text-sm font-medium text-white">{label}</div>
      <div className="text-xs text-slate-400 mt-0.5">{description}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`tv-focusable relative w-12 h-6 rounded-full transition-colors shrink-0 ${
        checked ? 'bg-[#00E5FF]' : 'bg-white/15'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-[#050811] transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);
