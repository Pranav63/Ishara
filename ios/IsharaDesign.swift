import SwiftUI

/// The same paper, ink and teal palette as the website, with one yellow signal for "now".
enum IsharaColor {
    static let paper = adaptive(0xF4F6F3, 0x0A1413)
    static let surface = adaptive(0xFFFFFF, 0x12201E)
    static let inset = adaptive(0xEEF2F0, 0x0E1A19)
    static let ink = adaptive(0x0E1A1A, 0xF1F5F4)
    static let muted = adaptive(0x5B6B69, 0x93A3A0)
    static let rule = adaptive(0xCFD8D5, 0x2F4240)
    static let action = adaptive(0x0B4F4A, 0x5FC9BC)
    static let onAction = adaptive(0xFFFFFF, 0x04201D)
    static let ok = adaptive(0x17803F, 0x4CD17A)
    static let warn = adaptive(0x8A5300, 0xFFB45C)
    static let alert = adaptive(0xB3261E, 0xFF8A80)
    // Brand blocks stay teal in both appearances, like the website's status card.
    static let teal = color(0x0B4F4A)
    static let tealDeep = color(0x073833)
    static let onTeal = color(0xFFFFFF)
    static let onTealSoft = color(0xC9DEDB)
    static let signal = color(0xFFD43B)
    static let onSignal = color(0x0E1A1A)

    static func color(_ hex: UInt32) -> Color { Color(uiColor: uiColor(hex)) }

    private static func adaptive(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(uiColor: UIColor { traits in uiColor(traits.userInterfaceStyle == .dark ? dark : light) })
    }

    private static func uiColor(_ hex: UInt32) -> UIColor {
        UIColor(red: CGFloat((hex >> 16) & 255) / 255,
                green: CGFloat((hex >> 8) & 255) / 255,
                blue: CGFloat(hex & 255) / 255, alpha: 1)
    }
}

extension View {
    func isharaPanel(radius: CGFloat = 20) -> some View {
        background(IsharaColor.surface, in: .rect(cornerRadius: radius))
            .overlay {
                RoundedRectangle(cornerRadius: radius)
                    .strokeBorder(IsharaColor.rule.opacity(0.8), lineWidth: 1)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
    }

    /// Paper behind the screen; the navigation bar keeps the system scroll-edge treatment.
    func isharaScreen(_ title: String) -> some View {
        background(IsharaColor.paper)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
    }
}

struct IsharaActionStyle: ButtonStyle {
    @Environment(\.isEnabled) private var enabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(enabled ? IsharaColor.onAction : IsharaColor.muted)
            .padding(.horizontal, 18)
            .padding(.vertical, 14)
            .frame(maxWidth: .infinity, minHeight: 54)
            .background(enabled ? IsharaColor.action : IsharaColor.inset, in: .capsule)
            .overlay {
                Capsule().strokeBorder(enabled ? .clear : IsharaColor.rule, lineWidth: 1).allowsHitTesting(false)
            }
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
            .animation(reduceMotion ? nil : .snappy(duration: 0.2), value: configuration.isPressed)
    }
}

struct IsharaWordmark: View {
    var body: some View {
        HStack(spacing: 9) {
            Image(systemName: "hand.raised.fill")
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(IsharaColor.onTeal)
                .frame(width: 32, height: 32)
                .background(IsharaColor.teal, in: .rect(cornerRadius: 9))
            VStack(alignment: .leading, spacing: -2) {
                Text(verbatim: "Ishara").font(.headline.bold())
                Text(verbatim: "إشارة").font(.caption.bold()).foregroundStyle(IsharaColor.action)
            }
            .foregroundStyle(IsharaColor.ink)
            .environment(\.layoutDirection, .leftToRight)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "Ishara"))
    }
}

/// Big, tight display heading used once per screen.
struct IsharaDisplay: View {
    let title: String
    var detail: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.largeTitle.bold())
                .tracking(-0.8)
                .foregroundStyle(IsharaColor.ink)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            if let detail {
                Text(detail)
                    .font(.body)
                    .foregroundStyle(IsharaColor.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

struct IsharaSectionTitle: View {
    let title: String
    var detail: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(.title3.bold())
                .foregroundStyle(IsharaColor.ink)
                .accessibilityAddTraits(.isHeader)
            if let detail {
                Text(detail).font(.subheadline).foregroundStyle(IsharaColor.muted)
            }
        }
    }
}

struct IsharaNotice: View {
    let message: String
    var icon = "info.circle"

    var body: some View {
        Label(message, systemImage: icon)
            .font(.subheadline)
            .foregroundStyle(IsharaColor.ink)
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .isharaPanel(radius: 16)
    }
}

/// A calendar leaf: day over month, in Dubai time.
struct IsharaDateLeaf: View {
    let date: Date
    var large = false
    @Environment(\.locale) private var locale

    var body: some View {
        let style = Date.FormatStyle(locale: locale, timeZone: TimeZone(identifier: "Asia/Dubai") ?? .current)
        VStack(spacing: 0) {
            Text(date.formatted(style.month(.abbreviated)))
                .font((large ? Font.footnote : .caption).bold())
                .foregroundStyle(IsharaColor.action)
            Text(date.formatted(style.day()))
                .font((large ? Font.title : .title3).bold())
                .monospacedDigit()
                .foregroundStyle(IsharaColor.ink)
        }
        .frame(width: large ? 64 : 52, height: large ? 68 : 56)
        .background(IsharaColor.inset, in: .rect(cornerRadius: 14))
        .accessibilityHidden(true)
    }
}
