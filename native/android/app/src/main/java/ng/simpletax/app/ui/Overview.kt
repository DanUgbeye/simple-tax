package ng.simpletax.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ng.simpletax.app.AppModel
import ng.simpletax.app.Route
import ng.simpletax.core.Session
import ng.simpletax.core.SourceKind
import ng.simpletax.core.SourceYear
import java.util.Locale

fun pct(f: Double) = String.format(Locale.US, if (f * 100 < 10) "%.1f%%" else "%.0f%%", f * 100)

@Composable
fun OverviewScreen(model: AppModel, s: Session) {
    val result = load(model) { s.summary(model.year) }
    val name = s.profile().name
    Page("Overview", actions = {
        YearPicker(model, s)
        Avatar(name) { model.push(Route.Settings) }
    }) {
        val sum = result.getOrElse { e -> item { LoadError(e) }; return@Page }
        val t = sum.tax
        if (t.configMissing || !t.verified) item {
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Palette.warningTint).clickable { model.push(Route.Settings) }.padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.WarningAmber, null, tint = Palette.warning, modifier = Modifier.size(18.dp))
                HSpace(10)
                Text(
                    if (t.configMissing) "No tax rules for ${sum.taxYear} yet. Totals only." else "Tax bands not verified yet. Estimates only.",
                    color = Palette.warning, fontSize = 14.sp, modifier = Modifier.weight(1f),
                )
                Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = Palette.warning, modifier = Modifier.size(18.dp))
            }
            VSpace(14)
        }
        item {
            Panel {
                Mono("Estimated tax · ${sum.taxYear}")
                VSpace(4)
                Amount(t.taxDue)
                Quiet("${String.format(Locale.US, "%.1f%%", t.effectiveRate * 100)} effective on ${moneyShort(t.totalIncome)} income")
                VSpace(14)
                LineItem("Estimated tax", money(t.taxDue))
                LineItem("− PAYE and WHT already paid", minus(t.taxAlreadyPaid))
                LineItem(if (t.balance >= 0) "= Still to pay" else "= Overpaid", money(kotlin.math.abs(t.balance)), strong = true)
            }
            VSpace(12)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Panel(Modifier.weight(1f)) {
                    Mono("Total income")
                    VSpace(6)
                    Text(moneyShort(sum.totalGross), fontSize = 20.sp, fontWeight = FontWeight.Bold)
                    Quiet(plural(sum.sources.size, "source"))
                }
                Panel(Modifier.weight(1f)) {
                    Mono("Net kept")
                    VSpace(6)
                    Text(moneyShort(sum.netAfterTax), fontSize = 20.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                    Quiet("after estimated tax")
                }
            }
            SectionLabel("By income source", "See all") { model.select(ng.simpletax.app.Tab.Income) }
            Group {
                sum.sources.forEachIndexed { i, sy ->
                    if (i > 0) Hairline()
                    SourceRow(sy, value = moneyShort(sy.taxShare), note = "${pct(sy.share)} of tax", sub = sourceSubtitle(sy)) { model.push(Route.Source(sy.source.id)) }
                }
                if (sum.sources.isEmpty()) ListRow("No income yet", "Add a job or a business under Income.")
            }
            SectionLabel("How it's worked out")
            Panel {
                LineItem("Employment income", money(t.employmentGross))
                LineItem("Side income, after costs", money(t.sideIncomeProfit))
                LineItem("Income after costs", money(t.totalIncome), strong = true)
                LineItem("Pension, NHF and NHIS", minus(t.statutoryDeductions))
                LineItem("Rent relief", minus(t.rentRelief))
                if (t.otherReliefs > 0) LineItem("Other reliefs", minus(t.otherReliefs))
                LineItem("Taxable income", money(t.taxableIncome), strong = true)
                for (b in t.bandCharges.filter { it.amountInBand > 0 }) LineItem("${b.label} at ${pct(b.rate)}", money(b.tax))
                LineItem("Tax due", money(t.taxDue), strong = true)
            }
            VSpace(10)
            Quiet("${t.regime} · ${sum.recordCount} records" + (t.lastVerified?.let { " · rules checked ${longDate(it)}" } ?: ""), Modifier.padding(horizontal = 4.dp), size = 12.sp)
        }
    }
}

fun sourceSubtitle(sy: SourceYear): String =
    if (sy.source.kind == SourceKind.SALARIED) "Salaried · ${plural(sy.records.toInt(), "record")}" else "Freelance · ${plural(sy.records.toInt(), "record")}"

@Composable
fun SourceRow(sy: SourceYear, value: String, note: String, sub: String, onClick: () -> Unit) {
    val salaried = sy.source.kind == SourceKind.SALARIED
    ListRow(
        title = sy.source.name,
        subtitle = sub,
        value = value,
        note = note,
        icon = sourceIcon(sy.source.kind, sy.source.name),
        iconTint = if (salaried) MaterialTheme.colorScheme.primary else Palette.orange,
        iconBackground = if (salaried) MaterialTheme.colorScheme.secondaryContainer else Palette.warningTint,
        onClick = onClick,
    )
}

@Composable
fun StatStrip(vararg stats: Triple<String, String, Boolean>) {
    Panel(padding = 14) {
        Row {
            stats.forEachIndexed { i, (label, value, accent) ->
                Column(Modifier.weight(1f).padding(start = if (i > 0) 12.dp else 0.dp)) {
                    Mono(label)
                    VSpace(4)
                    Text(value, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, color = if (accent) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface, maxLines = 1)
                }
            }
        }
    }
}
