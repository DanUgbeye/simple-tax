import SwiftUI

@main
struct SimpleTaxApp: App {
    @State private var model: AppModel?
    @State private var failure: String?
    @State private var hiddenAt: Date?
    @Environment(\.scenePhase) private var phase

    init() {
        do {
            let m = try AppModel(path: try Self.databasePath())
            // Launch with -demo (set in the scheme) to open straight onto the example profile.
            if ProcessInfo.processInfo.arguments.contains("-demo") { try m.openDemo() }
            _model = State(initialValue: m)
        } catch {
            _failure = State(initialValue: message(error))
        }
    }

    var body: some Scene {
        WindowGroup {
            Group {
                if let model {
                    RootView().environment(model)
                } else {
                    ContentUnavailableView("Can't open your records", systemImage: "exclamationmark.triangle", description: Text(failure ?? ""))
                }
            }
            .tint(.action)
            // Money on screen: cover it in the app switcher.
            .overlay { if phase != .active { PrivacyCover() } }
        }
        .onChange(of: phase) { _, now in
            switch now {
            case .background:
                hiddenAt = Date()
            case .active:
                // Auto-lock after 5 minutes away.
                if let t = hiddenAt, Date().timeIntervalSince(t) > 5 * 60 { model?.lock() }
                hiddenAt = nil
            default:
                break
            }
        }
    }

    static func databasePath() throws -> String {
        let dir = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        return dir.appendingPathComponent("simpletax.db").path
    }
}

struct PrivacyCover: View {
    var body: some View {
        ZStack {
            Rectangle().fill(.regularMaterial)
            AppMark(size: 72)
        }
        .ignoresSafeArea()
    }
}
