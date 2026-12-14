package com.kinofin.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Tv
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.ImageLoader
import coil.compose.AsyncImage
import com.kinofin.app.data.AppSettings
import com.kinofin.app.data.JellyfinApiClient
import com.kinofin.app.data.JellyfinHomeData
import com.kinofin.app.data.JellyfinMediaItem
import com.kinofin.app.data.JellyfinSession
import com.kinofin.app.ui.theme.NeonColors
import com.kinofin.app.ui.theme.glassNeonSurface
import kotlinx.coroutines.launch

@Composable
fun rememberJellyfinImageLoader(apiClient: JellyfinApiClient): ImageLoader {
    val context = LocalContext.current
    return remember(apiClient) {
        ImageLoader.Builder(context)
            .okHttpClient(apiClient.okHttpClient)
            .crossfade(true)
            .build()
    }
}

@Composable
fun HomeTabScreen(
    session: JellyfinSession,
    apiClient: JellyfinApiClient,
    settings: AppSettings,
    isTvMode: Boolean,
    onOpenItem: (JellyfinMediaItem) -> Unit,
    onPlayItem: (JellyfinMediaItem) -> Unit,
    onOpenLibrary: (JellyfinMediaItem) -> Unit,
) {
    val imageLoader = rememberJellyfinImageLoader(apiClient)
    val scope = rememberCoroutineScope()
    var homeData by remember(session.serverUrl, session.userId) { mutableStateOf<JellyfinHomeData?>(null) }
    var isLoading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var searchQuery by remember { mutableStateOf("") }
    var searchResults by remember { mutableStateOf<List<JellyfinMediaItem>?>(null) }
    var isSearching by remember { mutableStateOf(false) }

    fun loadHome() {
        scope.launch {
            isLoading = true
            errorMessage = null
            runCatching { apiClient.fetchHomeData(session) }
                .onSuccess { homeData = it }
                .onFailure { errorMessage = it.message ?: "Не удалось загрузить медиатеку" }
            isLoading = false
        }
    }

    LaunchedEffect(session.serverUrl, session.userId) {
        loadHome()
    }

    LaunchedEffect(searchQuery) {
        val q = searchQuery.trim()
        if (q.length < 2) {
            searchResults = null
            return@LaunchedEffect
        }
        isSearching = true
        runCatching {
            apiClient.fetchLibraryItems(
                session = session,
                includeItemTypes = "Movie,Series,Episode,MusicAlbum,Audio",
                searchTerm = q,
                limit = 40,
            )
        }.onSuccess { searchResults = it }
        isSearching = false
    }

    val hPad = if (isTvMode) 36.dp else 16.dp

    Column(modifier = Modifier.fillMaxSize()) {
        // Верхняя панель приветствия и поиска
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = hPad, vertical = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = session.serverName,
                    color = Color.White,
                    fontSize = if (isTvMode) 24.sp else 20.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = "Пользователь: ${session.username}",
                    color = NeonColors.Cyan,
                    fontSize = 12.sp,
                )
            }

            IconButton(
                onClick = { loadHome() },
                modifier = Modifier.glassNeonSurface(12.dp),
            ) {
                Icon(Icons.Rounded.Refresh, contentDescription = "Обновить", tint = Color.White)
            }
        }

        // Строка быстрого поиска по серверу
        OutlinedTextField(
            value = searchQuery,
            onValueChange = { searchQuery = it },
            placeholder = { Text("Поиск фильмов, сериалов, музыки...", color = Color(0x88FFFFFF), fontSize = 13.sp) },
            leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = NeonColors.Cyan) },
            trailingIcon = {
                if (searchQuery.isNotEmpty()) {
                    IconButton(onClick = { searchQuery = "" }) {
                        Icon(Icons.Rounded.Close, contentDescription = "Очистить", tint = Color.White)
                    }
                }
            },
            singleLine = true,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = hPad)
                .padding(bottom = 10.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = NeonColors.Cyan,
                unfocusedBorderColor = Color(0x33FFFFFF),
                focusedTextColor = Color.White,
                unfocusedTextColor = Color.White,
            ),
        )

        if (searchResults != null) {
            if (isSearching) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = NeonColors.Cyan)
                }
            } else {
                val results = searchResults.orEmpty()
                if (results.isEmpty()) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Text("Ничего не найдено по запросу «$searchQuery»", color = Color(0xFFB4C0D4))
                    }
                } else {
                    LazyVerticalGrid(
                        columns = GridCells.Adaptive(minSize = if (isTvMode) 165.dp else 116.dp),
                        contentPadding = PaddingValues(horizontal = hPad, vertical = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        items(results, key = { it.id }) { item ->
                            MediaPosterCard(
                                item = item,
                                session = session,
                                apiClient = apiClient,
                                imageLoader = imageLoader,
                                settings = settings,
                                isWide = item.type == "Episode",
                                onClick = { onOpenItem(item) },
                            )
                        }
                    }
                }
            }
            return@Column
        }

        if (isLoading && homeData == null) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    CircularProgressIndicator(color = NeonColors.Cyan)
                    Text("Загрузка медиатеки Jellyfin...", color = Color(0xFFB4C0D4), fontSize = 14.sp)
                }
            }
            return@Column
        }

        if (errorMessage != null && homeData == null) {
            Box(modifier = Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                Column(
                    modifier = Modifier.glassNeonSurface(20.dp).padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(errorMessage.orEmpty(), color = NeonColors.Magenta, fontSize = 14.sp)
                    Button(
                        onClick = { loadHome() },
                        colors = ButtonDefaults.buttonColors(containerColor = NeonColors.Cyan, contentColor = Color(0xFF051017)),
                    ) {
                        Text("Повторить", fontWeight = FontWeight.Bold)
                    }
                }
            }
            return@Column
        }

        val data = homeData ?: JellyfinHomeData()
        val featured = data.resumeItems.firstOrNull()
            ?: data.latestSections.firstOrNull()?.items?.firstOrNull()

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            if (featured != null) {
                item {
                    HeroBannerCard(
                        item = featured,
                        session = session,
                        apiClient = apiClient,
                        imageLoader = imageLoader,
                        isTvMode = isTvMode,
                        modifier = Modifier.padding(horizontal = hPad),
                        onPlay = { onPlayItem(featured) },
                        onDetails = { onOpenItem(featured) },
                    )
                }
            }

            if (data.views.isNotEmpty()) {
                item {
                    SectionHeader(title = "Мои медиатеки", horizontalPadding = hPad)
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = hPad),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        items(data.views, key = { it.id }) { lib ->
                            LibraryViewTile(
                                library = lib,
                                session = session,
                                apiClient = apiClient,
                                imageLoader = imageLoader,
                                onClick = { onOpenLibrary(lib) },
                            )
                        }
                    }
                }
            }

            if (data.resumeItems.isNotEmpty()) {
                item {
                    SectionHeader(title = "Продолжить просмотр", horizontalPadding = hPad)
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = hPad),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        items(data.resumeItems, key = { it.id }) { item ->
                            MediaPosterCard(
                                item = item,
                                session = session,
                                apiClient = apiClient,
                                imageLoader = imageLoader,
                                settings = settings,
                                isWide = true,
                                modifier = Modifier.width(if (isTvMode) 240.dp else 196.dp),
                                onClick = { onOpenItem(item) },
                            )
                        }
                    }
                }
            }

            if (data.nextUpItems.isNotEmpty()) {
                item {
                    SectionHeader(title = "Следующие серии", horizontalPadding = hPad)
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = hPad),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        items(data.nextUpItems, key = { it.id }) { item ->
                            MediaPosterCard(
                                item = item,
                                session = session,
                                apiClient = apiClient,
                                imageLoader = imageLoader,
                                settings = settings,
                                isWide = true,
                                modifier = Modifier.width(if (isTvMode) 240.dp else 196.dp),
                                onClick = { onOpenItem(item) },
                            )
                        }
                    }
                }
            }

            data.latestSections.forEach { section ->
                item(key = "latest_${section.library.id}") {
                    SectionHeader(
                        title = "Недавно добавлено: ${section.library.name}",
                        horizontalPadding = hPad,
                    )
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = hPad),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        items(section.items, key = { it.id }) { item ->
                            val wide = section.library.collectionType == "music" || item.type == "Episode"
                            MediaPosterCard(
                                item = item,
                                session = session,
                                apiClient = apiClient,
                                imageLoader = imageLoader,
                                settings = settings,
                                isWide = wide,
                                isSquare = section.library.collectionType == "music",
                                modifier = Modifier.width(
                                    when {
                                        section.library.collectionType == "music" -> if (isTvMode) 160.dp else 132.dp
                                        wide -> if (isTvMode) 230.dp else 188.dp
                                        else -> if (isTvMode) 156.dp else 124.dp
                                    }
                                ),
                                onClick = { onOpenItem(item) },
                            )
                        }
                    }
                }
            }

            if (data.views.isEmpty() && data.latestSections.isEmpty() && data.resumeItems.isEmpty()) {
                item {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = hPad)
                            .glassNeonSurface(20.dp)
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(
                            text = "Медиатека на сервере пока пуста",
                            color = Color.White,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 16.sp,
                        )
                        Text(
                            text = "Проверьте права пользователя ${session.username} в настройках Jellyfin или добавьте медиафайлы на сервер.",
                            color = Color(0xFFB4C0D4),
                            fontSize = 13.sp,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun CatalogTabScreen(
    title: String,
    includeItemTypes: String,
    parentId: String? = null,
    session: JellyfinSession,
    apiClient: JellyfinApiClient,
    settings: AppSettings,
    isTvMode: Boolean,
    onBackToAll: (() -> Unit)? = null,
    onOpenItem: (JellyfinMediaItem) -> Unit,
) {
    val imageLoader = rememberJellyfinImageLoader(apiClient)
    val scope = rememberCoroutineScope()
    var itemsList by remember(includeItemTypes, parentId) { mutableStateOf<List<JellyfinMediaItem>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var filterMode by remember { mutableStateOf("all") } // all, unplayed, favorite
    var sortMode by remember { mutableStateOf("SortName") } // SortName, DateCreated, CommunityRating
    var searchText by remember { mutableStateOf("") }

    fun loadCatalog() {
        scope.launch {
            isLoading = true
            errorMsg = null
            val filters = when (filterMode) {
                "unplayed" -> "IsUnplayed"
                "favorite" -> "IsFavorite"
                else -> null
            }
            val sortOrder = if (sortMode == "SortName") "Ascending" else "Descending"
            runCatching {
                apiClient.fetchLibraryItems(
                    session = session,
                    includeItemTypes = includeItemTypes,
                    parentId = parentId,
                    searchTerm = searchText.takeIf { it.isNotBlank() },
                    sortBy = sortMode,
                    sortOrder = sortOrder,
                    filters = filters,
                    limit = 150,
                )
            }.onSuccess {
                itemsList = it
            }.onFailure {
                errorMsg = it.message ?: "Ошибка загрузки каталога"
            }
            isLoading = false
        }
    }

    LaunchedEffect(includeItemTypes, parentId, filterMode, sortMode, searchText) {
        loadCatalog()
    }

    val hPad = if (isTvMode) 36.dp else 16.dp

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = hPad, vertical = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (onBackToAll != null) {
                    IconButton(onClick = onBackToAll, modifier = Modifier.glassNeonSurface(12.dp)) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Назад", tint = Color.White)
                    }
                }
                Column {
                    Text(
                        text = title,
                        color = Color.White,
                        fontSize = if (isTvMode) 24.sp else 20.sp,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = "Элементов: ${itemsList.size}",
                        color = NeonColors.Cyan,
                        fontSize = 12.sp,
                    )
                }
            }

            IconButton(onClick = { loadCatalog() }, modifier = Modifier.glassNeonSurface(12.dp)) {
                Icon(Icons.Rounded.Refresh, contentDescription = "Обновить", tint = Color.White)
            }
        }

        // Поиск + фильтры
        OutlinedTextField(
            value = searchText,
            onValueChange = { searchText = it },
            placeholder = { Text("Фильтр по названию...", color = Color(0x88FFFFFF), fontSize = 13.sp) },
            leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = NeonColors.Cyan) },
            singleLine = true,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = hPad)
                .padding(bottom = 10.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = NeonColors.Cyan,
                unfocusedBorderColor = Color(0x33FFFFFF),
                focusedTextColor = Color.White,
                unfocusedTextColor = Color.White,
            ),
        )

        LazyRow(
            contentPadding = PaddingValues(horizontal = hPad),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(bottom = 10.dp),
        ) {
            val chips = listOf(
                Triple("all", "Все", true),
                Triple("unplayed", "Непросмотренные", true),
                Triple("favorite", "Избранное", true),
                Triple("SortName", "А–Я", false),
                Triple("DateCreated", "Новые", false),
                Triple("CommunityRating", "Рейтинг", false),
            )
            items(chips) { (key, label, isFilter) ->
                val active = if (isFilter) filterMode == key else sortMode == key
                var focused by remember { mutableStateOf(false) }
                Box(
                    modifier = Modifier
                        .glassNeonSurface(12.dp, isFocused = focused || active)
                        .onFocusChanged { focused = it.isFocused }
                        .focusable()
                        .clickable {
                            if (isFilter) filterMode = key else sortMode = key
                        }
                        .padding(horizontal = 12.dp, vertical = 7.dp),
                ) {
                    Text(
                        text = label,
                        color = if (active) NeonColors.Cyan else Color.White,
                        fontSize = 12.sp,
                        fontWeight = if (active) FontWeight.Bold else FontWeight.Normal,
                    )
                }
            }
        }

        when {
            isLoading && itemsList.isEmpty() -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = NeonColors.Cyan)
                }
            }
            errorMsg != null && itemsList.isEmpty() -> {
                Box(modifier = Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                    Column(
                        modifier = Modifier.glassNeonSurface(18.dp).padding(20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(errorMsg.orEmpty(), color = NeonColors.Magenta)
                        Button(onClick = { loadCatalog() }) { Text("Повторить") }
                    }
                }
            }
            itemsList.isEmpty() -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("В этом разделе нет элементов", color = Color(0xFFB4C0D4))
                }
            }
            else -> {
                LazyVerticalGrid(
                    columns = GridCells.Adaptive(minSize = if (isTvMode) 160.dp else 112.dp),
                    contentPadding = PaddingValues(horizontal = hPad, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    items(itemsList, key = { it.id }) { item ->
                        MediaPosterCard(
                            item = item,
                            session = session,
                            apiClient = apiClient,
                            imageLoader = imageLoader,
                            settings = settings,
                            onClick = { onOpenItem(item) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun ItemDetailScreen(
    initialItem: JellyfinMediaItem,
    session: JellyfinSession,
    apiClient: JellyfinApiClient,
    settings: AppSettings,
    isTvMode: Boolean,
    onBack: () -> Unit,
    onPlayMedia: (JellyfinMediaItem) -> Unit,
    onOpenItem: (JellyfinMediaItem) -> Unit,
) {
    val imageLoader = rememberJellyfinImageLoader(apiClient)
    val scope = rememberCoroutineScope()
    var item by remember(initialItem.id) { mutableStateOf(initialItem) }
    var seasons by remember(initialItem.id) { mutableStateOf<List<JellyfinMediaItem>>(emptyList()) }
    var selectedSeasonId by remember(initialItem.id) { mutableStateOf<String?>(null) }
    var episodes by remember(initialItem.id) { mutableStateOf<List<JellyfinMediaItem>>(emptyList()) }
    var similar by remember(initialItem.id) { mutableStateOf<List<JellyfinMediaItem>>(emptyList()) }
    var isLoadingDetails by remember(initialItem.id) { mutableStateOf(true) }

    LaunchedEffect(initialItem.id) {
        isLoadingDetails = true
        runCatching { apiClient.fetchItemDetails(session, initialItem.id) }
            .onSuccess { item = it }

        if (initialItem.type == "Series") {
            val loadedSeasons = runCatching { apiClient.fetchSeasons(session, initialItem.id) }
                .getOrElse { emptyList() }
            seasons = loadedSeasons
            val firstSeason = loadedSeasons.firstOrNull()
            selectedSeasonId = firstSeason?.id
            episodes = runCatching {
                apiClient.fetchEpisodes(session, initialItem.id, firstSeason?.id)
            }.getOrElse { emptyList() }
        } else if (initialItem.type == "Season") {
            val sId = initialItem.seriesId
            if (!sId.isNullOrBlank()) {
                episodes = runCatching {
                    apiClient.fetchEpisodes(session, sId, initialItem.id)
                }.getOrElse { emptyList() }
            }
        }

        similar = runCatching { apiClient.fetchSimilarItems(session, initialItem.id) }
            .getOrElse { emptyList() }
        isLoadingDetails = false
    }

    LaunchedEffect(selectedSeasonId) {
        val sid = selectedSeasonId ?: return@LaunchedEffect
        if (item.type == "Series") {
            episodes = runCatching { apiClient.fetchEpisodes(session, item.id, sid) }
                .getOrElse { emptyList() }
        }
    }

    val hPad = if (isTvMode) 36.dp else 16.dp
    val isFavorite = item.userData?.isFavorite == true
    val isPlayed = item.userData?.played == true

    // Определяем, что запускать по главной кнопке «Смотреть»
    val playableTarget: JellyfinMediaItem? = when (item.type) {
        "Series", "Season" -> episodes.firstOrNull { (it.userData?.positionMs ?: 0L) > 0L }
            ?: episodes.firstOrNull { it.userData?.played != true }
            ?: episodes.firstOrNull()
        else -> item
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Шапка с фоновым кадром и кнопкой назад
        item {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(if (isTvMode) 280.dp else 230.dp)
            ) {
                AsyncImage(
                    model = apiClient.buildBackdropImageUrl(session, item),
                    imageLoader = imageLoader,
                    contentDescription = item.name,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                listOf(Color(0x55060A14), Color(0xEE060A14))
                            )
                        )
                )

                IconButton(
                    onClick = onBack,
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(16.dp)
                        .glassNeonSurface(14.dp),
                ) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Назад", tint = Color.White)
                }

                Row(
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .fillMaxWidth()
                        .padding(horizontal = hPad, vertical = 14.dp),
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                    verticalAlignment = Alignment.Bottom,
                ) {
                    AsyncImage(
                        model = apiClient.buildPrimaryImageUrl(session, item, 400),
                        imageLoader = imageLoader,
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .width(if (isTvMode) 115.dp else 88.dp)
                            .aspectRatio(2f / 3f)
                            .clip(RoundedCornerShape(12.dp)),
                    )

                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            text = item.name,
                            color = Color.White,
                            fontSize = if (isTvMode) 24.sp else 20.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        val metaParts = listOfNotNull(
                            item.productionYear?.toString(),
                            item.communityRating?.let { "★ %.1f".format(it) },
                            item.durationMs.takeIf { it > 0L }?.let { "${it / 60000} мин" },
                        )
                        if (metaParts.isNotEmpty()) {
                            Text(metaParts.joinToString(" · "), color = NeonColors.Cyan, fontSize = 13.sp)
                        }
                        if (item.genres.isNotEmpty()) {
                            Text(item.genres.take(3).joinToString(", "), color = Color(0xFFB4C0D4), fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        // Панель действий
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = hPad),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (playableTarget != null) {
                    val resumeSec = (playableTarget.resumePositionMs / 1000L).toInt()
                    val btnLabel = when {
                        resumeSec > 15 -> "Продолжить (%02d:%02d)".format(resumeSec / 60, resumeSec % 60)
                        item.type == "Series" && playableTarget.indexNumber != null ->
                            "Смотреть ${playableTarget.parentIndexNumber ?: 1}x${playableTarget.indexNumber}"
                        else -> "Смотреть"
                    }
                    Button(
                        onClick = { onPlayMedia(playableTarget) },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = NeonColors.Cyan,
                            contentColor = Color(0xFF051017),
                        ),
                    ) {
                        Icon(Icons.Rounded.PlayArrow, contentDescription = null)
                        Spacer(Modifier.width(4.dp))
                        Text(btnLabel, fontWeight = FontWeight.Bold)
                    }
                }

                IconButton(
                    onClick = {
                        scope.launch {
                            val nextFav = !isFavorite
                            runCatching { apiClient.setFavorite(session, item.id, nextFav) }
                                .onSuccess {
                                    item = item.copy(
                                        userData = (item.userData ?: com.kinofin.app.data.JellyfinUserItemData())
                                            .copy(isFavorite = nextFav)
                                    )
                                }
                        }
                    },
                    modifier = Modifier.glassNeonSurface(14.dp, isFocused = isFavorite, accentColor = NeonColors.Magenta),
                ) {
                    Icon(
                        if (isFavorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                        contentDescription = "Избранное",
                        tint = if (isFavorite) NeonColors.Magenta else Color.White,
                    )
                }

                IconButton(
                    onClick = {
                        scope.launch {
                            val nextPlayed = !isPlayed
                            runCatching { apiClient.setPlayed(session, item.id, nextPlayed) }
                                .onSuccess {
                                    item = item.copy(
                                        userData = (item.userData ?: com.kinofin.app.data.JellyfinUserItemData())
                                            .copy(played = nextPlayed)
                                    )
                                }
                        }
                    },
                    modifier = Modifier.glassNeonSurface(14.dp, isFocused = isPlayed, accentColor = NeonColors.Emerald),
                ) {
                    Icon(
                        if (isPlayed) Icons.Rounded.CheckCircle else Icons.Rounded.Visibility,
                        contentDescription = "Просмотрено",
                        tint = if (isPlayed) NeonColors.Emerald else Color.White,
                    )
                }
            }
        }

        // Описание
        if (!item.overview.isNullOrBlank()) {
            item {
                Text(
                    text = item.overview.orEmpty(),
                    color = Color(0xFFDCE4F2),
                    fontSize = 14.sp,
                    lineHeight = 20.sp,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = hPad)
                        .glassNeonSurface(16.dp)
                        .padding(16.dp),
                )
            }
        }

        // Сезоны и серии для сериалов
        if (seasons.isNotEmpty()) {
            item {
                SectionHeader(title = "Сезоны", horizontalPadding = hPad)
                LazyRow(
                    contentPadding = PaddingValues(horizontal = hPad),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    items(seasons, key = { it.id }) { season ->
                        val active = selectedSeasonId == season.id
                        var focused by remember { mutableStateOf(false) }
                        Box(
                            modifier = Modifier
                                .glassNeonSurface(12.dp, isFocused = focused || active)
                                .onFocusChanged { focused = it.isFocused }
                                .focusable()
                                .clickable { selectedSeasonId = season.id }
                                .padding(horizontal = 14.dp, vertical = 8.dp),
                        ) {
                            Text(
                                text = season.name.ifBlank { "Сезон ${season.indexNumber ?: 1}" },
                                color = if (active) NeonColors.Cyan else Color.White,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                                fontSize = 13.sp,
                            )
                        }
                    }
                }
            }
        }

        if (isLoadingDetails && episodes.isEmpty() && item.type == "Series") {
            item {
                Box(modifier = Modifier.fillMaxWidth().padding(20.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = NeonColors.Cyan)
                }
            }
        }

        if (episodes.isNotEmpty()) {
            item {
                SectionHeader(title = "Серии (${episodes.size})", horizontalPadding = hPad)
            }
            items(episodes, key = { it.id }) { ep ->
                EpisodeRowCard(
                    episode = ep,
                    session = session,
                    apiClient = apiClient,
                    imageLoader = imageLoader,
                    modifier = Modifier.padding(horizontal = hPad),
                    onClick = { onPlayMedia(ep) },
                )
            }
        }

        if (similar.isNotEmpty()) {
            item {
                SectionHeader(title = "Похожие", horizontalPadding = hPad)
                LazyRow(
                    contentPadding = PaddingValues(horizontal = hPad),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(similar, key = { it.id }) { sim ->
                        MediaPosterCard(
                            item = sim,
                            session = session,
                            apiClient = apiClient,
                            imageLoader = imageLoader,
                            settings = settings,
                            modifier = Modifier.width(if (isTvMode) 152.dp else 120.dp),
                            onClick = { onOpenItem(sim) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SectionHeader(title: String, horizontalPadding: androidx.compose.ui.unit.Dp) {
    Text(
        text = title,
        color = Color.White,
        fontSize = 17.sp,
        fontWeight = FontWeight.Bold,
        modifier = Modifier.padding(horizontal = horizontalPadding, vertical = 6.dp),
    )
}

@Composable
private fun HeroBannerCard(
    item: JellyfinMediaItem,
    session: JellyfinSession,
    apiClient: JellyfinApiClient,
    imageLoader: ImageLoader,
    isTvMode: Boolean,
    modifier: Modifier = Modifier,
    onPlay: () -> Unit,
    onDetails: () -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(if (isTvMode) 250.dp else 200.dp)
            .glassNeonSurface(22.dp, isFocused = focused)
            .onFocusChanged { focused = it.isFocused }
            .focusable()
            .clickable { onDetails() },
    ) {
        AsyncImage(
            model = apiClient.buildBackdropImageUrl(session, item),
            imageLoader = imageLoader,
            contentDescription = item.name,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(22.dp)),
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .clip(RoundedCornerShape(22.dp))
                .background(
                    Brush.horizontalGradient(
                        listOf(Color(0xE0050912), Color(0x88050912), Color(0x22050912))
                    )
                )
        )
        Column(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(
                text = if (item.resumePositionMs > 0L) "Продолжить просмотр" else "Рекомендуемое",
                color = NeonColors.Cyan,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
            )
            Text(
                text = if (item.type == "Episode" && !item.seriesName.isNullOrBlank()) {
                    "${item.seriesName} — ${item.name}"
                } else {
                    item.name
                },
                color = Color.White,
                fontSize = if (isTvMode) 22.sp else 18.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (!item.overview.isNullOrBlank()) {
                Text(
                    text = item.overview.orEmpty(),
                    color = Color(0xFFD2DCEB),
                    fontSize = 12.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = onPlay,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = NeonColors.Cyan,
                        contentColor = Color(0xFF051017),
                    ),
                ) {
                    Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Смотреть", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun LibraryViewTile(
    library: JellyfinMediaItem,
    session: JellyfinSession,
    apiClient: JellyfinApiClient,
    imageLoader: ImageLoader,
    onClick: () -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    val icon = when (library.collectionType) {
        "movies" -> Icons.Rounded.Movie
        "tvshows" -> Icons.Rounded.Tv
        "music" -> Icons.Rounded.MusicNote
        else -> Icons.Rounded.Folder
    }
    Column(
        modifier = Modifier
            .width(156.dp)
            .glassNeonSurface(14.dp, isFocused = focused)
            .onFocusChanged { focused = it.isFocused }
            .focusable()
            .clickable { onClick() }
            .padding(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(16f / 9f)
                .clip(RoundedCornerShape(10.dp))
                .background(Color(0xFF101726)),
        ) {
            AsyncImage(
                model = apiClient.buildPrimaryImageUrl(session, library, 460),
                imageLoader = imageLoader,
                contentDescription = library.name,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(icon, contentDescription = null, tint = NeonColors.Cyan, modifier = Modifier.size(14.dp))
            Text(
                text = library.name,
                color = Color.White,
                fontWeight = FontWeight.SemiBold,
                fontSize = 12.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun MediaPosterCard(
    item: JellyfinMediaItem,
    session: JellyfinSession,
    apiClient: JellyfinApiClient,
    imageLoader: ImageLoader,
    settings: AppSettings,
    isWide: Boolean = false,
    isSquare: Boolean = false,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    val ratio = when {
        isSquare -> 1f
        isWide -> 16f / 9f
        else -> 2f / 3f
    }

    Column(
        modifier = modifier
            .glassNeonSurface(14.dp, isFocused = focused)
            .onFocusChanged { focused = it.isFocused }
            .focusable()
            .clickable { onClick() }
            .padding(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(ratio)
                .clip(RoundedCornerShape(10.dp))
                .background(Color(0xFF101726)),
        ) {
            val imageUrl = if (isWide && item.backdropImageTags.isNotEmpty()) {
                apiClient.buildBackdropImageUrl(session, item, 640)
            } else {
                apiClient.buildPrimaryImageUrl(session, item, 460)
            }
            AsyncImage(
                model = imageUrl,
                imageLoader = imageLoader,
                contentDescription = item.name,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )

            if (settings.showRatings && item.communityRating != null) {
                Row(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(6.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(Color(0xCC060B15))
                        .padding(horizontal = 6.dp, vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    Icon(Icons.Rounded.Star, contentDescription = null, tint = Color(0xFFFFD54F), modifier = Modifier.size(11.dp))
                    Text("%.1f".format(item.communityRating), color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                }
            }

            if (settings.showWatchedMarks && item.userData?.played == true) {
                Icon(
                    imageVector = Icons.Rounded.CheckCircle,
                    contentDescription = "Просмотрено",
                    tint = NeonColors.Emerald,
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(6.dp)
                        .size(18.dp)
                        .clip(CircleShape)
                        .background(Color(0xCC060B15)),
                )
            }

            if (item.progressFraction > 0.01f) {
                LinearProgressIndicator(
                    progress = { item.progressFraction },
                    color = NeonColors.Cyan,
                    trackColor = Color(0x66FFFFFF),
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .height(3.dp),
                )
            }
        }

        Text(
            text = if (item.type == "Episode") (item.seriesName?.takeIf { it.isNotBlank() } ?: item.name) else item.name,
            color = Color.White,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        val sub = item.subtitleText
        if (sub.isNotBlank()) {
            Text(
                text = sub,
                color = Color(0xFF9EB0C8),
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun EpisodeRowCard(
    episode: JellyfinMediaItem,
    session: JellyfinSession,
    apiClient: JellyfinApiClient,
    imageLoader: ImageLoader,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    Row(
        modifier = modifier
            .fillMaxWidth()
            .glassNeonSurface(14.dp, isFocused = focused)
            .onFocusChanged { focused = it.isFocused }
            .focusable()
            .clickable { onClick() }
            .padding(10.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .width(126.dp)
                .aspectRatio(16f / 9f)
                .clip(RoundedCornerShape(10.dp))
                .background(Color(0xFF101726)),
        ) {
            AsyncImage(
                model = apiClient.buildPrimaryImageUrl(session, episode, 420),
                imageLoader = imageLoader,
                contentDescription = episode.name,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
            if (episode.progressFraction > 0.01f) {
                LinearProgressIndicator(
                    progress = { episode.progressFraction },
                    color = NeonColors.Cyan,
                    trackColor = Color(0x66FFFFFF),
                    modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(3.dp),
                )
            }
        }

        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            val epPrefix = episode.indexNumber?.let { "$it. " }.orEmpty()
            Text(
                text = "$epPrefix${episode.name}",
                color = Color.White,
                fontWeight = FontWeight.SemiBold,
                fontSize = 14.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (!episode.overview.isNullOrBlank()) {
                Text(
                    text = episode.overview.orEmpty(),
                    color = Color(0xFF9EB0C8),
                    fontSize = 12.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            val mins = episode.durationMs / 60_000L
            if (mins > 0) {
                Text("$mins мин", color = NeonColors.Cyan, fontSize = 11.sp)
            }
        }

        Icon(
            imageVector = if (episode.userData?.played == true) Icons.Rounded.CheckCircle else Icons.Rounded.PlayArrow,
            contentDescription = "Смотреть",
            tint = if (episode.userData?.played == true) NeonColors.Emerald else NeonColors.Cyan,
        )
    }
}
