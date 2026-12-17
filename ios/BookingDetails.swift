import SwiftUI

struct BookingDetails: View {
    let token: String
    let openPage: (WebDestination) -> Void
    let removed: () -> Void
    @Environment(\.isharaCopy) private var copy
    @Environment(\.dismiss) private var dismiss
    @Environment(\.locale) private var locale
    @State private var snapshot: Booking?
    @State private var draft: BookingDraft?
    @State private var areas: [String] = []
    @State private var failure: String?
    @State private var loading = false
    @State private var confirming = false
    @State private var connected = true
    private let dubai = TimeZone(identifier: "Asia/Dubai")!

    var body: some View {
        Group {
            if let booking = snapshot {
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        IsharaStatusHeader(status: booking.status, title: statusLabel(booking.status, copy: copy),
                                           detail: statusDetail(booking))
                        if !connected {
                            IsharaNotice(message: copy("Updates paused. Pull down to retry.", "توقفت التحديثات. اسحب للأسفل لإعادة المحاولة."),
                                         icon: "wifi.exclamationmark")
                        }

                        if booking.status == "reviewing", let initial = draft {
                            reviewFields(Binding(get: { draft ?? initial }, set: { draft = $0 }))
                        } else {
                            appointmentSummary(booking)
                            if let timeline = booking.timeline, !timeline.isEmpty {
                                activity(timeline)
                            }
                        }

                        if let failure {
                            IsharaNotice(message: failure, icon: "exclamationmark.circle")
                        }

                        VStack(alignment: .leading, spacing: 2) {
                            Button {
                                openPage(WebDestination(title: copy("Request details", "تفاصيل الطلب"), path: "/r/\(token)"))
                            } label: {
                                Label(copy("Open full request", "افتح تفاصيل الطلب"), systemImage: "arrow.up.right")
                                    .font(.subheadline.weight(.semibold))
                                    .frame(minHeight: 45, alignment: .leading)
                            }
                            .disabled(IsharaAPI.origin == nil)

                            Button(role: .destructive) { confirming = true } label: {
                                Label(copy("Delete request", "احذف الطلب"), systemImage: "trash")
                                    .font(.subheadline)
                                    .foregroundStyle(IsharaColor.alert)
                                    .frame(minHeight: 44, alignment: .leading)
                            }
                            .accessibilityIdentifier("deleteRequest")
                        }
                    }
                    .padding(20)
                    .frame(maxWidth: 560, alignment: .leading)
                    .frame(maxWidth: .infinity)
                }
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    if booking.status == "reviewing", let draft {
                        approvalBar(draft)
                    }
                }
            } else if connected {
                ProgressView(copy("Loading appointment…", "جارٍ تحميل الموعد…"))
                    .tint(IsharaColor.action)
            } else {
                ContentUnavailableView {
                    Label(copy("Request unavailable", "الطلب غير متاح"), systemImage: "wifi.exclamationmark")
                } actions: {
                    Button(copy("Try again", "أعد المحاولة")) { Task { await refresh() } }
                        .buttonStyle(.borderedProminent)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .environment(\.timeZone, dubai)
        .isharaScreen(copy("Your request", "طلبك"))
        .task {
            await refresh()
            areas = (try? await IsharaAPI.areas()) ?? []
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(4)) } catch { break }
                await refresh()
            }
        }
        .refreshable { await refresh() }
        .sensoryFeedback(.success, trigger: snapshot?.status) { previous, current in
            previous != nil && current == "confirmed"
        }
        .confirmationDialog(copy("Delete this request?", "هل تريد حذف هذا الطلب؟"), isPresented: $confirming, titleVisibility: .visible) {
            Button(copy("Delete request", "احذف الطلب"), role: .destructive) { Task { await delete() } }
        }
    }

    private func statusDetail(_ booking: Booking) -> String {
        if let interpreter = booking.assigned {
            return copy("Interpreter · \(interpreter.name)", "المترجم · \(interpreter.name)")
        }
        switch booking.status {
        case "parsing":
            return copy("Ishara is finding the appointment details in your message.", "تبحث إشارة عن تفاصيل الموعد في رسالتك.")
        case "reviewing":
            return copy("Check the place, time and sign language before you confirm.", "راجع المكان والوقت ولغة الإشارة قبل التأكيد.")
        case "dispatching", "replanning":
            return copy("This page updates when an interpreter responds.", "تتحدّث هذه الصفحة عندما يردّ مترجم.")
        case "escalated":
            return copy("See coordinator updates in the full request.", "تابع تحديثات المنسق في تفاصيل الطلب.")
        default:
            return copy("Your appointment details are below.", "تجد تفاصيل موعدك أدناه.")
        }
    }

    private func appointmentSummary(_ booking: Booking) -> some View {
        let time = Date(timeIntervalSince1970: booking.appointment.startsAt)
        let clock = Date.FormatStyle(locale: locale, timeZone: dubai)
        return VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .center, spacing: 14) {
                IsharaDateLeaf(date: time, large: true)
                VStack(alignment: .leading, spacing: 4) {
                    Text(booking.appointment.entity)
                        .font(.title3.bold())
                        .foregroundStyle(IsharaColor.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text("\(time.formatted(clock.weekday(.wide))) · \(time.formatted(clock.hour().minute()))")
                        .font(.subheadline.bold())
                        .foregroundStyle(IsharaColor.action)
                    Text(copy("Dubai time · \(booking.appointment.durationMin) min", "بتوقيت دبي · \(booking.appointment.durationMin) دقيقة"))
                        .font(.footnote)
                        .foregroundStyle(IsharaColor.muted)
                }
            }
            .padding(16)
            .accessibilityElement(children: .combine)

            Rectangle()
                .fill(IsharaColor.rule)
                .frame(height: 1)
                .mask { HStack(spacing: 5) { ForEach(0..<60, id: \.self) { _ in Capsule().frame(width: 5) } } }
                .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 12) {
                summaryRow("mappin.and.ellipse", title: copy("Area", "المنطقة"), value: booking.appointment.area)
                summaryRow("hand.raised", title: copy("Sign language", "لغة الإشارة"), value: booking.appointment.language)
                if let interpreter = booking.assigned {
                    summaryRow("person.fill.checkmark", title: copy("Interpreter", "المترجم"), value: interpreter.name)
                }
            }
            .padding(16)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .isharaPanel(radius: 22)
    }

    private func summaryRow(_ icon: String, title: String, value: String) -> some View {
        LabeledContent {
            Text(value).font(.subheadline.bold()).foregroundStyle(IsharaColor.ink).multilineTextAlignment(.trailing)
        } label: {
            Label(title, systemImage: icon).font(.subheadline).foregroundStyle(IsharaColor.muted)
        }
    }

    private func activity(_ timeline: [TimelineEntry]) -> some View {
        let groups = IsharaStage.allCases.compactMap { stage -> (IsharaStage, [TimelineEntry])? in
            let rows = timeline.filter { IsharaStage.of(event: $0.kind) == stage }
            return rows.isEmpty ? nil : (stage, rows)
        }
        return VStack(alignment: .leading, spacing: 14) {
            IsharaSectionTitle(title: copy("What Ishara has done", "ما أنجزته إشارة"))
            ForEach(groups, id: \.0) { stage, rows in
                VStack(alignment: .leading, spacing: 0) {
                    Text(stage.title(copy))
                        .font(.caption.bold())
                        .foregroundStyle(IsharaColor.action)
                        .padding(.bottom, 6)
                        .accessibilityAddTraits(.isHeader)
                    ForEach(rows) { event in
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Circle().fill(IsharaColor.action).frame(width: 7, height: 7).accessibilityHidden(true)
                            Text(timelineLabel(event.kind)).font(.subheadline).foregroundStyle(IsharaColor.ink)
                            Spacer(minLength: 0)
                            Text(Date(timeIntervalSince1970: event.ts), format: .dateTime.hour().minute())
                                .font(.footnote).monospacedDigit().foregroundStyle(IsharaColor.muted)
                        }
                        .padding(.vertical, 6)
                        .accessibilityElement(children: .combine)
                    }
                }
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .isharaPanel(radius: 22)
    }

    private func reviewFields(_ edit: Binding<BookingDraft>) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            IsharaSectionTitle(title: copy("Appointment details", "تفاصيل الموعد"),
                               detail: copy("Times are shown in Dubai time.", "جميع الأوقات بتوقيت دبي."))
            VStack(alignment: .leading, spacing: 5) {
                Text(copy("Venue", "مكان الموعد")).font(.footnote.weight(.semibold))
                TextField(copy("Venue", "مكان الموعد"), text: edit.entity)
                    .textInputAutocapitalization(.words)
                    .padding(11)
                    .background(IsharaColor.inset, in: .rect(cornerRadius: 10))
            }
            LabeledContent(copy("Area", "المنطقة")) {
                Picker(copy("Area", "المنطقة"), selection: edit.area) {
                    ForEach(Array(Set(areas + [edit.wrappedValue.area])).sorted(), id: \.self) { Text($0).tag($0) }
                }
                .labelsHidden()
            }
            Divider()
            ViewThatFits(in: .horizontal) {
                DatePicker(copy("Date and time", "التاريخ والوقت"), selection: date(edit))
                    .fixedSize(horizontal: true, vertical: false)
                VStack(alignment: .leading, spacing: 6) {
                    Text(copy("Date and time", "التاريخ والوقت")).font(.subheadline)
                    DatePicker(copy("Date and time", "التاريخ والوقت"), selection: date(edit)).labelsHidden()
                }
            }
            Stepper(value: edit.durationMin, in: 5...480, step: 5) {
                Text(copy("\(edit.wrappedValue.durationMin) minutes", "\(edit.wrappedValue.durationMin) دقيقة"))
            }
            Divider()
            Picker(copy("Appointment type", "نوع الموعد"), selection: edit.domain) {
                Text(copy("Medical", "طبي")).tag("medical")
                Text(copy("Legal", "قانوني")).tag("legal")
                Text(copy("Government", "حكومي")).tag("government")
                Text(copy("Education", "تعليمي")).tag("education")
                Text(copy("Other", "أخرى")).tag("other")
            }
            Picker(copy("Sign language", "لغة الإشارة"), selection: edit.language) {
                Text(copy("UAE Sign Language", "لغة الإشارة الإماراتية")).tag("UAE Sign Language")
                Text(copy("ASL", "لغة الإشارة الأمريكية")).tag("ASL")
                Text(copy("International Sign", "الإشارة الدولية")).tag("International Sign")
            }
            TextField(copy("Your name (optional)", "اسمك (اختياري)"), text: edit.requesterName)
                .textContentType(.name)
                .padding(11)
                .background(IsharaColor.inset, in: .rect(cornerRadius: 10))
        }
        .foregroundStyle(IsharaColor.ink)
        .padding(16)
        .isharaPanel(radius: 22)
    }

    private func date(_ edit: Binding<BookingDraft>) -> Binding<Date> {
        Binding(get: { Date(timeIntervalSince1970: edit.wrappedValue.startsAt) },
                set: { edit.wrappedValue.startsAt = $0.timeIntervalSince1970 })
    }

    private func approvalBar(_ draft: BookingDraft) -> some View {
        Button {
            Task { await approve() }
        } label: {
            if loading { ProgressView().tint(IsharaColor.onAction) }
            else { Label(copy("Confirm and find an interpreter", "أكّد وابحث عن مترجم"), systemImage: "checkmark") }
        }
        .buttonStyle(IsharaActionStyle())
        .disabled(loading || draft.entity.trimmingCharacters(in: .whitespacesAndNewlines).count < 2
                  || draft.startsAt <= Date().timeIntervalSince1970)
        .accessibilityIdentifier("confirmAppointment")
        .padding(.horizontal, 20)
        .padding(.top, 8)
        .padding(.bottom, 6)
        .frame(maxWidth: 560)
        .frame(maxWidth: .infinity)
        .background(IsharaColor.paper)
    }

    private func refresh() async {
        guard !loading else { return }
        let previousStatus = snapshot?.status
        do {
            let booking = try await IsharaAPI.booking(token)
            guard !loading, snapshot?.status == previousStatus else { return }
            if booking.status == "reviewing" && draft == nil { draft = BookingDraft(booking) }
            snapshot = booking
            connected = true
        } catch is CancellationError {
            return
        } catch {
            if !Task.isCancelled && !loading && snapshot?.status == previousStatus { connected = false }
        }
    }

    private func approve() async {
        guard let draft else { return }
        loading = true
        failure = nil
        defer { loading = false }
        do {
            snapshot = try await IsharaAPI.approve(token, draft)
        } catch {
            failure = copy(error.localizedDescription, "تعذّر تأكيد الموعد. راجع التفاصيل وحاول مجدداً.")
        }
    }

    private func delete() async {
        do {
            try await IsharaAPI.delete(token)
            removed()
            dismiss()
        } catch {
            failure = copy(error.localizedDescription, "تعذّر حذف الطلب. حاول مجدداً.")
        }
    }

    private func timelineLabel(_ kind: String) -> String {
        switch kind {
        case "received": copy("Message received", "تم استلام الرسالة")
        case "parsed": copy("Appointment read", "تمت قراءة الموعد")
        case "confirmed": copy("Interpreter confirmed", "تم تأكيد المترجم")
        case "approved": copy("Appointment approved", "تمت الموافقة على الموعد")
        case "offered": copy("Invitation sent to an interpreter", "أُرسل طلب إلى مترجم")
        case "declined", "expired": copy("Continuing to look for an interpreter", "يتواصل البحث عن مترجم")
        case "accepted": copy("Interpreter accepted", "وافق المترجم")
        case "briefing_sent": copy("Interpreter briefed", "أُطلع المترجم على تفاصيل الموعد")
        case "standby_reserved": copy("Backup interpreter reserved", "تم حجز مترجم احتياطي")
        case "interpreter_cancelled": copy("Interpreter cancelled", "ألغى المترجم الموعد")
        case "backup_promoted": copy("Backup interpreter assigned", "تم تعيين المترجم الاحتياطي")
        case "no_match", "escalated": copy("Sent to the coordinator", "أُرسل إلى المنسق")
        case "coordinator_acknowledged": copy("Coordinator acknowledged the request", "أكّد المنسق استلام الطلب")
        case "arrival_updated": copy("Arrival estimate updated", "تم تحديث وقت الوصول المتوقع")
        case "completed": copy("Appointment completed", "اكتمل الموعد")
        default: kind.replacingOccurrences(of: "_", with: " ").capitalized
        }
    }
}

func statusLabel(_ status: String, copy: Copy) -> String {
    switch status {
    case "parsing": copy("Reading your message", "جارٍ قراءة رسالتك")
    case "reviewing": copy("Ready for your review", "جاهز للمراجعة")
    case "dispatching": copy("Finding an interpreter", "جارٍ البحث عن مترجم")
    case "confirmed": copy("Interpreter confirmed", "تم تأكيد المترجم")
    case "replanning": copy("Finding a replacement", "جارٍ البحث عن بديل")
    case "escalated": copy("Coordinator help requested", "تم طلب مساعدة المنسق")
    case "completed": copy("Appointment complete", "اكتمل الموعد")
    default: copy("Status unavailable", "الحالة غير متاحة")
    }
}
