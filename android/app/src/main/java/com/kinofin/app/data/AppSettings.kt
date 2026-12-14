package com.kinofin.app.data

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class AppSettings(
    // Воспроизведение видео
    val videoQuality: String = "direct", // direct, 4k, 1080p, 720p, 480p
    val playbackMethod: String = "direct_play", // direct_play, direct_stream, transcode
    val autoPlayNextEpisode: Boolean = true,
    val skipIntroMode: String = "button", // button, auto, off
    val videoAspectRatio: String = "contain", // contain, cover, fill
    val seekStepSec: Int = 10,
    val hardwareAcceleration: Boolean = true,

    // Звук и субтитры
    val preferredAudioLang: String = "rus",
    val preferredSubLang: String = "rus",
    val subtitleMode: String = "default", // default, always, forced, none
    val subtitleSize: String = "normal", // small, normal, large, xlarge
    val audioChannels: String = "auto", // auto, stereo, surround51
    val audioNormalization: Boolean = false,

    // Музыкальный плеер
    val musicQuality: String = "lossless", // lossless, high, balanced
    val gaplessPlayback: Boolean = true,
    val crossfadeSec: Int = 2,

    // Интерфейс и экран
    val isLightTheme: Boolean = false,
    val enableShaderBackground: Boolean = true,
    val showRatings: Boolean = true,
    val showWatchedMarks: Boolean = true,
    val startupTab: String = "home",

    // Сеть и автопоиск
    val autoDiscoverOnStartup: Boolean = true,
    val preferHttps: Boolean = true,
)

class SettingsRepository(context: Context) {
    private val prefs = context.getSharedPreferences("kinofin_settings", Context.MODE_PRIVATE)
    private val _settings = MutableStateFlow(load())
    val settings: StateFlow<AppSettings> = _settings.asStateFlow()

    private fun load(): AppSettings = AppSettings(
        videoQuality = prefs.getString("videoQuality", "direct") ?: "direct",
        playbackMethod = prefs.getString("playbackMethod", "direct_play") ?: "direct_play",
        autoPlayNextEpisode = prefs.getBoolean("autoPlayNextEpisode", true),
        skipIntroMode = prefs.getString("skipIntroMode", "button") ?: "button",
        videoAspectRatio = prefs.getString("videoAspectRatio", "contain") ?: "contain",
        seekStepSec = prefs.getInt("seekStepSec", 10),
        hardwareAcceleration = prefs.getBoolean("hardwareAcceleration", true),
        preferredAudioLang = prefs.getString("preferredAudioLang", "rus") ?: "rus",
        preferredSubLang = prefs.getString("preferredSubLang", "rus") ?: "rus",
        subtitleMode = prefs.getString("subtitleMode", "default") ?: "default",
        subtitleSize = prefs.getString("subtitleSize", "normal") ?: "normal",
        audioChannels = prefs.getString("audioChannels", "auto") ?: "auto",
        audioNormalization = prefs.getBoolean("audioNormalization", false),
        musicQuality = prefs.getString("musicQuality", "lossless") ?: "lossless",
        gaplessPlayback = prefs.getBoolean("gaplessPlayback", true),
        crossfadeSec = prefs.getInt("crossfadeSec", 2),
        isLightTheme = prefs.getBoolean("isLightTheme", false),
        enableShaderBackground = prefs.getBoolean("enableShaderBackground", true),
        showRatings = prefs.getBoolean("showRatings", true),
        showWatchedMarks = prefs.getBoolean("showWatchedMarks", true),
        startupTab = prefs.getString("startupTab", "home") ?: "home",
        autoDiscoverOnStartup = prefs.getBoolean("autoDiscoverOnStartup", true),
        preferHttps = prefs.getBoolean("preferHttps", true),
    )

    fun update(transform: (AppSettings) -> AppSettings) {
        val next = transform(_settings.value)
        _settings.value = next
        prefs.edit().apply {
            putString("videoQuality", next.videoQuality)
            putString("playbackMethod", next.playbackMethod)
            putBoolean("autoPlayNextEpisode", next.autoPlayNextEpisode)
            putString("skipIntroMode", next.skipIntroMode)
            putString("videoAspectRatio", next.videoAspectRatio)
            putInt("seekStepSec", next.seekStepSec)
            putBoolean("hardwareAcceleration", next.hardwareAcceleration)
            putString("preferredAudioLang", next.preferredAudioLang)
            putString("preferredSubLang", next.preferredSubLang)
            putString("subtitleMode", next.subtitleMode)
            putString("subtitleSize", next.subtitleSize)
            putString("audioChannels", next.audioChannels)
            putBoolean("audioNormalization", next.audioNormalization)
            putString("musicQuality", next.musicQuality)
            putBoolean("gaplessPlayback", next.gaplessPlayback)
            putInt("crossfadeSec", next.crossfadeSec)
            putBoolean("isLightTheme", next.isLightTheme)
            putBoolean("enableShaderBackground", next.enableShaderBackground)
            putBoolean("showRatings", next.showRatings)
            putBoolean("showWatchedMarks", next.showWatchedMarks)
            putString("startupTab", next.startupTab)
            putBoolean("autoDiscoverOnStartup", next.autoDiscoverOnStartup)
            putBoolean("preferHttps", next.preferHttps)
        }.apply()
    }

    fun saveSession(session: JellyfinSession) {
        prefs.edit()
            .putString("session_serverUrl", session.serverUrl)
            .putString("session_serverName", session.serverName)
            .putString("session_userId", session.userId)
            .putString("session_username", session.username)
            .putString("session_accessToken", session.accessToken)
            .apply()
    }

    fun loadSession(): JellyfinSession? {
        val url = prefs.getString("session_serverUrl", null) ?: return null
        val userId = prefs.getString("session_userId", null) ?: return null
        val token = prefs.getString("session_accessToken", null) ?: return null
        if (url.isBlank() || userId.isBlank() || token.isBlank()) return null
        return JellyfinSession(
            serverUrl = url,
            serverName = prefs.getString("session_serverName", "Jellyfin") ?: "Jellyfin",
            userId = userId,
            username = prefs.getString("session_username", "") ?: "",
            accessToken = token,
        )
    }

    fun clearSession() {
        prefs.edit()
            .remove("session_serverUrl")
            .remove("session_serverName")
            .remove("session_userId")
            .remove("session_username")
            .remove("session_accessToken")
            .apply()
    }
}
