package ng.simpletax.app

import android.os.Bundle
import android.os.SystemClock
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import ng.simpletax.app.ui.SimpleTaxApp
import ng.simpletax.app.ui.SimpleTaxTheme
import java.io.File

/** One model for the process, so rotating the phone keeps you unlocked. */
object Models {
    var model: AppModel? = null
}

class MainActivity : ComponentActivity() {
    private var stoppedAt = 0L

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        // Money on screen: keep it out of screenshots and the app switcher.
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        val model = Models.model ?: AppModel(File(filesDir, "simpletax.db").path).also { Models.model = it }
        setContent { SimpleTaxTheme { SimpleTaxApp(model) } }
    }

    override fun onStop() {
        super.onStop()
        stoppedAt = SystemClock.elapsedRealtime()
    }

    override fun onStart() {
        super.onStart()
        // Auto-lock after 5 minutes away.
        if (stoppedAt != 0L && SystemClock.elapsedRealtime() - stoppedAt > AUTO_LOCK_MS) Models.model?.lock()
    }

    companion object {
        const val AUTO_LOCK_MS = 5 * 60 * 1000L
    }
}
