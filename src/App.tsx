import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronRight,
  Film,
  Heart,
  Home,
  ListMusic,
  Music,
  Play,
  Radar,
  RefreshCw,
  Server,
  Tv,
  X,
} from 'lucide-react';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { HeroSpotlight } from './components/HeroSpotlight';
import { ItemDetailModal } from './components/ItemDetailModal';
import { KotlinCodeViewer } from './components/KotlinCodeViewer';
import { LiquidWaveBackground } from './components/LiquidWaveBackground';
import { MediaCard } from './components/MediaCard';
import { ServerModal } from './components/ServerModal';
import { SettingsScreen } from './components/SettingsScreen';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { SHOWCASE_ITEMS, SHOWCASE_LIBRARIES } from './data/showcaseLibrary';
import {
  discoverJellyfinServers,
  fetchAllAudioTracks,
  fetchLatestItems,
  fetchLibraryItems,
  fetchResumeItems,
  fetchUserViews,
  setJellyfinFavorite,
  setJellyfinPlayed,
} from './services/jellyfinClient';
import {
  AudioPlayerSettings,
  DeviceLayoutMode,
  DiscoveredServer,
  EpisodeItem,
  JellyfinAppSettings,
  JellyfinConnection,
  LibraryView,
  MediaItem,
  MediaTrack,
  NavSection,
  PlaybackSession,
  RepeatMode,
} from './types/jellyfin';
import { formatTimecode } from './utils/format';

const CONNECTION_STORAGE_KEY = 'kinofin_jf_connection_v1';
const SHOWCASE_PROGRESS_KEY = 'kinofin_showcase_state_v1';
const AUDIO_SETTINGS_KEY = 'kinofin_audio_settings_v1';
const APP_SETTINGS_KEY = 'kinofin_app_settings_v1';

const DEFAULT_AUDIO_SETTINGS: AudioPlayerSettings = {
  eqPreset: 'flat',
  eqBands: [0, 0, 0, 0, 0],
  playbackSpeed: 1,
  crossfadeSec: 2,
  gapless: true,
  quality: 'lossless',
  sleepTimerMin: 0,
  showVisualizer: true,
};

const DEFAULT_APP_SETTINGS: JellyfinAppSettings = {
  videoQuality: 'direct',
  playbackMethod: 'direct_play',
  autoPlayNextEpisode: true,
  nextEpisodeCountdownSec: 10,
  skipIntroMode: 'button',
  videoAspectRatio: 'contain',
  seekStepSec: 10,
  hardwareAcceleration: true,
  preferredAudioLang: 'rus',
  preferredSubLang: 'rus',
  subtitleMode: 'default',
  subtitleSize: 'normal',
  subtitleBackdrop: 'translucent',
  audioChannels: 'auto',
  audioNormalization: false,
  themeMode: 'dark',
  enableShaderBackground: true,
  showRatings: true,
  showWatchedMarks: true,
  gridDensity: 'normal',
  startupSection: 'home',
  autoDiscoverOnStartup: true,
  preferHttps: true,
};

interface SavedShowcaseState {
  progress: Record<string, number>;
  favorites: Record<string, boolean>;
  played: Record<string, boolean>;
}

function loadSavedShowcaseState(): SavedShowcaseState {
  try {
    const raw = localStorage.getItem(SHOWCASE_PROGRESS_KEY);
    if (raw) return JSON.parse(raw) as SavedShowcaseState;
  } catch {
    // ignore
  }
  return { progress: {}, favorites: {}, played: {} };
}

function loadAudioSettings(): AudioPlayerSettings {
  try {
    const raw = localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (raw) return { ...DEFAULT_AUDIO_SETTINGS, ...(JSON.parse(raw) as Partial<AudioPlayerSettings>) };
  } catch {
    // ignore
  }
  return DEFAULT_AUDIO_SETTINGS;
}

function loadAppSettings(): JellyfinAppSettings {
  try {
    const raw = localStorage.getItem(APP_SETTINGS_KEY);
    if (raw) return { ...DEFAULT_APP_SETTINGS, ...(JSON.parse(raw) as Partial<JellyfinAppSettings>) };
  } catch {
    // ignore
  }
  return DEFAULT_APP_SETTINGS;
}

function hydrateShowcaseItems(saved: SavedShowcaseState): MediaItem[] {
  return SHOWCASE_ITEMS.map((item) => {
    const updatedSeasons = item.seasons?.map((season) => ({
      ...season,
      episodes: season.episodes.map((ep) => ({
        ...ep,
        playedSeconds: saved.progress[ep.id] ?? ep.playedSeconds,
        isPlayed: saved.played[ep.id] ?? ep.isPlayed,
      })),
    }));

    return {
      ...item,
      playedSeconds: saved.progress[item.id] ?? item.playedSeconds,
      isFavorite: saved.favorites[item.id] ?? item.isFavorite,
      isPlayed: saved.played[item.id] ?? item.isPlayed,
      seasons: updatedSeasons,
    };
  });
}

export default function App() {
  const [connection, setConnection] = useState<JellyfinConnection | null>(() => {
    try {
      const raw = localStorage.getItem(CONNECTION_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as JellyfinConnection) : null;
    } catch {
      return null;
    }
  });

  const [appSettings, setAppSettings] = useState<JellyfinAppSettings>(loadAppSettings);
  const [audioSettings, setAudioSettings] = useState<AudioPlayerSettings>(loadAudioSettings);

  const [showcaseItems, setShowcaseItems] = useState<MediaItem[]>(() =>
    hydrateShowcaseItems(loadSavedShowcaseState())
  );

  // Auto-discovered servers on startup
  const [autoFoundServer, setAutoFoundServer] = useState<DiscoveredServer | null>(null);

  // Remote Jellyfin data
  const [remoteLibraries, setRemoteLibraries] = useState<LibraryView[]>([]);
  const [remoteResume, setRemoteResume] = useState<MediaItem[]>([]);
  const [remoteLatest, setRemoteLatest] = useState<MediaItem[]>([]);
  const [remoteGridItems, setRemoteGridItems] = useState<MediaItem[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);

  // Navigation & Adaptive Device Mode
  const [activeSection, setActiveSection] = useState<NavSection>(appSettings.startupSection);
  const [activeLibraryId, setActiveLibraryId] = useState<string | null>(null);
  const [layoutMode, setLayoutMode] = useState<DeviceLayoutMode>('auto');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('Все');
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'rating'>('recent');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modals & Players
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<MediaItem | null>(null);
  const [playbackSession, setPlaybackSession] = useState<PlaybackSession | null>(null);

  // Persistent Full Music Player State
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');
  const [audioState, setAudioState] = useState<{
    album: MediaItem;
    track: MediaTrack;
    tracks: MediaTrack[];
    isPlaying: boolean;
  } | null>(null);

  // Startup auto-discovery when enabled & no saved connection
  useEffect(() => {
    if (connection || !appSettings.autoDiscoverOnStartup) return;
    let cancelled = false;
    discoverJellyfinServers()
      .then((found) => {
        if (!cancelled && found.length > 0) {
          setAutoFoundServer(found[0]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [connection, appSettings.autoDiscoverOnStartup]);

  // TV D-pad spatial arrow navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (
        e.key !== 'ArrowRight' &&
        e.key !== 'ArrowLeft' &&
        e.key !== 'ArrowDown' &&
        e.key !== 'ArrowUp'
      ) {
        return;
      }
      const focusables = Array.from(
        document.querySelectorAll<HTMLElement>('.tv-focusable')
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;

      const idx = focusables.indexOf(document.activeElement as HTMLElement);
      if (idx === -1) {
        e.preventDefault();
        focusables[0].focus();
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        focusables[(idx + 1) % focusables.length].focus();
      } else {
        e.preventDefault();
        focusables[(idx - 1 + focusables.length) % focusables.length].focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleUpdateAppSettings = useCallback((patch: Partial<JellyfinAppSettings>) => {
    setAppSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleUpdateAudioSettings = useCallback((patch: Partial<AudioPlayerSettings>) => {
    setAudioSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleResetAllSettings = useCallback(() => {
    setAppSettings(DEFAULT_APP_SETTINGS);
    setAudioSettings(DEFAULT_AUDIO_SETTINGS);
    setLayoutMode('auto');
    try {
      localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(DEFAULT_APP_SETTINGS));
      localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(DEFAULT_AUDIO_SETTINGS));
    } catch {
      // ignore
    }
  }, []);

  const handleClearLocalCache = useCallback(() => {
    try {
      localStorage.removeItem(SHOWCASE_PROGRESS_KEY);
    } catch {
      // ignore
    }
    setShowcaseItems(hydrateShowcaseItems({ progress: {}, favorites: {}, played: {} }));
  }, []);

  const updateShowcaseState = useCallback(
    (updater: (prev: SavedShowcaseState) => SavedShowcaseState) => {
      const next = updater(loadSavedShowcaseState());
      try {
        localStorage.setItem(SHOWCASE_PROGRESS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      setShowcaseItems(hydrateShowcaseItems(next));
    },
    []
  );

  const loadRemoteOverview = useCallback(async (conn: JellyfinConnection) => {
    setLoadingRemote(true);
    setRemoteError(null);
    try {
      const [views, resume, latest] = await Promise.all([
        fetchUserViews(conn),
        fetchResumeItems(conn),
        fetchLatestItems(conn),
      ]);
      setRemoteLibraries(views);
      setRemoteResume(resume);
      setRemoteLatest(latest);
    } catch (err) {
      setRemoteError(
        err instanceof Error ? err.message : 'Не удалось загрузить данные с сервера Jellyfin.'
      );
    } finally {
      setLoadingRemote(false);
    }
  }, []);

  useEffect(() => {
    if (connection) {
      loadRemoteOverview(connection);
    }
  }, [connection, loadRemoteOverview]);

  useEffect(() => {
    if (!connection) return;
    if (activeSection === 'home' && !searchQuery.trim()) return;
    if (activeSection === 'kotlin' || activeSection === 'settings') return;

    let cancelled = false;
    setLoadingRemote(true);
    setRemoteError(null);

    const includeTypes =
      searchQuery.trim()
        ? ['Movie', 'Series', 'MusicAlbum']
        : activeSection === 'movies'
          ? ['Movie']
          : activeSection === 'series'
            ? ['Series']
            : activeSection === 'music'
              ? ['MusicAlbum']
              : undefined;

    const sortParam =
      sortBy === 'title'
        ? 'SortName'
        : sortBy === 'rating'
          ? 'CommunityRating'
          : 'DateCreated,SortName';

    fetchLibraryItems(connection, {
      parentId: activeSection === 'library' ? activeLibraryId || undefined : undefined,
      includeItemTypes: includeTypes,
      isFavorite: activeSection === 'favorites' ? true : undefined,
      searchTerm: searchQuery.trim() || undefined,
      genre: selectedGenre,
      sortBy: sortParam,
      sortOrder: sortBy === 'title' ? 'Ascending' : 'Descending',
    })
      .then((items) => {
        if (!cancelled) setRemoteGridItems(items);
      })
      .catch((err) => {
        if (!cancelled) {
          setRemoteError(err instanceof Error ? err.message : 'Ошибка загрузки медиатеки');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRemote(false);
      });

    return () => {
      cancelled = true;
    };
  }, [connection, activeSection, activeLibraryId, searchQuery, selectedGenre, sortBy]);

  const libraries = connection ? remoteLibraries : SHOWCASE_LIBRARIES;

  const showcaseMovies = useMemo(
    () => showcaseItems.filter((i) => i.type === 'Movie'),
    [showcaseItems]
  );
  const showcaseSeries = useMemo(
    () => showcaseItems.filter((i) => i.type === 'Series'),
    [showcaseItems]
  );
  const showcaseMusic = useMemo(
    () => showcaseItems.filter((i) => i.type === 'MusicAlbum'),
    [showcaseItems]
  );

  const allShowcaseTracks = useMemo(() => {
    const list: Array<{ album: MediaItem; track: MediaTrack }> = [];
    for (const album of showcaseMusic) {
      for (const tr of album.tracks || []) {
        list.push({
          album,
          track: { ...tr, albumId: album.id, albumTitle: album.title },
        });
      }
    }
    return list;
  }, [showcaseMusic]);

  const showcaseContinueWatching = useMemo(() => {
    const items: MediaItem[] = [];
    for (const item of showcaseItems) {
      if (item.type === 'Movie' && item.playedSeconds > 30 && !item.isPlayed) {
        items.push(item);
      } else if (item.type === 'Series' && item.seasons) {
        for (const s of item.seasons) {
          for (const ep of s.episodes) {
            if (ep.playedSeconds > 30 && !ep.isPlayed) {
              items.push({
                ...item,
                id: ep.id,
                type: 'Episode',
                title: ep.title,
                seriesId: item.id,
                seriesName: item.title,
                seasonNumber: ep.seasonNumber,
                episodeNumber: ep.episodeNumber,
                durationSec: ep.durationSec,
                playedSeconds: ep.playedSeconds,
                backdropUrl: ep.backdropUrl || item.backdropUrl,
              });
            }
          }
        }
      }
    }
    return items;
  }, [showcaseItems]);

  const heroItem = useMemo(() => {
    if (connection) {
      return remoteLatest[0] || remoteResume[0] || null;
    }
    return showcaseItems[0];
  }, [connection, remoteLatest, remoteResume, showcaseItems]);

  const activeGridItems = useMemo(() => {
    if (connection) return remoteGridItems;

    let pool = showcaseItems;
    if (!searchQuery.trim()) {
      if (activeSection === 'movies') pool = showcaseMovies;
      else if (activeSection === 'series') pool = showcaseSeries;
      else if (activeSection === 'music') pool = showcaseMusic;
      else if (activeSection === 'favorites') pool = showcaseItems.filter((i) => i.isFavorite);
      else if (activeSection === 'library') {
        if (activeLibraryId === 'lib-movies') pool = showcaseMovies;
        else if (activeLibraryId === 'lib-series') pool = showcaseSeries;
        else if (activeLibraryId === 'lib-music') pool = showcaseMusic;
      }
    } else {
      const q = searchQuery.trim().toLowerCase();
      pool = showcaseItems.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          (i.originalTitle && i.originalTitle.toLowerCase().includes(q)) ||
          i.genres.some((g) => g.toLowerCase().includes(q)) ||
          (i.director && i.director.toLowerCase().includes(q))
      );
    }

    if (selectedGenre !== 'Все') {
      pool = pool.filter((i) => i.genres.includes(selectedGenre));
    }

    const sorted = [...pool];
    if (sortBy === 'title') {
      sorted.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    } else if (sortBy === 'rating') {
      sorted.sort((a, b) => (b.communityRating || 0) - (a.communityRating || 0));
    } else {
      sorted.sort((a, b) => (b.year || 0) - (a.year || 0));
    }
    return sorted;
  }, [
    connection,
    remoteGridItems,
    showcaseItems,
    showcaseMovies,
    showcaseSeries,
    showcaseMusic,
    activeSection,
    activeLibraryId,
    searchQuery,
    selectedGenre,
    sortBy,
  ]);

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    const source = connection ? remoteGridItems : showcaseItems;
    source.forEach((i) => i.genres.forEach((g) => set.add(g)));
    return ['Все', ...Array.from(set).slice(0, 7)];
  }, [connection, remoteGridItems, showcaseItems]);

  const currentPageTitle = useMemo(() => {
    if (searchQuery.trim()) return `Поиск: ${searchQuery.trim()}`;
    if (activeSection === 'home') return 'Главная';
    if (activeSection === 'movies') return 'Фильмы';
    if (activeSection === 'series') return 'Сериалы';
    if (activeSection === 'music') return 'Музыка';
    if (activeSection === 'favorites') return 'Избранное';
    if (activeSection === 'settings') return 'Настройки';
    if (activeSection === 'kotlin') return 'Код Kotlin (Android / TV)';
    const lib = libraries.find((l) => l.id === activeLibraryId);
    return lib ? lib.name : 'Медиатека';
  }, [searchQuery, activeSection, libraries, activeLibraryId]);

  const handleConnected = (conn: JellyfinConnection) => {
    try {
      localStorage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(conn));
    } catch {
      // ignore
    }
    setConnection(conn);
    setAutoFoundServer(null);
    setActiveSection('home');
    setActiveLibraryId(null);
  };

  const handleDisconnect = () => {
    try {
      localStorage.removeItem(CONNECTION_STORAGE_KEY);
    } catch {
      // ignore
    }
    setConnection(null);
    setRemoteLibraries([]);
    setRemoteResume([]);
    setRemoteLatest([]);
    setRemoteGridItems([]);
    setRemoteError(null);
    setActiveSection('home');
    setActiveLibraryId(null);
  };

  const handleToggleFavorite = async (item: MediaItem) => {
    const nextFav = !item.isFavorite;
    if (connection) {
      await setJellyfinFavorite(connection, item.id, nextFav).catch(() => {});
      const patch = (list: MediaItem[]) =>
        list.map((x) => (x.id === item.id ? { ...x, isFavorite: nextFav } : x));
      setRemoteLatest(patch);
      setRemoteResume(patch);
      setRemoteGridItems(patch);
    } else {
      updateShowcaseState((prev) => ({
        ...prev,
        favorites: { ...prev.favorites, [item.id]: nextFav },
      }));
    }
    setDetailItem((curr) => (curr && curr.id === item.id ? { ...curr, isFavorite: nextFav } : curr));
  };

  const handleTogglePlayed = async (item: MediaItem) => {
    const nextPlayed = !item.isPlayed;
    if (connection) {
      await setJellyfinPlayed(connection, item.id, nextPlayed).catch(() => {});
      const patch = (list: MediaItem[]) =>
        list.map((x) => (x.id === item.id ? { ...x, isPlayed: nextPlayed } : x));
      setRemoteLatest(patch);
      setRemoteResume(patch);
      setRemoteGridItems(patch);
    } else {
      updateShowcaseState((prev) => ({
        ...prev,
        played: { ...prev.played, [item.id]: nextPlayed },
      }));
    }
    setDetailItem((curr) => (curr && curr.id === item.id ? { ...curr, isPlayed: nextPlayed } : curr));
  };

  const handlePlayVideo = (item: MediaItem, episode?: EpisodeItem) => {
    if (item.type === 'Episode' && item.seriesId && !connection) {
      const parentSeries = showcaseItems.find((s) => s.id === item.seriesId);
      const foundEp = parentSeries?.seasons
        ?.flatMap((s) => s.episodes)
        .find((e) => e.id === item.id);
      if (parentSeries && foundEp) {
        setPlaybackSession({
          item: parentSeries,
          episode: foundEp,
          startSeconds: foundEp.playedSeconds,
        });
        return;
      }
    }

    if (item.type === 'Series' && !episode && item.seasons) {
      const allEps = item.seasons.flatMap((s) => s.episodes);
      const firstUnwatched =
        allEps.find((e) => e.playedSeconds > 0 && !e.isPlayed) ||
        allEps.find((e) => !e.isPlayed) ||
        allEps[0];
      if (firstUnwatched) {
        setPlaybackSession({
          item,
          episode: firstUnwatched,
          startSeconds: firstUnwatched.playedSeconds,
        });
        return;
      }
    }

    if (item.type === 'MusicAlbum') {
      setDetailItem(item);
      return;
    }

    setPlaybackSession({
      item,
      episode,
      startSeconds: episode ? episode.playedSeconds : item.playedSeconds,
    });
  };

  const handleSaveProgress = useCallback(
    (item: MediaItem, positionSec: number, episode?: EpisodeItem) => {
      if (connection) return;
      const targetId = episode?.id || item.id;
      const total = episode?.durationSec || item.durationSec;
      const finished = total > 0 && positionSec >= total - 30;
      updateShowcaseState((prev) => ({
        ...prev,
        progress: { ...prev.progress, [targetId]: Math.floor(positionSec) },
        played: finished ? { ...prev.played, [targetId]: true } : prev.played,
      }));
    },
    [connection, updateShowcaseState]
  );

  const handlePlayTrack = (
    album: MediaItem,
    track: MediaTrack,
    tracks: MediaTrack[]
  ) => {
    setAudioState((prev) => {
      if (prev && prev.track.id === track.id) {
        return { ...prev, isPlaying: !prev.isPlaying };
      }
      return { album, track, tracks, isPlaying: true };
    });
  };

  const handlePlayAllMusicSequential = useCallback(
    async (startTrackId?: string) => {
      if (connection) {
        try {
          const allTracks = await fetchAllAudioTracks(connection);
          if (allTracks.length === 0) return;
          const start =
            (startTrackId && allTracks.find((t) => t.id === startTrackId)) ||
            allTracks[0];
          const albumStub: MediaItem = showcaseMusic[0];
          setAudioState({
            album: albumStub,
            track: start,
            tracks: allTracks,
            isPlaying: true,
          });
        } catch {
          // ignore
        }
        return;
      }

      if (allShowcaseTracks.length === 0) return;
      const queue = allShowcaseTracks.map((x) => x.track);
      const entry =
        (startTrackId && allShowcaseTracks.find((x) => x.track.id === startTrackId)) ||
        allShowcaseTracks[0];

      setAudioState({
        album: entry.album,
        track: entry.track,
        tracks: queue,
        isPlaying: true,
      });
    },
    [connection, allShowcaseTracks, showcaseMusic]
  );

  const handleOpenDetails = (item: MediaItem) => {
    if (item.type === 'Episode' && item.seriesId && !connection) {
      const parentSeries = showcaseItems.find((s) => s.id === item.seriesId);
      if (parentSeries) {
        setDetailItem(parentSeries);
        return;
      }
    }
    setDetailItem(item);
  };

  const isHomeDashboard = activeSection === 'home' && !searchQuery.trim();
  const continueItems = connection ? remoteResume : showcaseContinueWatching;
  const latestItems = connection ? remoteLatest : showcaseItems.slice(0, 6);

  const effectiveDensity =
    layoutMode === 'phone'
      ? 'phone'
      : layoutMode === 'tv'
        ? 'tv'
        : appSettings.gridDensity;

  const gridColsClass =
    effectiveDensity === 'phone'
      ? 'grid-cols-2 gap-4'
      : effectiveDensity === 'tv'
        ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6'
        : effectiveDensity === 'compact'
          ? 'grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-4'
          : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5';

  return (
    <div className="relative min-h-screen text-[#F4F7FB] flex">
      {appSettings.enableShaderBackground ? (
        <LiquidWaveBackground isLightTheme={appSettings.themeMode === 'light'} />
      ) : (
        <div
          aria-hidden="true"
          className={`fixed inset-0 -z-10 ${
            appSettings.themeMode === 'light' ? 'bg-[#F4F1EA]' : 'bg-[#05070E]'
          }`}
        />
      )}

      <Sidebar
        activeSection={activeSection}
        activeLibraryId={activeLibraryId}
        libraries={libraries}
        connection={connection}
        layoutMode={layoutMode}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={(section, libId = null) => {
          setActiveSection(section);
          setActiveLibraryId(libId);
          setSelectedGenre('Все');
          setSearchQuery('');
        }}
        onChangeLayoutMode={setLayoutMode}
        onOpenServerModal={() => setServerModalOpen(true)}
      />

      <div
        className={`flex-1 min-w-0 flex flex-col transition-all ${
          layoutMode === 'phone' ? 'max-w-[440px] mx-auto border-x border-white/12 glass-panel' : ''
        } ${audioState ? 'pb-28' : layoutMode === 'phone' ? 'pb-20' : 'pb-12'}`}
      >
        <TopBar
          title={currentPageTitle}
          searchQuery={searchQuery}
          layoutMode={layoutMode}
          onSearchChange={setSearchQuery}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenServerModal={() => setServerModalOpen(true)}
          connection={connection}
        />

        <main
          className={`flex-1 px-4 sm:px-8 pt-6 space-y-10 w-full mx-auto ${
            layoutMode === 'tv' ? 'max-w-[1600px]' : 'max-w-[1440px]'
          }`}
        >
          {/* Auto-Discovered Local Server Banner */}
          {autoFoundServer && !connection && (
            <div className="p-4 rounded-2xl glass-panel border border-[#00E5FF]/45 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Radar className="w-5 h-5 text-[#00E5FF] shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-white">
                    Найден сервер Jellyfin: {autoFoundServer.name}
                  </div>
                  <div className="text-xs font-mono-tabular text-slate-300">
                    {autoFoundServer.address}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setServerModalOpen(true)}
                  className="tv-focusable px-4 py-2 rounded-xl neon-button text-xs font-semibold"
                >
                  Войти на сервер
                </button>
                <button
                  type="button"
                  onClick={() => setAutoFoundServer(null)}
                  aria-label="Скрыть уведомление"
                  className="p-2 text-slate-400 hover:text-white rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {remoteError && (
            <div className="p-4 rounded-2xl glass-panel border border-red-500/40 flex flex-wrap items-center justify-between gap-4">
              <div className="text-sm text-red-200">{remoteError}</div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => connection && loadRemoteOverview(connection)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Повторить</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-slate-200"
                >
                  В локальную витрину
                </button>
              </div>
            </div>
          )}

          {activeSection === 'settings' && !searchQuery.trim() ? (
            <SettingsScreen
              appSettings={appSettings}
              audioSettings={audioSettings}
              layoutMode={layoutMode}
              connection={connection}
              onUpdateAppSettings={handleUpdateAppSettings}
              onUpdateAudioSettings={handleUpdateAudioSettings}
              onChangeLayoutMode={setLayoutMode}
              onOpenServerModal={() => setServerModalOpen(true)}
              onResetAllSettings={handleResetAllSettings}
              onClearLocalCache={handleClearLocalCache}
            />
          ) : activeSection === 'kotlin' && !searchQuery.trim() ? (
            <KotlinCodeViewer />
          ) : isHomeDashboard ? (
            <>
              {heroItem ? (
                <HeroSpotlight
                  item={heroItem}
                  onPlay={handlePlayVideo}
                  onOpenDetails={handleOpenDetails}
                  onToggleFavorite={handleToggleFavorite}
                />
              ) : loadingRemote ? (
                <div className="aspect-[21/9] min-h-[320px] rounded-2xl glass-panel animate-pulse" />
              ) : null}

              {continueItems.length > 0 && (
                <section aria-labelledby="heading-continue">
                  <div className="flex items-center justify-between mb-4">
                    <h2
                      id="heading-continue"
                      className="font-display font-semibold text-lg sm:text-xl text-white"
                    >
                      Продолжить просмотр
                    </h2>
                  </div>
                  <div
                    className={`grid gap-5 ${
                      layoutMode === 'phone'
                        ? 'grid-cols-1'
                        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                    }`}
                  >
                    {continueItems.map((item) => (
                      <MediaCard
                        key={item.id}
                        item={item}
                        variant="continue"
                        showRatings={appSettings.showRatings}
                        showWatchedMarks={appSettings.showWatchedMarks}
                        onOpenDetails={handleOpenDetails}
                        onQuickPlay={handlePlayVideo}
                      />
                    ))}
                  </div>
                </section>
              )}

              <section aria-labelledby="heading-latest">
                <div className="flex items-center justify-between mb-4">
                  <h2
                    id="heading-latest"
                    className="font-display font-semibold text-lg sm:text-xl text-white"
                  >
                    Новые поступления
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection('movies')}
                    className="tv-focusable flex items-center gap-1 text-xs sm:text-sm text-slate-300 hover:text-[#00E5FF] transition-colors rounded-lg px-2 py-1"
                  >
                    <span>Все фильмы</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {loadingRemote && latestItems.length === 0 ? (
                  <div className={`grid ${gridColsClass}`}>
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <div key={n} className="space-y-2">
                        <div className="aspect-[2/3] rounded-xl glass-panel animate-pulse" />
                        <div className="h-4 w-3/4 rounded bg-white/10 animate-pulse" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className={`grid ${gridColsClass}`}>
                    {latestItems.map((item) => (
                      <MediaCard
                        key={item.id}
                        item={item}
                        variant={item.type === 'MusicAlbum' ? 'square' : 'poster'}
                        showRatings={appSettings.showRatings}
                        showWatchedMarks={appSettings.showWatchedMarks}
                        onOpenDetails={handleOpenDetails}
                        onQuickPlay={handlePlayVideo}
                      />
                    ))}
                  </div>
                )}
              </section>

              {!connection && (
                <section aria-labelledby="heading-series-row">
                  <div className="flex items-center justify-between mb-4">
                    <h2
                      id="heading-series-row"
                      className="font-display font-semibold text-lg sm:text-xl text-white"
                    >
                      Сериалы и мини-сериалы
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveSection('series')}
                      className="tv-focusable flex items-center gap-1 text-xs sm:text-sm text-slate-300 hover:text-[#00E5FF] transition-colors rounded-lg px-2 py-1"
                    >
                      <span>Открыть каталог</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                  <div className={`grid ${gridColsClass}`}>
                    {showcaseSeries.map((item) => (
                      <MediaCard
                        key={item.id}
                        item={item}
                        variant="poster"
                        showRatings={appSettings.showRatings}
                        showWatchedMarks={appSettings.showWatchedMarks}
                        onOpenDetails={handleOpenDetails}
                        onQuickPlay={handlePlayVideo}
                      />
                    ))}
                  </div>
                </section>
              )}

              {!connection && (
                <section aria-labelledby="heading-music-row">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h2
                      id="heading-music-row"
                      className="font-display font-semibold text-lg sm:text-xl text-white"
                    >
                      Музыка и саундтреки
                    </h2>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handlePlayAllMusicSequential()}
                        className="tv-focusable flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl neon-button text-xs font-semibold whitespace-nowrap"
                      >
                        <ListMusic className="w-3.5 h-3.5" />
                        <span>Слушать все треки подряд</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSection('music')}
                        className="tv-focusable flex items-center gap-1 text-xs sm:text-sm text-slate-300 hover:text-[#00E5FF] transition-colors rounded-lg px-2 py-1"
                      >
                        <span>Плеер</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className={`grid ${gridColsClass}`}>
                    {showcaseMusic.map((item) => (
                      <MediaCard
                        key={item.id}
                        item={item}
                        variant="square"
                        showRatings={appSettings.showRatings}
                        showWatchedMarks={appSettings.showWatchedMarks}
                        onOpenDetails={handleOpenDetails}
                      />
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : (
            <section className="space-y-6">
              {activeSection === 'music' && !searchQuery.trim() && (
                <div className="glass-panel rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display font-semibold text-lg sm:text-xl text-white">
                      Музыкальная коллекция
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300">
                      Запустите всю библиотеку подряд с эквалайзером, перемешиванием, кроссфейдом и таймером сна.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePlayAllMusicSequential()}
                    className="tv-focusable flex items-center gap-2 px-5 py-2.5 rounded-xl neon-button text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Слушать все треки подряд</span>
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
                <div className="flex items-center gap-1.5 overflow-x-auto cinema-scroll pb-1">
                  {availableGenres.map((genre) => {
                    const active = selectedGenre === genre;
                    return (
                      <button
                        key={genre}
                        type="button"
                        onClick={() => setSelectedGenre(genre)}
                        className={`tv-focusable px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'neon-button font-semibold'
                            : 'glass-card text-slate-300 hover:text-white'
                        }`}
                      >
                        {genre}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#00E5FF]" />
                  <select
                    aria-label="Сортировка"
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as 'recent' | 'title' | 'rating')
                    }
                    className="tv-focusable h-9 px-3 rounded-xl glass-card text-xs text-slate-200 focus:outline-none"
                  >
                    <option value="recent" className="bg-[#0B0F19]">Сначала новые</option>
                    <option value="title" className="bg-[#0B0F19]">По названию</option>
                    <option value="rating" className="bg-[#0B0F19]">По рейтингу</option>
                  </select>
                </div>
              </div>

              {loadingRemote ? (
                <div className={`grid ${gridColsClass}`}>
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="space-y-2">
                      <div className="aspect-[2/3] rounded-xl glass-panel animate-pulse" />
                      <div className="h-4 w-2/3 rounded bg-white/10 animate-pulse" />
                    </div>
                  ))}
                </div>
              ) : activeGridItems.length > 0 ? (
                <div className={`grid ${gridColsClass}`}>
                  {activeGridItems.map((item) => (
                    <MediaCard
                      key={item.id}
                      item={item}
                      variant={
                        item.type === 'MusicAlbum' || activeSection === 'music'
                          ? 'square'
                          : 'poster'
                      }
                      showRatings={appSettings.showRatings}
                      showWatchedMarks={appSettings.showWatchedMarks}
                      onOpenDetails={handleOpenDetails}
                      onQuickPlay={item.type === 'MusicAlbum' ? undefined : handlePlayVideo}
                    />
                  ))}
                </div>
              ) : (
                <div className="py-20 text-center space-y-3 rounded-2xl glass-panel">
                  <Film className="w-8 h-8 text-slate-400 mx-auto" />
                  <h3 className="font-display font-medium text-base text-white">
                    Ничего не найдено
                  </h3>
                  <p className="text-sm text-slate-400 max-w-md mx-auto">
                    {searchQuery.trim()
                      ? `По запросу «${searchQuery.trim()}» в медиатеке не найдено совпадений.`
                      : 'В этом разделе пока нет элементов или они скрыты выбранным фильтром.'}
                  </p>
                  <div className="pt-2 flex items-center justify-center gap-3">
                    {(searchQuery || selectedGenre !== 'Все') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedGenre('Все');
                        }}
                        className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/16 text-xs font-medium text-white"
                      >
                        Сбросить фильтры
                      </button>
                    )}
                    {!connection && (
                      <button
                        type="button"
                        onClick={() => setServerModalOpen(true)}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl neon-button text-xs font-semibold"
                      >
                        <Server className="w-3.5 h-3.5" />
                        <span>Подключить сервер Jellyfin</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {activeSection === 'music' && !connection && !searchQuery.trim() && (
                <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-semibold text-base sm:text-lg text-white">
                      Все треки подряд ({allShowcaseTracks.length})
                    </h3>
                  </div>
                  <div className="divide-y divide-white/8">
                    {allShowcaseTracks.map(({ album, track }, idx) => {
                      const active = audioState?.track.id === track.id;
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => handlePlayAllMusicSequential(track.id)}
                          className={`tv-focusable w-full flex items-center justify-between gap-4 py-3 px-3 rounded-xl text-left transition-colors ${
                            active ? 'bg-[#00E5FF]/14' : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-6 text-xs font-mono-tabular shrink-0 ${
                                active ? 'text-[#00E5FF] font-bold' : 'text-slate-400'
                              }`}
                            >
                              {active && audioState?.isPlaying
                                ? '▶'
                                : String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="min-w-0">
                              <div
                                className={`text-sm font-medium truncate ${
                                  active ? 'text-[#00E5FF]' : 'text-white'
                                }`}
                              >
                                {track.title}
                              </div>
                              <div className="text-xs text-slate-400 truncate">
                                {track.artist} · {album.title}
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-mono-tabular text-slate-400 shrink-0">
                            {formatTimecode(track.durationSec)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}
        </main>

        {layoutMode === 'phone' && !audioState && (
          <nav
            aria-label="Мобильная навигация"
            className="fixed bottom-3 inset-x-3 max-w-[416px] mx-auto z-30 glass-panel rounded-2xl px-2 py-2 flex items-center justify-around"
          >
            {(
              [
                { id: 'home', label: 'Главная', icon: <Home className="w-4 h-4" /> },
                { id: 'movies', label: 'Фильмы', icon: <Film className="w-4 h-4" /> },
                { id: 'series', label: 'Сериалы', icon: <Tv className="w-4 h-4" /> },
                { id: 'music', label: 'Музыка', icon: <Music className="w-4 h-4" /> },
                { id: 'favorites', label: 'Избранное', icon: <Heart className="w-4 h-4" /> },
              ] as const
            ).map((nav) => {
              const active = activeSection === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(nav.id);
                    setActiveLibraryId(null);
                  }}
                  className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-medium ${
                    active ? 'text-[#00E5FF]' : 'text-slate-400'
                  }`}
                >
                  {nav.icon}
                  <span>{nav.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {detailItem && (
        <ItemDetailModal
          item={
            connection
              ? detailItem
              : showcaseItems.find((i) => i.id === detailItem.id) || detailItem
          }
          connection={connection}
          activeTrackId={audioState?.track.id}
          isAudioPlaying={audioState?.isPlaying}
          onClose={() => setDetailItem(null)}
          onPlayVideo={(item, ep) => {
            setDetailItem(null);
            handlePlayVideo(item, ep);
          }}
          onPlayTrack={handlePlayTrack}
          onToggleFavorite={handleToggleFavorite}
          onTogglePlayed={handleTogglePlayed}
        />
      )}

      {playbackSession && (
        <VideoPlayerModal
          session={playbackSession}
          connection={connection}
          appSettings={appSettings}
          onClose={() => {
            setPlaybackSession(null);
            if (connection) loadRemoteOverview(connection);
          }}
          onSaveProgress={handleSaveProgress}
          onNextEpisode={(nextEp) => {
            setPlaybackSession((prev) =>
              prev
                ? {
                    item: prev.item,
                    episode: nextEp,
                    startSeconds: nextEp.playedSeconds,
                  }
                : null
            );
          }}
        />
      )}

      {audioState && (
        <AudioPlayerBar
          album={audioState.album}
          track={audioState.track}
          tracks={audioState.tracks}
          isPlaying={audioState.isPlaying}
          shuffle={shuffle}
          repeatMode={repeatMode}
          settings={audioSettings}
          onTogglePlay={() =>
            setAudioState((prev) =>
              prev ? { ...prev, isPlaying: !prev.isPlaying } : null
            )
          }
          onToggleShuffle={() => setShuffle((s) => !s)}
          onCycleRepeat={() =>
            setRepeatMode((m) =>
              m === 'all' ? 'one' : m === 'one' ? 'off' : 'all'
            )
          }
          onSelectTrack={(nextTrack) => {
            const matchedAlbum =
              showcaseMusic.find((a) => a.id === nextTrack.albumId) ||
              audioState.album;
            setAudioState((prev) =>
              prev
                ? { ...prev, album: matchedAlbum, track: nextTrack, isPlaying: true }
                : null
            );
          }}
          onRemoveFromQueue={(trackId) => {
            setAudioState((prev) => {
              if (!prev) return null;
              const remaining = prev.tracks.filter((t) => t.id !== trackId);
              if (remaining.length === 0) return null;
              const nextTrack =
                prev.track.id === trackId ? remaining[0] : prev.track;
              return { ...prev, tracks: remaining, track: nextTrack };
            });
          }}
          onPlayAllLibrary={() => handlePlayAllMusicSequential()}
          onUpdateSettings={handleUpdateAudioSettings}
          onClose={() => setAudioState(null)}
          isLightTheme={appSettings.themeMode === 'light'}
          enableShaderBackground={appSettings.enableShaderBackground}
        />
      )}

      {serverModalOpen && (
        <ServerModal
          connection={connection}
          onClose={() => setServerModalOpen(false)}
          onConnected={handleConnected}
          onDisconnect={handleDisconnect}
        />
      )}
    </div>
  );
}
