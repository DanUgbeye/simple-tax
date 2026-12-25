package ng.simpletax.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Backspace
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import ng.simpletax.app.AppModel

const val PASSCODE_LENGTH = 6

@Composable
fun LockScreen(model: AppModel) {
    var creating by remember { mutableStateOf(false) }
    if (model.profiles.isEmpty() || creating) {
        CreateProfileScreen(model, canGoBack = model.profiles.isNotEmpty()) { creating = false }
    } else {
        UnlockScreen(model) { creating = true }
    }
}

@Composable
fun AppMark(size: Int = 64) {
    Box(Modifier.size(size.dp).clip(RoundedCornerShape((size * 0.25).dp)).background(Color(0xFF16171A)), contentAlignment = Alignment.Center) {
        Text("S", color = Color.White, fontSize = (size * 0.5).sp, fontWeight = FontWeight.Bold)
        Box(Modifier.align(Alignment.BottomEnd).padding(end = (size * 0.2).dp, bottom = (size * 0.24).dp).size((size * 0.11).dp).clip(CircleShape).background(Palette.action))
    }
}

@Composable
fun UnlockScreen(model: AppModel, onNewProfile: () -> Unit) {
    var index by remember { mutableIntStateOf(0) }
    var pin by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var picking by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val profile = model.profiles[index.coerceIn(0, model.profiles.lastIndex)]

    fun press(d: String) {
        if (busy || pin.length >= PASSCODE_LENGTH) return
        error = null
        pin += d
        if (pin.length == PASSCODE_LENGTH) {
            busy = true
            val attempt = pin
            scope.launch {
                // Argon2 takes a moment: keep it off the main thread.
                val result = withContext(Dispatchers.Default) { runCatching { model.vault.unlock(profile.id, attempt) } }
                busy = false
                result.onSuccess { model.open(it) }.onFailure { error = it.message; pin = "" }
            }
        }
    }

    Column(Modifier.fillMaxSize().safeDrawingPadding().padding(horizontal = 32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Spacer(Modifier.height(56.dp))
        AppMark()
        VSpace(18)
        Box {
            Text(
                profile.name,
                fontSize = 22.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.clickable(enabled = model.profiles.size > 1) { picking = true },
            )
            DropdownMenu(expanded = picking, onDismissRequest = { picking = false }) {
                model.profiles.forEachIndexed { i, p -> DropdownMenuItem(text = { Text(p.name) }, onClick = { index = i; pin = ""; picking = false }) }
            }
        }
        VSpace(6)
        Quiet(if (model.profiles.size > 1) "Enter your passcode · tap the name to switch" else "Enter your passcode", size = 15.sp)
        VSpace(24)
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            repeat(PASSCODE_LENGTH) { i ->
                val filled = i < pin.length
                Box(
                    Modifier.size(14.dp).clip(CircleShape)
                        .background(if (filled) MaterialTheme.colorScheme.onBackground else Color.Transparent)
                        .border(1.5.dp, if (error != null) Palette.danger else MaterialTheme.colorScheme.onBackground, CircleShape),
                )
            }
        }
        Text(error ?: " ", color = Palette.danger, fontSize = 14.sp, modifier = Modifier.padding(top = 14.dp))
        Spacer(Modifier.weight(1f))
        Keypad(onDigit = ::press, onDelete = { if (!busy) pin = pin.dropLast(1) })
        TextButton(onClick = onNewProfile, modifier = Modifier.padding(vertical = 10.dp)) { Text("New profile", fontSize = 16.sp) }
    }
}

private val LETTERS = mapOf("2" to "ABC", "3" to "DEF", "4" to "GHI", "5" to "JKL", "6" to "MNO", "7" to "PQRS", "8" to "TUV", "9" to "WXYZ")

@Composable
fun Keypad(onDigit: (String) -> Unit, onDelete: () -> Unit) {
    val rows = listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"), listOf("", "0", "⌫"))
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        for (r in rows) {
            Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
                for (k in r) {
                    val mod = Modifier.size(76.dp).clip(CircleShape)
                    when (k) {
                        "" -> Spacer(mod)
                        "⌫" -> Box(mod.clickable(onClick = onDelete), contentAlignment = Alignment.Center) {
                            Icon(Icons.AutoMirrored.Outlined.Backspace, contentDescription = "Delete")
                        }
                        else -> Box(mod.background(MaterialTheme.colorScheme.surfaceVariant).clickable { onDigit(k) }, contentAlignment = Alignment.Center) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(k, fontSize = 30.sp, lineHeight = 32.sp)
                                LETTERS[k]?.let { Text(it, fontSize = 10.sp, letterSpacing = 1.5.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun CreateProfileScreen(model: AppModel, canGoBack: Boolean, onBack: () -> Unit) {
    var name by remember { mutableStateOf("") }
    var pin by remember { mutableStateOf("") }
    var again by remember { mutableStateOf("") }
    var demo by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val pinKeys = KeyboardOptions(keyboardType = KeyboardType.NumberPassword)

    fun create() {
        error = when {
            name.isBlank() -> "Add your name."
            pin.length != PASSCODE_LENGTH || !pin.all { it.isDigit() } -> "The passcode is 6 digits."
            pin != again -> "The two passcodes don't match."
            else -> null
        }
        if (error != null) return
        busy = true
        scope.launch {
            val result = withContext(Dispatchers.Default) {
                runCatching { model.vault.createProfile(name.trim(), "NGN", pin).also { if (demo) it.seedDemo() } }
            }
            busy = false
            result.onSuccess { model.open(it) }.onFailure { error = it.message }
        }
    }

    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        VSpace(48)
        AppMark()
        VSpace(18)
        Text("Welcome to SimpleTax", fontSize = 26.sp, fontWeight = FontWeight.Bold)
        VSpace(8)
        Quiet(
            "Keep your income, costs and reliefs in one place and see your tax as you go. Everything stays on this phone, encrypted with your passcode.",
            Modifier.fillMaxWidth(),
            size = 15.sp,
        )
        VSpace(24)
        OutlinedTextField(name, { name = it }, label = { Text("Your name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        VSpace(10)
        OutlinedTextField(pin, { pin = it.take(PASSCODE_LENGTH) }, label = { Text("6-digit passcode") }, singleLine = true, keyboardOptions = pinKeys, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
        VSpace(10)
        OutlinedTextField(again, { again = it.take(PASSCODE_LENGTH) }, label = { Text("Passcode again") }, singleLine = true, keyboardOptions = pinKeys, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
        VSpace(16)
        Panel {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Add example data", fontSize = 16.sp)
                    Quiet("A salary, a design studio and some costs to look around with")
                }
                Switch(checked = demo, onCheckedChange = { demo = it })
            }
        }
        if (error != null) Text(error!!, color = Palette.danger, fontSize = 14.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 14.dp))
        VSpace(20)
        Button(onClick = ::create, enabled = !busy, modifier = Modifier.fillMaxWidth().height(52.dp), shape = RoundedCornerShape(14.dp)) {
            Text(if (busy) "Creating…" else "Create profile", fontSize = 17.sp)
        }
        if (canGoBack) TextButton(onClick = onBack, modifier = Modifier.padding(top = 6.dp)) { Text("Back to unlock") }
        VSpace(24)
    }
}
