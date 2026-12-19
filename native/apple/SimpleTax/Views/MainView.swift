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
        Group {
            if #available(iOS 26, *) {
                // iOS 26's own tab bar already floats (Liquid Glass).
                TabView(selection: $model.tab) {
                    ForEach(Tab.allCases, id: \.self) { t in
                        stack(t).tabItem { Label(t.title, systemImage: t.symbol) }.tag(t)
                    }
                }
            } else {
                ZStack(alignment: .bottom) {
                    ForEach(Tab.allCases, id: \.self) { t in
                        let on = model.tab == t
                        stack(t)
                            .safeAreaInset(edge: .bottom) { Color.clear.frame(height: FloatingTabBar.space) }
                            .opacity(on ? 1 : 0)
                            .allowsHitTesting(on)
                            .accessibilityHidden(!on)
                    }
                    FloatingTabBar()
                }
                .ignoresSafeArea(.keyboard)
            }
        }
        .sheet(item: $model.draft) { NewExpenseView(draft: $0) }
    }

    private func stack(_ t: Tab) -> some View {
        NavigationStack(path: Binding(get: { model.paths[t] ?? [] }, set: { model.paths[t] = $0 })) {
            Group {
                switch t {
                case .overview: OverviewView()
                case .income: IncomeView()
                case .expenses: ExpensesView()
                case .reliefs: ReliefsView()
                case .reports: ReportsView()
                }
            }
            .navigationDestination(for: Route.self) { RouteView(route: $0) }
        }
    }
}

extension Tab {
    var title: String {
        switch self {
        case .overview: "Overview"
        case .income: "Income"
        case .expenses: "Expenses"
        case .reliefs: "Reliefs"
        case .reports: "Reports"
        }
    }

    var symbol: String {
        switch self {
        case .overview: "square.grid.2x2"
        case .income: "banknote"
        case .expenses: "doc.text"
        case .reliefs: "checkmark.shield"
        case .reports: "doc.richtext"
        }
    }
}

/// A pill-shaped tab bar that floats above the content (iOS 17–18).
struct FloatingTabBar: View {
    static let space: CGFloat = 76
    @Environment(AppModel.self) private var model

    var body: some View {
        HStack(spacing: 2) {
            ForEach(Tab.allCases, id: \.self) { t in
                let on = model.tab == t
                Button { model.select(t) } label: {
                    VStack(spacing: 3) {
                        Image(systemName: t.symbol).font(.system(size: 19, weight: on ? .semibold : .regular))
                        Text(t.title).font(.system(size: 10, weight: .medium))
                    }
                    .frame(maxWidth: .infinity, minHeight: 50)
                    .foregroundStyle(on ? Color.action : .secondary)
                    .background(Capsule().fill(on ? Color.action.opacity(0.12) : .clear))
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(t.title)
                .accessibilityAddTraits(on ? [.isSelected] : [])
            }
        }
        .padding(6)
        .background(.regularMaterial, in: Capsule())
        .overlay(Capsule().strokeBorder(.separator.opacity(0.6), lineWidth: 0.5))
        .shadow(color: .black.opacity(0.14), radius: 16, y: 6)
        .padding(.horizontal, 16)
        .padding(.bottom, 4)
        .animation(.snappy(duration: 0.2), value: model.tab)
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
