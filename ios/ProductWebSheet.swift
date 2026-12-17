import SwiftUI
import WebKit

struct WebDestination: Identifiable {
    var id: String { path }
    let title: String
    let path: String
}

struct ProductWebSheet: View {
    let destination: WebDestination
    let origin: URL
    var done = "Done"
    var retry = "Try again"
    @Environment(\.dismiss) private var dismiss
    @State private var error = false
    @State private var reload = 0

    var body: some View {
        NavigationStack {
            WebContent(url: URL(string: destination.path, relativeTo: origin)!.absoluteURL,
                       origin: origin, failed: $error)
                .id(reload)
                .overlay {
                    if error {
                        ContentUnavailableView {
                            Label(retry, systemImage: "wifi.exclamationmark")
                        } actions: {
                            Button(retry, action: refresh).buttonStyle(.borderedProminent)
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(.background)
                    }
                }
                .navigationTitle(destination.title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button(done) { dismiss() } }
                    ToolbarItem(placement: .primaryAction) {
                        Button(retry, systemImage: "arrow.clockwise", action: refresh).labelStyle(.iconOnly)
                    }
                }
        }
    }

    private func refresh() {
        error = false
        reload += 1
    }
}

private struct WebContent: UIViewRepresentable {
    let url: URL
    let origin: URL
    @Binding var failed: Bool

    func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView()
        view.navigationDelegate = context.coordinator
        view.allowsBackForwardNavigationGestures = true
        view.load(URLRequest(url: url))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(origin: origin, failed: $failed) }

    final class Coordinator: NSObject, WKNavigationDelegate {
        let origin: URL
        let failed: Binding<Bool>

        init(origin: URL, failed: Binding<Bool>) {
            self.origin = origin
            self.failed = failed
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { decisionHandler(.cancel); return }
            if url.scheme == origin.scheme && url.host() == origin.host() && url.port == origin.port {
                if action.targetFrame == nil {
                    webView.load(action.request)
                    decisionHandler(.cancel)
                } else {
                    decisionHandler(.allow)
                }
            } else {
                if action.navigationType == .linkActivated && ["https", "mailto", "tel"].contains(url.scheme ?? "") {
                    UIApplication.shared.open(url)
                }
                decisionHandler(.cancel)
            }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { failed.wrappedValue = true }
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { failed.wrappedValue = true }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            failed.wrappedValue = false
        }
    }
}
