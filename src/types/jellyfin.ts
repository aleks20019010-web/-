export type MediaKind = 'Movie' | 'Series' | 'Episode' | 'MusicAlbum' | 'Audio' | 'BoxSet';

export type NavSection =
  | 'home'
  | 'movies'
  | 'series'
  | 'music'
  | 'favorites'
  | 'library'
  | 'settings'
  | 'kotlin';

export type DeviceLayoutMode = 'auto' | 'tv' | 'phone';

export type RepeatMode = 'off' | 'all' | 'one';

export type EqPresetId = 'flat' | 'bass' | 'vocal' | 'neon' | 'cinema';

export interface DiscoveredServer {
  id: string;
  name: string;
  address: string;
  version?: string;
  source: 'udp' | 'probe';
}

export interface AudioPlayerSettings {
  eqPreset: EqPresetId;
  eqBands: [number, number, number, number, number]; // dB for 60, 230, 910, 3600, 14000 Hz
  playbackSpeed: number;
  crossfadeSec: number;
  gapless: boolean;
  quality: 'lossless' | 'high' | 'balanced';
  sleepTimerMin: number; // 0 = off
  showVisualizer: boolean;
}

export interface JellyfinAppSettings {
  // 1. Воспроизведение видео
  videoQuality: 'direct' | '4k' | '1080p_high' | '1080p' | '720p' | '480p';
  playbackMethod: 'direct_play' | 'direct_stream' | 'transcode';
  autoPlayNextEpisode: boolean;
  nextEpisodeCountdownSec: number;
  skipIntroMode: 'button' | 'auto' | 'off';
  videoAspectRatio: 'contain' | 'cover' | 'fill';
  seekStepSec: 10 | 15 | 30;
  hardwareAcceleration: boolean;

  // 2. Звук и субтитры
  preferredAudioLang: 'rus' | 'eng' | 'orig';
  preferredSubLang: 'rus' | 'eng' | 'off';
  subtitleMode: 'default' | 'always' | 'forced' | 'none';
  subtitleSize: 'small' | 'normal' | 'large' | 'xlarge';
  subtitleBackdrop: 'none' | 'translucent' | 'solid';
  audioChannels: 'auto' | 'stereo' | 'surround51';
  audioNormalization: boolean;

  // 3. Интерфейс и экран
  themeMode: 'dark' | 'light';
  enableShaderBackground: boolean;
  showRatings: boolean;
  showWatchedMarks: boolean;
  gridDensity: 'compact' | 'normal' | 'tv';
  startupSection: 'home' | 'movies' | 'series' | 'music';

  // 4. Сеть и сервер
  autoDiscoverOnStartup: boolean;
  preferHttps: boolean;
}

export interface MediaStreamInfo {
  index: number;
  type: 'Video' | 'Audio' | 'Subtitle';
  language?: string;
  displayTitle: string;
  codec?: string;
  isDefault?: boolean;
}

export interface MediaTrack {
  id: string;
  indexNumber: number;
  title: string;
  artist: string;
  albumId?: string;
  albumTitle?: string;
  durationSec: number;
  audioFreqHz?: number;
  streamUrl?: string;
}

export interface EpisodeItem {
  id: string;
  seriesId: string;
  seriesName: string;
  seasonId: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  overview: string;
  durationSec: number;
  playedSeconds: number;
  isPlayed: boolean;
  backdropUrl?: string;
  motifColor?: string;
  mediaStreams?: MediaStreamInfo[];
}

export interface SeasonItem {
  id: string;
  seriesId: string;
  seasonNumber: number;
  name: string;
  episodes: EpisodeItem[];
}

export interface MediaItem {
  id: string;
  type: MediaKind;
  title: string;
  originalTitle?: string;
  year?: number;
  overview: string;
  genres: string[];
  communityRating?: number;
  officialRating?: string;
  durationSec: number;
  playedSeconds: number;
  isFavorite: boolean;
  isPlayed: boolean;
  posterUrl?: string;
  backdropUrl?: string;
  motif?: 'cosmos' | 'fjord' | 'noir' | 'desert' | 'alpine' | 'vinyl' | 'metro' | 'archive';
  accentHex?: string;
  director?: string;
  cast?: string[];
  studio?: string;
  container?: string;
  resolution?: string;
  videoCodec?: string;
  audioCodec?: string;
  bitrateMbps?: number;
  mediaStreams?: MediaStreamInfo[];
  seasons?: SeasonItem[];
  tracks?: MediaTrack[];
  seriesId?: string;
  seriesName?: string;
  seasonNumber?: number;
  episodeNumber?: number;
}

export interface LibraryView {
  id: string;
  name: string;
  collectionType: 'movies' | 'tvshows' | 'music' | 'boxsets' | 'other';
  itemCount?: number;
}

export interface JellyfinConnection {
  serverUrl: string;
  serverName: string;
  serverVersion?: string;
  userId: string;
  username: string;
  accessToken: string;
  authMode: 'password' | 'apikey' | 'quickconnect';
}

export interface PlaybackSession {
  item: MediaItem;
  episode?: EpisodeItem;
  startSeconds: number;
}
