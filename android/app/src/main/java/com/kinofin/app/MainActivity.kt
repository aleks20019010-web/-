package com.kinofin.app

import android.app.UiModeManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.res.Configuration
import android.os.Bundle
import android.os.IBinder
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Tv
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kinofin.app.data.AppSettings
import com.kinofin.app.data.DiscoveredJellyfinServer
import com.kinofin.app.data.JellyfinApiClient
import com.kinofin.app.data.JellyfinDiscovery
import com.kinofin.app.data.JellyfinMediaItem
import com.kinofin.app.data.JellyfinSession
import com.kinofin.app.data.SettingsRepository
import com.kinofin.app.player.MusicPlaybackService
import com.kinofin.app.player.MusicPlayerUiState
import com.kinofin.app.ui.CatalogTabScreen
import com.kinofin.app.ui.HomeTabScreen
import com.kinofin.app.ui.ItemDetailScreen
import com.kinofin.app.ui.LoginScreen
import com.kinofin.app.ui.MusicPlayerScreen
import com.kinofin.app.ui.SettingsScreen
import com.kinofin.app.ui.VideoPlayerScreen
import com.kinofin.app.ui.theme.LiquidWaveBackground
import com.kinofin.app.ui.theme.NeonColors
import com.kinofin.app.ui.theme.glassNeonSurface
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {

    private var musicService: MusicPlaybackService? = null
    private val apiClient = JellyfinApiClient()
    private lateinit var settingsRepository: SettingsRepository

    private val connection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, binder: IBinder?) {
            musicService = (binder as? MusicPlaybackService.LocalBinder)?.getService()
        }

        override fun onServiceDisconnected(name: ComponentName?) {
            musicService = null
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        settingsRepository = SettingsRepository(this)
        val intent = Intent(this, MusicPlaybackService::class.java)
        startService(intent)
        bindService(intent, connection, Context.BIND_AUTO_CREATE)

        val uiModeManager = getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager
        val isTvDevice = uiModeManager?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION

        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = NeonColors.Cyan)) {
                KinoFinRoot(
                    isTvDevice = isTvDevice,
                    getService = { musicService },
                    apiClient = apiClient,
                    settingsRepository = settingsRepository,
                )
            }
        }
    }

    override fun onDestroy() {
        unbindService(connection)
        super.onDestroy()
    }
}

@Composable
fun KinoFinRoot(
    isTvDevice: Boolean,
    getService: () -> MusicPlaybackService?,
    apiClient: JellyfinApiClient,
    settingsRepository: SettingsRepository,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val appSettings by settingsRepository.settings.collectAsState()
    var activeTab by remember { mutableStateOf(appSettings.startupTab) }
    var session by remember { mutableStateOf(settingsRepository.loadSession()) }

    val discovery = remember { JellyfinDiscovery(context) }
    var discoveredServers by remember { mutableStateOf<List<DiscoveredJellyfinServer>>(emptyList()) }
    var isScanning by remember { mutableStateOf(false) }
    var authError by remember { mutableStateOf<String?>(null) }

    var selectedLibrary by remember { mutableStateOf<JellyfinMediaItem?>(null) }
    var selectedItem by remember { mutableStateOf<JellyfinMediaItem?>(null) }
    var activeVideo by remember { mutableStateOf<JellyfinMediaItem?>(null) }

    fun scanServers() {
        scope.launch {
            isScanning = true
            discoveredServers = discovery.discoverServers()
            isScanning = false
        }
    }

    LaunchedEffect(Unit) {
        if (appSettings.autoDiscoverOnStartup || session == null) {
            scanServers()
        }
    }

    fun handleOpenItem(item: JellyfinMediaItem) {
        when (item.type) {
            "Audio", "MusicAlbum", "MusicArtist" -> {
                val s = session ?: return
                scope.launch {
                    val tracks = if (item.type == "MusicAlbum") {
                        apiClient.fetchLibraryItems(
                            session = s,
                            includeItemTypes = "Audio",
                            parentId = item.id,
                            sortBy = "ParentIndexNumber,IndexNumber",
                        ).map {
                            com.kinofin.app.data.JellyfinTrack(
                                id = it.id,
                                title = it.name,
                                album = it.album.orEmpty(),
                                albumId = it.albumId.orEmpty(),
                                artists = it.artists,
                                runTimeTicks = it.runTimeTicks ?: 0L,
                                indexNumber = it.indexNumber ?: 1,
                            )
                        }
                    } else {
                        apiClient.fetchAllTracks(s)
                    }
                    val startIdx = if (item.type == "Audio") {
                        tracks.indexOfFirst { it.id == item.id }.coerceAtLeast(0)
                    } else 0
                    getService()?.playQueue(tracks, startIdx, s, apiClient)
                    activeTab = "music"
                }
            }
            "CollectionFolder", "UserView" -> {
                if (item.collectionType == "music") {
                    activeTab = "music"
                } else {
                    selectedLibrary = item
                }
            }
            else -> {
                selectedItem = item
            }
        }
    }

    fun handlePlayItem(item: JellyfinMediaItem) {
        val s = session ?: return
        when (item.type) {
            "Series" -> {
                scope.launch {
                    val episodes = runCatching { apiClient.fetchEpisodes(s, item.id) }.getOrElse { emptyList() }
                    val target = episodes.firstOrNull { (it.userData?.positionMs ?: 0L) > 0L }
                        ?: episodes.firstOrNull { it.userData?.played != true }
                        ?: episodes.firstOrNull()
                    if (target != null) {
                        activeVideo = target
                    } else {
                        selectedItem = item
                    }
                }
            }
            "Audio", "MusicAlbum" -> handleOpenItem(item)
            else -> {
                activeVideo = item
            }
        }
    }

    val service = getService()
    val playerState by (service?.uiState?.collectAsState() ?: remember { mutableStateOf(MusicPlayerUiState()) })

    BackHandler(enabled = activeVideo != null || selectedItem != null || selectedLibrary != null) {
        when {
            activeVideo != null -> activeVideo = null
            selectedItem != null -> selectedItem = null
            selectedLibrary != null -> selectedLibrary = null
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .then(
                if (activeVideo == null) Modifier.windowInsetsPadding(WindowInsets.statusBars)
                else Modifier
            )
    ) {
        if (appSettings.enableShaderBackground && activeVideo == null) {
            LiquidWaveBackground(isLightTheme = appSettings.isLightTheme)
        }

        val currentSession = session
        when {
            currentSession == null -> {
                LoginScreen(
                    discoveredServers = discoveredServers,
                    authError = authError,
                    isScanning = isScanning,
                    onScanServers = ::scanServers,
                    onLogin = { serverUrl, username, password ->
                        scope.launch {
                            authError = null
                            runCatching {
                                apiClient.authenticate(serverUrl, username, password)
                            }.onSuccess { s ->
                                settingsRepository.saveSession(s)
                                session = s
                            }.onFailure { err ->
                                authError = err.message ?: "Ошибка входа"
                            }
                        }
                    },
                    onSelectDiscoveredServer = {},
                )
            }
            activeVideo != null -> {
                VideoPlayerScreen(
                    item = activeVideo!!,
                    session = currentSession,
                    apiClient = apiClient,
                    settings = appSettings,
                    onClose = { activeVideo = null },
                )
            }
            selectedItem != null -> {
                ItemDetailScreen(
                    initialItem = selectedItem!!,
                    session = currentSession,
                    apiClient = apiClient,
                    settings = appSettings,
                    isTvMode = isTvDevice,
                    onBack = { selectedItem = null },
                    onPlayMedia = ::handlePlayItem,
                    onOpenItem = ::handleOpenItem,
                )
            }
            isTvDevice -> {
                Row(modifier = Modifier.fillMaxSize()) {
                    TvNavigationRail(
                        activeTab = activeTab,
                        onSelect = {
                            selectedLibrary = null
                            activeTab = it
                        },
                    )
                    Box(modifier = Modifier.weight(1f).fillMaxHeight()) {
                        MainTabContent(
                            activeTab = activeTab,
                            selectedLibrary = selectedLibrary,
                            session = currentSession,
                            apiClient = apiClient,
                            isTvMode = true,
                            appSettings = appSettings,
                            discoveredServers = discoveredServers,
                            isScanning = isScanning,
                            playerState = playerState,
                            service = service,
                            onScanServers = ::scanServers,
                            onUpdateSettings = settingsRepository::update,
                            onOpenItem = ::handleOpenItem,
                            onPlayItem = ::handlePlayItem,
                            onOpenLibrary = { lib ->
                                if (lib.collectionType == "music") activeTab = "music"
                                else selectedLibrary = lib
                            },
                            onCloseLibrary = { selectedLibrary = null },
                            onPlayAll = {
                                scope.launch {
                                    runCatching { apiClient.fetchAllTracks(currentSession) }
                                        .onSuccess { tracks ->
                                            if (tracks.isNotEmpty()) {
                                                service?.playQueue(tracks, 0, currentSession, apiClient)
                                            }
                                        }
                                }
                            },
                            onLogout = {
                                settingsRepository.clearSession()
                                selectedLibrary = null
                                selectedItem = null
                                activeVideo = null
                                session = null
                            },
                        )
                    }
                }
            }
            else -> {
                Column(modifier = Modifier.fillMaxSize()) {
                    Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                        MainTabContent(
                            activeTab = activeTab,
                            selectedLibrary = selectedLibrary,
                            session = currentSession,
                            apiClient = apiClient,
                            isTvMode = false,
                            appSettings = appSettings,
                            discoveredServers = discoveredServers,
                            isScanning = isScanning,
                            playerState = playerState,
                            service = service,
                            onScanServers = ::scanServers,
                            onUpdateSettings = settingsRepository::update,
                            onOpenItem = ::handleOpenItem,
                            onPlayItem = ::handlePlayItem,
                            onOpenLibrary = { lib ->
                                if (lib.collectionType == "music") activeTab = "music"
                                else selectedLibrary = lib
                            },
                            onCloseLibrary = { selectedLibrary = null },
                            onPlayAll = {
                                scope.launch {
                                    runCatching { apiClient.fetchAllTracks(currentSession) }
                                        .onSuccess { tracks ->
                                            if (tracks.isNotEmpty()) {
                                                service?.playQueue(tracks, 0, currentSession, apiClient)
                                            }
                                        }
                                }
                            },
                            onLogout = {
                                settingsRepository.clearSession()
                                selectedLibrary = null
                                selectedItem = null
                                activeVideo = null
                                session = null
                            },
                        )
                    }
                    PhoneGlassBottomBar(
                        activeTab = activeTab,
                        onSelect = {
                            selectedLibrary = null
                            activeTab = it
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun MainTabContent(
    activeTab: String,
    selectedLibrary: JellyfinMediaItem?,
    session: JellyfinSession,
    apiClient: JellyfinApiClient,
    isTvMode: Boolean,
    appSettings: AppSettings,
    discoveredServers: List<DiscoveredJellyfinServer>,
    isScanning: Boolean,
    playerState: MusicPlayerUiState,
    service: MusicPlaybackService?,
    onScanServers: () -> Unit,
    onUpdateSettings: ((AppSettings) -> AppSettings) -> Unit,
    onOpenItem: (JellyfinMediaItem) -> Unit,
    onPlayItem: (JellyfinMediaItem) -> Unit,
    onOpenLibrary: (JellyfinMediaItem) -> Unit,
    onCloseLibrary: () -> Unit,
    onPlayAll: () -> Unit,
    onLogout: () -> Unit,
) {
    if (selectedLibrary != null && activeTab == "home") {
        val types = when (selectedLibrary.collectionType) {
            "movies" -> "Movie"
            "tvshows" -> "Series"
            else -> "Movie,Series,Video,BoxSet"
        }
        CatalogTabScreen(
            title = selectedLibrary.name,
            includeItemTypes = types,
            parentId = selectedLibrary.id,
            session = session,
            apiClient = apiClient,
            settings = appSettings,
            isTvMode = isTvMode,
            onBackToAll = onCloseLibrary,
            onOpenItem = onOpenItem,
        )
        return
    }

    when (activeTab) {
        "home" -> HomeTabScreen(
            session = session,
            apiClient = apiClient,
            settings = appSettings,
            isTvMode = isTvMode,
            onOpenItem = onOpenItem,
            onPlayItem = onPlayItem,
            onOpenLibrary = onOpenLibrary,
        )
        "movies" -> CatalogTabScreen(
            title = "Фильмы",
            includeItemTypes = "Movie",
            session = session,
            apiClient = apiClient,
            settings = appSettings,
            isTvMode = isTvMode,
            onOpenItem = onOpenItem,
        )
        "series" -> CatalogTabScreen(
            title = "Сериалы",
            includeItemTypes = "Series",
            session = session,
            apiClient = apiClient,
            settings = appSettings,
            isTvMode = isTvMode,
            onOpenItem = onOpenItem,
        )
        "music" -> MusicPlayerScreen(
            state = playerState,
            isTvMode = isTvMode,
            isLightTheme = appSettings.isLightTheme,
            enableShaderBackground = appSettings.enableShaderBackground,
            onPlayAllSequential = onPlayAll,
            onTogglePlayPause = { service?.togglePlayPause() },
            onNext = { service?.nextTrack() },
            onPrevious = { service?.previousTrack() },
            onSeek = { service?.seekTo(it) },
            onJumpToTrack = { service?.jumpToIndex(it) },
            onToggleShuffle = { service?.toggleShuffle() },
            onCycleRepeat = { service?.cycleRepeatMode() },
            onSelectEqPreset = { service?.applyEqPreset(it) },
            onChangeEqBand = { idx, db -> service?.setEqBand(idx, db) },
            onChangeSpeed = { service?.setPlaybackSpeed(it) },
            onSetSleepTimer = { service?.setSleepTimer(it) },
        )
        "settings" -> SettingsScreen(
            settings = appSettings,
            discoveredServers = discoveredServers,
            isScanning = isScanning,
            isTvMode = isTvMode,
            onScanServers = onScanServers,
            onSelectDiscoveredServer = { _ -> },
            onUpdateSettings = onUpdateSettings,
            onLogout = onLogout,
        )
    }
}

@Composable
private fun TvNavigationRail(activeTab: String, onSelect: (String) -> Unit) {
    val items = listOf(
        "home" to ("Главная" to Icons.Rounded.Home),
        "movies" to ("Фильмы" to Icons.Rounded.Movie),
        "series" to ("Сериалы" to Icons.Rounded.Tv),
        "music" to ("Музыка" to Icons.Rounded.MusicNote),
        "settings" to ("Настройки" to Icons.Rounded.Settings),
    )
    Column(
        modifier = Modifier
            .width(210.dp)
            .fillMaxHeight()
            .padding(16.dp)
            .glassNeonSurface(20.dp)
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text("Джеллик TV", color = NeonColors.Cyan, fontSize = 20.sp, modifier = Modifier.padding(bottom = 12.dp))
        items.forEach { (id, meta) ->
            var focused by remember { mutableStateOf(false) }
            val active = activeTab == id
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .glassNeonSurface(14.dp, isFocused = focused || active)
                    .onFocusChanged { focused = it.isFocused }
                    .focusable()
                    .clickable { onSelect(id) }
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(meta.second, contentDescription = meta.first, tint = if (active) NeonColors.Cyan else Color.White)
                Text(meta.first, color = Color.White, fontSize = 14.sp)
            }
        }
    }
}

@Composable
private fun PhoneGlassBottomBar(activeTab: String, onSelect: (String) -> Unit) {
    val items = listOf(
        "home" to ("Главная" to Icons.Rounded.Home),
        "movies" to ("Фильмы" to Icons.Rounded.Movie),
        "series" to ("Сериалы" to Icons.Rounded.Tv),
        "music" to ("Музыка" to Icons.Rounded.MusicNote),
        "settings" to ("Настройки" to Icons.Rounded.Settings),
    )
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 10.dp)
            .glassNeonSurface(22.dp)
            .padding(vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceEvenly,
    ) {
        items.forEach { (id, meta) ->
            val active = activeTab == id
            Column(
                modifier = Modifier
                    .clickable { onSelect(id) }
                    .padding(horizontal = 10.dp, vertical = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Icon(meta.second, contentDescription = meta.first, tint = if (active) NeonColors.Cyan else Color(0x99FFFFFF))
                Text(meta.first, color = if (active) NeonColors.Cyan else Color(0x99FFFFFF), fontSize = 11.sp)
            }
        }
    }
}
