package ng.simpletax.app.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ng.simpletax.app.AppModel
import ng.simpletax.core.Payout
import ng.simpletax.core.Payslip
import ng.simpletax.core.Relief
import ng.simpletax.core.ReliefKind
import ng.simpletax.core.Session
import ng.simpletax.core.Source
import ng.simpletax.core.SourceKind

/** One field of a small form: text, an amount, or a choice. */
sealed class Field(val label: String) {
    class Text(label: String, val initial: String = "", val keyboard: KeyboardType = KeyboardType.Text) : Field(label)
    class Choice(label: String, val options: List<String>, val initial: Int = 0) : Field(label)
}

/** A dialog that collects [fields]; [onSubmit] gets each value as typed (choices as their index) and returns an error or null. */
@Composable
fun FormDialog(title: String, fields: List<Field>, confirm: String, onDismiss: () -> Unit, onSubmit: (List<String>) -> String?) {
    val values = remember { mutableStateListOf(*fields.map { if (it is Field.Text) it.initial else (it as Field.Choice).initial.toString() }.toTypedArray()) }
    var error by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                fields.forEachIndexed { i, f ->
                    when (f) {
                        is Field.Text -> OutlinedTextField(
                            values[i], { values[i] = it }, label = { Text(f.label) }, singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = f.keyboard),
                            modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
                        )
                        is Field.Choice -> {
                            var open by remember { mutableStateOf(false) }
                            Box(Modifier.padding(bottom = 8.dp)) {
                                OutlinedButton(onClick = { open = true }, modifier = Modifier.fillMaxWidth()) {
                                    Text("${f.label}: ${f.options[values[i].toInt()]}")
                                }
                                DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
                                    f.options.forEachIndexed { j, o -> DropdownMenuItem(text = { Text(o) }, onClick = { values[i] = j.toString(); open = false }) }
                                }
                            }
                        }
                    }
                }
                if (error != null) Text(error!!, color = Palette.danger, fontSize = 14.sp)
            }
        },
        confirmButton = { TextButton(onClick = { error = onSubmit(values.toList()); if (error == null) onDismiss() }) { Text(confirm) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

private fun amountOrError(text: String, what: String, optional: Boolean = false): Pair<Long?, String?> {
    if (optional && text.isBlank()) return 0L to null
    val v = parseAmount(text) ?: return null to "Enter $what, like 18,000."
    return v to null
}

/** Runs a save against the core; returns its message if it refuses. */
private inline fun AppModel.write(block: () -> Unit): String? =
    runCatching(block).fold({ changed(); null }, { it.message ?: "Couldn't save." })

@Composable
fun NewSourceDialog(model: AppModel, s: Session, onDismiss: () -> Unit) {
    FormDialog(
        "New source",
        listOf(Field.Choice("Kind", listOf("Job (salaried)", "Business or side income")), Field.Text("Name"), Field.Text("What it is (optional)")),
        "Add", onDismiss,
    ) { (kind, name, detail) ->
        if (name.isBlank()) return@FormDialog "Add a name."
        model.write { s.saveSource(Source(0, if (kind == "0") SourceKind.SALARIED else SourceKind.FREELANCE, name.trim(), detail.trim().ifEmpty { null }, false)) }
    }
}

@Composable
fun PayoutDialog(model: AppModel, s: Session, source: Source, onDismiss: () -> Unit) {
    FormDialog(
        "Record payout",
        listOf(
            Field.Text("Client"),
            Field.Text("Date paid", today()),
            Field.Text("Amount received", keyboard = KeyboardType.Decimal),
            Field.Text("WHT deducted (optional)", keyboard = KeyboardType.Decimal),
            Field.Text("For (optional)"),
        ),
        "Save", onDismiss,
    ) { v ->
        if (v[0].isBlank()) return@FormDialog "Who paid you?"
        val (gross, e1) = amountOrError(v[2], "the amount"); if (e1 != null) return@FormDialog e1
        val (wht, e2) = amountOrError(v[3], "the WHT", optional = true); if (e2 != null) return@FormDialog e2
        model.write { s.savePayout(Payout(0, source.id, v[1].trim(), v[0].trim(), v[4].trim().ifEmpty { null }, gross!!, wht!!)) }
    }
}

@Composable
fun PayslipDialog(model: AppModel, s: Session, source: Source, onDismiss: () -> Unit) {
    FormDialog(
        "Add payslip",
        listOf(
            Field.Text("Month", "${MONTHS[java.time.LocalDate.now().monthValue - 1]} ${model.year}"),
            Field.Text("Gross pay", keyboard = KeyboardType.Decimal),
            Field.Text("PAYE deducted", keyboard = KeyboardType.Decimal),
            Field.Text("Pension (optional)", keyboard = KeyboardType.Decimal),
            Field.Text("NHF (optional)", keyboard = KeyboardType.Decimal),
        ),
        "Save", onDismiss,
    ) { v ->
        val (gross, e1) = amountOrError(v[1], "the gross pay"); if (e1 != null) return@FormDialog e1
        val (paye, e2) = amountOrError(v[2], "the PAYE", optional = true); if (e2 != null) return@FormDialog e2
        val (pension, e3) = amountOrError(v[3], "the pension", optional = true); if (e3 != null) return@FormDialog e3
        val (nhf, e4) = amountOrError(v[4], "the NHF", optional = true); if (e4 != null) return@FormDialog e4
        model.write { s.savePayslip(Payslip(0, source.id, model.year, v[0].trim(), gross!!, paye!!, pension!!, nhf!!, 0)) }
    }
}

val RELIEF_KINDS = listOf(ReliefKind.RENT, ReliefKind.LIFE_ASSURANCE, ReliefKind.PENSION, ReliefKind.NHF, ReliefKind.NHIS, ReliefKind.MORTGAGE_INTEREST)

@Composable
fun ReliefDialog(model: AppModel, s: Session, kind: ReliefKind, onDismiss: () -> Unit) {
    FormDialog(
        "Claim a relief",
        listOf(
            Field.Choice("Relief", RELIEF_KINDS.map(::reliefLabel), RELIEF_KINDS.indexOf(kind)),
            Field.Text("Details", if (kind == ReliefKind.RENT) "" else ""),
            Field.Text(if (kind == ReliefKind.RENT) "Annual rent paid" else "Amount for the year", keyboard = KeyboardType.Decimal),
        ),
        "Claim", onDismiss,
    ) { (k, detail, amount) ->
        val (kobo, e) = amountOrError(amount, "the amount"); if (e != null) return@FormDialog e
        model.write { s.saveRelief(Relief(0, model.year, RELIEF_KINDS[k.toInt()], detail.trim(), kobo!!)) }
    }
}
