import UIKit
import Capacitor
import WebKit

/// 2026-12-16 Timeathon iPhone app. timeathon.com runs inside this native shell. The page talks to the phone through
/// window.webkit.messageHandlers.tmNative.postMessage({ k: "...", ... }):
///   { k: "awake", on: true }      keep the screen on while a race clock, a split or a GPS ride/run is running
///   { k: "tap", s: "light" }      a haptic tap (light, medium, heavy, success, warning, error, select)
///   { k: "share", text, url }     the iPhone share sheet (results link, certificate link)
/// Haptics also work through Capacitor.Plugins.Haptics; this handler is the fallback and adds keep-awake and share.
class TMViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        webView?.configuration.userContentController.add(TMNative(self), name: "tmNative")
        webView?.allowsBackForwardNavigationGestures = true
    }
    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        UIApplication.shared.isIdleTimerDisabled = false
    }
}

final class TMNative: NSObject, WKScriptMessageHandler {
    weak var vc: TMViewController?
    init(_ v: TMViewController) { vc = v }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        // Only the Timeathon site may use these.
        guard let host = m.frameInfo.request.url?.host, host == "timeathon.com" else { return }
        guard let b = m.body as? [String: Any], let k = b["k"] as? String else { return }
        DispatchQueue.main.async {
            switch k {
            case "awake":
                UIApplication.shared.isIdleTimerDisabled = (b["on"] as? Bool) ?? false
            case "tap":
                self.tap((b["s"] as? String) ?? "light")
            case "share":
                var items: [Any] = []
                if let t = b["text"] as? String, !t.isEmpty { items.append(t) }
                if let u = b["url"] as? String, let url = URL(string: u), url.scheme == "https" { items.append(url) }
                guard !items.isEmpty, let v = self.vc else { return }
                let a = UIActivityViewController(activityItems: items, applicationActivities: nil)
                a.popoverPresentationController?.sourceView = v.view
                a.popoverPresentationController?.sourceRect = CGRect(x: v.view.bounds.midX, y: v.view.bounds.maxY - 40, width: 1, height: 1)
                v.present(a, animated: true)
            default:
                break
            }
        }
    }

    private func tap(_ s: String) {
        switch s {
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case "error": UINotificationFeedbackGenerator().notificationOccurred(.error)
        case "select": UISelectionFeedbackGenerator().selectionChanged()
        case "heavy": UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        case "medium": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }
}
