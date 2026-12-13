package com.kinofin.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.PlaylistPlay
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.RepeatOne
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.media3.common.Player
import com.kinofin.app.player.EqPreset
import com.kinofin.app.player.MusicPlayerUiState
import com.kinofin.app.ui.theme.LiquidWaveBackground
import com.kinofin.app.ui.theme.NeonColors
import com.kinofin.app.ui.theme.glassNeonSurface

@Composable
fun MusicPlayerScreen(
    state: MusicPlayerUiState,
    isTvMode: Boolean,
    isLightTheme: Boolean = false,
    enableShaderBackground: Boolean = true,
    onPlayAllSequential: () -> Unit,
    onTogglePlayPause: () -> Unit,
    onNext: () -> Unit,
    onPrevious: () -> Unit,
    onSeek: (Long) -> Unit,
    onJumpToTrack: (Int) -> Unit,
    onToggleShuffle: () -> Unit,
    onCycleRepeat: () -> Unit,
    onSelectEqPreset: (EqPreset) -> Unit,
    onChangeEqBand: (Int, Int) -> Unit,
    onChangeSpeed: (Float) -> Unit,
    onSetSleepTimer: (Int) -> Unit,
) {
    var showSettings by remember { mutableStateOf(false) }

    val horizontalPadding = if (isTvMode) 36.dp else 16.dp

    Box(modifier = Modifier.fillMaxSize()) {
        if (enableShaderBackground) {
            LiquidWaveBackground(isLightTheme = isLightTheme)
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = horizontalPadding, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
        // Верхняя панель: заголовок и кнопка «Слушать все треки подряд» + Настройки
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text(
                    text = "Музыкальный плеер",
                    color = Color.White,
                    fontSize = if (isTvMode) 26.sp else 20.sp,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    text = "Непрерывная очередь: ${state.queue.size} треков",
                    color = Color(0xFFB4C0D4),
                    fontSize = 13.sp,
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = onPlayAllSequential,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = NeonColors.Cyan,
                        contentColor = Color(0xFF051017),
                    ),
                ) {
                    Icon(Icons.Rounded.PlaylistPlay, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Все подряд", fontWeight = FontWeight.SemiBold)
                }

                var settingsFocused by remember { mutableStateOf(false) }
                Box(
                    modifier = Modifier
                        .glassNeonSurface(12.dp, isFocused = settingsFocused || showSettings)
                        .onFocusChanged { settingsFocused = it.isFocused }
                        .focusable()
                        .clickable { showSettings = !showSettings }
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            Icons.Rounded.Tune,
                            contentDescription = "Настройки звука",
                            tint = if (showSettings) NeonColors.Cyan else Color.White,
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(Modifier.width(6.dp))
                        Text("Настройки", color = Color.White, fontSize = 13.sp)
                    }
                }
            }
        }

        // Адаптивная сетка: на ТВ — две колонки (плеер слева, очередь/настройки справа), на телефоне — вертикально
        if (isTvMode) {
            Row(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(24.dp),
            ) {
                PlayerDeckCard(
                    state = state,
                    modifier = Modifier.weight(1.05f),
                    onTogglePlayPause = onTogglePlayPause,
                    onNext = onNext,
                    onPrevious = onPrevious,
                    onSeek = onSeek,
                    onToggleShuffle = onToggleShuffle,
                    onCycleRepeat = onCycleRepeat,
                )

                Box(modifier = Modifier.weight(1f)) {
                    if (showSettings) {
                        AudioSettingsPanel(
                            state = state,
                            onSelectEqPreset = onSelectEqPreset,
                            onChangeEqBand = onChangeEqBand,
                            onChangeSpeed = onChangeSpeed,
                            onSetSleepTimer = onSetSleepTimer,
                        )
                    } else {
                        TrackQueueList(
                            state = state,
                            onJumpToTrack = onJumpToTrack,
                        )
                    }
                }
            }
        } else {
            PlayerDeckCard(
                state = state,
                modifier = Modifier.fillMaxWidth(),
                onTogglePlayPause = onTogglePlayPause,
                onNext = onNext,
                onPrevious = onPrevious,
                onSeek = onSeek,
                onToggleShuffle = onToggleShuffle,
                onCycleRepeat = onCycleRepeat,
            )

            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                if (showSettings) {
                    AudioSettingsPanel(
                        state = state,
                        onSelectEqPreset = onSelectEqPreset,
                        onChangeEqBand = onChangeEqBand,
                        onChangeSpeed = onChangeSpeed,
                        onSetSleepTimer = onSetSleepTimer,
                    )
                } else {
                    TrackQueueList(
                        state = state,
                        onJumpToTrack = onJumpToTrack,
                    )
                }
            }
        }
        }
    }
}

@Composable
private fun PlayerDeckCard(
    state: MusicPlayerUiState,
    modifier: Modifier = Modifier,
    onTogglePlayPause: () -> Unit,
    onNext: () -> Unit,
    onPrevious: () -> Unit,
    onSeek: (Long) -> Unit,
    onToggleShuffle: () -> Unit,
    onCycleRepeat: () -> Unit,
) {
    val track = state.currentTrack
    Column(
        modifier = modifier
            .glassNeonSurface(cornerRadius = 22.dp, isFocused = state.isPlaying)
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Text(
            text = track?.title ?: "Выберите трек или нажмите «Все подряд»",
            color = Color.White,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            text = if (track != null) "${track.artistDisplay} · ${track.album}" else "Очередь пуста",
            color = NeonColors.Cyan,
            fontSize = 14.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )

        val maxDur = state.durationMs.coerceAtLeast(1L).toFloat()
        Slider(
            value = state.positionMs.toFloat().coerceIn(0f, maxDur),
            onValueChange = { onSeek(it.toLong()) },
            valueRange = 0f..maxDur,
            colors = SliderDefaults.colors(
                thumbColor = NeonColors.Cyan,
                activeTrackColor = NeonColors.Cyan,
                inactiveTrackColor = Color(0x33FFFFFF),
            ),
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onToggleShuffle) {
                Icon(
                    Icons.Rounded.Shuffle,
                    contentDescription = "Перемешать",
                    tint = if (state.shuffleEnabled) NeonColors.Emerald else Color(0x99FFFFFF),
                )
            }
            IconButton(onClick = onPrevious) {
                Icon(Icons.Rounded.SkipPrevious, contentDescription = "Предыдущий", tint = Color.White)
            }
            IconButton(
                onClick = onTogglePlayPause,
                modifier = Modifier
                    .size(58.dp)
                    .clip(CircleShape)
                    .glassNeonSurface(30.dp, isFocused = true, accentColor = NeonColors.Emerald),
            ) {
                Icon(
                    if (state.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                    contentDescription = if (state.isPlaying) "Пауза" else "Играть",
                    tint = NeonColors.Cyan,
                    modifier = Modifier.size(30.dp),
                )
            }
            IconButton(onClick = onNext) {
                Icon(Icons.Rounded.SkipNext, contentDescription = "Следующий", tint = Color.White)
            }
            IconButton(onClick = onCycleRepeat) {
                Icon(
                    if (state.repeatMode == Player.REPEAT_MODE_ONE) Icons.Rounded.RepeatOne else Icons.Rounded.Repeat,
                    contentDescription = "Повтор",
                    tint = if (state.repeatMode != Player.REPEAT_MODE_OFF) NeonColors.Cyan else Color(0x99FFFFFF),
                )
            }
        }
    }
}

@Composable
private fun TrackQueueList(
    state: MusicPlayerUiState,
    onJumpToTrack: (Int) -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .glassNeonSurface(20.dp)
            .padding(16.dp),
    ) {
        Text(
            text = "Очередь треков подряд",
            color = Color.White,
            fontWeight = FontWeight.SemiBold,
            fontSize = 15.sp,
            modifier = Modifier.padding(bottom = 10.dp),
        )
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            itemsIndexed(state.queue) { index, track ->
                val isCurrent = index == state.currentIndex
                var focused by remember { mutableStateOf(false) }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .glassNeonSurface(14.dp, isFocused = focused || isCurrent)
                        .onFocusChanged { focused = it.isFocused }
                        .focusable()
                        .clickable { onJumpToTrack(index) }
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "${index + 1}. ${track.title}",
                            color = if (isCurrent) NeonColors.Cyan else Color.White,
                            fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = track.artistDisplay,
                            color = Color(0xFF9EB0C8),
                            fontSize = 12.sp,
                            maxLines = 1,
                        )
                    }
                    Text(
                        text = formatMs(track.durationMs),
                        color = Color(0xFF9EB0C8),
                        fontSize = 12.sp,
                    )
                }
            }
        }
    }
}

@Composable
private fun AudioSettingsPanel(
    state: MusicPlayerUiState,
    onSelectEqPreset: (EqPreset) -> Unit,
    onChangeEqBand: (Int, Int) -> Unit,
    onChangeSpeed: (Float) -> Unit,
    onSetSleepTimer: (Int) -> Unit,
) {
    val freqLabels = listOf("60 Гц", "230 Гц", "910 Гц", "3.6 кГц", "14 кГц")
    Column(
        modifier = Modifier
            .fillMaxSize()
            .glassNeonSurface(20.dp)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Эквалайзер и настройки звука", color = Color.White, fontWeight = FontWeight.SemiBold)

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            EqPreset.entries.forEach { preset ->
                val selected = state.eqPreset == preset
                Box(
                    modifier = Modifier
                        .glassNeonSurface(10.dp, isFocused = selected)
                        .clickable { onSelectEqPreset(preset) }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                ) {
                    Text(preset.label, color = if (selected) NeonColors.Cyan else Color.White, fontSize = 12.sp)
                }
            }
        }

        state.eqBandsDb.forEachIndexed { idx, db ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(freqLabels.getOrElse(idx) { "" }, color = Color(0xFFB4C0D4), fontSize = 12.sp, modifier = Modifier.width(64.dp))
                Slider(
                    value = db.toFloat(),
                    onValueChange = { onChangeEqBand(idx, it.toInt()) },
                    valueRange = -12f..12f,
                    modifier = Modifier.weight(1f),
                    colors = SliderDefaults.colors(thumbColor = NeonColors.Emerald, activeTrackColor = NeonColors.Cyan),
                )
                Text("${if (db > 0) "+" else ""}$db дБ", color = Color.White, fontSize = 12.sp, modifier = Modifier.width(48.dp))
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Скорость:", color = Color(0xFFB4C0D4), fontSize = 12.sp)
            listOf(0.85f, 1.0f, 1.15f, 1.25f).forEach { spd ->
                Box(
                    modifier = Modifier
                        .glassNeonSurface(10.dp, isFocused = state.playbackSpeed == spd)
                        .clickable { onChangeSpeed(spd) }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                ) {
                    Text("${spd}x", color = Color.White, fontSize = 12.sp)
                }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Таймер сна:", color = Color(0xFFB4C0D4), fontSize = 12.sp)
            listOf(0, 15, 30, 60).forEach { mins ->
                Box(
                    modifier = Modifier
                        .glassNeonSurface(10.dp)
                        .clickable { onSetSleepTimer(mins) }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                ) {
                    Text(if (mins == 0) "Выкл" else "$mins м", color = Color.White, fontSize = 12.sp)
                }
            }
        }
    }
}

private fun formatMs(ms: Long): String {
    val sec = (ms / 1000L).coerceAtLeast(0L)
    return "%02d:%02d".format(sec / 60, sec % 60)
}
