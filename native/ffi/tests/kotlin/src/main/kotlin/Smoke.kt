import ng.simpletax.core.*
import java.nio.file.Files

fun main() {
    val dir = Files.createTempDirectory("simpletax")
    val vault = Vault.open(dir.resolve("t.db").toString())
    val session = vault.createProfile("Ada Obi", "NGN", "246810")
    session.seedDemo()

    val t = session.summary(2026).tax
    println("tax due     ${formatAmount(t.taxDue, "NGN")}")
    println("still to pay ${formatAmount(t.balance, "NGN")}")
    check(t.taxDue == 140_856_000L) { "tax due ${t.taxDue}" }
    check(t.balance == 79_616_004L) { "balance ${t.balance}" }

    val studio = session.sources().first { it.kind == SourceKind.FREELANCE }
    session.saveExpense(Expense(0, studio.id, "2026-12-18", "Figma seat", null, 3_650_000, "software", null))
    println("costs now   ${formatAmount(session.summary(2026).totalCosts, "NGN")}")

    try {
        vault.unlock(session.profile().id, "000000")
        error("wrong passcode was accepted")
    } catch (e: CoreException.WrongPasscode) {
        println("wrong passcode refused: ${e.message}")
    }
    println("Kotlin bindings OK")
}
