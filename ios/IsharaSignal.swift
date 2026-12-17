import SwiftUI

/// The four stages a request moves through, the same ones the website's timeline shows.
enum IsharaStage: Int, CaseIterable, Identifiable {
    case message, confirm, matching, visit
    var id: Int { rawValue }

    func title(_ copy: Copy) -> String {
        switch self {
        case .message: copy("Message", "الرسالة")
        case .confirm: copy("Confirm", "التأكيد")
        case .matching: copy("Matching", "المطابقة")
        case .visit: copy("Visit", "الزيارة")
        }
    }

    /// The stage a status is working on. A completed visit returns `nil`: every stage is done.
    static func current(_ status: String) -> IsharaStage? {
        switch status {
        case "parsing": .message
        case "reviewing": .confirm
        case "dispatching", "replanning", "escalated": .matching
        case "completed": nil
        default: .visit
        }
    }

    /// Where each activity event belongs; unknown kinds sit with matching.
    static func of(event kind: String) -> IsharaStage {
        switch kind {
        case "received", "parsed": .message
        case "approved": .confirm
        case "briefing_sent", "arrival_updated", "interpreter_cancelled", "completed", "reliability_updated": .visit
        default: .matching
        }
    }
}

enum IsharaTone {
    case waiting, working, done, help

    init(status: String) {
        switch status {
        case "reviewing": self = .waiting
        case "parsing", "dispatching", "replanning": self = .working
        case "confirmed", "completed": self = .done
        default: self = .help
        }
    }

    var color: Color {
        switch self {
        case .waiting: IsharaColor.warn
        case .working: IsharaColor.action
        case .done: IsharaColor.ok
        case .help: IsharaColor.alert
        }
    }

    var symbol: String {
        switch self {
        case .waiting: "hand.point.up.left"
        case .working: "arrow.triangle.2.circlepath"
        case .done: "checkmark.circle.fill"
        case .help: "person.crop.circle.badge.exclamationmark"
        }
    }
}

/// A small status pill: coloured dot and words, never colour alone.
struct IsharaStatusPill: View {
    let status: String
    @Environment(\.isharaCopy) private var copy

    var body: some View {
        let tone = IsharaTone(status: status)
        Label {
            Text(statusLabel(status, copy: copy))
        } icon: {
            Circle().fill(tone.color).frame(width: 7, height: 7)
        }
        .labelStyle(PillLabel())
        .font(.caption.bold())
        .foregroundStyle(tone.color)
        .padding(.horizontal, 10)
        .padding(.vertical, 5)
        .background(tone.color.opacity(0.12), in: .capsule)
    }

    private struct PillLabel: LabelStyle {
        func makeBody(configuration: Configuration) -> some View {
            HStack(spacing: 6) { configuration.icon; configuration.title }
        }
    }
}

/// The teal status block at the top of a request: what is happening, and how far along it is.
struct IsharaStatusHeader: View {
    let status: String
    let title: String
    let detail: String
    @Environment(\.isharaCopy) private var copy
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let current = IsharaStage.current(status)
        VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .top, spacing: 14) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(title)
                        .font(.title.bold())
                        .tracking(-0.5)
                        .foregroundStyle(IsharaColor.onTeal)
                        .fixedSize(horizontal: false, vertical: true)
                        .contentTransition(.opacity)
                        .accessibilityAddTraits(.isHeader)
                        .accessibilityIdentifier("bookingStatus")
                    Text(detail)
                        .font(.subheadline)
                        .foregroundStyle(IsharaColor.onTealSoft)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                badge
            }
            stages(current)
        }
        .padding(20)
        .background(IsharaColor.teal, in: .rect(cornerRadius: 24))
        .animation(reduceMotion ? nil : .smooth(duration: 0.35), value: status)
    }

    @ViewBuilder private var badge: some View {
        let done = IsharaTone(status: status) == .done
        Image(systemName: done ? "checkmark" : IsharaTone(status: status).symbol)
            .font(.title3.bold())
            .foregroundStyle(done ? IsharaColor.onSignal : IsharaColor.onTeal)
            .frame(width: 48, height: 48)
            .background(done ? IsharaColor.signal : IsharaColor.tealDeep, in: .circle)
            .contentTransition(.symbolEffect(.replace))
            .symbolEffect(.rotate, options: .repeat(.continuous), isActive: !reduceMotion && IsharaTone(status: status) == .working)
            .accessibilityHidden(true)
    }

    private func stages(_ current: IsharaStage?) -> some View {
        HStack(alignment: .top, spacing: 6) {
            ForEach(IsharaStage.allCases) { stage in
                let done = current.map { stage.rawValue < $0.rawValue } ?? true
                let now = stage == current
                VStack(alignment: .leading, spacing: 7) {
                    Capsule()
                        .fill(now ? IsharaColor.signal : done ? IsharaColor.onTeal : IsharaColor.onTeal.opacity(0.22))
                        .frame(height: 5)
                    Text(stage.title(copy))
                        .font(.caption.weight(now ? .bold : .regular))
                        .foregroundStyle(now || done ? IsharaColor.onTeal : IsharaColor.onTealSoft.opacity(0.8))
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(current.map {
            copy("Step \($0.rawValue + 1) of 4, \($0.title(copy))", "الخطوة \($0.rawValue + 1) من 4، \($0.title(copy))")
        } ?? copy("All steps done", "اكتملت كل الخطوات"))
    }
}
