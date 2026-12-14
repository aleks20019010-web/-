package com.kinofin.app.ui

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.graphics.Color as AndroidColor
import android.view.ViewGroup
import android.view.WindowManager
import androidx.annotation.OptIn
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AspectRatio
import androidx.compose.material.icons.rounded.Audiotrack
import androidx.compose.material.icons.rounded.Forward10
import androidx.compose.material.icons.rounded.Fullscreen
import androidx.compose.material.icons.rounded.FullscreenExit
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Replay10
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.Subtitles
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import com.kinofin.app.data.AppSettings
import com.kinofin.app.data.JellyfinApiClient
import com.kinofin.app.data.JellyfinMediaItem
import com.kinofin.app.data.JellyfinSession
import com.kinofin.app.data.ResolvedVideoPlayback
import com.kinofin.app.ui.theme.NeonColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

/**
 * Современный киноплеер «Джеллик» для телефона и Android TV:
 * - Чистый чёрный кинофон (без отвлекающего шейдера)
 * - Кнопка «На весь экран» с переворотом в ландшафт и скрытием системных панелей
 * - Переключение масштаба кадра (Вписать / Заполнить / Растянуть)
 * - Жесты: тап для скрытия HUD, двойной тап ±10с, плавный скраббинг по шкале
 * - Сохранение воспроизведения при повороте экрана
 */
@OptIn(UnstableApi::class)
@Composable
fun VideoPlayerScreen(
    item: JellyfinMediaItem,
    session: JellyfinSession,
    apiClient: JellyfinApiClient,
    settings: AppSettings,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val activity = remember(context) { context.findActivity() }
    val configuration = LocalConfiguration.current
    val isLandscape = configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
    val scope = rememberCoroutineScope()

    var playback by remember(item.id) { mutableStateOf<ResolvedVideoPlayback?>(null) }
    var loadError by remember(item.id) { mutableStateOf<String?>(null) }
    var showControls by remember { mutableStateOf(true) }
    var lastInteractionMs by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var isPlaying by remember { mutableStateOf(true) }
    var isBuffering by remember { mutableStateOf(true) }
    var positionMs by remember { mutableLongStateOf(item.resumePositionMs) }
    var bufferedMs by remember { mutableLongStateOf(0L) }
    var durationMs by remember { mutableLongStateOf(item.durationMs.coerceAtLeast(1L)) }
    var subtitlesOn by remember { mutableStateOf(settings.subtitleMode != "none") }
    var isFullscreenLocked by remember { mutableStateOf(isLandscape) }
    var playbackSpeed by remember { mutableFloatStateOf(1.0f) }
    var seekBadgeText by remember { mutableStateOf<String?>(null) }
    var audioTrackIndex by remember { mutableIntStateOf(0) }

    var resizeMode by remember {
        mutableIntStateOf(
            when (settings.videoAspectRatio) {
                "cover" -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                "fill" -> AspectRatioFrameLayout.RESIZE_MODE_FILL
                else -> AspectRatioFrameLayout.RESIZE_MODE_FIT
            }
        )
    }

    val resizeLabel = when (resizeMode) {
        AspectRatioFrameLayout.RESIZE_MODE_ZOOM -> "Во весь экран"
        AspectRatioFrameLayout.RESIZE_MODE_FILL -> "Растянуть"
        else -> "Вписать"
    }

    fun touchHud() {
        lastInteractionMs = System.currentTimeMillis()
        showControls = true
    }

    // Держим экран включённым и управляем системными панелями в полноэкранном режиме
    DisposableEffect(activity) {
        activity?.window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose {
            activity?.window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            activity?.window?.let { win ->
                val controller = WindowCompat.getInsetsController(win, win.decorView)
                controller.show(WindowInsetsCompat.Type.systemBars())
            }
        }
    }

    LaunchedEffect(isFullscreenLocked, isLandscape) {
        val win = activity?.window ?: return@LaunchedEffect
        val controller = WindowCompat.getInsetsController(win, win.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        if (isFullscreenLocked || isLandscape) {
            controller.hide(WindowInsetsCompat.Type.systemBars())
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
        }
    }

    // Автоскрытие HUD через 4 секунды воспроизведения
    LaunchedEffect(showControls, isPlaying, lastInteractionMs) {
        if (showControls && isPlaying) {
            delay(4000L)
            if (System.currentTimeMillis() - lastInteractionMs >= 3900L) {
                showControls = false
            }
        }
    }

    // Автоскрытие индикатора двойного тапа ±10с
    LaunchedEffect(seekBadgeText) {
        if (seekBadgeText != null) {
            delay(750L)
            seekBadgeText = null
        }
    }

    LaunchedEffect(item.id, settings.videoQuality) {
        loadError = null
        playback = null
        runCatching {
            apiClient.resolveVideoPlayback(
                session = session,
                itemId = item.id,
                qualitySetting = settings.videoQuality,
                startTimeTicks = item.resumePositionMs * 10_000L,
            )
        }.onSuccess { resolved ->
            playback = resolved
        }.onFailure { err ->
            loadError = err.message ?: "Не удалось получить видеопоток"
        }
    }

    val currentPlayback = playback
    if (currentPlayback == null) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color.Black),
            contentAlignment = Alignment.Center,
        ) {
            if (loadError != null) {
                Column(
                    modifier = Modifier
                        .padding(24.dp)
                        .clip(RoundedCornerShape(20.dp))
                        .background(Color(0xE6101522))
                        .border(1.dp, Color(0x33FFFFFF), RoundedCornerShape(20.dp))
                        .padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(loadError.orEmpty(), color = NeonColors.Magenta, fontSize = 14.sp)
                    Button(
                        onClick = onClose,
                        colors = ButtonDefaults.buttonColors(containerColor = NeonColors.Cyan, contentColor = Color(0xFF051017)),
                    ) {
                        Text("Назад", fontWeight = FontWeight.Bold)
                    }
                }
            } else {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    CircularProgressIndicator(color = NeonColors.Cyan)
                    Text("Загрузка видео...", color = Color(0xCCFFFFFF), fontSize = 14.sp)
                }
            }
        }
        return
    }

    val player = remember(currentPlayback.streamUrl) {
        val dataSourceFactory = DefaultHttpDataSource.Factory()
            .setAllowCrossProtocolRedirects(true)
            .setDefaultRequestProperties(
                mapOf("Authorization" to apiClient.authHeader(session.accessToken))
            )

        ExoPlayer.Builder(context)
            .setMediaSourceFactory(DefaultMediaSourceFactory(dataSourceFactory))
            .build()
            .apply {
                setMediaItem(MediaItem.fromUri(currentPlayback.streamUrl))
                prepare()
                if (item.resumePositionMs > 3_000L && currentPlayback.isDirectPlay) {
                    seekTo(item.resumePositionMs)
                }
                playWhenReady = true
            }
    }

    LaunchedEffect(player) {
        apiClient.reportPlaybackProgress(
            session = session,
            itemId = item.id,
            mediaSourceId = currentPlayback.mediaSourceId,
            playSessionId = currentPlayback.playSessionId,
            positionMs = item.resumePositionMs,
            isPaused = false,
            event = "start",
        )
        var ticksSinceReport = 0
        while (true) {
            isPlaying = player.isPlaying
            isBuffering = player.playbackState == Player.STATE_BUFFERING
            positionMs = player.currentPosition.coerceAtLeast(0L)
            bufferedMs = player.bufferedPosition.coerceAtLeast(positionMs)
            val dur = player.duration
            if (dur > 0L && dur != C.TIME_UNSET) {
                durationMs = dur
            }
            ticksSinceReport++
            if (ticksSinceReport >= 20) {
                ticksSinceReport = 0
                apiClient.reportPlaybackProgress(
                    session = session,
                    itemId = item.id,
                    mediaSourceId = currentPlayback.mediaSourceId,
                    playSessionId = currentPlayback.playSessionId,
                    positionMs = positionMs,
                    isPaused = !isPlaying,
                    event = "progress",
                )
            }
            delay(400L)
        }
    }

    DisposableEffect(player) {
        val listener = object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) {
                loadError = "Ошибка воспроизведения: ${error.localizedMessage ?: error.errorCodeName}"
            }
        }
        player.addListener(listener)
        onDispose {
            val finalPos = player.currentPosition.coerceAtLeast(0L)
            scope.launch {
                apiClient.reportPlaybackProgress(
                    session = session,
                    itemId = item.id,
                    mediaSourceId = currentPlayback.mediaSourceId,
                    playSessionId = currentPlayback.playSessionId,
                    positionMs = finalPos,
                    isPaused = true,
                    event = "stop",
                )
            }
            player.removeListener(listener)
            player.release()
        }
    }

    val displayTitle = if (item.type == "Episode") {
        val sName = item.seriesName?.takeIf { it.isNotBlank() }
        if (sName != null) "$sName · ${item.name}" else item.name
    } else {
        item.name
    }
    val stepMs = settings.seekStepSec.coerceAtLeast(10) * 1000L

    fun toggleFullscreen() {
        touchHud()
        val next = !(isFullscreenLocked || isLandscape)
        isFullscreenLocked = next
        activity?.requestedOrientation = if (next) {
            ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        } else {
            ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
            .pointerInput(stepMs) {
                detectTapGestures(
                    onTap = {
                        if (showControls) {
                            showControls = false
                        } else {
                            touchHud()
                        }
                    },
                    onDoubleTap = { offset ->
                        val isLeft = offset.x < size.width / 2f
                        if (isLeft) {
                            val next = (player.currentPosition - stepMs).coerceAtLeast(0L)
                            player.seekTo(next)
                            positionMs = next
                            seekBadgeText = "−${stepMs / 1000} с"
                        } else {
                            val next = (player.currentPosition + stepMs).coerceAtMost(durationMs)
                            player.seekTo(next)
                            positionMs = next
                            seekBadgeText = "+${stepMs / 1000} с"
                        }
                    },
                )
            },
    ) {
        // Чистое видеополотно без лишних фоновых эффектов
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                PlayerView(ctx).apply {
                    useController = false
                    this.resizeMode = resizeMode
                    setShutterBackgroundColor(AndroidColor.BLACK)
                    setBackgroundColor(AndroidColor.BLACK)
                    layoutParams = ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT,
                    )
                    this.player = player
                }
            },
            update = { view ->
                view.player = player
                if (view.resizeMode != resizeMode) {
                    view.resizeMode = resizeMode
                }
            },
        )

        if (isBuffering && loadError == null) {
            CircularProgressIndicator(
                color = NeonColors.Cyan,
                modifier = Modifier.align(Alignment.Center).size(44.dp),
                strokeWidth = 3.dp,
            )
        }

        // Индикатор двойного тапа ±10с
        AnimatedVisibility(
            visible = seekBadgeText != null,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.align(Alignment.Center),
        ) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(24.dp))
                    .background(Color(0xB3070B14))
                    .border(1.dp, Color(0x4400E5FF), RoundedCornerShape(24.dp))
                    .padding(horizontal = 20.dp, vertical = 10.dp),
            ) {
                Text(
                    text = seekBadgeText.orEmpty(),
                    color = Color.White,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold,
                )
            }
        }

        if (loadError != null) {
            Column(
                modifier = Modifier
                    .align(Alignment.Center)
                    .padding(24.dp)
                    .clip(RoundedCornerShape(20.dp))
                    .background(Color(0xE6101522))
                    .border(1.dp, Color(0x44FF2E63), RoundedCornerShape(20.dp))
                    .padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(loadError.orEmpty(), color = NeonColors.Magenta, fontSize = 13.sp)
                Button(onClick = onClose) { Text("Закрыть") }
            }
        }

        // Современный полупрозрачный HUD с градиентным затемнением
        AnimatedVisibility(
            visible = showControls,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.fillMaxSize(),
        ) {
            Box(modifier = Modifier.fillMaxSize()) {
                // Верхний градиентный scrim + панель заголовка
                Box(
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .fillMaxWidth()
                        .background(
                            Brush.verticalGradient(
                                listOf(Color(0xCC04070E), Color(0x6604070E), Color.Transparent)
                            )
                        )
                        .then(
                            if (!isLandscape && !isFullscreenLocked) Modifier.windowInsetsPadding(WindowInsets.statusBars)
                            else Modifier
                        )
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            modifier = Modifier.weight(1f),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            var backFocused by remember { mutableStateOf(false) }
                            IconButton(
                                onClick = onClose,
                                modifier = Modifier
                                    .size(40.dp)
                                    .clip(CircleShape)
                                    .background(if (backFocused) Color(0x5500E5FF) else Color(0x550D1422))
                                    .onFocusChanged { backFocused = it.isFocused }
                                    .focusable(),
                            ) {
                                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Назад", tint = Color.White)
                            }

                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = displayTitle,
                                    color = Color.White,
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = buildString {
                                        append(if (currentPlayback.isDirectPlay) "Direct Play" else "Транскодирование")
                                        item.productionYear?.let { append(" · $it") }
                                    },
                                    color = Color(0xAAFFFFFF),
                                    fontSize = 12.sp,
                                )
                            }
                        }

                        // Правые компактные действия: масштаб экрана и полный экран
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            PlayerChipButton(
                                icon = Icons.Rounded.AspectRatio,
                                label = resizeLabel,
                                onClick = {
                                    touchHud()
                                    resizeMode = when (resizeMode) {
                                        AspectRatioFrameLayout.RESIZE_MODE_FIT -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                                        AspectRatioFrameLayout.RESIZE_MODE_ZOOM -> AspectRatioFrameLayout.RESIZE_MODE_FILL
                                        else -> AspectRatioFrameLayout.RESIZE_MODE_FIT
                                    }
                                },
                            )
                        }
                    }
                }

                // Центральные кнопки управления (назад / плей-пауза / вперёд)
                Row(
                    modifier = Modifier.align(Alignment.Center),
                    horizontalArrangement = Arrangement.spacedBy(32.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    var rewFocused by remember { mutableStateOf(false) }
                    IconButton(
                        onClick = {
                            touchHud()
                            val next = (positionMs - stepMs).coerceAtLeast(0L)
                            player.seekTo(next)
                            positionMs = next
                        },
                        modifier = Modifier
                            .size(50.dp)
                            .clip(CircleShape)
                            .background(if (rewFocused) Color(0x5500E5FF) else Color(0x66080C16))
                            .onFocusChanged { rewFocused = it.isFocused }
                            .focusable(),
                    ) {
                        Icon(Icons.Rounded.Replay10, contentDescription = "Назад", tint = Color.White, modifier = Modifier.size(28.dp))
                    }

                    var playFocused by remember { mutableStateOf(false) }
                    IconButton(
                        onClick = {
                            touchHud()
                            if (player.isPlaying) player.pause() else player.play()
                        },
                        modifier = Modifier
                            .size(72.dp)
                            .clip(CircleShape)
                            .background(
                                Brush.linearGradient(
                                    listOf(
                                        Color(if (playFocused) 0xCC00E5FF else 0x8811192A),
                                        Color(if (playFocused) 0xCC00FF9D else 0x880B101D),
                                    )
                                )
                            )
                            .border(1.5.dp, NeonColors.Cyan.copy(alpha = 0.8f), CircleShape)
                            .onFocusChanged { playFocused = it.isFocused }
                            .focusable(),
                    ) {
                        Icon(
                            if (isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                            contentDescription = if (isPlaying) "Пауза" else "Смотреть",
                            tint = Color.White,
                            modifier = Modifier.size(38.dp),
                        )
                    }

                    var fwdFocused by remember { mutableStateOf(false) }
                    IconButton(
                        onClick = {
                            touchHud()
                            val next = (positionMs + stepMs).coerceAtMost(durationMs)
                            player.seekTo(next)
                            positionMs = next
                        },
                        modifier = Modifier
                            .size(50.dp)
                            .clip(CircleShape)
                            .background(if (fwdFocused) Color(0x5500E5FF) else Color(0x66080C16))
                            .onFocusChanged { fwdFocused = it.isFocused }
                            .focusable(),
                    ) {
                        Icon(Icons.Rounded.Forward10, contentDescription = "Вперёд", tint = Color.White, modifier = Modifier.size(28.dp))
                    }
                }

                // Нижний градиентный scrim + тонкая современная шкала и панель действий
                Column(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .background(
                            Brush.verticalGradient(
                                listOf(Color.Transparent, Color(0x8804070E), Color(0xE604070E))
                            )
                        )
                        .padding(horizontal = 20.dp, vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    // Временная шкала + время
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = formatDuration(positionMs),
                            color = Color.White,
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Medium,
                        )
                        Text(
                            text = "${formatDuration(durationMs)} (−${formatDuration((durationMs - positionMs).coerceAtLeast(0L))})",
                            color = Color(0xAAFFFFFF),
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace,
                        )
                    }

                    ModernCinemaSeekBar(
                        positionMs = positionMs,
                        bufferedMs = bufferedMs,
                        durationMs = durationMs,
                        onSeek = { targetMs ->
                            touchHud()
                            positionMs = targetMs
                            player.seekTo(targetMs)
                        },
                    )

                    // Нижняя строка опций: скорость, дорожка, субтитры, полный экран
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            PlayerChipButton(
                                icon = Icons.Rounded.Speed,
                                label = "${playbackSpeed}x",
                                isActive = playbackSpeed != 1.0f,
                                onClick = {
                                    touchHud()
                                    val speeds = listOf(1.0f, 1.25f, 1.5f, 2.0f, 0.75f)
                                    val next = speeds[(speeds.indexOf(playbackSpeed) + 1) % speeds.size]
                                    playbackSpeed = next
                                    player.setPlaybackSpeed(next)
                                },
                            )

                            if (currentPlayback.audioStreams.size > 1) {
                                val currentAudio = currentPlayback.audioStreams.getOrNull(audioTrackIndex)
                                val audioLabel = currentAudio?.language?.uppercase() ?: "Дорожка ${audioTrackIndex + 1}"
                                PlayerChipButton(
                                    icon = Icons.Rounded.Audiotrack,
                                    label = audioLabel,
                                    onClick = {
                                        touchHud()
                                        audioTrackIndex = (audioTrackIndex + 1) % currentPlayback.audioStreams.size
                                        val lang = currentPlayback.audioStreams.getOrNull(audioTrackIndex)?.language
                                        if (!lang.isNullOrBlank()) {
                                            player.trackSelectionParameters = player.trackSelectionParameters
                                                .buildUpon()
                                                .setPreferredAudioLanguage(lang)
                                                .build()
                                        }
                                    },
                                )
                            }

                            PlayerChipButton(
                                icon = Icons.Rounded.Subtitles,
                                label = if (subtitlesOn) "Субтитры" else "Субтитры выкл",
                                isActive = subtitlesOn,
                                onClick = {
                                    touchHud()
                                    subtitlesOn = !subtitlesOn
                                    player.trackSelectionParameters = player.trackSelectionParameters
                                        .buildUpon()
                                        .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, !subtitlesOn)
                                        .build()
                                },
                            )
                        }

                        // Кнопка «На весь экран»
                        var fsFocused by remember { mutableStateOf(false) }
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (fsFocused) Color(0x4400E5FF) else Color(0x44FFFFFF))
                                .border(
                                    1.dp,
                                    if (isFullscreenLocked || isLandscape) NeonColors.Cyan else Color(0x33FFFFFF),
                                    RoundedCornerShape(12.dp),
                                )
                                .onFocusChanged { fsFocused = it.isFocused }
                                .focusable()
                                .clickable { toggleFullscreen() }
                                .padding(horizontal = 12.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            Icon(
                                imageVector = if (isFullscreenLocked || isLandscape) Icons.Rounded.FullscreenExit else Icons.Rounded.Fullscreen,
                                contentDescription = "На весь экран",
                                tint = if (isFullscreenLocked || isLandscape) NeonColors.Cyan else Color.White,
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = if (isFullscreenLocked || isLandscape) "Обычный" else "На весь экран",
                                color = Color.White,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ModernCinemaSeekBar(
    positionMs: Long,
    bufferedMs: Long,
    durationMs: Long,
    onSeek: (Long) -> Unit,
) {
    val safeDur = durationMs.coerceAtLeast(1L)
    val fraction = (positionMs.toFloat() / safeDur.toFloat()).coerceIn(0f, 1f)
    val bufferedFraction = (bufferedMs.toFloat() / safeDur.toFloat()).coerceIn(fraction, 1f)
    val density = LocalDensity.current

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxWidth()
            .height(28.dp)
            .pointerInput(safeDur) {
                detectTapGestures { offset ->
                    val pct = (offset.x / size.width.toFloat()).coerceIn(0f, 1f)
                    onSeek((pct * safeDur).toLong())
                }
            }
            .pointerInput(safeDur) {
                detectHorizontalDragGestures { change, _ ->
                    change.consume()
                    val pct = (change.position.x / size.width.toFloat()).coerceIn(0f, 1f)
                    onSeek((pct * safeDur).toLong())
                }
            },
        contentAlignment = Alignment.CenterStart,
    ) {
        val totalWidthPx = with(density) { maxWidth.toPx() }
        val thumbSizePx = with(density) { 14.dp.toPx() }
        val thumbOffsetX = ((totalWidthPx - thumbSizePx) * fraction).roundToInt().coerceAtLeast(0)

        // Фон трека
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(4.dp)
                .clip(RoundedCornerShape(2.dp))
                .background(Color(0x3DFFFFFF)),
        )
        // Буфер
        Box(
            modifier = Modifier
                .fillMaxWidth(bufferedFraction)
                .height(4.dp)
                .clip(RoundedCornerShape(2.dp))
                .background(Color(0x55FFFFFF)),
        )
        // Активная полоса прогресса
        Box(
            modifier = Modifier
                .fillMaxWidth(fraction)
                .height(4.dp)
                .clip(RoundedCornerShape(2.dp))
                .background(Brush.horizontalGradient(listOf(NeonColors.Cyan, NeonColors.Emerald))),
        )
        // Точка-ползунок
        Box(
            modifier = Modifier
                .offset { IntOffset(thumbOffsetX, 0) }
                .size(14.dp)
                .clip(CircleShape)
                .background(Color.White)
                .border(2.dp, NeonColors.Cyan, CircleShape),
        )
    }
}

@Composable
private fun PlayerChipButton(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    isActive: Boolean = false,
    onClick: () -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(12.dp))
            .background(if (focused || isActive) Color(0x3300E5FF) else Color(0x33FFFFFF))
            .border(
                width = 1.dp,
                color = if (isActive || focused) NeonColors.Cyan else Color(0x28FFFFFF),
                shape = RoundedCornerShape(12.dp),
            )
            .onFocusChanged { focused = it.isFocused }
            .focusable()
            .clickable { onClick() }
            .padding(horizontal = 10.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = label,
            tint = if (isActive) NeonColors.Cyan else Color.White,
            modifier = Modifier.size(16.dp),
        )
        Text(
            text = label,
            color = Color.White,
            fontSize = 12.sp,
            fontWeight = FontWeight.Medium,
        )
    }
}

private fun formatDuration(ms: Long): String {
    val totalSec = (ms / 1000L).coerceAtLeast(0L)
    val h = totalSec / 3600
    val m = (totalSec % 3600) / 60
    val s = totalSec % 60
    return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
}
