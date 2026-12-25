package ng.simpletax.app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import ng.simpletax.app.ui.LocalCurrency
import ng.simpletax.app.ui.NewExpenseForm
import ng.simpletax.app.ui.SimpleTaxApp
import ng.simpletax.app.ui.SimpleTaxTheme
import org.junit.Rule
import org.junit.Test
import java.nio.file.Files

/** Renders each screen on the real core with the example data. `gradle recordPaparazziDebug` writes the PNGs. */
class ScreensTest {
    @get:Rule
    val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_6, theme = "android:Theme.Material.Light.NoActionBar")

    private fun model(unlock: Boolean = true): AppModel {
        val m = AppModel(Files.createTempDirectory("st").resolve("t.db").toString())
        m.vault.createProfile("Adaeze Okafor", "NGN", "246810").seedDemo()
        if (unlock) m.open(m.vault.unlock(m.vault.profiles()[0].id, "246810")) else m.lock()
        m.year = 2026
        return m
    }

    private fun shot(m: AppModel, dark: Boolean = false) = paparazzi.snapshot { SimpleTaxTheme(dark = dark) { SimpleTaxApp(m) } }

    @Test fun unlock() = shot(model(unlock = false))
    @Test fun overview() = shot(model())
    @Test fun overviewDark() = shot(model(), dark = true)
    @Test fun income() = shot(model().apply { select(Tab.Income) })
    @Test fun source() = shot(model().apply { select(Tab.Income); push(Route.Source(session!!.sources().first { it.name == "A.O. Studio" }.id)) })
    @Test fun payout() = shot(model().apply { select(Tab.Income); push(Route.Payout(session!!.payouts(2026).first { it.client == "Studio North" }.id)) })
    @Test fun expenses() = shot(model().apply { select(Tab.Expenses) })
    @Test fun reliefs() = shot(model().apply { select(Tab.Reliefs) })
    @Test fun reports() = shot(model().apply { select(Tab.Reports) })
    @Test fun settings() = shot(model().apply { push(Route.Settings) })

    @Test
    fun newExpense() {
        val m = model()
        paparazzi.snapshot {
            SimpleTaxTheme {
                CompositionLocalProvider(LocalCurrency provides "NGN") {
                    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) { NewExpenseForm(m, m.session!!, ExpenseDraft()) {} }
                }
            }
        }
    }
}
