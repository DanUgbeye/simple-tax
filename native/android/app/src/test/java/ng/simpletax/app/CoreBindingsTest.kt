package ng.simpletax.app

import ng.simpletax.core.CoreException
import ng.simpletax.core.Expense
import ng.simpletax.core.SourceKind
import ng.simpletax.core.Vault
import ng.simpletax.core.formatAmount
import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test
import java.nio.file.Files

/** The Kotlin bindings against the real core (host build), same figures as the Rust tests. */
class CoreBindingsTest {
    @Test
    fun demoYearMatchesTheRustEngine() {
        val vault = Vault.open(Files.createTempDirectory("st").resolve("t.db").toString())
        val s = vault.createProfile("Ada Obi", "NGN", "246810")
        s.seedDemo()
        val t = s.summary(2026).tax
        assertEquals(140_856_000L, t.taxDue)
        assertEquals(79_616_004L, t.balance)
        assertEquals("₦1,408,560.00", formatAmount(t.taxDue, "NGN"))

        val studio = s.sources().first { it.kind == SourceKind.FREELANCE }
        val before = s.summary(2026).totalCosts
        s.saveExpense(Expense(0, studio.id, "2026-12-18", "Figma seat", null, 3_650_000, "software", null))
        assertEquals(before + 3_650_000, s.summary(2026).totalCosts)

        try {
            vault.unlock(s.profile().id, "000000")
            fail("wrong passcode was accepted")
        } catch (e: CoreException.WrongPasscode) {
            assertEquals("That passcode isn't right.", e.message)
        }
    }
}
