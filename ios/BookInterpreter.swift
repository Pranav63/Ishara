import PhotosUI
import SwiftUI
import Vision

struct BookInterpreter: View {
    var created: (Booking) -> Void
    var openHelp: () -> Void
    @Environment(\.isharaCopy) private var copy
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var message = ""
    @State private var sending = false
    @State private var reading = false
    @State private var failure: String?
    @State private var screenshot: PhotosPickerItem?
    @State private var filled = 0
    @FocusState private var editing: Bool

    private var count: Int { message.trimmingCharacters(in: .whitespacesAndNewlines).count }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                IsharaDisplay(
                    title: copy("Book an interpreter", "احجز مترجم لغة الإشارة"),
                    detail: copy("Paste the message from the hospital, court or office. We find the interpreter, with a backup.",
                                 "الصق رسالة المستشفى أو المحكمة أو الجهة. نجد لك المترجم، مع بديل.")
                )
                .accessibilityIdentifier("bookingHero")

                composer

                if IsharaAPI.origin == nil {
                    IsharaNotice(message: copy("This build needs a service URL before it can book.", "تحتاج هذه النسخة إلى عنوان الخدمة قبل الحجز."),
                                 icon: "network.slash")
                }

                if let failure {
                    IsharaNotice(message: failure, icon: "exclamationmark.circle")
                        .transition(.opacity)
                }

                steps

                Button(action: openHelp) {
                    Label(copy("Privacy and how your message is used", "الخصوصية وكيف تُستخدم رسالتك"), systemImage: "lock.shield")
                        .font(.subheadline.bold())
                        .foregroundStyle(IsharaColor.action)
                        .frame(minHeight: 44, alignment: .leading)
                }
                .disabled(IsharaAPI.origin == nil)
            }
            .padding(.horizontal, 20)
            .padding(.top, 12)
            .padding(.bottom, 12)
            .frame(maxWidth: 560, alignment: .leading)
            .frame(maxWidth: .infinity)
            .animation(reduceMotion ? nil : .smooth(duration: 0.25), value: failure)
        }
        .scrollDismissesKeyboard(.interactively)
        .isharaScreen(copy("Book", "احجز"))
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !editing { submitBar }
        }
        .toolbar {
            ToolbarItem(placement: .principal) { IsharaWordmark() }
            ToolbarItem(placement: .keyboard) {
                Button(copy("Done", "تم")) { editing = false }
            }
        }
        .sensoryFeedback(.selection, trigger: filled)
        .onChange(of: screenshot) { _, item in
            guard let item else { return }
            Task { await read(item) }
        }
    }

    // MARK: The message, shown as the message it is.

    private var composer: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Image(systemName: reading ? "text.viewfinder" : "message.fill")
                    .contentTransition(.symbolEffect(.replace))
                    .foregroundStyle(IsharaColor.action)
                Text(reading ? copy("Reading the screenshot…", "جارٍ قراءة لقطة الشاشة…") : copy("Appointment message", "رسالة الموعد"))
                    .font(.subheadline.bold())
                    .foregroundStyle(IsharaColor.ink)
            }
            .accessibilityElement(children: .combine)

            TextField(
                copy("Appointment message", "رسالة الموعد"),
                text: $message,
                prompt: Text(copy("Paste the SMS, email or WhatsApp message, or add a screenshot", "الصق الرسالة النصية أو البريد أو رسالة واتساب، أو أضف لقطة شاشة"))
                    .foregroundStyle(IsharaColor.muted),
                axis: .vertical
            )
            .font(.body)
            .foregroundStyle(IsharaColor.ink)
            .lineLimit(4...9)
            .padding(14)
            .background(IsharaColor.inset, in: .rect(cornerRadius: 16))
            .overlay {
                RoundedRectangle(cornerRadius: 16)
                    .strokeBorder(editing ? IsharaColor.action : .clear, lineWidth: 1.5)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
            .animation(reduceMotion ? nil : .smooth(duration: 0.2), value: editing)
            .focused($editing)
            .accessibilityIdentifier("appointmentMessage")

            if message.count > 4_000 {
                Text(copy("Use up to 4,000 characters.", "استخدم ٤٠٠٠ حرف كحد أقصى."))
                    .font(.footnote.bold())
                    .foregroundStyle(IsharaColor.alert)
            }

            ViewThatFits(in: .horizontal) {
                HStack(spacing: 8) { paste; photo; example }
                VStack(alignment: .leading, spacing: 8) { HStack(spacing: 8) { paste; photo }; example }
            }
        }
        .padding(16)
        .isharaPanel(radius: 24)
    }

    private var paste: some View {
        PasteButton(payloadType: String.self) { values in
            guard let first = values.first else { return }
            message = first
            failure = nil
            filled += 1
        }
        .labelStyle(.titleAndIcon)
        .buttonBorderShape(.capsule)
        .tint(IsharaColor.action)
        .frame(minHeight: 44)
        .accessibilityLabel(copy("Paste appointment message", "ألصق رسالة الموعد"))
    }

    private var photo: some View {
        PhotosPicker(selection: $screenshot, matching: .images, photoLibrary: .shared()) {
            Label(copy("Screenshot", "لقطة شاشة"), systemImage: "photo")
                .font(.subheadline.bold())
                .padding(.horizontal, 14)
                .frame(minHeight: 44)
                .foregroundStyle(IsharaColor.ink)
                .background(IsharaColor.inset, in: .capsule)
        }
        .disabled(reading)
        .accessibilityIdentifier("screenshotMessage")
    }

    private var example: some View {
        Button {
            message = copy("Dear patient, your Cardiology appointment at Rashid Hospital, Oud Metha is on Thursday at 10:30 am. Please arrive 15 minutes early.",
                           "عزيزنا المراجع، موعدك في قسم القلب في مستشفى راشد، عود ميثاء يوم الخميس الساعة 10:30 صباحاً. يرجى الحضور قبل 15 دقيقة.")
            failure = nil
            editing = false
            filled += 1
        } label: {
            Label(copy("Try an example", "جرّب مثالاً"), systemImage: "sparkle.magnifyingglass")
                .font(.subheadline.bold())
                .padding(.horizontal, 6)
                .frame(minHeight: 44)
                .foregroundStyle(IsharaColor.action)
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("exampleMessage")
    }

    // MARK: What happens next, in three lines.

    private var steps: some View {
        let rows: [(String, String, String)] = [
            ("text.viewfinder", copy("Ishara reads it", "إشارة تقرؤها"),
             copy("Place, time, visit type and sign language. Private numbers are hidden.", "المكان والوقت ونوع الزيارة ولغة الإشارة. وتُحجب الأرقام الخاصة.")),
            ("checkmark.circle", copy("You confirm", "أنت تؤكد"),
             copy("Nothing is sent to an interpreter until you check the details.", "لا يُرسل شيء لمترجم قبل أن تراجع التفاصيل.")),
            ("person.2", copy("An interpreter accepts, with a backup", "يقبل مترجم، مع بديل"),
             copy("You get a confirmation. A second interpreter waits, just in case.", "يصلك تأكيد. ومترجم ثانٍ ينتظر احتياطاً.")),
        ]
        return VStack(alignment: .leading, spacing: 0) {
            Text(copy("What happens next", "ماذا يحدث بعد ذلك"))
                .font(.headline)
                .foregroundStyle(IsharaColor.ink)
                .accessibilityAddTraits(.isHeader)
                .padding(.bottom, 12)
            ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
                HStack(alignment: .top, spacing: 14) {
                    VStack(spacing: 0) {
                        Image(systemName: row.0)
                            .font(.subheadline.bold())
                            .foregroundStyle(IsharaColor.action)
                            .frame(width: 36, height: 36)
                            .background(IsharaColor.action.opacity(0.1), in: .circle)
                        if index < rows.count - 1 {
                            Rectangle().fill(IsharaColor.rule).frame(width: 1.5).frame(maxHeight: .infinity)
                        }
                    }
                    .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(row.1).font(.subheadline.bold()).foregroundStyle(IsharaColor.ink)
                        Text(row.2).font(.footnote).foregroundStyle(IsharaColor.muted)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.top, 7)
                    .padding(.bottom, index < rows.count - 1 ? 16 : 0)
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    private var submitBar: some View {
        Button {
            editing = false
            Task { await submit() }
        } label: {
            HStack(spacing: 9) {
                if sending { ProgressView().tint(IsharaColor.onAction) }
                Text(sending ? copy("Reading message…", "جارٍ قراءة الرسالة…") : copy("Review appointment", "راجع الموعد"))
                if !sending { Image(systemName: "arrow.forward").flipsForRightToLeftLayoutDirection(true).accessibilityHidden(true) }
            }
        }
        .buttonStyle(IsharaActionStyle())
        .disabled(sending || reading || !(8...4_000).contains(count) || message.count > 4_000 || IsharaAPI.origin == nil)
        .accessibilityIdentifier("reviewAppointment")
        .padding(.horizontal, 20)
        .padding(.top, 8)
        .padding(.bottom, 6)
        .frame(maxWidth: 560)
        .frame(maxWidth: .infinity)
        .background(IsharaColor.paper)
    }

    private func submit() async {
        sending = true
        failure = nil
        defer { sending = false }
        do {
            let booking = try await IsharaAPI.create(message.trimmingCharacters(in: .whitespacesAndNewlines))
            message = ""
            created(booking)
        } catch {
            failure = copy(error.localizedDescription, "تعذّر إرسال الرسالة. تحقق من الاتصال وحاول مجدداً.")
        }
    }

    /// Reads the screenshot on the phone. The picture itself is never uploaded.
    private func read(_ item: PhotosPickerItem) async {
        reading = true
        failure = nil
        defer { reading = false; screenshot = nil }
        guard let data = try? await item.loadTransferable(type: Data.self),
              let image = UIImage(data: data)?.cgImage,
              let text = await Self.recognise(image), text.count >= 8 else {
            failure = copy("No text found in that picture. Try another screenshot, or paste the message.",
                           "لم نجد نصاً في الصورة. جرّب لقطة أخرى أو الصق الرسالة.")
            return
        }
        message = text
        filled += 1
    }

    nonisolated private static func recognise(_ image: CGImage) async -> String? {
        await withCheckedContinuation { done in
            let request = VNRecognizeTextRequest { request, _ in
                let lines = (request.results as? [VNRecognizedTextObservation])?
                    .compactMap { $0.topCandidates(1).first?.string } ?? []
                done.resume(returning: lines.isEmpty ? nil : lines.joined(separator: " "))
            }
            request.recognitionLevel = .accurate
            request.recognitionLanguages = ["en-US", "ar-SA"]
            request.usesLanguageCorrection = true
            do { try VNImageRequestHandler(cgImage: image).perform([request]) }
            catch { done.resume(returning: nil) }
        }
    }
}
