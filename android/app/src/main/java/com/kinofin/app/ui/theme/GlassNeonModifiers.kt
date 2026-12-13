package com.kinofin.app.ui.theme

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

object NeonColors {
    val Cyan = Color(0xFF00E5FF)
    val Emerald = Color(0xFF00FF9D)
    val Magenta = Color(0xFFFF2E63)
    val Violet = Color(0xFF7C4DFF)
    val GlassSurface = Color(0x940A0E18)
    val GlassCard = Color(0x850C111D)
    val GlassBorder = Color(0x26FFFFFF)
}

/**
 * Стекломорфная карточка с неоновой подсветкой при фокусе (для TV D-Pad) или выделении.
 */
fun Modifier.glassNeonSurface(
    cornerRadius: Dp = 18.dp,
    isFocused: Boolean = false,
    accentColor: Color = NeonColors.Cyan,
): Modifier = composed {
    val scale by animateFloatAsState(
        targetValue = if (isFocused) 1.035f else 1.0f,
        label = "tvFocusScale",
    )
    val shape = RoundedCornerShape(cornerRadius)
    val borderBrush = if (isFocused) {
        Brush.linearGradient(listOf(accentColor, NeonColors.Emerald))
    } else {
        Brush.linearGradient(listOf(NeonColors.GlassBorder, Color(0x10FFFFFF)))
    }

    this
        .scale(scale)
        .drawBehind {
            if (isFocused) {
                drawIntoCanvas { canvas ->
                    val paint = Paint().apply {
                        asFrameworkPaint().apply {
                            isAntiAlias = true
                            color = android.graphics.Color.TRANSPARENT
                            setShadowLayer(
                                28f,
                                0f,
                                0f,
                                accentColor.copy(alpha = 0.55f).toArgb(),
                            )
                        }
                    }
                    canvas.drawRoundRect(
                        0f,
                        0f,
                        size.width,
                        size.height,
                        cornerRadius.toPx(),
                        cornerRadius.toPx(),
                        paint,
                    )
                }
            }
        }
        .clip(shape)
        .background(NeonColors.GlassSurface)
        .border(
            width = if (isFocused) 1.75.dp else 1.dp,
            brush = borderBrush,
            shape = shape,
        )
}
