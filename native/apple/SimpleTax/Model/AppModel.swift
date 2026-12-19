import Foundation
import Observation

enum Tab: Hashable, CaseIterable { case overview, income, expenses, reliefs, reports }

/// Pages pushed over a tab.
enum Route: Hashable {
    case source(Int64)
    case payout(Int64)
    case settings
}

/// What the new-expense sheet opens with.
struct ExpenseDraft: Identifiable, Equatable {
    let id = UUID()
    var sourceId: Int64? = nil
    var payoutId: Int64? = nil
}

func currentYear() -> Int32 { Int32(Calendar(identifier: .gregorian).component(.year, from: Date())) }

func today() -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: Date())
}

/// The readable text of an error. UniFFI's own description is a debug dump, so take the core's message.
func message(_ error: Error) -> String {
    if let e = error as? CoreError {
        switch e {
        case .WrongPasscode(let m), .NotFound(let m), .Invalid(let m), .Corrupt(let m), .Storage(let m): return m
        }
    }
    return (error as? LocalizedError)?.errorDescription ?? "\(error)"
}

/// App state. All the work happens in the shared Rust core: this only remembers
/// which page is open and holds the unlocked session.
@Observable
final class AppModel {
    let vault: Vault
    private(set) var profiles: [Profile]
    private(set) var session: Session?
    var year: Int32 = currentYear()
    /// Bumped after every write so pages reload.
    private(set) var revision = 0
    var tab: Tab = .overview
    var paths: [Tab: [Route]] = [:]
    var draft: ExpenseDraft?

    init(path: String) throws {
        vault = try Vault.open(path: path)
        profiles = (try? vault.profiles()) ?? []
    }

    var currency: String { session?.profile().currency ?? "NGN" }

    func open(_ s: Session) {
        session = s
        let now = currentYear()
        // Start on the newest year with records, so a fresh unlock isn't an empty page.
        year = (try? s.years(currentYear: now))?.first { $0 <= now } ?? now
        tab = .overview
        paths = [:]
    }

    /// Drops the session; the core frees the data key with it.
    func lock() {
        session = nil
        paths = [:]
        draft = nil
        profiles = (try? vault.profiles()) ?? []
    }

    func changed() { revision += 1 }

    func push(_ r: Route) { paths[tab, default: []].append(r) }

    func select(_ t: Tab) {
        tab = t
        paths[t] = []
    }

    /// Unlocks off the main thread (Argon2 takes a moment) and returns an error message, or nil.
    func unlock(_ profile: Profile, passcode: String) async -> String? {
        let vault = self.vault
        let result = await Task.detached { Result { try vault.unlock(profileId: profile.id, passcode: passcode) } }.value
        switch result {
        case .success(let s): await MainActor.run { self.open(s) }; return nil
        case .failure(let e): return message(e)
        }
    }

    func createProfile(name: String, passcode: String, again: String, demo: Bool) async -> String? {
        if name.trimmingCharacters(in: .whitespaces).isEmpty { return "Add your name." }
        if passcode.count != passcodeLength || !passcode.allSatisfy(\.isNumber) { return "The passcode is 6 digits." }
        if passcode != again { return "The two passcodes don't match." }
        let vault = self.vault
        let trimmed = name.trimmingCharacters(in: .whitespaces)
        let result = await Task.detached {
            Result { () throws -> Session in
                let s = try vault.createProfile(name: trimmed, currency: "NGN", passcode: passcode)
                if demo { try s.seedDemo() }
                return s
            }
        }.value
        switch result {
        case .success(let s): await MainActor.run { self.open(s) }; return nil
        case .failure(let e): return message(e)
        }
    }

    /// For the simulator and screenshots: the example profile, created the first time.
    func openDemo() throws {
        if let p = profiles.first(where: { $0.name == "Adaeze Okafor" }) {
            open(try vault.unlock(profileId: p.id, passcode: demoPasscode))
        } else {
            let s = try vault.createProfile(name: "Adaeze Okafor", currency: "NGN", passcode: demoPasscode)
            try s.seedDemo()
            profiles = try vault.profiles()
            open(s)
        }
    }

    /// Runs a save against the core; returns its message if it refuses.
    func write(_ block: (Session) throws -> Void) -> String? {
        guard let s = session else { return "Locked." }
        do {
            try block(s)
            changed()
            return nil
        } catch {
            return message(error)
        }
    }
}

let passcodeLength = 6
let demoPasscode = "246810"
