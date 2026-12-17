import Foundation
import Security

struct Appointment: Decodable {
    let entity: String
    let area: String
    let startsAt: Double
    let durationMin: Int
    let domain: String
    let language: String
    let attendee: String?
    let relation: String?
    let withBooker: Bool?
    let assumed: [String]?
}

struct Interpreter: Decodable {
    let name: String
}

struct TimelineEntry: Decodable, Identifiable {
    let id: Int
    let ts: Double
    let kind: String
}

struct Booking: Decodable, Identifiable {
    let id: String
    let token: String
    let status: String
    let appointment: Appointment
    let requesterName: String
    let assigned: Interpreter?
    let timeline: [TimelineEntry]?
}

struct BookingDraft: Encodable {
    var entity: String
    var area: String
    var startsAt: Double
    var durationMin: Int
    var domain: String
    var language: String
    var requesterName: String
    var attendee: String
    var relation: String
    var withBooker: Bool
    var repeatEveryDays: Int?
    var repeatCount = 1

    init(_ booking: Booking) {
        let appointment = booking.appointment
        entity = appointment.entity
        area = appointment.area
        startsAt = appointment.startsAt
        durationMin = min(max(appointment.durationMin, 5), 480)
        domain = appointment.domain
        language = appointment.language
        requesterName = booking.requesterName
        attendee = appointment.attendee ?? ""
        relation = appointment.relation ?? ""
        withBooker = appointment.withBooker ?? false
    }
}

enum IsharaAPI {
    static let origin: URL? = {
        let configured = Bundle.main.object(forInfoDictionaryKey: "IsharaServiceURL") as? String ?? ""
        let value = configured.trimmingCharacters(in: .whitespacesAndNewlines)
        if let components = URLComponents(string: value),
           components.scheme == "https", let host = components.host, !host.isEmpty,
           components.user == nil, components.password == nil,
           components.query == nil, components.fragment == nil,
           components.path.isEmpty || components.path == "/" {
            return components.url
        }
        #if DEBUG
        if value.isEmpty { return URL(string: "http://127.0.0.1:3001") }
        #endif
        return nil
    }()

    struct Message: Encodable { let text: String }
    struct Acknowledgment: Decodable { let ok: Bool }
    struct Failure: Decodable { let detail: String }

    static func create(_ text: String) async throws -> Booking {
        try await request("/api/requests", method: "POST", body: Message(text: text))
    }

    static func booking(_ token: String) async throws -> Booking {
        try await request("/api/r/\(token)")
    }

    static func approve(_ token: String, _ draft: BookingDraft) async throws -> Booking {
        try await request("/api/r/\(token)/approve", method: "POST", body: draft)
    }

    static func delete(_ token: String) async throws {
        let _: Acknowledgment = try await request("/api/r/\(token)", method: "DELETE")
    }

    static func areas() async throws -> [String] {
        let places: [String: [Double]] = try await request("/api/places")
        return places.keys.sorted()
    }

    private struct HTTPFailure: LocalizedError {
        let status: Int
        let detail: String?
        var errorDescription: String? {
            detail ?? (status == 422 ? "Check the appointment details and try again." : "Ishara could not complete the request. Try again.")
        }
    }

    private static func request<T: Decodable>(_ path: String, method: String = "GET", body: (any Encodable)? = nil) async throws -> T {
        guard let origin else {
            throw HTTPFailure(status: 503, detail: "This app build needs a valid HTTPS service URL.")
        }
        var request = URLRequest(url: origin.appending(path: path), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 25)
        request.httpMethod = method
        if let body {
            let encoder = JSONEncoder()
            encoder.keyEncodingStrategy = .convertToSnakeCase
            request.httpBody = try encoder.encode(body)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        guard (200..<300).contains(http.statusCode) else {
            throw HTTPFailure(status: http.statusCode, detail: (try? JSONDecoder().decode(Failure.self, from: data))?.detail)
        }
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        return try decoder.decode(T.self, from: data)
    }
}

enum BookingLinks {
    private static var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "Ishara private booking links",
         kSecAttrAccount as String: "local-bookings"]
    }

    static func read() -> [String] {
        var lookup = query
        lookup[kSecReturnData as String] = true
        lookup[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(lookup as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data else { return [] }
        return (try? JSONDecoder().decode([String].self, from: data)) ?? []
    }

    @discardableResult
    static func write(_ links: [String]) -> Bool {
        guard let data = try? JSONEncoder().encode(links) else { return false }
        let update = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if update == errSecSuccess { return true }
        if update == errSecItemNotFound {
            var create = query
            create[kSecValueData as String] = data
            create[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            return SecItemAdd(create as CFDictionary, nil) == errSecSuccess
        }
        return false
    }
}
