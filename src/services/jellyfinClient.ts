import {
  DiscoveredServer,
  EpisodeItem,
  JellyfinConnection,
  LibraryView,
  MediaItem,
  MediaKind,
  MediaStreamInfo,
  MediaTrack,
  SeasonItem,
} from '../types/jellyfin';

const DEVICE_ID_KEY = 'kinofin_device_id';

function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = `kinofin-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'kinofin-web-client';
  }
}

function buildAuthHeader(token?: string): string {
  const parts = [
    `Client="Джеллик"`,
    `Device="Web Browser"`,
    `DeviceId="${getDeviceId()}"`,
    `Version="1.0.0"`,
  ];
  if (token) {
    parts.push(`Token="${token}"`);
  }
  return `MediaBrowser ${parts.join(', ')}`;
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

async function jfFetch<T>(
  serverUrl: string,
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const cleanServer = normalizeUrl(serverUrl);
  const headers: Record<string, string> = {
    'x-jf-server': cleanServer,
    'x-jf-path': path,
    'X-Emby-Authorization': buildAuthHeader(options.token),
  };
  if (options.token) {
    headers['X-Emby-Token'] = options.token;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch('/api/jellyfin/proxy', {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    let msg = `Ошибка сервера (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
      else if (data?.Message) msg = data.Message;
    } catch {
      // ignore parse failure
    }
    throw new Error(msg);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export function buildMediaProxyUrl(
  conn: JellyfinConnection,
  jellyfinPath: string
): string {
  const params = new URLSearchParams({
    server: normalizeUrl(conn.serverUrl),
    path: jellyfinPath,
    token: conn.accessToken,
  });
  return `/api/jellyfin/media?${params.toString()}`;
}

export function getImageProxyUrl(
  conn: JellyfinConnection,
  itemId: string,
  imageType: 'Primary' | 'Backdrop' = 'Primary',
  maxWidth = 800
): string {
  return buildMediaProxyUrl(
    conn,
    `/Items/${encodeURIComponent(itemId)}/Images/${imageType}?maxWidth=${maxWidth}&quality=90`
  );
}

export function getVideoStreamUrl(
  conn: JellyfinConnection,
  itemId: string,
  options: { maxBitrate?: number; audioStreamIndex?: number; subtitleStreamIndex?: number } = {}
): string {
  const params = new URLSearchParams({
    Static: options.maxBitrate ? 'false' : 'true',
    MediaSourceId: itemId,
  });
  if (options.maxBitrate) {
    params.set('VideoCodec', 'h264');
    params.set('AudioCodec', 'aac');
    params.set('VideoBitrate', String(options.maxBitrate));
    params.set('AudioBitrate', '192000');
    params.set('Container', 'mp4');
  }
  if (options.audioStreamIndex !== undefined) {
    params.set('AudioStreamIndex', String(options.audioStreamIndex));
  }
  if (options.subtitleStreamIndex !== undefined && options.subtitleStreamIndex >= 0) {
    params.set('SubtitleStreamIndex', String(options.subtitleStreamIndex));
  }
  return buildMediaProxyUrl(conn, `/Videos/${encodeURIComponent(itemId)}/stream?${params.toString()}`);
}

export function getAudioStreamUrl(conn: JellyfinConnection, itemId: string): string {
  const params = new URLSearchParams({
    UserId: conn.userId,
    DeviceId: getDeviceId(),
    MaxStreamingBitrate: '140000000',
    Container: 'opus,webm|opus,mp3,aac,m4a|aac,flac,wav',
    TranscodingContainer: 'mp3',
    AudioCodec: 'mp3',
  });
  return buildMediaProxyUrl(conn, `/Audio/${encodeURIComponent(itemId)}/universal?${params.toString()}`);
}

interface RawJellyfinStream {
  Index?: number;
  Type?: string;
  Language?: string;
  DisplayTitle?: string;
  Codec?: string;
  Width?: number;
  Height?: number;
  BitRate?: number;
  IsDefault?: boolean;
}

interface RawJellyfinItem {
  Id: string;
  Name: string;
  OriginalTitle?: string;
  Type: string;
  ProductionYear?: number;
  Overview?: string;
  Genres?: string[];
  CommunityRating?: number;
  OfficialRating?: string;
  RunTimeTicks?: number;
  ImageTags?: { Primary?: string };
  BackdropImageTags?: string[];
  ParentBackdropImageTags?: string[];
  ParentBackdropItemId?: string;
  SeriesId?: string;
  SeriesName?: string;
  SeasonId?: string;
  ParentIndexNumber?: number;
  IndexNumber?: number;
  People?: Array<{ Name: string; Type: string }>;
  Studios?: Array<{ Name: string }>;
  Container?: string;
  MediaStreams?: RawJellyfinStream[];
  UserData?: {
    PlaybackPositionTicks?: number;
    Played?: boolean;
    IsFavorite?: boolean;
  };
}

function ticksToSeconds(ticks?: number): number {
  if (!ticks || ticks <= 0) return 0;
  return Math.round(ticks / 10_000_000);
}

export function secondsToTicks(sec: number): number {
  return Math.max(0, Math.round(sec * 10_000_000));
}

function mapJellyfinType(rawType: string): MediaKind {
  switch (rawType) {
    case 'Movie':
      return 'Movie';
    case 'Series':
      return 'Series';
    case 'Episode':
      return 'Episode';
    case 'MusicAlbum':
      return 'MusicAlbum';
    case 'Audio':
      return 'Audio';
    case 'BoxSet':
      return 'BoxSet';
    default:
      return 'Movie';
  }
}

function mapMediaStreams(rawStreams?: RawJellyfinStream[]): MediaStreamInfo[] {
  if (!rawStreams) return [];
  return rawStreams
    .filter((s) => s.Type === 'Video' || s.Type === 'Audio' || s.Type === 'Subtitle')
    .map((s, idx) => ({
      index: s.Index ?? idx,
      type: (s.Type as 'Video' | 'Audio' | 'Subtitle') || 'Video',
      language: s.Language,
      displayTitle: s.DisplayTitle || `${s.Type} ${s.Codec || ''}`.trim(),
      codec: s.Codec?.toUpperCase(),
      isDefault: s.IsDefault,
    }));
}

function mapItem(raw: RawJellyfinItem, conn: JellyfinConnection): MediaItem {
  const streams = raw.MediaStreams || [];
  const videoStream = streams.find((s) => s.Type === 'Video');
  const audioStream = streams.find((s) => s.Type === 'Audio');

  const director = raw.People?.find((p) => p.Type === 'Director')?.Name;
  const cast = raw.People?.filter((p) => p.Type === 'Actor').slice(0, 6).map((p) => p.Name);

  const hasPrimary = Boolean(raw.ImageTags?.Primary);
  const backdropTargetId =
    raw.BackdropImageTags && raw.BackdropImageTags.length > 0
      ? raw.Id
      : raw.ParentBackdropItemId;

  const resolution =
    videoStream?.Width && videoStream.Width >= 3800
      ? '4K UHD'
      : videoStream?.Height
        ? `${videoStream.Height}p`
        : undefined;

  return {
    id: raw.Id,
    type: mapJellyfinType(raw.Type),
    title: raw.Name,
    originalTitle: raw.OriginalTitle,
    year: raw.ProductionYear,
    overview: raw.Overview || 'Описание отсутствует в метаданных медиатеки.',
    genres: raw.Genres || [],
    communityRating: raw.CommunityRating,
    officialRating: raw.OfficialRating,
    durationSec: ticksToSeconds(raw.RunTimeTicks),
    playedSeconds: ticksToSeconds(raw.UserData?.PlaybackPositionTicks),
    isFavorite: Boolean(raw.UserData?.IsFavorite),
    isPlayed: Boolean(raw.UserData?.Played),
    posterUrl: hasPrimary ? getImageProxyUrl(conn, raw.Id, 'Primary', 600) : undefined,
    backdropUrl: backdropTargetId
      ? getImageProxyUrl(conn, backdropTargetId, 'Backdrop', 1600)
      : hasPrimary
        ? getImageProxyUrl(conn, raw.Id, 'Primary', 1200)
        : undefined,
    director,
    cast,
    studio: raw.Studios?.[0]?.Name,
    container: raw.Container?.toUpperCase(),
    resolution,
    videoCodec: videoStream?.Codec?.toUpperCase(),
    audioCodec: audioStream?.Codec?.toUpperCase(),
    bitrateMbps: videoStream?.BitRate ? Number((videoStream.BitRate / 1_000_000).toFixed(1)) : undefined,
    mediaStreams: mapMediaStreams(raw.MediaStreams),
    seriesId: raw.SeriesId,
    seriesName: raw.SeriesName,
    seasonNumber: raw.ParentIndexNumber,
    episodeNumber: raw.IndexNumber,
  };
}

export async function fetchPublicServerInfo(
  serverUrl: string
): Promise<{ ServerName: string; Version: string; Id: string }> {
  return jfFetch(serverUrl, '/System/Info/Public');
}

export async function discoverJellyfinServers(hint?: string): Promise<DiscoveredServer[]> {
  const params = new URLSearchParams();
  if (hint?.trim()) params.set('hint', hint.trim());
  const res = await fetch(`/api/jellyfin/discover?${params.toString()}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { servers?: DiscoveredServer[] };
  return data.servers || [];
}

export async function initiateQuickConnect(
  serverUrl: string
): Promise<{ Secret: string; Code: string; Authenticated?: boolean }> {
  return jfFetch(serverUrl, '/QuickConnect/Initiate', { method: 'POST' });
}

export async function checkQuickConnectAndAuth(
  serverUrl: string,
  secret: string
): Promise<JellyfinConnection | null> {
  const status = await jfFetch<{ Authenticated: boolean; Secret: string }>(
    serverUrl,
    `/QuickConnect/Connect?secret=${encodeURIComponent(secret)}`
  );
  if (!status?.Authenticated) return null;

  const publicInfo = await fetchPublicServerInfo(serverUrl).catch(() => ({
    ServerName: 'Jellyfin Server',
    Version: undefined,
  }));

  const authRes = await jfFetch<{
    AccessToken: string;
    User: { Id: string; Name: string };
  }>(serverUrl, '/Users/AuthenticateWithQuickConnect', {
    method: 'POST',
    body: { Secret: secret },
  });

  return {
    serverUrl: normalizeUrl(serverUrl),
    serverName: publicInfo.ServerName || 'Jellyfin',
    serverVersion: publicInfo.Version,
    userId: authRes.User.Id,
    username: authRes.User.Name,
    accessToken: authRes.AccessToken,
    authMode: 'quickconnect',
  };
}

export async function authenticateWithPassword(
  serverUrl: string,
  username: string,
  password: string
): Promise<JellyfinConnection> {
  const publicInfo = await fetchPublicServerInfo(serverUrl).catch(() => ({
    ServerName: 'Jellyfin Server',
    Version: undefined,
  }));

  const authRes = await jfFetch<{
    AccessToken: string;
    User: { Id: string; Name: string };
  }>(serverUrl, '/Users/AuthenticateByName', {
    method: 'POST',
    body: {
      Username: username,
      Pw: password,
    },
  });

  return {
    serverUrl: normalizeUrl(serverUrl),
    serverName: publicInfo.ServerName || 'Jellyfin',
    serverVersion: publicInfo.Version,
    userId: authRes.User.Id,
    username: authRes.User.Name,
    accessToken: authRes.AccessToken,
    authMode: 'password',
  };
}

export async function authenticateWithApiKey(
  serverUrl: string,
  apiKey: string,
  preferredUsername?: string
): Promise<JellyfinConnection> {
  const [info, users] = await Promise.all([
    jfFetch<{ ServerName: string; Version?: string }>(serverUrl, '/System/Info', {
      token: apiKey,
    }),
    jfFetch<Array<{ Id: string; Name: string }>>(serverUrl, '/Users', {
      token: apiKey,
    }),
  ]);

  if (!users || users.length === 0) {
    throw new Error('На сервере не найдено ни одного пользователя для этого API-ключа.');
  }

  const matchedUser =
    (preferredUsername &&
      users.find((u) => u.Name.toLowerCase() === preferredUsername.trim().toLowerCase())) ||
    users[0];

  return {
    serverUrl: normalizeUrl(serverUrl),
    serverName: info.ServerName || 'Jellyfin',
    serverVersion: info.Version,
    userId: matchedUser.Id,
    username: matchedUser.Name,
    accessToken: apiKey.trim(),
    authMode: 'apikey',
  };
}

const ITEM_FIELDS = 'Overview,Genres,OriginalTitle,People,Studios,MediaStreams,ParentId,Path';

export async function fetchUserViews(conn: JellyfinConnection): Promise<LibraryView[]> {
  const res = await jfFetch<{
    Items: Array<{ Id: string; Name: string; CollectionType?: string }>;
  }>(conn.serverUrl, `/Users/${conn.userId}/Views`, { token: conn.accessToken });

  return (res.Items || []).map((v) => ({
    id: v.Id,
    name: v.Name,
    collectionType:
      v.CollectionType === 'movies' ||
      v.CollectionType === 'tvshows' ||
      v.CollectionType === 'music' ||
      v.CollectionType === 'boxsets'
        ? v.CollectionType
        : 'other',
  }));
}

export async function fetchResumeItems(conn: JellyfinConnection): Promise<MediaItem[]> {
  const res = await jfFetch<{ Items: RawJellyfinItem[] }>(
    conn.serverUrl,
    `/Users/${conn.userId}/Items/Resume?Limit=12&Recursive=true&Fields=${ITEM_FIELDS}&MediaTypes=Video`,
    { token: conn.accessToken }
  );
  return (res.Items || []).map((item) => mapItem(item, conn));
}

export async function fetchLatestItems(
  conn: JellyfinConnection,
  parentId?: string
): Promise<MediaItem[]> {
  const params = new URLSearchParams({
    Limit: '20',
    Fields: ITEM_FIELDS,
  });
  if (parentId) params.set('ParentId', parentId);

  const items = await jfFetch<RawJellyfinItem[]>(
    conn.serverUrl,
    `/Users/${conn.userId}/Items/Latest?${params.toString()}`,
    { token: conn.accessToken }
  );
  return (items || []).map((item) => mapItem(item, conn));
}

export async function fetchLibraryItems(
  conn: JellyfinConnection,
  options: {
    parentId?: string;
    includeItemTypes?: string[];
    isFavorite?: boolean;
    searchTerm?: string;
    genre?: string;
    sortBy?: string;
    sortOrder?: 'Ascending' | 'Descending';
    limit?: number;
  } = {}
): Promise<MediaItem[]> {
  const params = new URLSearchParams({
    Recursive: 'true',
    Fields: ITEM_FIELDS,
    Limit: String(options.limit || 60),
    SortBy: options.sortBy || 'DateCreated,SortName',
    SortOrder: options.sortOrder || 'Descending',
  });
  if (options.parentId) params.set('ParentId', options.parentId);
  if (options.includeItemTypes?.length) {
    params.set('IncludeItemTypes', options.includeItemTypes.join(','));
  }
  if (options.isFavorite) params.set('IsFavorite', 'true');
  if (options.searchTerm?.trim()) params.set('SearchTerm', options.searchTerm.trim());
  if (options.genre && options.genre !== 'Все') params.set('Genres', options.genre);

  const res = await jfFetch<{ Items: RawJellyfinItem[] }>(
    conn.serverUrl,
    `/Users/${conn.userId}/Items?${params.toString()}`,
    { token: conn.accessToken }
  );
  return (res.Items || []).map((item) => mapItem(item, conn));
}

export async function fetchSeriesSeasonsAndEpisodes(
  conn: JellyfinConnection,
  seriesId: string
): Promise<SeasonItem[]> {
  const [seasonsRes, episodesRes] = await Promise.all([
    jfFetch<{ Items: RawJellyfinItem[] }>(
      conn.serverUrl,
      `/Shows/${seriesId}/Seasons?UserId=${conn.userId}`,
      { token: conn.accessToken }
    ),
    jfFetch<{ Items: RawJellyfinItem[] }>(
      conn.serverUrl,
      `/Shows/${seriesId}/Episodes?UserId=${conn.userId}&Fields=${ITEM_FIELDS}`,
      { token: conn.accessToken }
    ),
  ]);

  const rawEpisodes = episodesRes.Items || [];
  const rawSeasons = seasonsRes.Items || [];

  return rawSeasons.map((season) => {
    const seasonNum = season.IndexNumber ?? 1;
    const seasonEpisodes: EpisodeItem[] = rawEpisodes
      .filter((ep) => ep.SeasonId === season.Id || ep.ParentIndexNumber === seasonNum)
      .sort((a, b) => (a.IndexNumber ?? 0) - (b.IndexNumber ?? 0))
      .map((ep) => ({
        id: ep.Id,
        seriesId,
        seriesName: ep.SeriesName || '',
        seasonId: season.Id,
        seasonNumber: ep.ParentIndexNumber ?? seasonNum,
        episodeNumber: ep.IndexNumber ?? 1,
        title: ep.Name,
        overview: ep.Overview || 'Описание серии отсутствует.',
        durationSec: ticksToSeconds(ep.RunTimeTicks),
        playedSeconds: ticksToSeconds(ep.UserData?.PlaybackPositionTicks),
        isPlayed: Boolean(ep.UserData?.Played),
        backdropUrl: ep.ImageTags?.Primary
          ? getImageProxyUrl(conn, ep.Id, 'Primary', 640)
          : undefined,
        mediaStreams: mapMediaStreams(ep.MediaStreams),
      }));

    return {
      id: season.Id,
      seriesId,
      seasonNumber: seasonNum,
      name: season.Name || `Сезон ${seasonNum}`,
      episodes: seasonEpisodes,
    };
  });
}

export async function fetchAlbumTracks(
  conn: JellyfinConnection,
  albumId: string
): Promise<MediaTrack[]> {
  const res = await jfFetch<{ Items: RawJellyfinItem[] }>(
    conn.serverUrl,
    `/Users/${conn.userId}/Items?ParentId=${albumId}&IncludeItemTypes=Audio&SortBy=ParentIndexNumber,IndexNumber&Fields=MediaStreams`,
    { token: conn.accessToken }
  );

  return (res.Items || []).map((t, idx) => ({
    id: t.Id,
    indexNumber: t.IndexNumber ?? idx + 1,
    title: t.Name,
    artist: t.SeriesName || t.Studios?.[0]?.Name || 'Исполнитель',
    albumId,
    durationSec: ticksToSeconds(t.RunTimeTicks),
    streamUrl: getAudioStreamUrl(conn, t.Id),
  }));
}

export async function fetchAllAudioTracks(
  conn: JellyfinConnection,
  limit = 200
): Promise<MediaTrack[]> {
  const res = await jfFetch<{ Items: RawJellyfinItem[] }>(
    conn.serverUrl,
    `/Users/${conn.userId}/Items?Recursive=true&IncludeItemTypes=Audio&SortBy=Album,ParentIndexNumber,IndexNumber&Limit=${limit}&Fields=MediaStreams`,
    { token: conn.accessToken }
  );

  return (res.Items || []).map((t, idx) => ({
    id: t.Id,
    indexNumber: t.IndexNumber ?? idx + 1,
    title: t.Name,
    artist: t.SeriesName || t.Studios?.[0]?.Name || 'Исполнитель',
    durationSec: ticksToSeconds(t.RunTimeTicks),
    streamUrl: getAudioStreamUrl(conn, t.Id),
  }));
}

export async function setJellyfinFavorite(
  conn: JellyfinConnection,
  itemId: string,
  favorite: boolean
): Promise<void> {
  await jfFetch(
    conn.serverUrl,
    `/Users/${conn.userId}/FavoriteItems/${encodeURIComponent(itemId)}`,
    {
      method: favorite ? 'POST' : 'DELETE',
      token: conn.accessToken,
    }
  );
}

export async function setJellyfinPlayed(
  conn: JellyfinConnection,
  itemId: string,
  played: boolean
): Promise<void> {
  await jfFetch(
    conn.serverUrl,
    `/Users/${conn.userId}/PlayedItems/${encodeURIComponent(itemId)}`,
    {
      method: played ? 'POST' : 'DELETE',
      token: conn.accessToken,
    }
  );
}

export async function reportJellyfinPlayback(
  conn: JellyfinConnection,
  state: 'start' | 'progress' | 'stop',
  itemId: string,
  positionSec: number,
  isPaused: boolean
): Promise<void> {
  const endpoint =
    state === 'start'
      ? '/Sessions/Playing'
      : state === 'progress'
        ? '/Sessions/Playing/Progress'
        : '/Sessions/Playing/Stopped';

  await jfFetch(conn.serverUrl, endpoint, {
    method: 'POST',
    token: conn.accessToken,
    body: {
      ItemId: itemId,
      PositionTicks: secondsToTicks(positionSec),
      IsPaused: isPaused,
      PlayMethod: 'DirectStream',
    },
  }).catch(() => {
    // Non-fatal telemetry failure
  });
}
