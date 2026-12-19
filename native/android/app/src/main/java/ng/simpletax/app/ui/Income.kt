package ng.simpletax.app.ui

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ng.simpletax.app.AppModel
import ng.simpletax.app.ExpenseDraft
import ng.simpletax.app.Route
import ng.simpletax.core.Payout
import ng.simpletax.core.Payslip
import ng.simpletax.core.Session
import ng.simpletax.core.Source
import ng.simpletax.core.SourceKind
import java.time.LocalDate

@Composable
fun IncomeScreen(model: AppModel, s: Session) {
    val result = load(model) { Triple(s.summary(model.year), s.payouts(model.year), s.payslips(model.year)) }
    var adding by remember { mutableStateOf(false) }
    Page("Income", actions = {
        YearPicker(model, s)
        AddButton("New source") { adding = true }
    }) {
        val (sum, payouts, slips) = result.getOrElse { e -> item { LoadError(e) }; return@Page }
        val costs = sum.sources.sumOf { it.deductibleCosts }
        item {
            Panel {
                Mono("Total gross · ${sum.taxYear}")
                VSpace(4)
                Amount(sum.totalGross)
                HorizontalDivider(Modifier.padding(vertical = 12.dp), color = MaterialTheme.colorScheme.outlineVariant)
                Row {
                    androidx.compose.foundation.layout.Column(Modifier.weight(1f)) {
                        Mono("Costs"); Text(moneyShort(costs), fontSize = 18.sp)
                    }
                    androidx.compose.foundation.layout.Column(Modifier.weight(1f)) {
                        Mono("Net kept"); Text(moneyShort(sum.totalGross - costs), fontSize = 18.sp, color = MaterialTheme.colorScheme.primary)
                    }
                }
            }
            SectionLabel("Sources · ${sum.sources.size}")
            Group {
                sum.sources.forEachIndexed { i, sy ->
                    if (i > 0) Hairline()
                    val count = if (sy.source.kind == SourceKind.SALARIED) plural(slips.count { it.sourceId == sy.source.id }, "payslip")
                    else plural(payouts.count { it.sourceId == sy.source.id }, "payout")
                    SourceRow(sy, value = moneyShort(sy.net), note = "gross ${moneyShort(sy.gross)}", sub = "${kindLabel(sy.source.kind)} · $count") {
                        model.push(Route.Source(sy.source.id))
                    }
                }
                if (sum.sources.isEmpty()) ListRow("No sources yet", "Add your job or a business with +.")
            }
            VSpace(10)
            Quiet("Each source keeps its own payouts or payslips and costs. Freelance losses stay inside their source.", Modifier.padding(horizontal = 4.dp))
        }
    }
    if (adding) NewSourceDialog(model, s) { adding = false }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SourceScreen(model: AppModel, s: Session, id: Long) {
    val result = load(model, id) {
        val source = s.sources().first { it.id == id }
        SourceData(
            source,
            s.summary(model.year).sources.firstOrNull { it.source.id == id },
            s.payouts(model.year).filter { it.sourceId == id }.sortedByDescending { it.date },
            s.payslips(model.year).filter { it.sourceId == id },
            s.expenses(model.year).filter { it.sourceId == id }.sortedByDescending { it.date },
        )
    }
    var tab by remember { mutableIntStateOf(0) }
    var recording by remember { mutableStateOf(false) }
    val d = result.getOrNull()
    Page(
        title = d?.source?.name ?: "Source",
        subtitle = d?.source?.let { listOfNotNull(kindLabel(it.kind), it.detail).joinToString(" · ") },
        back = "Income",
        onBack = { model.pop() },
        actions = { YearPicker(model, s) },
    ) {
        if (d == null) { item { LoadError(result.exceptionOrNull()!!) }; return@Page }
        val salaried = d.source.kind == SourceKind.SALARIED
        val gross = d.year?.gross ?: 0
        val costs = d.year?.costs ?: 0
        item {
            StatStrip(Triple("Gross", moneyShort(gross), false), Triple("Costs", moneyShort(costs), false), Triple("Net kept", moneyShort(d.year?.net ?: 0), true))
            VSpace(14)
            val first = if (salaried) "Payslips · ${d.payslips.size}" else "Payouts · ${d.payouts.size}"
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                listOf(first, "Expenses · ${d.expenses.size}").forEachIndexed { i, label ->
                    SegmentedButton(selected = tab == i, onClick = { tab = i }, shape = SegmentedButtonDefaults.itemShape(i, 2), icon = {}) { Text(label) }
                }
            }
            VSpace(12)
            if (!salaried) Panel(padding = 12) {
                Row(verticalAlignment = Alignment.Top) {
                    Icon(Icons.Outlined.Info, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(16.dp).padding(top = 2.dp))
                    HSpace(8)
                    Quiet("Losses stay here. If costs exceed payouts, this source counts as zero profit.")
                }
            }
            if (salaried && d.expenses.isNotEmpty() && tab == 1) Quiet("A job's costs are kept for your records. They don't reduce PAYE income.", Modifier.padding(horizontal = 4.dp))
            SectionLabel("${model.year}")
            Group {
                when {
                    tab == 1 -> {
                        d.expenses.forEachIndexed { i, e ->
                            if (i > 0) Hairline()
                            ListRow(e.description, "${shortDate(e.date)} · ${categoryLabel(e.category)}", moneyShort(e.amount), icon = categoryIcon(e.category))
                        }
                        if (d.expenses.isEmpty()) ListRow("No costs this year")
                    }
                    salaried -> {
                        d.payslips.forEachIndexed { i, p ->
                            if (i > 0) Hairline()
                            ListRow(p.periodLabel, "PAYE ${moneyShort(p.payeDeducted)} · pension ${moneyShort(p.pension)}", moneyShort(p.grossPay))
                        }
                        if (d.payslips.isEmpty()) ListRow("No payslips this year")
                    }
                    else -> {
                        d.payouts.forEachIndexed { i, p ->
                            if (i > 0) Hairline()
                            val linked = d.expenses.filter { it.payoutId == p.id }.sumOf { it.amount }
                            ListRow(
                                p.client,
                                listOfNotNull(shortDate(p.date), p.description).joinToString(" · "),
                                value = if (p.grossAmount == 0L) "—" else moneyShort(p.grossAmount - linked),
                                note = if (p.grossAmount == 0L) "no amount yet" else "gross ${moneyShort(p.grossAmount)}",
                                onClick = { model.push(Route.Payout(p.id)) },
                            )
                        }
                        if (d.payouts.isEmpty()) ListRow("No payouts this year")
                    }
                }
            }
            VSpace(18)
            Button(
                onClick = { if (tab == 1) model.draft = ExpenseDraft(sourceId = id) else recording = true },
                modifier = Modifier.fillMaxWidth().height(52.dp),
                shape = RoundedCornerShape(14.dp),
            ) {
                Icon(Icons.Outlined.Add, null)
                HSpace(6)
                Text(if (tab == 1) "Add expense" else if (salaried) "Add payslip" else "Record payout", fontSize = 17.sp)
            }
        }
    }
    if (recording && d != null) {
        if (d.source.kind == SourceKind.SALARIED) PayslipDialog(model, s, d.source) { recording = false }
        else PayoutDialog(model, s, d.source) { recording = false }
    }
}

private data class SourceData(
    val source: Source,
    val year: ng.simpletax.core.SourceYear?,
    val payouts: List<Payout>,
    val payslips: List<Payslip>,
    val expenses: List<ng.simpletax.core.Expense>,
)

@Composable
fun PayoutScreen(model: AppModel, s: Session, id: Long) {
    val result = load(model, id) { s.payoutDetail(id) to s.sources() }
    val (d, sources) = result.getOrNull() ?: (null to emptyList())
    val source = sources.firstOrNull { it.id == d?.payout?.sourceId }
    Page(
        title = d?.payout?.client ?: "Payout",
        subtitle = d?.payout?.let { listOfNotNull(it.description, longDate(it.date)).joinToString(" · ") },
        back = source?.name ?: "Back",
        onBack = { model.pop() },
    ) {
        if (d == null) { item { LoadError(result.exceptionOrNull()!!) }; return@Page }
        val p = d.payout
        item {
            Panel {
                Mono("Net kept")
                VSpace(4)
                Amount(d.net)
                VSpace(10)
                LineItem("Gross received", money(p.grossAmount))
                LineItem("− Linked job costs", minus(d.linkedTotal))
                LineItem("= Net kept", money(d.net), strong = true)
                VSpace(8)
                Panel(padding = 12, color = MaterialTheme.colorScheme.background) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        androidx.compose.foundation.layout.Column(Modifier.weight(1f)) {
                            Text("Withholding credit", fontSize = 15.sp)
                            Quiet("Offsets your tax bill. Not subtracted.", size = 12.sp)
                        }
                        Text(money(p.whtDeducted), fontSize = 15.sp)
                    }
                }
            }
            SectionLabel("Linked expenses · ${d.linkedExpenses.size}", "Add") { model.draft = ExpenseDraft(p.sourceId, p.id) }
            Group {
                d.linkedExpenses.forEachIndexed { i, e ->
                    if (i > 0) Hairline()
                    val year = e.date.take(4)
                    val sub = shortDate(e.date) + if (year != p.date.take(4)) " · deducted in $year" else listOfNotNull(e.vendor).joinToString { " · $it" }
                    ListRow(e.description, sub, moneyShort(e.amount), icon = categoryIcon(e.category))
                }
                if (d.linkedExpenses.isEmpty()) ListRow("No costs linked", "Costs for this job reduce what you kept from it.")
            }
            VSpace(10)
            Quiet("Linked costs reduce this payout's profit. They still count once, in the year they were paid.", Modifier.padding(horizontal = 4.dp))
        }
    }
}

fun today(): String = LocalDate.now().toString()
