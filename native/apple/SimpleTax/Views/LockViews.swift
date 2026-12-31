import SwiftUI

struct LockView: View {
    @Environment(AppModel.self) private var model
    @State private var creating = false

    var body: some View {
        if model.profiles.isEmpty || creating {
            CreateProfileView(canGoBack: !model.profiles.isEmpty) { creating = false }
        } else {
            UnlockView { creating = true }
        }
    }
}

struct UnlockView: View {
    @Environment(AppModel.self) private var model
    let onNewProfile: () -> Void
    @State private var index = 0
    @State private var pin = ""
    @State private var error: String?
    @State private var busy = false
    @State private var failures = 0

    var body: some View {
        let profile = model.profiles[min(index, model.profiles.count - 1)]
        VStack(spacing: 0) {
            Spacer().frame(height: 48)
            AppMark()
            Group {
                if model.profiles.count > 1 {
                    Menu {
                        ForEach(Array(model.profiles.enumerated()), id: \.offset) { i, p in
                            Button(p.name) { index = i; pin = ""; error = nil }
                        }
                    } label: {
                        HStack(spacing: 4) { Text(profile.name); Image(systemName: "chevron.down").font(.footnote) }
                    }
                    .foregroundStyle(.primary)
                } else {
                    Text(profile.name)
                }
            }
            .font(.title2.weight(.semibold))
            .padding(.top, 18)
            Text("Enter your passcode").foregroundStyle(.secondary).padding(.top, 6)
            HStack(spacing: 18) {
                ForEach(0..<passcodeLength, id: \.self) { i in
                    Circle()
                        .strokeBorder(error == nil ? Color.primary : Color.red, lineWidth: 1.5)
                        .background(Circle().fill(i < pin.count ? Color.primary : Color.clear))
                        .frame(width: 14, height: 14)
                }
            }
            .padding(.top, 26)
            Text(error ?? " ").font(.subheadline).foregroundStyle(.red).padding(.top, 14)
            Spacer()
            Keypad(onDigit: press) { if !busy { pin = String(pin.dropLast()) } }
            Button("New profile", action: onNewProfile).padding(.vertical, 18)
        }
        .padding(.horizontal, 32)
        .sensoryFeedback(.error, trigger: failures)
    }

    private func press(_ d: String) {
        guard !busy, pin.count < passcodeLength else { return }
        error = nil
        pin += d
        guard pin.count == passcodeLength else { return }
        busy = true
        let profile = model.profiles[min(index, model.profiles.count - 1)]
        let attempt = pin
        Task {
            let failure = await model.unlock(profile, passcode: attempt)
            busy = false
            if let failure {
                error = failure
                pin = ""
                failures += 1
            }
        }
    }
}

struct Keypad: View {
    let onDigit: (String) -> Void
    let onDelete: () -> Void
    private let letters = ["2": "ABC", "3": "DEF", "4": "GHI", "5": "JKL", "6": "MNO", "7": "PQRS", "8": "TUV", "9": "WXYZ"]

    var body: some View {
        Grid(horizontalSpacing: 26, verticalSpacing: 14) {
            ForEach([["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["", "0", "⌫"]], id: \.self) { row in
                GridRow {
                    ForEach(row, id: \.self) { k in key(k) }
                }
            }
        }
    }

    @ViewBuilder
    private func key(_ k: String) -> some View {
        switch k {
        case "": Color.clear.frame(width: 78, height: 78)
        case "⌫":
            Button(action: onDelete) { Image(systemName: "delete.left").font(.title2).foregroundStyle(Color.primary).frame(width: 78, height: 78) }
                .accessibilityLabel("Delete")
        default:
            Button { onDigit(k) } label: {
                VStack(spacing: 0) {
                    Text(k).font(.system(size: 32)).foregroundStyle(Color.primary)
                    if let l = letters[k] { Text(l).font(.system(size: 10, weight: .semibold)).tracking(1.5).foregroundStyle(Color(.secondaryLabel)) }
                }
                .frame(width: 78, height: 78)
                .background(Color(.secondarySystemFill), in: Circle())
            }
        }
    }
}

struct CreateProfileView: View {
    @Environment(AppModel.self) private var model
    let canGoBack: Bool
    let onBack: () -> Void
    @State private var name = ""
    @State private var pin = ""
    @State private var again = ""
    @State private var demo = false
    @State private var error: String?
    @State private var busy = false

    var body: some View {
        Form {
            Section {
                VStack(spacing: 12) {
                    AppMark()
                    Text("Welcome to SimpleTax").font(.title.bold())
                    Text("Keep your income, costs and reliefs in one place and see your tax as you go. Everything stays on this iPhone, encrypted with your passcode.")
                        .multilineTextAlignment(.center).foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity)
            }
            .listRowBackground(Color.clear)
            Section {
                TextField("Your name", text: $name).textContentType(.name)
                SecureField("6-digit passcode", text: $pin).keyboardType(.numberPad)
                SecureField("Passcode again", text: $again).keyboardType(.numberPad)
            }
            Section {
                Toggle(isOn: $demo) {
                    VStack(alignment: .leading) {
                        Text("Add example data")
                        Text("A salary, a design studio and some costs to look around with").font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }
            if let error { Section { Text(error).foregroundStyle(.red) } }
            Section {
                Button {
                    busy = true
                    Task {
                        error = await model.createProfile(name: name, passcode: pin, again: again, demo: demo)
                        busy = false
                    }
                } label: {
                    Text(busy ? "Creating…" : "Create profile").font(.headline).frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .disabled(busy)
                if canGoBack { Button("Back to unlock", action: onBack).frame(maxWidth: .infinity) }
            }
            .listRowBackground(Color.clear)
        }
    }
}
