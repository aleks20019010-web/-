package com.kinofin.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kinofin.app.data.DiscoveredJellyfinServer
import com.kinofin.app.ui.theme.NeonColors
import com.kinofin.app.ui.theme.glassNeonSurface

@Composable
fun LoginScreen(
    discoveredServers: List<DiscoveredJellyfinServer>,
    authError: String?,
    isScanning: Boolean = false,
    onScanServers: () -> Unit = {},
    onLogin: (serverUrl: String, username: String, pass: String) -> Unit,
    onSelectDiscoveredServer: (DiscoveredJellyfinServer) -> Unit = {},
) {
    var serverUrl by remember { mutableStateOf("") }
    var isConnecting by remember { mutableStateOf(false) }

    LaunchedEffect(discoveredServers) {
        if (discoveredServers.isNotEmpty() && serverUrl.isBlank()) {
            serverUrl = discoveredServers.first().address
        }
    }

    LaunchedEffect(authError) {
        if (!authError.isNullOrBlank()) {
            isConnecting = false
        }
    }

    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .glassNeonSurface(24.dp)
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        text = "Вход в Джеллик",
                        color = Color.White,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = "Введите адрес сервера Jellyfin и данные входа",
                        color = Color(0xFF9EB0C8),
                        fontSize = 13.sp,
                    )
                }

                Button(
                    onClick = onScanServers,
                    enabled = !isScanning,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isScanning) Color(0x3300E5FF) else NeonColors.Cyan,
                        contentColor = Color(0xFF051017),
                    ),
                    modifier = Modifier.padding(start = 8.dp),
                ) {
                    Text(
                        text = if (isScanning) "Поиск..." else "Найти сервер",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }

            if (!authError.isNullOrBlank()) {
                Text(
                    text = authError,
                    color = Color(0xFFFF2E63),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier
                        .fillMaxWidth()
                        .glassNeonSurface(10.dp, accentColor = Color(0xFFFF2E63))
                        .padding(10.dp),
                )
            }

            if (discoveredServers.isNotEmpty()) {
                Text(
                    text = "Найденные в сети серверы (нажмите для выбора):",
                    color = NeonColors.Cyan,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                discoveredServers.forEach { srv ->
                    var isFocused by remember { mutableStateOf(false) }
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .glassNeonSurface(12.dp, isFocused = isFocused || (serverUrl == srv.address))
                            .onFocusChanged { isFocused = it.isFocused }
                            .focusable()
                            .clickable {
                                serverUrl = srv.address
                                onSelectDiscoveredServer(srv)
                            }
                            .padding(12.dp),
                    ) {
                        Text(srv.name, color = Color.White, fontWeight = FontWeight.Medium)
                        Text(srv.address, color = NeonColors.Emerald, fontSize = 12.sp)
                    }
                }
            }

            OutlinedTextField(
                value = serverUrl,
                onValueChange = { serverUrl = it },
                label = { Text("Адрес сервера Jellyfin") },
                placeholder = { Text("http://192.168.1.50:8096", color = Color(0x66FFFFFF)) },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = NeonColors.Cyan,
                    unfocusedBorderColor = Color(0x33FFFFFF),
                    focusedLabelColor = NeonColors.Cyan,
                    unfocusedLabelColor = Color(0xFF9EB0C8),
                    focusedTextColor = Color.White,
                    unfocusedTextColor = Color.White,
                ),
            )

            OutlinedTextField(
                value = username,
                onValueChange = { username = it },
                label = { Text("Имя пользователя") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = NeonColors.Cyan,
                    unfocusedBorderColor = Color(0x33FFFFFF),
                    focusedLabelColor = NeonColors.Cyan,
                    unfocusedLabelColor = Color(0xFF9EB0C8),
                    focusedTextColor = Color.White,
                    unfocusedTextColor = Color.White,
                ),
            )

            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Пароль") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(autoCorrectEnabled = false),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = NeonColors.Cyan,
                    unfocusedBorderColor = Color(0x33FFFFFF),
                    focusedLabelColor = NeonColors.Cyan,
                    unfocusedLabelColor = Color(0xFF9EB0C8),
                    focusedTextColor = Color.White,
                    unfocusedTextColor = Color.White,
                ),
            )

            Spacer(Modifier.height(6.dp))

            Button(
                onClick = {
                    isConnecting = true
                    onLogin(serverUrl, username, password)
                },
                enabled = !isConnecting && serverUrl.isNotBlank() && username.isNotBlank(),
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(
                    containerColor = NeonColors.Cyan,
                    contentColor = Color(0xFF051017),
                ),
            ) {
                if (isConnecting) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        color = Color(0xFF051017),
                        strokeWidth = 2.dp,
                    )
                    Text("  Подключение к Jellyfin...", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                } else {
                    Text("Подключиться", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
            }
        }
    }
}
