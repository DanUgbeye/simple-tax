import SwiftUI

struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        if model.session == nil { LockView() } else { MainView() }
    }
}

struct MainView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        TabView(selection: $model.tab) {
            tab(.overview, "Overview", "square.grid.2x2") { OverviewView() }
            tab(.income, "Income", "banknote") { IncomeView() }
            tab(.expenses, "Expenses", "doc.text") { ExpensesView() }
            tab(.reliefs, "Reliefs", "checkmark.shield") { ReliefsView() }
            tab(.reports, "Reports", "doc.richtext") { ReportsView() }
        }
        .sheet(item: $model.draft) { NewExpenseView(draft: $0) }
    }

    private func tab<V: View>(_ t: Tab, _ title: String, _ symbol: String, @ViewBuilder content: () -> V) -> some View {
        NavigationStack(path: Binding(get: { model.paths[t] ?? [] }, set: { model.paths[t] = $0 })) {
            content().navigationDestination(for: Route.self) { RouteView(route: $0) }
        }
        .tabItem { Label(title, systemImage: symbol) }
        .tag(t)
    }
}

struct RouteView: View {
    let route: Route

    var body: some View {
        switch route {
        case .source(let id): SourceView(id: id)
        case .payout(let id): PayoutView(id: id)
        case .settings: SettingsView()
        }
    }
}

/// Year menu and the avatar (→ Settings), or a + button, on every tab's root.
extension View {
    func rootToolbar(_ model: AppModel, add: (() -> Void)? = nil) -> some View {
        toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                YearMenu()
                if let add {
                    Button(action: add) { Image(systemName: "plus").fontWeight(.semibold) }
                        .buttonStyle(.borderedProminent)
                        .buttonBorderShape(.circle)
                } else {
                    NavigationLink(value: Route.settings) { AvatarView(name: model.session?.profile().name ?? "") }
                }
            }
        }
    }
}
