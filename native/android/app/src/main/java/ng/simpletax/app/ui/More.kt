package ng.simpletax.app.ui

import android.content.Intent
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Balance
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Storage
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ng.simpletax.app.AppModel
import ng.simpletax.app.currentYear
import ng.simpletax.core.ReliefKind
import ng.simpletax.core.Session
import ng.simpletax.core.Summary
import ng.simpletax.core.formatAmount
import ng.simpletax.core.amountParts

@Composable
fun ReliefsScreen(model: AppModel, s: Session) {
    val result = load(model) { s.summary(model.year) to s.reliefs(model.year) }
    var claiming by remember { mutableStateOf<ReliefKind?>(null) }
    Page("Reliefs", actions = {
        YearPicker(model, s)
        AddButton("Claim a relief") { claiming = ReliefKind.RENT }
    }) {
        val (sum, reliefs) = result.getOrElse { e -> item { LoadError(e) }; return@Page }
        val t = sum.tax
        item {
            Panel {
                Mono("Total reliefs · ${sum.taxYear}")
                VSpace(4)
                Amount(t.totalReliefs)
                Quiet("Reduces taxable income before tax is worked out.")
                VSpace(10)
                LineItem("Pension, NHF and NHIS (payslips)", money(t.statutoryDeductions))
                LineItem("Rent relief", money(t.rentRelief))
                LineItem("Other reliefs", money(t.otherReliefs))
            }
            SectionLabel("Claimed · ${reliefs.size}")
            Group {
                reliefs.forEachIndexed { i, r ->
                    if (i > 0) Hairline()
                    val rent = r.kind == ReliefKind.RENT
                    ListRow(
                        reliefLabel(r.kind), r.detail.ifEmpty { reliefHint(r.kind) },
                        value = moneyShort(if (rent) t.rentRelief else r.amount),
                        note = if (rent) "of ${moneyShort(r.amount)} rent" else null,
                        icon = reliefIcon(r.kind), iconTint = MaterialTheme.colorScheme.primary, iconBackground = MaterialTheme.colorScheme.secondaryContainer,
                    )
                }
                if (reliefs.isEmpty()) ListRow("Nothing claimed this year", "Reliefs lower your taxable income.")
            }
            VSpace(8)
            Quiet("Applied before tax. Reliefs lower taxable income, not the tax itself.", Modifier.padding(horizontal = 4.dp))
            val unclaimed = RELIEF_KINDS.filter { k -> reliefs.none { it.kind == k } && k != ReliefKind.PENSION && k != ReliefKind.NHF }
            if (unclaimed.isNotEmpty()) {
                SectionLabel("You may also qualify")
                Group {
                    unclaimed.forEachIndexed { i, k ->
                        if (i > 0) Hairline()
                        ListRow(reliefLabel(k), reliefHint(k), icon = reliefIcon(k), iconTint = Palette.orange, iconBackground = Palette.warningTint, onClick = { claiming = k }) {
                            Icon(Icons.Outlined.Add, contentDescription = "Claim", tint = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
        }
    }
    claiming?.let { ReliefDialog(model, s, it) { claiming = null } }
}

/** Plain-text summary for the share sheet. */
fun summaryText(sum: Summary, name: String, currency: String): String {
    val t = sum.tax
    fun m(v: Long) = formatAmount(v, currency)
    return buildString {
        appendLine("SimpleTax summary · ${sum.taxYear} tax year · $name")
        appendLine()
        appendLine("Income after costs  ${m(t.totalIncome)}")
        appendLine("Reliefs             ${m(t.totalReliefs)}")
        appendLine("Taxable income      ${m(t.taxableIncome)}")
        appendLine("Estimated tax       ${m(t.taxDue)}")
        appendLine("Already deducted    ${m(t.taxAlreadyPaid)}")
        appendLine((if (t.balance >= 0) "Still to pay        " else "Overpaid            ") + m(kotlin.math.abs(t.balance)))
        appendLine()
        for (sy in sum.sources) appendLine("${sy.source.name}: gross ${m(sy.gross)}, tax share ${m(sy.taxShare)}")
        if (!t.verified) { appendLine(); appendLine("Estimate only: the ${sum.taxYear} tax bands are not verified yet.") }
    }
}

@Composable
fun ReportsScreen(model: AppModel, s: Session) {
    val context = LocalContext.current
    val currency = LocalCurrency.current
    val years = remember(model.revision) { runCatching { s.years(currentYear()) }.getOrDefault(listOf(model.year)) }
    val result = load(model) { s.summary(model.year) }
    Page("Reports") {
        val sum = result.getOrElse { e -> item { LoadError(e) }; return@Page }
        item {
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconBadge(Icons.Outlined.Description, MaterialTheme.colorScheme.primary, MaterialTheme.colorScheme.secondaryContainer)
                    HSpace(12)
                    Column {
                        Text("Tax summary · ${sum.taxYear}", fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                        Quiet("All sources · made on this phone")
                    }
                }
                VSpace(12)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (y in years) FilterChip(
                        selected = y == model.year, onClick = { model.year = y }, label = { Text("$y") }, shape = RoundedCornerShape(18.dp),
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = MaterialTheme.colorScheme.onBackground, selectedLabelColor = MaterialTheme.colorScheme.background),
                    )
                }
                VSpace(12)
                Button(
                    onClick = {
                        val send = Intent(Intent.ACTION_SEND).setType("text/plain")
                            .putExtra(Intent.EXTRA_SUBJECT, "SimpleTax summary ${sum.taxYear}")
                            .putExtra(Intent.EXTRA_TEXT, summaryText(sum, s.profile().name, currency))
                        context.startActivity(Intent.createChooser(send, "Share summary"))
                    },
                    modifier = Modifier.fillMaxWidth().height(50.dp), shape = RoundedCornerShape(14.dp),
                ) { Icon(Icons.Outlined.Share, null); HSpace(8); Text("Share summary", fontSize = 17.sp) }
            }
            SectionLabel("In this report")
            Panel {
                LineItem("Income after costs", money(sum.tax.totalIncome))
                LineItem("Reliefs", minus(sum.tax.totalReliefs))
                LineItem("Taxable income", money(sum.tax.taxableIncome), strong = true)
                LineItem("Estimated tax", money(sum.tax.taxDue))
                LineItem("Already deducted", minus(sum.tax.taxAlreadyPaid))
                LineItem(if (sum.tax.balance >= 0) "Still to pay" else "Overpaid", money(kotlin.math.abs(sum.tax.balance)), strong = true)
            }
            VSpace(10)
            Quiet("Reports never leave this phone. Share one when you choose.", Modifier.padding(horizontal = 4.dp))
        }
    }
}

@Composable
fun SettingsScreen(model: AppModel, s: Session) {
    val profile = s.profile()
    val result = load(model) { s.summary(model.year) }
    Page("Settings", back = "Back", onBack = { model.pop() }) {
        item {
            Group {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Avatar(profile.name, size = 48)
                    HSpace(14)
                    Column {
                        Text(profile.name, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                        Quiet("Personal · ${profile.currency} (${amountParts(0, profile.currency).symbol})")
                    }
                }
            }
            SectionLabel("Security")
            Group {
                ListRow("Lock now", "Your records are encrypted with your passcode", icon = Icons.Outlined.Lock, onClick = { model.lock() })
                Hairline()
                ListRow("Auto-lock", value = "After 5 min", icon = Icons.Outlined.Timer)
            }
            SectionLabel("Data")
            Group {
                val t = result.getOrNull()?.tax
                ListRow("Tax bands ${model.year}", t?.lastVerified?.let { "Checked ${longDate(it)}" } ?: t?.regime, icon = Icons.Outlined.Balance) {
                    if (t != null) {
                        if (t.verified) Tag("Verified", Palette.green, Palette.green.copy(alpha = 0.12f))
                        else Tag("Not verified", Palette.warning, Palette.warningTint)
                    }
                }
                Hairline()
                ListRow("Records", "Stored on this phone only", value = "${result.getOrNull()?.recordCount ?: 0}", icon = Icons.Outlined.Storage)
                Hairline()
                ListRow("Switch profile", icon = Icons.Outlined.People, onClick = { model.lock() })
            }
            VSpace(16)
            Quiet("SimpleTax 0.3.0 · native app on the shared Rust core", Modifier.fillMaxWidth().padding(horizontal = 4.dp), size = 12.sp)
        }
    }
}
