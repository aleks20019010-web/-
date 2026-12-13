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
import com.kinofin.app.data.JellyfinSession
import com.kinofin.app.data.SettingsRepository
import com.kinofin.app.player.MusicPlaybackService
import com.kinofin.app.player.MusicPlayerUiState
import com.kinofin.app.ui.MusicPlayerScreen
import com.kinofin.app.ui.SettingsScreen
import com.kinofin.app.ui.LoginScreen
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
    var session by remember { mutableStateOf<JellyfinSession?>(null) }

    val discovery = remember { JellyfinDiscovery(context) }
    var discoveredServers by remember { mutableStateOf<List<DiscoveredJellyfinServer>>(emptyList()) }
    var isScanning by remember { mutableStateOf(false) }
    var authError by remember { mutableStateOf<String?>(null) }

    fun scanServers() {
        scope.launch {
            isScanning = true
            discoveredServers = discovery.discoverServers()
            isScanning = false
        }
    }

    LaunchedEffect(Unit) {
        scanServers()
    }

    val service = getService()
    val playerState by (service?.uiState?.collectAsState() ?: remember { mutableStateOf(MusicPlayerUiState()) })

    Box(
        modifier = Modifier
            .fillMaxSize()
            .windowInsetsPadding(WindowInsets.statusBars)
    ) {
        if (appSettings.enableShaderBackground) {
            LiquidWaveBackground(isLightTheme = appSettings.isLightTheme)
        }

        if (session == null) {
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
                            session = s
                        }.onFailure { err ->
                            authError = err.message ?: "Ошибка входа"
                        }
                    }
                },
                onSelectDiscoveredServer = { srv ->
                    // Auto-select or prefill
                },
            )
        } else if (isTvDevice) {
            Row(modifier = Modifier.fillMaxSize()) {
                TvNavigationRail(
                    activeTab = activeTab,
                    onSelect = { activeTab = it },
                )
                Box(modifier = Modifier.weight(1f).fillMaxHeight()) {
                    MainTabContent(
                        activeTab = activeTab,
                        isTvMode = true,
                        appSettings = appSettings,
                        discoveredServers = discoveredServers,
                        isScanning = isScanning,
                        playerState = playerState,
                        service = service,
                        onScanServers = ::scanServers,
                        onUpdateSettings = settingsRepository::update,
                        onPlayAll = {
                            val s = session ?: return@MainTabContent
                            scope.launch {
                                val tracks = apiClient.fetchAllTracks(s)
                                service?.playQueue(tracks, 0, s, apiClient)
                            }
                        },
                    )
                }
            }
        } else {
            Column(modifier = Modifier.fillMaxSize()) {
                Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                    MainTabContent(
                        activeTab = activeTab,
                        isTvMode = false,
                        appSettings = appSettings,
                        discoveredServers = discoveredServers,
                        isScanning = isScanning,
                        playerState = playerState,
                        service = service,
                        onScanServers = ::scanServers,
                        onUpdateSettings = settingsRepository::update,
                        onPlayAll = {
                            val s = session ?: return@MainTabContent
                            scope.launch {
                                val tracks = apiClient.fetchAllTracks(s)
                                service?.playQueue(tracks, 0, s, apiClient)
                            }
                        },
                    )
                }
                PhoneGlassBottomBar(
                    activeTab = activeTab,
                    onSelect = { activeTab = it },
                )
            }
        }
    }
}

@Composable
private fun MainTabContent(
    activeTab: String,
    isTvMode: Boolean,
    appSettings: AppSettings,
    discoveredServers: List<DiscoveredJellyfinServer>,
    isScanning: Boolean,
    playerState: MusicPlayerUiState,
    service: MusicPlaybackService?,
    onScanServers: () -> Unit,
    onUpdateSettings: ((AppSettings) -> AppSettings) -> Unit,
    onPlayAll: () -> Unit,
) {
    when (activeTab) {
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
        )
        else -> Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(
                text = "Джеллик · Раздел «$activeTab» (Найдено серверов: ${discoveredServers.size})",
                color = Color.White,
                fontSize = 18.sp,
            )
        }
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
