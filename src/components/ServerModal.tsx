import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  LogOut,
  QrCode,
  Radar,
  Server,
  User,
  X,
} from 'lucide-react';
import { DiscoveredServer, JellyfinConnection } from '../types/jellyfin';
import {
  authenticateWithApiKey,
  authenticateWithPassword,
  checkQuickConnectAndAuth,
  discoverJellyfinServers,
  fetchPublicServerInfo,
  initiateQuickConnect,
} from '../services/jellyfinClient';

interface ServerModalProps {
  connection: JellyfinConnection | null;
  onClose: () => void;
  onConnected: (conn: JellyfinConnection) => void;
  onDisconnect: () => void;
}

export const ServerModal: React.FC<ServerModalProps> = ({
  connection,
  onClose,
  onConnected,
  onDisconnect,
}) => {
  const [authMode, setAuthMode] = useState<'password' | 'quickconnect' | 'apikey'>(
    connection?.authMode || 'password'
  );
  const [serverUrl, setServerUrl] = useState(connection?.serverUrl || '');
  const [username, setUsername] = useState(connection?.username || '');
  const [password, setPassword] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingServer, setCheckingServer] = useState(false);
  const [serverPreview, setServerPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Auto-discovery state
  const [scanning, setScanning] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredServer[]>([]);
  const [scanDone, setScanDone] = useState(false);

  // Quick Connect state
  const [qcCode, setQcCode] = useState<string | null>(null);
  const [qcSecret, setQcSecret] = useState<string | null>(null);
  const [qcLoading, setQcLoading] = useState(false);

  const runDiscovery = useCallback(async (hint?: string) => {
    setScanning(true);
    try {
      const list = await discoverJellyfinServers(hint);
      setDiscovered(list);
      if (list.length > 0 && !serverUrl) {
        setServerUrl(list[0].address);
        setServerPreview(
          `${list[0].name}${list[0].version ? ` · v${list[0].version}` : ''}`
        );
      }
    } catch {
      setDiscovered([]);
    } finally {
      setScanning(false);
      setScanDone(true);
    }
  }, [serverUrl]);

  // Automatically scan local network when modal opens
  useEffect(() => {
    runDiscovery();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll Quick Connect when code is active
  useEffect(() => {
    if (authMode !== 'quickconnect' || !qcSecret || !serverUrl.trim()) return;
    const interval = window.setInterval(async () => {
      try {
        const conn = await checkQuickConnectAndAuth(serverUrl, qcSecret);
        if (conn) {
          window.clearInterval(interval);
          onConnected(conn);
          onClose();
        }
      } catch {
        // continue polling
      }
    }, 2500);
    return () => window.clearInterval(interval);
  }, [authMode, qcSecret, serverUrl, onConnected, onClose]);

  const handleStartQuickConnect = async () => {
    if (!serverUrl.trim()) {
      setError('Сначала выберите или введите адрес сервера Jellyfin.');
      return;
    }
    setError(null);
    setQcLoading(true);
    try {
      const res = await initiateQuickConnect(serverUrl);
      setQcCode(res.Code);
      setQcSecret(res.Secret);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Quick Connect не поддерживается или отключён на этом сервере.'
      );
    } finally {
      setQcLoading(false);
    }
  };

  const handleVerifyServer = async () => {
    if (!serverUrl.trim()) {
      setError('Укажите адрес вашего сервера Jellyfin.');
      return;
    }
    setError(null);
    setServerPreview(null);
    setCheckingServer(true);
    try {
      const info = await fetchPublicServerInfo(serverUrl);
      setServerPreview(
        `${info.ServerName}${info.Version ? ` · v${info.Version}` : ''}`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось получить ответ от сервера Jellyfin.'
      );
    } finally {
      setCheckingServer(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverUrl.trim()) {
      setError('Введите адрес сервера Jellyfin.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const conn =
        authMode === 'password'
          ? await authenticateWithPassword(serverUrl, username.trim(), password)
          : await authenticateWithApiKey(serverUrl, apiKey.trim(), username);
      onConnected(conn);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ошибка авторизации на сервере Jellyfin.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Подключение к серверу Jellyfin"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl glass-panel p-6 sm:p-7 space-y-5 my-auto"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35 flex items-center justify-center text-[#00E5FF]">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-lg text-white">
                Подключение к Jellyfin
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {connection
                  ? `Активный сервер: ${connection.serverName} (${connection.username})`
                  : 'Автопоиск серверов в сети (UDP 7359) или ручной ввод адреса'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="p-2 text-slate-400 hover:text-white rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auto-Discovered Servers List */}
        <div className="p-3.5 rounded-xl bg-black/30 border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
              <Radar className={`w-4 h-4 text-[#00E5FF] ${scanning ? 'animate-spin' : ''}`} />
              <span>
                {scanning
                  ? 'Поиск серверов Jellyfin в сети...'
                  : discovered.length > 0
                    ? `Найдено серверов: ${discovered.length}`
                    : 'Локальные серверы не обнаружены'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => runDiscovery(serverUrl)}
              disabled={scanning}
              className="tv-focusable px-3 py-1 rounded-lg bg-white/8 hover:bg-white/14 text-[11px] font-medium text-[#00E5FF] border border-[#00E5FF]/30 disabled:opacity-50"
            >
              {scanning ? 'Поиск...' : 'Искать снова'}
            </button>
          </div>

          {discovered.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {discovered.map((srv) => {
                const selected = serverUrl.replace(/\/+$/, '') === srv.address;
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => {
                      setServerUrl(srv.address);
                      setServerPreview(`${srv.name}${srv.version ? ` · v${srv.version}` : ''}`);
                      setError(null);
                    }}
                    className={`tv-focusable flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'bg-[#00E5FF]/15 border-[#00E5FF]/60 text-white'
                        : 'bg-white/[0.04] border-white/10 hover:border-white/25 text-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{srv.name}</div>
                      <div className="text-[11px] font-mono-tabular text-slate-400 truncate">
                        {srv.address}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono-tabular text-[#00FF9D] shrink-0">
                      {srv.source === 'udp' ? 'UDP' : 'LAN'}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            scanDone &&
            !scanning && (
              <p className="text-[11px] text-slate-400 leading-relaxed">
                В облачной среде UDP-поиск видит только локальную подсеть. Введите публичный адрес сервера (например, через Tailscale / Cloudflare Tunnel / Reverse Proxy) или используйте Android APK в домашней Wi-Fi сети.
              </p>
            )
          )}
        </div>

        {connection && (
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#00E5FF]/10 border border-[#00E5FF]/35">
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-[#00FF9D] shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-medium text-white truncate">
                  {connection.serverName}
                </div>
                <div className="text-xs text-slate-300 truncate">
                  {connection.serverUrl} · {connection.username}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onDisconnect();
                onClose();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs font-medium text-white whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Отключить</span>
            </button>
          </div>
        )}

        {/* Auth Method Segmented Switch */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/35 border border-white/10">
          <button
            type="button"
            onClick={() => setAuthMode('password')}
            className={`tv-focusable flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors ${
              authMode === 'password'
                ? 'neon-button font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Пароль</span>
          </button>
          <button
            type="button"
            onClick={() => setAuthMode('quickconnect')}
            className={`tv-focusable flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors ${
              authMode === 'quickconnect'
                ? 'neon-button font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Quick Connect</span>
          </button>
          <button
            type="button"
            onClick={() => setAuthMode('apikey')}
            className={`tv-focusable flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors ${
              authMode === 'apikey'
                ? 'neon-button font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>API-ключ</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="jf-server-url"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Адрес сервера Jellyfin
            </label>
            <div className="flex gap-2">
              <input
                id="jf-server-url"
                type="url"
                required
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="https://jellyfin.example.com или http://192.168.1.10:8096"
                className="flex-1 h-10 px-3 rounded-xl bg-black/35 border border-white/14 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
              />
              <button
                type="button"
                onClick={handleVerifyServer}
                disabled={checkingServer}
                className="px-3.5 h-10 rounded-xl bg-white/10 hover:bg-white/16 border border-white/12 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {checkingServer ? 'Проверка...' : 'Проверить'}
              </button>
            </div>
            {serverPreview && (
              <p className="text-xs text-[#00FF9D] mt-1.5">
                Сервер доступен: {serverPreview}
              </p>
            )}
          </div>

          {authMode === 'quickconnect' ? (
            <div className="p-4 rounded-xl bg-black/30 border border-white/10 text-center space-y-3">
              {qcCode ? (
                <>
                  <p className="text-xs text-slate-300">
                    Введите этот код в веб-интерфейсе или мобильном приложении Jellyfin в разделе «Быстрое подключение»:
                  </p>
                  <div className="font-mono-tabular text-3xl font-bold tracking-[0.25em] text-[#00E5FF]">
                    {qcCode}
                  </div>
                  <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00E5FF]" />
                    <span>Ожидание подтверждения...</span>
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs text-slate-300">
                    Удобный вход без ввода пароля — особенно для телевизора (Android TV).
                  </p>
                  <button
                    type="button"
                    onClick={handleStartQuickConnect}
                    disabled={qcLoading}
                    className="px-5 py-2 rounded-xl neon-button text-xs font-semibold"
                  >
                    {qcLoading ? 'Генерация кода...' : 'Получить код Quick Connect'}
                  </button>
                </>
              )}
            </div>
          ) : authMode === 'password' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="jf-username"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Имя пользователя
                </label>
                <input
                  id="jf-username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full h-10 px-3 rounded-xl bg-black/35 border border-white/14 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
                />
              </div>
              <div>
                <label
                  htmlFor="jf-password"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Пароль
                </label>
                <input
                  id="jf-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-10 px-3 rounded-xl bg-black/35 border border-white/14 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="jf-apikey"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  API-ключ Jellyfin
                </label>
                <input
                  id="jf-apikey"
                  type="password"
                  required
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Вставьте ключ из Панели управления → Ключи API"
                  className="w-full h-10 px-3 rounded-xl bg-black/35 border border-white/14 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
                />
              </div>
              <div>
                <label
                  htmlFor="jf-api-user"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Профиль пользователя (необязательно)
                </label>
                <input
                  id="jf-api-user"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Будет выбран первый пользователь"
                  className="w-full h-10 px-3 rounded-xl bg-black/35 border border-white/14 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00E5FF]"
                />
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-200 leading-relaxed"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-white/8 transition-colors"
            >
              Отмена
            </button>
            {authMode !== 'quickconnect' && (
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-5 py-2 rounded-xl neon-button text-sm font-semibold transition-all disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{loading ? 'Подключение...' : 'Подключиться'}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
