import SwiftUI

struct BookingHistory: View {
    let links: [String]
    let startBooking: () -> Void
    @Environment(\.isharaCopy) private var copy
    @State private var bookings: [Booking] = []
    @State private var loading = false
    @State private var unavailable = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                IsharaDisplay(title: copy("Your requests", "طلباتك"),
                              detail: copy("Review an appointment or see where it stands.", "راجع موعداً أو تابع حالته."))
                    .padding(.bottom, 10)
                if bookings.isEmpty {
                    historyEmpty
                } else {
                    ForEach(bookings) { booking in
                        NavigationLink(value: booking.token) { requestRow(booking) }
                            .buttonStyle(.plain)
                    }
                    if unavailable {
                        IsharaNotice(message: copy("Some requests couldn’t load. Pull down to retry.", "تعذّر تحميل بعض الطلبات. اسحب للأسفل لإعادة المحاولة."),
                                     icon: "wifi.exclamationmark")
                    }
                }
            }
            .padding(20)
            .frame(maxWidth: 560, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .isharaScreen(copy("Requests", "الطلبات"))
        .task(id: links) { await load() }
        .refreshable { await load() }
    }

    private var historyEmpty: some View {
        VStack(alignment: .leading, spacing: 12) {
            if loading {
                ProgressView(copy("Loading requests…", "جارٍ تحميل الطلبات…"))
                    .tint(IsharaColor.action)
            } else {
                Image(systemName: unavailable ? "wifi.exclamationmark" : "tray")
                    .font(.title)
                    .foregroundStyle(IsharaColor.action)
                    .accessibilityHidden(true)
                IsharaSectionTitle(
                    title: unavailable ? copy("Requests unavailable", "الطلبات غير متاحة") : copy("No requests yet", "لا توجد طلبات بعد"),
                    detail: unavailable ? copy("Pull down to try again.", "اسحب للأسفل لإعادة المحاولة.")
                                        : copy("Bookings you make on this device will appear here.", "ستظهر هنا الحجوزات التي تجريها على هذا الجهاز.")
                )
                if !unavailable {
                    Button(copy("Book an interpreter", "احجز مترجماً"), action: startBooking)
                        .buttonStyle(IsharaActionStyle())
                }
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .isharaPanel()
    }

    private func requestRow(_ booking: Booking) -> some View {
        let time = Date(timeIntervalSince1970: booking.appointment.startsAt)
        return HStack(alignment: .center, spacing: 14) {
            IsharaDateLeaf(date: time)
            VStack(alignment: .leading, spacing: 6) {
                Text(booking.appointment.entity)
                    .font(.headline)
                    .foregroundStyle(IsharaColor.ink)
                    .lineLimit(2)
                Text(time, format: .dateTime.weekday(.abbreviated).hour().minute())
                    .font(.subheadline)
                    .foregroundStyle(IsharaColor.muted)
                IsharaStatusPill(status: booking.status)
            }
            Spacer(minLength: 4)
            Image(systemName: "chevron.forward")
                .font(.footnote.bold())
                .foregroundStyle(IsharaColor.muted)
                .flipsForRightToLeftLayoutDirection(true)
                .accessibilityHidden(true)
        }
        .padding(14)
        .contentShape(.rect)
        .isharaPanel(radius: 20)
        .accessibilityElement(children: .combine)
        .environment(\.timeZone, TimeZone(identifier: "Asia/Dubai") ?? .current)
    }

    private func load() async {
        loading = true
        defer { loading = false }
        var updated: [Booking] = []
        for link in links.prefix(40) {
            if Task.isCancelled { return }
            if let booking = try? await IsharaAPI.booking(link) { updated.append(booking) }
        }
        unavailable = updated.count < links.prefix(40).count
        bookings = updated
    }
}
