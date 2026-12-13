package com.kinofin.app.player

import android.content.Intent
import android.media.audiofx.Equalizer
import android.net.Uri
import android.os.Binder
import android.os.IBinder
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import com.kinofin.app.data.JellyfinApiClient
import com.kinofin.app.data.JellyfinSession
import com.kinofin.app.data.JellyfinTrack
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

enum class EqPreset(val label: String, val bandsDb: List<Int>) {
    FLAT("Ровный", listOf(0, 0, 0, 0, 0)),
    BASS("Басы", listOf(6, 4, 0, 1, 2)),
    VOCAL("Вокал", listOf(-2, 1, 5, 4, 1)),
    NEON("Неон", listOf(4, 2, -1, 3, 5)),
    CINEMA("Кино", listOf(5, 3, 1, 2, 4)),
}

data class MusicPlayerUiState(
    val queue: List<JellyfinTrack> = emptyList(),
    val currentIndex: Int = 0,
    val isPlaying: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val shuffleEnabled: Boolean = false,
    val repeatMode: Int = Player.REPEAT_MODE_ALL, // По умолчанию играет всю очередь подряд
    val playbackSpeed: Float = 1.0f,
    val eqPreset: EqPreset = EqPreset.FLAT,
    val eqBandsDb: List<Int> = EqPreset.FLAT.bandsDb,
    val crossfadeSec: Int = 0,
    val sleepTimerRemainingSec: Int = 0,
) {
    val currentTrack: JellyfinTrack? get() = queue.getOrNull(currentIndex)
}

class MusicPlaybackService : MediaSessionService() {

    inner class LocalBinder : Binder() {
        fun getService(): MusicPlaybackService = this@MusicPlaybackService
    }

    private val binder = LocalBinder()
    private val serviceScope = CoroutineScope(Dispatchers.Main + Job())
    private var mediaSession: MediaSession? = null
    private lateinit var player: ExoPlayer
    private var equalizer: Equalizer? = null
    private var sleepJob: Job? = null

    private val _uiState = MutableStateFlow(MusicPlayerUiState())
    val uiState: StateFlow<MusicPlayerUiState> = _uiState.asStateFlow()

    override fun onCreate() {
        super.onCreate()
        val audioAttributes = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        player = ExoPlayer.Builder(this)
            .setAudioAttributes(audioAttributes, true)
            .setHandleAudioBecomingNoisy(true)
            .build()

        // По умолчанию включен повтор очереди, чтобы все треки играли подряд
        player.repeatMode = Player.REPEAT_MODE_ALL

        player.addListener(object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                _uiState.value = _uiState.value.copy(isPlaying = isPlaying)
            }

            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                _uiState.value = _uiState.value.copy(
                    currentIndex = player.currentMediaItemIndex,
                    durationMs = player.duration.coerceAtLeast(0L),
                )
            }

            override fun onAudioSessionIdChanged(audioSessionId: Int) {
                attachEqualizer(audioSessionId)
            }
        })

        mediaSession = MediaSession.Builder(this, player).build()

        serviceScope.launch {
            while (true) {
                if (player.isPlaying) {
                    _uiState.value = _uiState.value.copy(
                        positionMs = player.currentPosition.coerceAtLeast(0L),
                        durationMs = player.duration.coerceAtLeast(0L),
                    )
                }
                delay(400L)
            }
        }
    }

    private fun attachEqualizer(audioSessionId: Int) {
        equalizer?.release()
        runCatching {
            equalizer = Equalizer(0, audioSessionId).apply {
                enabled = true
            }
            applyEqBands(_uiState.value.eqBandsDb)
        }
    }

    /**
     * Загружает всю библиотеку треков в очередь и запускает непрерывное воспроизведение подряд.
     */
    fun playQueue(
        tracks: List<JellyfinTrack>,
        startIndex: Int,
        session: JellyfinSession,
        api: JellyfinApiClient,
        maxBitrateBps: Int = 140_000_000,
    ) {
        if (tracks.isEmpty()) return
        val mediaItems = tracks.map { track ->
            val streamUrl = api.buildAudioStreamUrl(session, track.id, maxBitrateBps)
            val coverUrl = api.buildCoverUrl(session, track.albumId.ifBlank { track.id })
            MediaItem.Builder()
                .setMediaId(track.id)
                .setUri(Uri.parse(streamUrl))
                .setMediaMetadata(
                    MediaMetadata.Builder()
                        .setTitle(track.title)
                        .setArtist(track.artistDisplay)
                        .setAlbumTitle(track.album)
                        .setArtworkUri(Uri.parse(coverUrl))
                        .build()
                )
                .build()
        }
        player.setMediaItems(mediaItems, startIndex.coerceIn(0, tracks.lastIndex), 0L)
        player.prepare()
        player.play()

        _uiState.value = _uiState.value.copy(
            queue = tracks,
            currentIndex = startIndex.coerceIn(0, tracks.lastIndex),
            isPlaying = true,
        )
    }

    fun togglePlayPause() {
        if (player.isPlaying) player.pause() else player.play()
    }

    fun nextTrack() = player.seekToNextMediaItem()
    fun previousTrack() = player.seekToPreviousMediaItem()
    fun seekTo(positionMs: Long) = player.seekTo(positionMs)
    fun jumpToIndex(index: Int) {
        player.seekTo(index, 0L)
        player.play()
    }

    fun toggleShuffle() {
        val next = !player.shuffleModeEnabled
        player.shuffleModeEnabled = next
        _uiState.value = _uiState.value.copy(shuffleEnabled = next)
    }

    fun cycleRepeatMode() {
        val next = when (player.repeatMode) {
            Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
            Player.REPEAT_MODE_ONE -> Player.REPEAT_MODE_OFF
            else -> Player.REPEAT_MODE_ALL
        }
        player.repeatMode = next
        _uiState.value = _uiState.value.copy(repeatMode = next)
    }

    fun setPlaybackSpeed(speed: Float) {
        player.setPlaybackSpeed(speed)
        _uiState.value = _uiState.value.copy(playbackSpeed = speed)
    }

    fun applyEqPreset(preset: EqPreset) {
        _uiState.value = _uiState.value.copy(eqPreset = preset, eqBandsDb = preset.bandsDb)
        applyEqBands(preset.bandsDb)
    }

    fun setEqBand(bandIndex: Int, db: Int) {
        val updated = _uiState.value.eqBandsDb.toMutableList()
        if (bandIndex in updated.indices) {
            updated[bandIndex] = db.coerceIn(-12, 12)
            _uiState.value = _uiState.value.copy(eqBandsDb = updated)
            applyEqBands(updated)
        }
    }

    private fun applyEqBands(bandsDb: List<Int>) {
        val eq = equalizer ?: return
        val numBands = eq.numberOfBands.toInt()
        for (i in 0 until minOf(numBands, bandsDb.size)) {
            eq.setBandLevel(i.toShort(), (bandsDb[i] * 100).toShort())
        }
    }

    fun setCrossfade(seconds: Int) {
        _uiState.value = _uiState.value.copy(crossfadeSec = seconds)
    }

    fun setSleepTimer(minutes: Int) {
        sleepJob?.cancel()
        if (minutes <= 0) {
            _uiState.value = _uiState.value.copy(sleepTimerRemainingSec = 0)
            return
        }
        _uiState.value = _uiState.value.copy(sleepTimerRemainingSec = minutes * 60)
        sleepJob = serviceScope.launch {
            while (_uiState.value.sleepTimerRemainingSec > 0) {
                delay(1000L)
                val next = _uiState.value.sleepTimerRemainingSec - 1
                _uiState.value = _uiState.value.copy(sleepTimerRemainingSec = next)
                if (next == 0) {
                    player.pause()
                }
            }
        }
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = mediaSession

    override fun onBind(intent: Intent?): IBinder? {
        return if (intent?.action == SERVICE_INTERFACE) super.onBind(intent) else binder
    }

    override fun onDestroy() {
        equalizer?.release()
        mediaSession?.release()
        player.release()
        super.onDestroy()
    }
}
