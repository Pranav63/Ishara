import SwiftUI

/// First launch: one hospital SMS becomes a confirmed interpreter, then "Get started".
struct IsharaWelcome: View {
    @Binding var arabic: Bool
    let start: () -> Void
    @Environment(\.isharaCopy) private var copy
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var started = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                HStack {
                    IsharaWordmarkLarge()
                    Spacer(minLength: 12)
                    language
                }

                WelcomeMoment(still: reduceMotion)

                VStack(alignment: .leading, spacing: 10) {
                    Text(copy("Every appointment, understood", "كل موعد، مفهوم"))
                        .font(.largeTitle.bold())
                        .tracking(-0.8)
                        .foregroundStyle(IsharaColor.onTeal)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                    Text(copy("Send the message from the hospital, court or office. Ishara finds a sign language interpreter, with a backup.",
                              "أرسل رسالة المستشفى أو المحكمة أو الجهة. تجد إشارة مترجم لغة إشارة، مع بديل."))
                        .font(.body)
                        .foregroundStyle(IsharaColor.onTealSoft)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.horizontal, 22)
            .padding(.top, 12)
            .padding(.bottom, 16)
            .frame(maxWidth: 560, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .scrollBounceBehavior(.basedOnSize)
        .safeAreaInset(edge: .bottom, spacing: 0) { footer }
        .background {
            LinearGradient(colors: [IsharaColor.teal, IsharaColor.tealDeep], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
        }
        .environment(\.colorScheme, .dark)
        .sensoryFeedback(.impact(weight: .medium), trigger: started)
    }

    private var language: some View {
        Button {
            arabic.toggle()
        } label: {
            Label(arabic ? "English" : "العربية", systemImage: "globe")
                .font(.subheadline.bold())
                .foregroundStyle(IsharaColor.onTeal)
                .padding(.horizontal, 14)
                .frame(minHeight: 44)
                .background(.white.opacity(0.12), in: .capsule)
        }
        .accessibilityLabel(copy("Switch to Arabic", "التبديل إلى الإنجليزية"))
    }

    private var footer: some View {
        VStack(spacing: 10) {
            Button {
                started.toggle()
                start()
            } label: {
                HStack(spacing: 8) {
                    Text(copy("Get started", "ابدأ"))
                    Image(systemName: "arrow.forward").flipsForRightToLeftLayoutDirection(true).accessibilityHidden(true)
                }
                .font(.headline)
                .foregroundStyle(IsharaColor.onSignal)
                .frame(maxWidth: .infinity, minHeight: 56)
                .background(IsharaColor.signal, in: .capsule)
            }
            .buttonStyle(PressStyle())
            .accessibilityIdentifier("getStarted")
            Label(copy("No sign-up. Your requests stay on this phone.", "بلا تسجيل. تبقى طلباتك على هذا الهاتف."),
                  systemImage: "lock.fill")
                .font(.footnote)
                .foregroundStyle(IsharaColor.onTealSoft)
        }
        .padding(.horizontal, 22)
        .padding(.top, 12)
        .padding(.bottom, 8)
        .frame(maxWidth: 560)
        .frame(maxWidth: .infinity)
        .background(IsharaColor.tealDeep)
    }

    private struct PressStyle: ButtonStyle {
        @Environment(\.accessibilityReduceMotion) private var reduceMotion
        func makeBody(configuration: Configuration) -> some View {
            configuration.label
                .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
                .animation(reduceMotion ? nil : .snappy(duration: 0.2), value: configuration.isPressed)
        }
    }
}

/// "ISHARA إشارة", the website's wordmark, sized for the welcome screen.
private struct IsharaWordmarkLarge: View {
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(verbatim: "ISHARA").font(.title.bold()).tracking(-0.5).foregroundStyle(IsharaColor.onTeal)
            Text(verbatim: "إشارة").font(.title2.bold()).foregroundStyle(IsharaColor.onTealSoft)
        }
        .environment(\.layoutDirection, .leftToRight)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "Ishara"))
    }
}

/// The message, read, hidden and matched. Loops gently; a still final frame with Reduce Motion.
private struct WelcomeMoment: View {
    let still: Bool
    @Environment(\.isharaCopy) private var copy

    private enum Phase: CaseIterable { case message, read, matched }

    var body: some View {
        Group {
            if still {
                stage(.matched)
            } else {
                PhaseAnimator(Phase.allCases) { phase in
                    stage(phase)
                } animation: { phase in
                    switch phase {
                    case .message: .smooth(duration: 0.5).delay(1.6)
                    case .read: .smooth(duration: 0.6).delay(0.5)
                    case .matched: .bouncy(duration: 0.6, extraBounce: 0.1).delay(0.5)
                    }
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(copy("Example: a hospital message is read, private numbers are hidden, and Mariam A. accepts with a backup ready.",
                                 "مثال: تُقرأ رسالة المستشفى، وتُحجب الأرقام الخاصة، وتقبل مريم أ. مع بديل جاهز."))
    }

    private func stage(_ phase: Phase) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            sms(read: phase != .message)
            confirmation
                .opacity(phase == .matched ? 1 : 0)
                .offset(y: phase == .matched ? 0 : 18)
                .scaleEffect(phase == .matched ? 1 : 0.96, anchor: .top)
        }
    }

    private func sms(read: Bool) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(copy("SMS · Rashid Hospital", "رسالة · مستشفى راشد"), systemImage: "message.fill")
                .font(.caption.bold())
                .foregroundStyle(IsharaColor.color(0x5B6B69))
            Text(message(read: read))
                .font(.callout)
                .foregroundStyle(IsharaColor.color(0x0E1A1A))
                .fixedSize(horizontal: false, vertical: true)
            // Always laid out, so the card never changes height mid-animation.
            Label(copy("Read on your phone · 2 private numbers hidden", "قُرئت على هاتفك · حُجب رقمان خاصان"),
                  systemImage: "eye.slash")
                .font(.caption.bold())
                .foregroundStyle(IsharaColor.color(0x0B4F4A))
                .opacity(read ? 1 : 0)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.white, in: .rect(cornerRadius: 20))
    }

    private var confirmation: some View {
        HStack(spacing: 12) {
            Image(systemName: "checkmark")
                .font(.headline.bold())
                .foregroundStyle(IsharaColor.onSignal)
                .frame(width: 40, height: 40)
                .background(IsharaColor.signal, in: .circle)
            VStack(alignment: .leading, spacing: 2) {
                Text(copy("Mariam A. accepted", "قبلت مريم أ."))
                    .font(.headline)
                    .foregroundStyle(IsharaColor.onTeal)
                Label(copy("Backup ready: Omar K.", "بديل جاهز: عمر ك."), systemImage: "arrow.triangle.2.circlepath")
                    .font(.footnote)
                    .foregroundStyle(IsharaColor.onTealSoft)
            }
            Spacer(minLength: 0)
        }
        .padding(14)
        .background(.white.opacity(0.1), in: .rect(cornerRadius: 20))
        .overlay { RoundedRectangle(cornerRadius: 20).strokeBorder(.white.opacity(0.16)) }
    }

    /// The SMS, word for word. Read details get a yellow mark; private numbers are masked.
    private func message(read: Bool) -> AttributedString {
        enum Kind { case plain, detail, secret }
        let parts: [(String, Kind)] = copy.arabic
            ? [("موعدك في قسم القلب في ", .plain), ("مستشفى راشد", .detail), ("، ", .plain), ("عود ميثاء", .detail),
               (" يوم ", .plain), ("الخميس 8 يناير، 10:30", .detail), (". الهوية ", .plain), ("784-1990-1234567-1", .secret),
               (". المرجع ", .plain), ("88213409", .secret), (".", .plain)]
            : [("Your Cardiology appointment at ", .plain), ("Rashid Hospital", .detail), (", ", .plain), ("Oud Metha", .detail),
               (" is on ", .plain), ("Thu 8 Jan, 10:30", .detail), (". Emirates ID ", .plain), ("784-1990-1234567-1", .secret),
               (". Ref ", .plain), ("88213409", .secret), (".", .plain)]
        var text = AttributedString()
        for (words, kind) in parts {
            // Numbers sit in a left-to-right isolate so they read correctly inside Arabic.
            let shown = kind == .secret ? "\u{2066}\(read ? String(repeating: "•", count: min(words.count, 10)) : words)\u{2069}" : words
            var piece = AttributedString(shown)
            if read && kind == .detail {
                piece.backgroundColor = IsharaColor.signal
                piece.inlinePresentationIntent = .stronglyEmphasized
            }
            if read && kind == .secret { piece.foregroundColor = IsharaColor.color(0x93A3A0) }
            text += piece
        }
        return text
    }
}
