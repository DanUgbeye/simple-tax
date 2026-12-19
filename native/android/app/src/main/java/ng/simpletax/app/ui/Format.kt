package ng.simpletax.app.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.AccountBalance
import androidx.compose.material.icons.outlined.Brush
import androidx.compose.material.icons.outlined.Code
import androidx.compose.material.icons.outlined.DirectionsCar
import androidx.compose.material.icons.outlined.Favorite
import androidx.compose.material.icons.outlined.HealthAndSafety
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.Laptop
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.Savings
import androidx.compose.material.icons.outlined.Wifi
import androidx.compose.material.icons.outlined.Work
import androidx.compose.material.icons.outlined.WorkOutline
import androidx.compose.ui.graphics.vector.ImageVector
import ng.simpletax.core.ReliefKind
import ng.simpletax.core.SourceKind
import java.math.BigDecimal
import java.math.RoundingMode

val MONTHS = listOf("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")

private fun parts(d: String): Triple<Int, Int, Int>? {
    val p = d.split("-")
    if (p.size != 3) return null
    val (y, m, day) = Triple(p[0].toIntOrNull(), p[1].toIntOrNull(), p[2].toIntOrNull())
    if (y == null || m == null || day == null || m !in 1..12) return null
    return Triple(y, m, day)
}

/** "2026-09-20" → "20 Sep". */
fun shortDate(d: String): String = parts(d)?.let { (_, m, day) -> "$day ${MONTHS[m - 1].take(3)}" } ?: d

/** "2026-09-20" → "20 Sep 2026". */
fun longDate(d: String): String = parts(d)?.let { (y, m, day) -> "$day ${MONTHS[m - 1].take(3)} $y" } ?: d

fun monthOf(d: String): String = parts(d)?.let { (y, m, _) -> "${MONTHS[m - 1]} $y" } ?: "Undated"

val CATEGORIES = listOf(
    "subcontractor" to "Subcontractor",
    "materials" to "Materials",
    "software" to "Software",
    "equipment" to "Equipment",
    "travel" to "Travel",
    "internet & phone" to "Internet & phone",
    "professional fees" to "Professional fees",
    "bank charges" to "Bank charges",
    "other" to "Other",
)

fun categoryLabel(c: String) = CATEGORIES.firstOrNull { it.first == c }?.second ?: c

fun categoryIcon(c: String): ImageVector = when (c) {
    "subcontractor" -> Icons.Outlined.Code
    "materials" -> Icons.Outlined.Inventory2
    "software" -> Icons.Outlined.Layers
    "equipment" -> Icons.Outlined.Laptop
    "travel" -> Icons.Outlined.DirectionsCar
    "internet & phone" -> Icons.Outlined.Wifi
    "professional fees" -> Icons.Outlined.WorkOutline
    "bank charges" -> Icons.Outlined.AccountBalance
    else -> Icons.AutoMirrored.Outlined.ReceiptLong
}

fun reliefLabel(k: ReliefKind) = when (k) {
    ReliefKind.RENT -> "Rent relief"
    ReliefKind.LIFE_ASSURANCE -> "Life insurance premium"
    ReliefKind.PENSION -> "Pension contribution"
    ReliefKind.NHF -> "NHF contribution"
    ReliefKind.NHIS -> "NHIS contribution"
    ReliefKind.MORTGAGE_INTEREST -> "Mortgage interest"
}

fun reliefHint(k: ReliefKind) = when (k) {
    ReliefKind.RENT -> "20% of annual rent, capped"
    ReliefKind.LIFE_ASSURANCE -> "Premiums on your own life"
    ReliefKind.PENSION -> "Voluntary contributions to your RSA"
    ReliefKind.NHF -> "National Housing Fund, 2.5% of basic"
    ReliefKind.NHIS -> "Health insurance scheme"
    ReliefKind.MORTGAGE_INTEREST -> "Interest on a home you live in"
}

fun reliefIcon(k: ReliefKind): ImageVector = when (k) {
    ReliefKind.RENT -> Icons.Outlined.Home
    ReliefKind.LIFE_ASSURANCE -> Icons.Outlined.Favorite
    ReliefKind.PENSION -> Icons.Outlined.Savings
    ReliefKind.NHF -> Icons.Outlined.AccountBalance
    ReliefKind.NHIS -> Icons.Outlined.HealthAndSafety
    ReliefKind.MORTGAGE_INTEREST -> Icons.Outlined.Home
}

fun sourceIcon(k: SourceKind, name: String): ImageVector = when {
    k == SourceKind.SALARIED -> Icons.Outlined.Work
    name.contains("tutor", ignoreCase = true) -> Icons.AutoMirrored.Outlined.MenuBook
    else -> Icons.Outlined.Brush
}

fun kindLabel(k: SourceKind) = if (k == SourceKind.SALARIED) "Salaried" else "Freelance"

fun initials(name: String) = name.split(" ").filter { it.isNotBlank() }.take(2).joinToString("") { it.first().uppercase() }

fun plural(n: Int, one: String, many: String = one + "s") = "$n ${if (n == 1) one else many}"

/** "18,000" or "18000.50" → kobo, or null if it isn't a positive amount. */
fun parseAmount(text: String): Long? {
    val clean = text.filter { it.isDigit() || it == '.' }
    if (clean.isEmpty()) return null
    return runCatching { BigDecimal(clean).movePointRight(2).setScale(0, RoundingMode.HALF_UP).toLong() }.getOrNull()
}
