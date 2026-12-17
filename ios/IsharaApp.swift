import SwiftUI

struct Copy {
    let arabic: Bool
    func callAsFunction(_ english: String, _ arabicText: String) -> String { arabic ? arabicText : english }
}

extension EnvironmentValues {
    @Entry var isharaCopy = Copy(arabic: false)
}

@main
struct IsharaApp: App {
    var body: some Scene {
        WindowGroup { IsharaScene() }
    }
}

private struct IsharaScene: View {
    @AppStorage("ishara.arabic") private var arabic = false
    @AppStorage("ishara.welcomed") private var welcomed = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Group {
            if welcomed {
                IsharaHome(arabic: $arabic)
            } else {
                IsharaWelcome(arabic: $arabic) {
                    withAnimation(reduceMotion ? nil : .smooth(duration: 0.4)) { welcomed = true }
                }
                .transition(.opacity)
            }
        }
            .environment(\.isharaCopy, Copy(arabic: arabic))
            .environment(\.locale, Locale(identifier: arabic ? "ar_AE" : "en_AE"))
            .environment(\.layoutDirection, arabic ? .rightToLeft : .leftToRight)
            .tint(IsharaColor.action)
    }
}

struct IsharaHome: View {
    @Binding var arabic: Bool
    @Environment(\.isharaCopy) private var copy
    @State private var page: WebDestination?
    @State private var links = BookingLinks.read()
    @State private var path: [String] = []
    @State private var pane: Pane = .book

    private enum Pane: Hashable { case book, requests, more }

    var body: some View {
        TabView(selection: $pane) {
            Tab(copy("Book", "احجز"), systemImage: "hand.raised", value: Pane.book) {
                NavigationStack(path: $path) {
                    BookInterpreter(created: { booking in
                        links.removeAll { $0 == booking.token }
                        links.insert(booking.token, at: 0)
                        BookingLinks.write(links)
                        path.append(booking.token)
                    }, openHelp: {
                        page = WebDestination(title: copy("Privacy", "الخصوصية"), path: "/privacy")
                    })
                    .navigationDestination(for: String.self) { token in
                        BookingDetails(token: token, openPage: { page = $0 }, removed: { remove(token) })
                    }
                }
            }

            Tab(copy("Requests", "الطلبات"), systemImage: "list.bullet.rectangle", value: Pane.requests) {
                NavigationStack {
                    BookingHistory(links: links, startBooking: { pane = .book })
                        .navigationDestination(for: String.self) { token in
                            BookingDetails(token: token, openPage: { page = $0 }, removed: { remove(token) })
                        }
                }
            }

            Tab(copy("More", "المزيد"), systemImage: "ellipsis.circle", value: Pane.more) {
                NavigationStack {
                    IsharaMore(arabic: $arabic) { page = $0 }
                }
            }
        }
        .sheet(item: $page) { destination in
            if let origin = IsharaAPI.origin {
                ProductWebSheet(destination: destination, origin: origin, done: copy("Done", "تم"),
                                retry: copy("Try again", "أعد المحاولة"))
            }
        }
        #if DEBUG
        // Screenshot hooks: `-pane requests`, `-links a,b` or `-open <token>` as launch arguments.
        .task {
            let args = ProcessInfo.processInfo.arguments
            func value(_ key: String) -> String? { args.firstIndex(of: key).flatMap { args.indices.contains($0 + 1) ? args[$0 + 1] : nil } }
            if value("-pane") == "requests" { pane = .requests }
            if value("-pane") == "more" { pane = .more }
            if let list = value("-links") { links = list.split(separator: ",").map(String.init) }
            if let token = value("-open") { path = [token] }
        }
        #endif
    }

    private func remove(_ token: String) {
        links.removeAll { $0 == token }
        BookingLinks.write(links)
    }
}
