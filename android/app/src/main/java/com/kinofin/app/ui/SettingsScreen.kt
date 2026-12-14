package com.kinofin.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kinofin.app.data.AppSettings
import com.kinofin.app.data.DiscoveredJellyfinServer
import com.kinofin.app.ui.theme.NeonColors
import com.kinofin.app.ui.theme.glassNeonSurface

@Composable
fun SettingsScreen(
    settings: AppSettings,
    discoveredServers: List<DiscoveredJellyfinServer>,
    isScanning: Boolean,
    isTvMode: Boolean,
    onScanServers: () -> Unit,
    onSelectDiscoveredServer: (DiscoveredJellyfinServer) -> Unit,
    onUpdateSettings: ((AppSettings) -> AppSettings) -> Unit,
    onLogout: (() -> Unit)? = null,
) {
    val hPad = if (isTvMode) 36.dp else 16.dp

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = hPad, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Text(
                text = "Настройки Jellyfin",
                color = Color.White,
                fontSize = if (isTvMode) 26.sp else 20.sp,
                fontWeight = FontWeight.Bold,
            )
        }

        // Автопоиск серверов Jellyfin (UDP 7359)
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .glassNeonSurface(18.dp, isFocused = isScanning)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Автопоиск сервера (UDP 7359)", color = Color.White, fontWeight = FontWeight.SemiBold)
                        Text(
                            text = if (isScanning) "Сканирование локальной сети..." else "Найдено серверов: ${discoveredServers.size}",
                            color = Color(0xFFB4C0D4),
                            fontSize = 12.sp,
                        )
                    }
                    Button(
                        onClick = onScanServers,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = NeonColors.Cyan,
                            contentColor = Color(0xFF051017),
                        ),
                    ) {
                        Text(if (isScanning) "Поиск..." else "Найти", fontWeight = FontWeight.SemiBold)
                    }
                }

                discoveredServers.forEach { srv ->
                    var focused by remember { mutableStateOf(false) }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .glassNeonSurface(12.dp, isFocused = focused)
                            .onFocusChanged { focused = it.isFocused }
                            .focusable()
                            .clickable { onSelectDiscoveredServer(srv) }
                            .padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(srv.name, color = Color.White, fontWeight = FontWeight.Medium)
                        Text(srv.address, color = NeonColors.Emerald, fontSize = 12.sp)
                    }
                }
            }
        }

        // Качество видео
        item {
            SettingsChoiceCard(
                title = "Качество видеопотока",
                options = listOf("direct" to "Оригинал", "1080p" to "1080p", "720p" to "720p", "480p" to "480p"),
                selected = settings.videoQuality,
                onSelect = { v -> onUpdateSettings { it.copy(videoQuality = v) } },
            )
        }

        item {
            SettingsToggleCard(
                title = "Автозапуск следующей серии",
                subtitle = "Переключаться на следующий эпизод автоматически",
                checked = settings.autoPlayNextEpisode,
                onCheckedChange = { v -> onUpdateSettings { it.copy(autoPlayNextEpisode = v) } },
            )
        }
        item {
            SettingsToggleCard(
                title = "Аппаратное ускорение декодера",
                subtitle = "MediaCodec для 4K HEVC и AV1",
                checked = settings.hardwareAcceleration,
                onCheckedChange = { v -> onUpdateSettings { it.copy(hardwareAcceleration = v) } },
            )
        }
        item {
            SettingsToggleCard(
                title = "Выравнивание громкости (Night Mode)",
                subtitle = "Сглаживание перепадов громкости в фильмах",
                checked = settings.audioNormalization,
                onCheckedChange = { v -> onUpdateSettings { it.copy(audioNormalization = v) } },
            )
        }
        item {
            SettingsToggleCard(
                title = "Бесшовная музыка (Gapless)",
                subtitle = "Воспроизводить все треки подряд без пауз",
                checked = settings.gaplessPlayback,
                onCheckedChange = { v -> onUpdateSettings { it.copy(gaplessPlayback = v) } },
            )
        }

        // Кроссфейд
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .glassNeonSurface(16.dp)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text("Кроссфейд между треками: ${settings.crossfadeSec} сек", color = Color.White, fontWeight = FontWeight.Medium)
                Slider(
                    value = settings.crossfadeSec.toFloat(),
                    onValueChange = { v -> onUpdateSettings { it.copy(crossfadeSec = v.toInt()) } },
                    valueRange = 0f..8f,
                    steps = 3,
                    colors = SliderDefaults.colors(thumbColor = NeonColors.Cyan, activeTrackColor = NeonColors.Cyan),
                )
            }
        }

        item {
            SettingsToggleCard(
                title = "Светлая тема Liquid Wave",
                subtitle = "Переключает светлую/тёмную палитру шейдера",
                checked = settings.isLightTheme,
                onCheckedChange = { v -> onUpdateSettings { it.copy(isLightTheme = v) } },
            )
        }
        item {
            SettingsToggleCard(
                title = "Живой шейдерный фон",
                subtitle = "Анимация LiquidWaveBackgroundView на главном экране",
                checked = settings.enableShaderBackground,
                onCheckedChange = { v -> onUpdateSettings { it.copy(enableShaderBackground = v) } },
            )
        }
        item {
            SettingsToggleCard(
                title = "Автопоиск сервера при запуске",
                subtitle = "Автоматически находить Jellyfin в Wi-Fi / LAN при старте",
                checked = settings.autoDiscoverOnStartup,
                onCheckedChange = { v -> onUpdateSettings { it.copy(autoDiscoverOnStartup = v) } },
            )
        }

        if (onLogout != null) {
            item {
                Button(
                    onClick = onLogout,
                    modifier = Modifier.fillMaxWidth().padding(top = 6.dp, bottom = 18.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color(0xFFFF2E63),
                        contentColor = Color.White,
                    ),
                ) {
                    Text("Выйти из сервера", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun SettingsChoiceCard(
    title: String,
    options: List<Pair<String, String>>,
    selected: String,
    onSelect: (String) -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .glassNeonSurface(16.dp)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(title, color = Color.White, fontWeight = FontWeight.Medium, fontSize = 15.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            options.forEach { (key, label) ->
                val active = selected == key
                var focused by remember { mutableStateOf(false) }
                Button(
                    onClick = { onSelect(key) },
                    modifier = Modifier
                        .glassNeonSurface(10.dp, isFocused = focused || active)
                        .onFocusChanged { focused = it.isFocused }
                        .focusable(),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (active) NeonColors.Cyan else Color(0x33FFFFFF),
                        contentColor = if (active) Color(0xFF051017) else Color.White,
                    ),
                ) {
                    Text(label, fontSize = 12.sp, fontWeight = if (active) FontWeight.Bold else FontWeight.Normal)
                }
            }
        }
    }
}

@Composable
private fun SettingsToggleCard(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .glassNeonSurface(16.dp, isFocused = focused)
            .onFocusChanged { focused = it.isFocused }
            .focusable()
            .clickable { onCheckedChange(!checked) }
            .padding(horizontal = 16.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, color = Color.White, fontWeight = FontWeight.Medium, fontSize = 15.sp)
            Text(subtitle, color = Color(0xFF9EB0C8), fontSize = 12.sp)
        }
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = Color(0xFF051017),
                checkedTrackColor = NeonColors.Cyan,
            ),
        )
    }
}
