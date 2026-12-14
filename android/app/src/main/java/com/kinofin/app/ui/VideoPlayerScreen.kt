package com.kinofin.app.ui

import android.graphics.Color as AndroidColor
import android.view.ViewGroup
import androidx.annotation.OptIn
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Forward10
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Replay10
import androidx.compose.material.icons.rounded.Subtitles
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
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
import com.kinofin.app.ui.theme.LiquidWaveBackground
import com.kinofin.app.ui.theme.NeonColors
import com.kinofin.app.ui.theme.glassNeonSurface
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Видеоплеер «Джеллик» для телефона и Android TV
 * с поддержкой PlaybackInfo, продолжения с места остановки и отчёта прогресса на сервер.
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
    val scope = rememberCoroutineScope()

    var playback by remember(item.id) { mutableStateOf<ResolvedVideoPlayback?>(null) }
    var loadError by remember(item.id) { mutableStateOf<String?>(null) }
    var showControls by remember { mutableStateOf(true) }
    var isPlaying by remember { mutableStateOf(true) }
    var positionMs by remember { mutableLongStateOf(item.resumePositionMs) }
    var durationMs by remember { mutableLongStateOf(item.durationMs.coerceAtLeast(1L)) }
    var subtitlesOn by remember { mutableStateOf(settings.subtitleMode != "none") }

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
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            if (settings.enableShaderBackground) {
                LiquidWaveBackground(isLightTheme = settings.isLightTheme)
            }
            if (loadError != null) {
                Column(
                    modifier = Modifier
                        .padding(24.dp)
                        .glassNeonSurface(20.dp)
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
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    CircularProgressIndicator(color = NeonColors.Cyan)
                    Text("Подготовка видеопотока...", color = Color.White, fontSize = 14.sp)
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
            positionMs = player.currentPosition.coerceAtLeast(0L)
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
            delay(500L)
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

    val displayTitle = if (item.type == "Episode" && !item.seriesName.isNullOrBlank()) {
        "${item.seriesName} · ${item.name}"
    } else {
        item.name
    }
    val stepMs = settings.seekStepSec.coerceAtLeast(5) * 1000L

    Box(
        modifier = Modifier
            .fillMaxSize()
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
            ) { showControls = !showControls },
    ) {
        if (settings.enableShaderBackground) {
            LiquidWaveBackground(isLightTheme = settings.isLightTheme)
        }

        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                PlayerView(ctx).apply {
                    useController = false
                    resizeMode = when (settings.videoAspectRatio) {
                        "cover" -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                        "fill" -> AspectRatioFrameLayout.RESIZE_MODE_FILL
                        else -> AspectRatioFrameLayout.RESIZE_MODE_FIT
                    }
                    setShutterBackgroundColor(AndroidColor.TRANSPARENT)
                    setBackgroundColor(AndroidColor.TRANSPARENT)
                    layoutParams = ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT,
                    )
                    this.player = player
                }
            },
            update = { it.player = player },
        )

        if (loadError != null) {
            Column(
                modifier = Modifier
                    .align(Alignment.Center)
                    .padding(24.dp)
                    .glassNeonSurface(20.dp)
                    .padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(loadError.orEmpty(), color = NeonColors.Magenta, fontSize = 13.sp)
                Button(onClick = onClose) { Text("Закрыть") }
            }
        }

        if (showControls) {
            Row(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .fillMaxWidth()
                    .padding(16.dp)
                    .glassNeonSurface(18.dp)
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (currentPlayback.isDirectPlay) "Джеллик · Direct Play" else "Джеллик · Транскодирование",
                        color = NeonColors.Cyan,
                        fontSize = 11.sp,
                    )
                    Text(
                        text = displayTitle,
                        color = Color.White,
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                var closeFocused by remember { mutableStateOf(false) }
                IconButton(
                    onClick = onClose,
                    modifier = Modifier
                        .glassNeonSurface(12.dp, isFocused = closeFocused)
                        .onFocusChanged { closeFocused = it.isFocused }
                        .focusable(),
                ) {
                    Icon(Icons.Rounded.Close, contentDescription = "Закрыть", tint = Color.White)
                }
            }

            Column(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .padding(16.dp)
                    .glassNeonSurface(22.dp)
                    .padding(horizontal = 18.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Slider(
                    value = positionMs.toFloat().coerceIn(0f, durationMs.toFloat()),
                    onValueChange = { player.seekTo(it.toLong()) },
                    valueRange = 0f..durationMs.toFloat(),
                    colors = SliderDefaults.colors(
                        thumbColor = NeonColors.Cyan,
                        activeTrackColor = NeonColors.Cyan,
                        inactiveTrackColor = Color(0x33FFFFFF),
                    ),
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(formatDuration(positionMs), color = Color(0xFFB4C0D4), fontSize = 12.sp)
                    Text(formatDuration(durationMs), color = Color(0xFFB4C0D4), fontSize = 12.sp)
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        IconButton(onClick = { player.seekTo((positionMs - stepMs).coerceAtLeast(0L)) }) {
                            Icon(Icons.Rounded.Replay10, contentDescription = "Назад", tint = Color.White)
                        }

                        IconButton(
                            onClick = { if (player.isPlaying) player.pause() else player.play() },
                            modifier = Modifier
                                .size(54.dp)
                                .clip(CircleShape)
                                .glassNeonSurface(28.dp, isFocused = true, accentColor = NeonColors.Emerald),
                        ) {
                            Icon(
                                if (isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                contentDescription = if (isPlaying) "Пауза" else "Смотреть",
                                tint = NeonColors.Cyan,
                                modifier = Modifier.size(28.dp),
                            )
                        }

                        IconButton(onClick = { player.seekTo(positionMs + stepMs) }) {
                            Icon(Icons.Rounded.Forward10, contentDescription = "Вперёд", tint = Color.White)
                        }
                    }

                    Row(
                        modifier = Modifier
                            .glassNeonSurface(12.dp, isFocused = subtitlesOn)
                            .clickable {
                                subtitlesOn = !subtitlesOn
                                player.trackSelectionParameters = player.trackSelectionParameters
                                    .buildUpon()
                                    .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, !subtitlesOn)
                                    .build()
                            }
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            Icons.Rounded.Subtitles,
                            contentDescription = "Субтитры",
                            tint = if (subtitlesOn) NeonColors.Cyan else Color.White,
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(if (subtitlesOn) "Субтитры вкл" else "Субтитры выкл", color = Color.White, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

private fun formatDuration(ms: Long): String {
    val totalSec = (ms / 1000L).coerceAtLeast(0L)
    val h = totalSec / 3600
    val m = (totalSec % 3600) / 60
    val s = totalSec % 60
    return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
}
