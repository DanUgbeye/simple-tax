package ng.simpletax.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ng.simpletax.app.AppModel
import ng.simpletax.app.ExpenseDraft
import ng.simpletax.core.Expense
import ng.simpletax.core.Session
import ng.simpletax.core.SourceKind
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

enum class ExpenseFilter(val label: String) { All("All"), Linked("Linked"), Overheads("Overheads"), NotDeductible("Not deductible") }

@Composable
fun ExpensesScreen(model: AppModel, s: Session) {
    val result = load(model) { Triple(s.expenses(model.year), s.sources(), s.payouts(null)) }
    var query by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf(ExpenseFilter.All) }
    Page("Expenses", actions = {
        YearPicker(model, s)
        AddButton("New expense") { model.draft = ExpenseDraft() }
    }) {
        val (all, sources, payouts) = result.getOrElse { e -> item { LoadError(e) }; return@Page }
        val byId = sources.associateBy { it.id }
        val clients = payouts.associate { it.id to it.client }
        fun deductible(e: Expense) = byId[e.sourceId]?.kind == SourceKind.FREELANCE
        val shown = all.filter { e ->
            when (filter) {
                ExpenseFilter.All -> true
                ExpenseFilter.Linked -> e.payoutId != null
                ExpenseFilter.Overheads -> e.payoutId == null && deductible(e)
                ExpenseFilter.NotDeductible -> !deductible(e)
            } && (query.isBlank() || listOfNotNull(e.description, e.vendor, byId[e.sourceId]?.name).any { it.contains(query, ignoreCase = true) })
        }.sortedWith(compareByDescending<Expense> { it.date }.thenByDescending { it.id })
        item {
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant).padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.Search, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(20.dp))
                HSpace(8)
                Box(Modifier.weight(1f)) {
                    if (query.isEmpty()) Quiet("Search expenses", size = 16.sp)
                    BasicTextField(query, { query = it }, singleLine = true, textStyle = TextStyle(fontSize = 16.sp, color = MaterialTheme.colorScheme.onSurface), cursorBrush = SolidColor(MaterialTheme.colorScheme.primary), modifier = Modifier.fillMaxWidth())
                }
            }
            VSpace(10)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (f in ExpenseFilter.entries) {
                    FilterChip(
                        selected = filter == f,
                        onClick = { filter = f },
                        label = { Text(f.label) },
                        shape = RoundedCornerShape(18.dp),
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = MaterialTheme.colorScheme.onBackground,
                            selectedLabelColor = MaterialTheme.colorScheme.background,
                        ),
                    )
                }
            }
            VSpace(12)
            Row(Modifier.padding(horizontal = 4.dp), verticalAlignment = Alignment.Bottom) {
                Column(Modifier.weight(1f)) {
                    Mono("Total costs · ${model.year}")
                    Text(moneyShort(shown.sumOf { it.amount }), fontSize = 24.sp, fontWeight = FontWeight.Bold)
                }
                Quiet(plural(shown.size, "expense"))
            }
        }
        for ((month, list) in shown.groupBy { monthOf(it.date) }) {
            item {
                SectionLabel(month.substringBefore(" "))
                Group {
                    list.forEachIndexed { i, e ->
                        if (i > 0) Hairline()
                        val src = byId[e.sourceId]?.name ?: "?"
                        val how = when {
                            e.payoutId != null -> clients[e.payoutId] ?: "linked"
                            deductible(e) -> "overhead"
                            else -> "not deductible"
                        }
                        ListRow(e.description, "$src · $how", moneyShort(e.amount), shortDate(e.date), icon = categoryIcon(e.category))
                    }
                }
            }
        }
        if (shown.isEmpty()) item { VSpace(30); Quiet(if (all.isEmpty()) "No expenses this year. Add one with +." else "Nothing matches.", Modifier.fillMaxWidth()) }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NewExpenseSheet(model: AppModel, s: Session, draft: ExpenseDraft, onDismiss: () -> Unit) {
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = MaterialTheme.colorScheme.background) {
        NewExpenseForm(model, s, draft, onDismiss)
    }
}

/** The sheet's content; separate so screenshot tests can render it without a window. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NewExpenseForm(model: AppModel, s: Session, draft: ExpenseDraft, onDone: () -> Unit) {
    val sources = remember { s.sources().filter { !it.archived } }
    val payouts = remember { s.payouts(null) }
    var amount by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var vendor by remember { mutableStateOf("") }
    var date by remember { mutableStateOf(today()) }
    var sourceId by remember { mutableStateOf(draft.sourceId ?: sources.firstOrNull { it.kind == SourceKind.FREELANCE }?.id ?: sources.firstOrNull()?.id) }
    var payoutId by remember { mutableStateOf(draft.payoutId) }
    var category by remember { mutableStateOf("software") }
    var error by remember { mutableStateOf<String?>(null) }
    var pickingDate by remember { mutableStateOf(false) }
    val sourcePayouts = payouts.filter { it.sourceId == sourceId }.sortedByDescending { it.date }

    fun save() {
        val kobo = parseAmount(amount)
        val sid = sourceId
        error = when {
            sid == null -> "Add a job or a business first."
            kobo == null || kobo <= 0 -> "Enter the amount, like 18,000."
            description.isBlank() -> "Say what the expense was for."
            else -> null
        }
        if (error != null) return
        runCatching {
            s.saveExpense(Expense(0, sid!!, date, description.trim(), vendor.trim().ifEmpty { null }, kobo!!, category, payoutId))
        }.onSuccess {
            model.year = it.date.take(4).toIntOrNull() ?: model.year
            model.changed()
            onDone()
        }.onFailure { error = it.message }
    }

    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = onDone) { Text("Cancel", fontSize = 17.sp) }
            Text("New expense", fontSize = 17.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
            TextButton(onClick = ::save) { Text("Save", fontSize = 17.sp, fontWeight = FontWeight.SemiBold) }
        }
        VSpace(8)
        Mono("Amount", Modifier.align(Alignment.CenterHorizontally))
        Row(Modifier.align(Alignment.CenterHorizontally).padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(ng.simpletax.core.amountParts(0, LocalCurrency.current).symbol, fontSize = 26.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.SemiBold)
            Box(contentAlignment = Alignment.CenterStart) {
                if (amount.isEmpty()) Text("0", fontSize = 44.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.outlineVariant)
                BasicTextField(
                    amount,
                    { amount = it.filter { c -> c.isDigit() || c == '.' || c == ',' } },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    textStyle = TextStyle(fontSize = 44.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface),
                    cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                    modifier = Modifier.padding(start = 2.dp).width(IntrinsicSize.Min).widthIn(min = 28.dp),
                )
            }
        }
        Quiet("Deducted in ${date.take(4)}, the year it was paid", Modifier.align(Alignment.CenterHorizontally).padding(top = 2.dp, bottom = 14.dp))
        Group {
            FieldRow("Description", description, { description = it }, "Domain + hosting")
            Hairline()
            ListRow("Date paid", value = longDate(date), onClick = { pickingDate = true })
            Hairline()
            FieldRow("Paid to", vendor, { vendor = it }, "Optional")
        }
        SectionLabel("Income source")
        Group {
            PickerRow("Source", sources.firstOrNull { it.id == sourceId }?.name ?: "Choose", sources.map { it.name }) {
                sourceId = sources[it].id
                payoutId = null
            }
            Hairline()
            PickerRow(
                "Linked payout",
                sourcePayouts.firstOrNull { it.id == payoutId }?.client ?: "None",
                listOf("None") + sourcePayouts.map { "${it.client} · ${shortDate(it.date)}" },
                enabled = sourcePayouts.isNotEmpty(),
            ) { payoutId = if (it == 0) null else sourcePayouts[it - 1].id }
            Hairline()
            PickerRow("Category", categoryLabel(category), CATEGORIES.map { it.second }) { category = CATEGORIES[it].first }
        }
        VSpace(8)
        Quiet("Linked costs reduce that payout's profit. They keep their own payment year.", Modifier.padding(horizontal = 4.dp))
        if (error != null) Text(error!!, color = Palette.danger, fontSize = 14.sp, modifier = Modifier.padding(top = 12.dp, start = 4.dp))
    }

    if (pickingDate) {
        val initial = runCatching { LocalDate.parse(date).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli() }.getOrNull()
        val state = rememberDatePickerState(initialSelectedDateMillis = initial)
        DatePickerDialog(
            onDismissRequest = { pickingDate = false },
            confirmButton = {
                TextButton(onClick = {
                    state.selectedDateMillis?.let { date = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString() }
                    pickingDate = false
                }) { Text("OK") }
            },
            dismissButton = { TextButton(onClick = { pickingDate = false }) { Text("Cancel") } },
        ) { DatePicker(state) }
    }
}

/** "Label            value" with the value editable in place. */
@Composable
fun FieldRow(label: String, value: String, onChange: (String) -> Unit, placeholder: String, keyboard: KeyboardType = KeyboardType.Text) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 16.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, fontSize = 16.sp, modifier = Modifier.padding(end = 12.dp))
        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) {
            if (value.isEmpty()) Quiet(placeholder, size = 16.sp)
            BasicTextField(
                value, onChange, singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = keyboard),
                textStyle = TextStyle(fontSize = 16.sp, textAlign = TextAlign.End, color = MaterialTheme.colorScheme.onSurfaceVariant),
                cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
fun PickerRow(label: String, value: String, options: List<String>, enabled: Boolean = true, onPick: (Int) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.fillMaxWidth().clickable(enabled = enabled) { open = true }.padding(horizontal = 16.dp, vertical = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(label, fontSize = 16.sp, modifier = Modifier.weight(1f))
            Text(value, fontSize = 16.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (enabled) Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(20.dp))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }, modifier = Modifier.align(Alignment.TopEnd)) {
            options.forEachIndexed { i, o -> DropdownMenuItem(text = { Text(o) }, onClick = { open = false; onPick(i) }) }
        }
    }
}
