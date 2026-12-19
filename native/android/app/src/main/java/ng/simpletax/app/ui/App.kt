package ng.simpletax.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBackIos
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ng.simpletax.app.AppModel
import ng.simpletax.app.Route
import ng.simpletax.app.Tab
import ng.simpletax.app.currentYear
import ng.simpletax.core.Session

@Composable
fun SimpleTaxApp(model: AppModel) {
    val session = model.session
    CompositionLocalProvider(LocalCurrency provides (session?.profile()?.currency ?: "NGN")) {
        Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
            if (session == null) LockScreen(model) else MainScreen(model, session)
        }
    }
}

private val TABS: List<Triple<Tab, String, ImageVector>> = listOf(
    Triple(Tab.Overview, "Overview", Icons.Outlined.GridView),
    Triple(Tab.Income, "Income", Icons.Outlined.Payments),
    Triple(Tab.Expenses, "Expenses", Icons.AutoMirrored.Outlined.ReceiptLong),
    Triple(Tab.Reliefs, "Reliefs", Icons.Outlined.VerifiedUser),
    Triple(Tab.Reports, "Reports", Icons.Outlined.Description),
)

@Composable
fun MainScreen(model: AppModel, s: Session) {
    BackHandler(enabled = model.stack.isNotEmpty()) { model.pop() }
    Box(Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.statusBars)) {
            when (val r = model.stack.lastOrNull()) {
                is Route.Source -> SourceScreen(model, s, r.id)
                is Route.Payout -> PayoutScreen(model, s, r.id)
                Route.Settings -> SettingsScreen(model, s)
                null -> when (model.tab) {
                    Tab.Overview -> OverviewScreen(model, s)
                    Tab.Income -> IncomeScreen(model, s)
                    Tab.Expenses -> ExpensesScreen(model, s)
                    Tab.Reliefs -> ReliefsScreen(model, s)
                    Tab.Reports -> ReportsScreen(model, s)
                }
            }
        }
        FloatingTabBar(model, Modifier.align(Alignment.BottomCenter))
    }
    model.draft?.let { draft -> NewExpenseSheet(model, s, draft) { model.draft = null } }
}

/** Height the floating bar takes, so pages can scroll their last row clear of it. */
val TAB_BAR_SPACE = 96.dp

/** The tab bar as a floating pill above the content, as in current iOS and Android apps. */
@Composable
fun FloatingTabBar(model: AppModel, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier.navigationBarsPadding().padding(start = 16.dp, end = 16.dp, bottom = 12.dp).fillMaxWidth(),
        shape = RoundedCornerShape(32.dp),
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.97f),
        shadowElevation = 14.dp,
        border = BorderStroke(0.5.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Row(Modifier.padding(6.dp)) {
            for ((tab, label, icon) in TABS) {
                val selected = model.tab == tab
                val tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                Column(
                    Modifier.weight(1f).clip(RoundedCornerShape(26.dp))
                        .background(if (selected) MaterialTheme.colorScheme.secondaryContainer else Color.Transparent)
                        // Tapping the open tab again goes back to its first page.
                        .clickable(role = Role.Tab) { model.select(tab) }
                        .padding(vertical = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(22.dp))
                    Text(label, fontSize = 11.sp, color = tint, fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
                }
            }
        }
    }
}

/** A scrolling page with the large title, as in the design. */
@Composable
fun Page(
    title: String,
    subtitle: String? = null,
    back: String? = null,
    onBack: () -> Unit = {},
    actions: @Composable RowScope.() -> Unit = {},
    content: LazyListScope.() -> Unit,
) {
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = TAB_BAR_SPACE + WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding())) {
        item {
            Row(Modifier.fillMaxWidth().height(52.dp), verticalAlignment = Alignment.CenterVertically) {
                if (back != null) {
                    Row(Modifier.clip(RoundedCornerShape(8.dp)).clickable(onClick = onBack).padding(vertical = 6.dp, horizontal = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.AutoMirrored.Outlined.ArrowBackIos, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(16.dp))
                        Text(back, color = MaterialTheme.colorScheme.primary, fontSize = 17.sp)
                    }
                }
                Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.End), verticalAlignment = Alignment.CenterVertically, content = actions)
            }
            Text(title, fontSize = 32.sp, fontWeight = FontWeight.Bold, lineHeight = 38.sp)
            if (subtitle != null) Quiet(subtitle, Modifier.padding(top = 2.dp), size = 15.sp)
            VSpace(14)
        }
        content()
    }
}

@Composable
fun YearPicker(model: AppModel, s: Session) {
    var open by remember { mutableStateOf(false) }
    val years = remember(model.revision) { runCatching { s.years(currentYear()) }.getOrDefault(listOf(model.year)) }
    Box {
        Row(
            Modifier.clip(RoundedCornerShape(18.dp)).background(MaterialTheme.colorScheme.surface).clickable { open = true }.padding(horizontal = 12.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("${model.year}", fontSize = 15.sp, fontWeight = FontWeight.Medium)
            Icon(Icons.Outlined.ExpandMore, null, modifier = Modifier.size(18.dp))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            for (y in years) DropdownMenuItem(text = { Text("$y tax year") }, onClick = { model.year = y; open = false })
        }
    }
}

@Composable
fun AddButton(description: String, onClick: () -> Unit) {
    Box(
        Modifier.size(36.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary).clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(Icons.Outlined.Add, contentDescription = description, tint = MaterialTheme.colorScheme.onPrimary, modifier = Modifier.size(22.dp))
    }
}

/** Loads from the core again whenever the year or the data changes. */
@Composable
fun <T> load(model: AppModel, vararg keys: Any?, block: () -> T): Result<T> =
    remember(model.year, model.revision, *keys) { runCatching(block) }

@Composable
fun LoadError(e: Throwable) {
    Panel { Text("Couldn't load this", fontWeight = FontWeight.SemiBold); Quiet(e.message ?: e.toString()) }
}
