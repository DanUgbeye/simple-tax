package ng.simpletax.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ng.simpletax.core.amountParts
import ng.simpletax.core.formatAmount
import ng.simpletax.core.formatAmountShort

// Colours from the design file's variables.
object Palette {
    val action = Color(0xFF2454DB)
    val warning: Color @Composable get() = if (LocalDark.current) Color(0xFFF2B35E) else Color(0xFFB45309)
    val warningTint: Color @Composable get() = if (LocalDark.current) Color(0xFF3A2B14) else Color(0xFFFFF3DF)
    val danger = Color(0xFFC62828)
    val orange = Color(0xFFE8833A)
    val green = Color(0xFF2E9E5B)
}

private val Light = lightColorScheme(
    primary = Palette.action,
    onPrimary = Color.White,
    background = Color(0xFFF4F4F6),
    onBackground = Color(0xFF16171A),
    surface = Color.White,
    onSurface = Color(0xFF16171A),
    surfaceVariant = Color(0xFFEDEDF0),
    onSurfaceVariant = Color(0xFF6B6E76),
    outlineVariant = Color(0xFFE6E6EA),
    secondaryContainer = Color(0xFFE7EDFC),
    onSecondaryContainer = Palette.action,
    surfaceContainer = Color.White,
    surfaceContainerLow = Color.White,
    surfaceContainerHigh = Color.White,
)

private val Dark = darkColorScheme(
    primary = Color(0xFF7D9BFF),
    onPrimary = Color(0xFF0B1A4A),
    background = Color(0xFF0F1012),
    onBackground = Color(0xFFEDEEF0),
    surface = Color(0xFF1B1C1F),
    onSurface = Color(0xFFEDEEF0),
    surfaceVariant = Color(0xFF26272B),
    onSurfaceVariant = Color(0xFF9A9DA5),
    outlineVariant = Color(0xFF2E3034),
    secondaryContainer = Color(0xFF22305C),
    onSecondaryContainer = Color(0xFFB9C8FF),
    surfaceContainer = Color(0xFF1B1C1F),
    surfaceContainerLow = Color(0xFF1B1C1F),
    surfaceContainerHigh = Color(0xFF232427),
)

@Composable
fun SimpleTaxTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalDark provides dark) {
        MaterialTheme(colorScheme = if (dark) Dark else Light, content = content)
    }
}

val LocalDark = compositionLocalOf { false }

/** The unlocked profile's currency, for every amount on screen. */
val LocalCurrency = compositionLocalOf { "NGN" }

@Composable
fun money(minor: Long): String = formatAmount(minor, LocalCurrency.current)

@Composable
fun moneyShort(minor: Long): String = formatAmountShort(minor, LocalCurrency.current)

@Composable
fun minus(minor: Long): String = "−" + money(minor)

private val Tnum = "tnum"

/** ₦1,141,800.00 with the symbol and kobo smaller and quieter. */
@Composable
fun Amount(minor: Long, size: TextUnit = 40.sp, color: Color = MaterialTheme.colorScheme.onSurface, modifier: Modifier = Modifier) {
    val p = amountParts(minor, LocalCurrency.current)
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    Text(
        buildAnnotatedString {
            withStyle(SpanStyle(fontSize = size * 0.6f, color = quiet, fontWeight = FontWeight.SemiBold)) {
                append((if (p.negative) "−" else "") + p.symbol)
            }
            withStyle(SpanStyle(fontSize = size, color = color, fontWeight = FontWeight.Bold)) { append(p.whole) }
            withStyle(SpanStyle(fontSize = size * 0.55f, color = quiet, fontWeight = FontWeight.Medium)) { append(p.fraction) }
        },
        style = TextStyle(fontFeatureSettings = Tnum, letterSpacing = (-0.5).sp),
        modifier = modifier,
    )
}

@Composable
fun Mono(text: String, modifier: Modifier = Modifier, color: Color = MaterialTheme.colorScheme.onSurfaceVariant) {
    Text(
        text.uppercase(),
        modifier = modifier,
        style = TextStyle(fontFamily = FontFamily.Monospace, fontSize = 11.sp, letterSpacing = 1.2.sp, fontWeight = FontWeight.Medium, color = color),
    )
}

@Composable
fun Quiet(text: String, modifier: Modifier = Modifier, size: TextUnit = 13.sp) {
    Text(text, modifier = modifier, fontSize = size, color = MaterialTheme.colorScheme.onSurfaceVariant, lineHeight = size * 1.35f)
}

@Composable
fun Panel(modifier: Modifier = Modifier, padding: Int = 16, color: Color = MaterialTheme.colorScheme.surface, content: @Composable ColumnScope.() -> Unit) {
    Surface(shape = RoundedCornerShape(16.dp), color = color, modifier = modifier.fillMaxWidth()) {
        Column(Modifier.padding(padding.dp), content = content)
    }
}

/** "SOURCES · 3" above a group, with an optional link on the right. */
@Composable
fun SectionLabel(text: String, action: String? = null, onAction: () -> Unit = {}) {
    Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp, top = 22.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Mono(text, Modifier.weight(1f))
        if (action != null) {
            Text(action, color = MaterialTheme.colorScheme.primary, fontSize = 14.sp, modifier = Modifier.clickable(onClick = onAction))
        }
    }
}

/** "Label ........ value", optionally the bold total under a rule. */
@Composable
fun LineItem(label: String, value: String, strong: Boolean = false, valueColor: Color = MaterialTheme.colorScheme.onSurface) {
    if (strong) HorizontalDivider(Modifier.padding(vertical = 4.dp), color = MaterialTheme.colorScheme.outlineVariant)
    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(
            label,
            modifier = Modifier.weight(1f),
            fontSize = 15.sp,
            fontWeight = if (strong) FontWeight.SemiBold else FontWeight.Normal,
            color = if (strong) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(value, fontSize = 15.sp, fontWeight = if (strong) FontWeight.SemiBold else FontWeight.Normal, color = valueColor, style = TextStyle(fontFeatureSettings = Tnum))
    }
}

/** A white rounded group of rows with hairlines between them. */
@Composable
fun Group(content: @Composable ColumnScope.() -> Unit) {
    Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
        Column(content = content)
    }
}

@Composable
fun Hairline() = HorizontalDivider(Modifier.padding(start = 16.dp), color = MaterialTheme.colorScheme.outlineVariant)

@Composable
fun IconBadge(icon: ImageVector, tint: Color = MaterialTheme.colorScheme.onSurfaceVariant, background: Color = MaterialTheme.colorScheme.surfaceVariant) {
    Box(Modifier.size(36.dp).clip(RoundedCornerShape(10.dp)).background(background), contentAlignment = Alignment.Center) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(20.dp))
    }
}

@Composable
fun ListRow(
    title: String,
    subtitle: String? = null,
    value: String? = null,
    note: String? = null,
    icon: ImageVector? = null,
    iconTint: Color = MaterialTheme.colorScheme.onSurfaceVariant,
    iconBackground: Color = MaterialTheme.colorScheme.surfaceVariant,
    valueColor: Color = MaterialTheme.colorScheme.onSurface,
    onClick: (() -> Unit)? = null,
    trailing: (@Composable RowScope.() -> Unit)? = null,
) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 56.dp).then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (icon != null) IconBadge(icon, iconTint, iconBackground)
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 16.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (!subtitle.isNullOrEmpty()) Quiet(subtitle, size = 13.sp)
        }
        if (value != null || note != null) {
            Column(horizontalAlignment = Alignment.End) {
                if (value != null) Text(value, fontSize = 16.sp, fontWeight = FontWeight.Medium, color = valueColor, style = TextStyle(fontFeatureSettings = Tnum))
                if (note != null) Quiet(note, size = 12.sp)
            }
        }
        trailing?.invoke(this)
        if (onClick != null && trailing == null) {
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(20.dp))
        }
    }
}

@Composable
fun Avatar(name: String, size: Int = 36, onClick: (() -> Unit)? = null) {
    Box(
        Modifier.size(size.dp).clip(CircleShape).background(Color(0xFF16171A)).then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier),
        contentAlignment = Alignment.Center,
    ) {
        Text(initials(name), color = Color.White, fontSize = (size * 0.36).sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
fun Tag(text: String, color: Color, background: Color) {
    Text(
        text,
        fontSize = 12.sp,
        color = color,
        modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(background).padding(horizontal = 8.dp, vertical = 2.dp),
    )
}

@Composable
fun VSpace(dp: Int) = Spacer(Modifier.height(dp.dp))

@Composable
fun HSpace(dp: Int) = Spacer(Modifier.width(dp.dp))
