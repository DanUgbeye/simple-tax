package ng.simpletax.app

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import ng.simpletax.core.Profile
import ng.simpletax.core.Session
import ng.simpletax.core.Vault
import java.time.LocalDate

enum class Tab { Overview, Income, Expenses, Reliefs, Reports }

/** Pages pushed over a tab. */
sealed interface Route {
    data class Source(val id: Long) : Route
    data class Payout(val id: Long) : Route
    data object Settings : Route
}

/** What the new-expense sheet opens with. */
data class ExpenseDraft(val sourceId: Long? = null, val payoutId: Long? = null)

fun currentYear(): Int = LocalDate.now().year

/**
 * App state. All the work happens in the shared Rust core: this only remembers
 * which page is open and holds the unlocked session.
 */
class AppModel(dbPath: String) {
    val vault: Vault = Vault.open(dbPath)
    var profiles by mutableStateOf<List<Profile>>(vault.profiles())
        private set
    var session by mutableStateOf<Session?>(null)
        private set
    var year by mutableIntStateOf(currentYear())
    /** Bumped after every write so pages reload. */
    var revision by mutableIntStateOf(0)
        private set
    var tab by mutableStateOf(Tab.Overview)
    val stack = mutableStateListOf<Route>()
    var draft by mutableStateOf<ExpenseDraft?>(null)

    fun open(s: Session) {
        session = s
        val now = currentYear()
        // Start on the newest year with records, so a fresh unlock isn't an empty page.
        year = s.years(now).firstOrNull { it <= now } ?: now
        tab = Tab.Overview
        stack.clear()
    }

    /** Drops the session, and with it the data key. */
    fun lock() {
        session?.destroy()
        session = null
        stack.clear()
        draft = null
        profiles = vault.profiles()
    }

    fun changed() {
        revision++
    }

    fun push(r: Route) {
        stack.add(r)
    }

    fun pop() {
        stack.removeLastOrNull()
    }

    fun select(t: Tab) {
        tab = t
        stack.clear()
    }
}
