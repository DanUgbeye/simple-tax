import SwiftUI

extension Color {
    /// The design file's `action` blue.
    static let action = Color(red: 0x24 / 255, green: 0x54 / 255, blue: 0xDB / 255)
    static let card = Color(.secondarySystemGroupedBackground)
}

extension AppModel {
    func money(_ v: Int64) -> String { formatAmount(minor: v, currency: currency) }
    func short(_ v: Int64) -> String { formatAmountShort(minor: v, currency: currency) }
    func minus(_ v: Int64) -> String { "−" + money(v) }
}

/// ₦1,141,800.00 with the symbol and kobo smaller and quieter.
struct AmountText: View {
    @Environment(AppModel.self) private var model
    let minor: Int64
    var size: CGFloat = 40
    var color: Color = .primary

    var body: some View {
        let p = amountParts(minor: minor, currency: model.currency)
        (Text((p.negative ? "−" : "") + p.symbol).font(.system(size: size * 0.6, weight: .semibold)).foregroundStyle(.secondary)
            + Text(p.whole).font(.system(size: size, weight: .bold)).foregroundStyle(color)
            + Text(p.fraction).font(.system(size: size * 0.55, weight: .medium)).foregroundStyle(.secondary))
            .monospacedDigit()
            .lineLimit(1)
            .minimumScaleFactor(0.6)
    }
}

struct Mono: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text.uppercased()).font(.system(size: 11, weight: .medium, design: .monospaced)).tracking(1.2)
            .foregroundStyle(Color(.secondaryLabel))  // plain .secondary fades twice in a section header
    }
}

/// "Label ........ value", or the bold total.
struct LineItem: View {
    let label: String
    let value: String
    var strong = false

    var body: some View {
        HStack {
            Text(label).foregroundStyle(strong ? .primary : .secondary)
            Spacer(minLength: 12)
            Text(value).monospacedDigit()
        }
        .font(.system(size: 15, weight: strong ? .semibold : .regular))
        .padding(.vertical, 3)
    }
}

struct IconBadge: View {
    let symbol: String
    var tint: Color = .secondary

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: 15, weight: .medium))
            .foregroundStyle(tint)
            .frame(width: 32, height: 32)
            .background(tint.opacity(0.12), in: RoundedRectangle(cornerRadius: 8))
    }
}

/// Title and subtitle on the left, an amount and a note on the right.
struct RecordRow: View {
    let title: String
    var subtitle: String? = nil
    var value: String? = nil
    var note: String? = nil
    var symbol: String? = nil
    var tint: Color = .secondary
    var valueColor: Color = .primary

    var body: some View {
        HStack(spacing: 12) {
            if let symbol { IconBadge(symbol: symbol, tint: tint) }
            VStack(alignment: .leading, spacing: 2) {
                Text(title).lineLimit(2)
                if let subtitle, !subtitle.isEmpty { Text(subtitle).font(.footnote).foregroundStyle(.secondary) }
            }
            Spacer(minLength: 8)
            if value != nil || note != nil {
                VStack(alignment: .trailing, spacing: 2) {
                    if let value { Text(value).fontWeight(.medium).monospacedDigit().foregroundStyle(valueColor) }
                    if let note { Text(note).font(.caption).foregroundStyle(.secondary) }
                }
            }
        }
        .padding(.vertical, 2)
    }
}

/// The inside of a full-width button. In a List, a Label's icon takes the accent colour and vanishes on it.
struct WideLabel: View {
    let text: String
    let symbol: String

    var body: some View {
        HStack(spacing: 8) { Image(systemName: symbol); Text(text) }
            .font(.headline).foregroundStyle(.white).frame(maxWidth: .infinity)
    }
}

struct SectionHeader: View {
    let text: String
    var action: String? = nil
    var onAction: () -> Void = {}

    var body: some View {
        HStack {
            Mono(text)
            Spacer()
            if let action { Button(action, action: onAction).font(.subheadline).textCase(nil) }
        }
        .textCase(nil)
    }
}

struct YearMenu: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let _ = model.revision
        let years = (try? model.session?.years(currentYear: currentYear())) ?? [model.year]
        Menu {
            ForEach(years, id: \.self) { y in
                Button("\(String(y)) tax year") { model.year = y }
            }
        } label: {
            HStack(spacing: 3) {
                Text(String(model.year)).fontWeight(.medium)
                Image(systemName: "chevron.down").font(.caption.weight(.semibold))
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            .background(Color.card, in: Capsule())
        }
        .foregroundStyle(.primary)
    }
}

struct AvatarView: View {
    let name: String
    var size: CGFloat = 32

    var body: some View {
        Text(initials(name))
            .font(.system(size: size * 0.36, weight: .semibold))
            .foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(Color(white: 0.09), in: Circle())
    }
}

struct AppMark: View {
    var size: CGFloat = 64

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            Text("S").font(.system(size: size * 0.5, weight: .bold)).foregroundStyle(.white)
                .frame(width: size, height: size)
            Circle().fill(Color.action).frame(width: size * 0.11, height: size * 0.11)
                .padding(.trailing, size * 0.2).padding(.bottom, size * 0.24)
        }
        .background(Color(white: 0.09), in: RoundedRectangle(cornerRadius: size * 0.25, style: .continuous))
    }
}

struct Tag: View {
    let text: String
    let color: Color

    var body: some View {
        Text(text).font(.caption).foregroundStyle(color)
            .padding(.horizontal, 8).padding(.vertical, 2)
            .background(color.opacity(0.14), in: RoundedRectangle(cornerRadius: 6))
    }
}

struct Chips<T: Hashable>: View {
    let items: [T]
    let label: (T) -> String
    @Binding var selection: T

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(items, id: \.self) { item in
                    let on = item == selection
                    Button(label(item)) { selection = item }
                        .font(.subheadline)
                        .padding(.horizontal, 14).padding(.vertical, 7)
                        .foregroundStyle(on ? Color(.systemBackground) : .primary)
                        .background(on ? Color.primary : Color.card, in: Capsule())
                        .overlay(Capsule().stroke(Color(.separator), lineWidth: on ? 0 : 0.5))
                }
            }
        }
        .buttonStyle(.plain)
    }
}

struct LoadError: View {
    let error: Error
    var body: some View {
        ContentUnavailableView("Couldn't load this", systemImage: "exclamationmark.triangle", description: Text(message(error)))
    }
}
