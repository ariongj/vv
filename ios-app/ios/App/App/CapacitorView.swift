import SwiftUI
import UIKit
import WebKit
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        AppViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Capacitor's view controller with what a remote web app needs on iOS and Capacitor does not give it:
/// a native page in Albanian when the deployment cannot be reached, documents the page opens in a new tab shown
/// in a sheet instead of Safari, the page's own print button, and an appearance that matches the page.
final class AppViewController: CAPBridgeViewController {
    private var navigationProxy: NavigationProxy?
    private lazy var offlineView = OfflineView(
        onRetry: { [weak self] in self?.retry() },
        onReturn: { [weak self] in self?.hideOffline() }
    )
    private var failedURL: URL?
    /// The latest main-frame request, so that trying again never repeats a form submission as a plain page load.
    private var lastRequest: (url: URL?, method: String)?
    /// False from launch until a page has loaded, and again once a page fails after it began to show.
    private var pageIntact = false

    static let printMessage = "anetariPrint"

    /// The site follows the phone's dark appearance only up to 760 points wide (app/theme.css) and stays light when
    /// wider, as on iPad. The app does the same, or the status bar would be white text over a light page.
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        guard let window = view.window else { return }
        let width = view.bounds.width - view.safeAreaInsets.left - view.safeAreaInsets.right
        let style: UIUserInterfaceStyle = width > 760 ? .light : .unspecified
        if window.overrideUserInterfaceStyle != style { window.overrideUserInterfaceStyle = style }
    }

    /// Runs once the web view and the bridge exist, before the first page loads.
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let webView else { return }

        // Capacitor's handler stays in charge of everything this proxy does not answer itself.
        let proxy = NavigationProxy(
            navigation: webView.navigationDelegate,
            ui: webView.uiDelegate,
            owner: self
        )
        navigationProxy = proxy
        webView.navigationDelegate = proxy
        webView.uiDelegate = proxy

        // window.print does nothing in a web view on iOS. The page keeps calling it; the app prints.
        let contentController = webView.configuration.userContentController
        contentController.add(WeakMessageHandler(self), name: Self.printMessage)
        contentController.addUserScript(
            WKUserScript(source: Self.printScript, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )
    }

    private static let printScript = """
    (function () {
      var handlers = window.webkit && window.webkit.messageHandlers;
      if (!handlers || !handlers.\(printMessage)) return;
      Object.defineProperty(window, "AnetariNative", { value: Object.freeze({ print: true }) });
      window.print = function () { handlers.\(printMessage).postMessage("print"); };
    })();
    """

    // MARK: The deployment's host

    var serverURL: URL? { bridge?.config.serverURL }

    func isAppHost(_ url: URL?) -> Bool {
        guard let url, url.scheme == "https", url.user == nil, url.password == nil,
              let host = url.host?.lowercased(), let appHost = serverURL?.host?.lowercased()
        else { return false }
        return host == appHost && url.port == serverURL?.port
    }

    // MARK: Offline page

    /// A cancelled load is a new navigation replacing the old one, and WebKit's own errors mean a response the web
    /// view handed elsewhere. Neither means the deployment is unreachable.
    static func isOutage(_ error: Error) -> Bool {
        let nsError = error as NSError
        return nsError.domain == NSURLErrorDomain && nsError.code != NSURLErrorCancelled
    }

    func navigationRequested(_ action: WKNavigationAction) {
        guard action.targetFrame?.isMainFrame == true else { return }
        lastRequest = (action.request.url, action.request.httpMethod?.uppercased() ?? "GET")
    }

    /// provisional: the request failed before the new page replaced the open one, which is still on screen.
    func navigationFailed(_ webView: WKWebView, error: Error, provisional: Bool) {
        guard Self.isOutage(error) else {
            offlineView.retryFinished()
            return
        }
        if !provisional { pageIntact = false }
        let failing = (error as NSError).userInfo[NSURLErrorFailingURLErrorKey] as? URL
        let open = webView.backForwardList.currentItem?.url
        // Once the failed page has begun to show, it is the current item and the page that asked for it is the one
        // before.
        let requester = provisional ? open : webView.backForwardList.backItem?.url
        if (lastRequest?.method ?? "GET") == "GET", isAppHost(failing) {
            failedURL = failing
        } else if isAppHost(requester) {
            // A form that could not be sent: show its page again rather than load the form's address.
            failedURL = requester
        } else {
            failedURL = serverURL
        }
        showOffline(in: webView, canReturn: provisional && pageIntact && open != nil)
    }

    func navigationFinished() {
        pageIntact = true
        offlineView.retryFinished()
        hideOffline()
    }

    private func hideOffline() {
        guard offlineView.superview != nil else { return }
        offlineView.removeFromSuperview()
        UIAccessibility.post(notification: .screenChanged, argument: webView)
    }

    private func showOffline(in webView: WKWebView, canReturn: Bool) {
        offlineView.retryFinished()
        offlineView.setReturnAvailable(canReturn)
        guard offlineView.superview == nil else {
            UIAccessibility.post(notification: .announcement, argument: OfflineView.stillOffline)
            return
        }
        offlineView.translatesAutoresizingMaskIntoConstraints = false
        webView.addSubview(offlineView)
        NSLayoutConstraint.activate([
            offlineView.topAnchor.constraint(equalTo: webView.topAnchor),
            offlineView.bottomAnchor.constraint(equalTo: webView.bottomAnchor),
            offlineView.leadingAnchor.constraint(equalTo: webView.leadingAnchor),
            offlineView.trailingAnchor.constraint(equalTo: webView.trailingAnchor),
        ])
        UIAccessibility.post(notification: .screenChanged, argument: offlineView.titleLabel)
    }

    /// Loads from the app itself, as a person opening the app would, so the session cookie goes along.
    private func retry() {
        guard let webView, let url = failedURL ?? serverURL else { return }
        offlineView.retryStarted()
        webView.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
    }

    // MARK: Documents opened in a new tab

    func openInSheet(_ url: URL) {
        guard let webView else { return }
        let sheet = DocumentSheet(url: url, dataStore: webView.configuration.websiteDataStore) { [weak self] url in
            self?.isAppHost(url) ?? false
        }
        let navigation = UINavigationController(rootViewController: sheet)
        navigation.modalPresentationStyle = .pageSheet
        (presentedViewController ?? self).present(navigation, animated: true)
    }

    // MARK: Printing

    fileprivate func printPage() {
        guard let webView, presentedViewController == nil else { return }
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        if let title = webView.title, !title.isEmpty { info.jobName = title } else { info.jobName = "Anëtari QA" }
        let controller = UIPrintInteractionController.shared
        controller.printInfo = info
        controller.printFormatter = webView.viewPrintFormatter()
        if traitCollection.userInterfaceIdiom == .pad {
            let anchor = CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
            controller.present(from: anchor, in: webView, animated: true)
        } else {
            controller.present(animated: true)
        }
    }
}

extension AppViewController: WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == Self.printMessage, message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.protocol == "https",
              message.frameInfo.securityOrigin.host.lowercased() == serverURL?.host?.lowercased()
        else { return }
        printPage()
    }
}

/// The content controller keeps its message handlers alive; this keeps it from keeping the view controller alive.
private final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}

/// Sits in front of Capacitor's delegation handler. It answers the few calls the app changes, always passes them
/// on, and hands every other call straight to Capacitor's handler.
private final class NavigationProxy: NSObject, WKNavigationDelegate, WKUIDelegate {
    private let capacitorNavigation: WKNavigationDelegate?
    private let capacitorUI: WKUIDelegate?
    private weak var owner: AppViewController?

    init(navigation: WKNavigationDelegate?, ui: WKUIDelegate?, owner: AppViewController) {
        capacitorNavigation = navigation
        capacitorUI = ui
        self.owner = owner
    }

    // WebKit asks once, when the delegate is set, which calls it answers. It answers all of Capacitor's.
    override func responds(to aSelector: Selector!) -> Bool {
        super.responds(to: aSelector)
            || capacitorNavigation?.responds(to: aSelector) == true
            || capacitorUI?.responds(to: aSelector) == true
    }

    override func forwardingTarget(for aSelector: Selector!) -> Any? {
        if capacitorNavigation?.responds(to: aSelector) == true { return capacitorNavigation }
        if capacitorUI?.responds(to: aSelector) == true { return capacitorUI }
        return super.forwardingTarget(for: aSelector)
    }

    // Capacitor decides (allowed hosts, Safari for the rest, plugins). The method of each page request it lets
    // through is noted, so that trying again after a failure knows whether a form was being sent.
    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let capacitor = capacitorNavigation as? WebViewDelegationHandler else {
            owner?.navigationRequested(navigationAction)
            return decisionHandler(.allow)
        }
        capacitor.webView(webView, decidePolicyFor: navigationAction) { [weak self] policy in
            if policy == .allow { self?.owner?.navigationRequested(navigationAction) }
            decisionHandler(policy)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        capacitorNavigation?.webView?(webView, didFinish: navigation)
        owner?.navigationFinished()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        capacitorNavigation?.webView?(webView, didFail: navigation, withError: error)
        owner?.navigationFailed(webView, error: error, provisional: false)
    }

    func webView(
        _ webView: WKWebView,
        didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        capacitorNavigation?.webView?(webView, didFailProvisionalNavigation: navigation, withError: error)
        owner?.navigationFailed(webView, error: error, provisional: true)
    }

    // A link with target="_blank" on the platform itself, such as the terms behind a consent box, opens in a sheet
    // that shares the session, so the form behind it stays as it was. Other sites still go to Safari.
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let owner, let url = navigationAction.request.url, owner.isAppHost(url) {
            owner.openInSheet(url)
            return nil
        }
        return capacitorUI?.webView?(
            webView,
            createWebViewWith: configuration,
            for: navigationAction,
            windowFeatures: windowFeatures
        )
    }
}

/// A page of the platform in a sheet with a close button. It shares cookies with the app, carries no bridge,
/// and sends links to other sites to Safari.
private final class DocumentSheet: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let url: URL
    private let dataStore: WKWebsiteDataStore
    private let isAppHost: (URL?) -> Bool
    private var webView: WKWebView?
    private var failedURL: URL?
    private let spinner = UIActivityIndicatorView(style: .medium)
    private lazy var failure = OfflineView(onRetry: { [weak self] in self?.loadDocument() }, onReturn: {})

    init(url: URL, dataStore: WKWebsiteDataStore, isAppHost: @escaping (URL?) -> Bool) {
        self.url = url
        self.dataStore = dataStore
        self.isAppHost = isAppHost
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    override func loadView() {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = dataStore
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        self.webView = webView
        view = webView
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        navigationItem.rightBarButtonItem = UIBarButtonItem(
            systemItem: .close,
            primaryAction: UIAction { [weak self] _ in self?.dismiss(animated: true) }
        )
        navigationItem.rightBarButtonItem?.accessibilityLabel = "Mbyll"
        spinner.hidesWhenStopped = true
        spinner.accessibilityLabel = "Duke u hapur"
        navigationItem.leftBarButtonItem = UIBarButtonItem(customView: spinner)
        loadDocument()
    }

    private func loadDocument() {
        spinner.startAnimating()
        failure.retryStarted()
        webView?.load(URLRequest(url: failedURL ?? url, cachePolicy: .reloadIgnoringLocalCacheData))
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        title = webView.title
        spinner.stopAnimating()
        failure.retryFinished()
        failedURL = nil
        guard failure.superview != nil else { return }
        failure.removeFromSuperview()
        UIAccessibility.post(notification: .screenChanged, argument: webView)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        loadFailed(webView, error: error)
    }

    func webView(
        _ webView: WKWebView,
        didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        loadFailed(webView, error: error)
    }

    private func loadFailed(_ webView: WKWebView, error: Error) {
        spinner.stopAnimating()
        failure.retryFinished()
        guard AppViewController.isOutage(error) else { return }
        let failing = (error as NSError).userInfo[NSURLErrorFailingURLErrorKey] as? URL
        failedURL = isAppHost(failing) ? failing : url
        guard failure.superview == nil else {
            UIAccessibility.post(notification: .announcement, argument: OfflineView.stillOffline)
            return
        }
        failure.translatesAutoresizingMaskIntoConstraints = false
        webView.addSubview(failure)
        NSLayoutConstraint.activate([
            failure.topAnchor.constraint(equalTo: webView.topAnchor),
            failure.bottomAnchor.constraint(equalTo: webView.bottomAnchor),
            failure.leadingAnchor.constraint(equalTo: webView.leadingAnchor),
            failure.trailingAnchor.constraint(equalTo: webView.trailingAnchor),
        ])
        UIAccessibility.post(notification: .screenChanged, argument: failure.titleLabel)
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let target = navigationAction.request.url else { return decisionHandler(.cancel) }
        if isAppHost(target) || navigationAction.targetFrame?.isMainFrame == false || target.scheme == "about" {
            return decisionHandler(.allow)
        }
        if target.scheme == "https" || target.scheme == "mailto" {
            UIApplication.shared.open(target)
        }
        decisionHandler(.cancel)
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let target = navigationAction.request.url {
            if isAppHost(target) { webView.load(URLRequest(url: target)) } else { UIApplication.shared.open(target) }
        }
        return nil
    }
}

/// What the app shows when the deployment cannot be reached. Native, so it needs neither the network nor the web view.
private final class OfflineView: UIView {
    static let stillOffline = "Platforma ende nuk po hapet."

    let titleLabel = UILabel()
    private let retryButton = UIButton(type: .system)
    private let returnButton = UIButton(type: .system)

    init(onRetry: @escaping () -> Void, onReturn: @escaping () -> Void) {
        super.init(frame: .zero)
        backgroundColor = .systemBackground
        accessibilityViewIsModal = true

        titleLabel.text = "Platforma nuk u hap"
        titleLabel.font = UIFontMetrics(forTextStyle: .title2).scaledFont(for: .systemFont(ofSize: 22, weight: .bold))
        titleLabel.adjustsFontForContentSizeCategory = true
        titleLabel.textColor = .label
        titleLabel.numberOfLines = 0
        titleLabel.textAlignment = .center
        titleLabel.accessibilityTraits = .header

        let body = UILabel()
        body.text = "Kontrollo lidhjen me internetin dhe provo përsëri. "
            + "Nëse lidhja punon, platforma mund të jetë përkohësisht jashtë funksionit."
        body.font = UIFont.preferredFont(forTextStyle: .body)
        body.adjustsFontForContentSizeCategory = true
        body.textColor = .secondaryLabel
        body.numberOfLines = 0
        body.textAlignment = .center

        var retry = UIButton.Configuration.filled()
        retry.baseBackgroundColor = UIColor(red: 0xD7 / 255, green: 0x19 / 255, blue: 0x20 / 255, alpha: 1)
        retry.baseForegroundColor = .white
        retry.cornerStyle = .large
        retry.buttonSize = .large
        retry.title = "Provo përsëri"
        retry.activityIndicatorColorTransformer = UIConfigurationColorTransformer { _ in .white }
        retryButton.configuration = retry
        retryButton.addAction(UIAction { _ in onRetry() }, for: .primaryActionTriggered)

        var back = UIButton.Configuration.plain()
        back.title = "Kthehu te faqja e hapur"
        back.buttonSize = .large
        returnButton.configuration = back
        returnButton.isHidden = true
        returnButton.addAction(UIAction { _ in onReturn() }, for: .primaryActionTriggered)

        let stack = UIStackView(arrangedSubviews: [titleLabel, body, retryButton, returnButton])
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 16
        stack.setCustomSpacing(28, after: body)
        stack.setCustomSpacing(8, after: retryButton)
        stack.translatesAutoresizingMaskIntoConstraints = false

        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(stack)
        addSubview(scroll)

        // Centred when it fits, scrollable with large text.
        let content = scroll.contentLayoutGuide
        let frame = scroll.frameLayoutGuide
        let fitScreen = content.heightAnchor.constraint(equalTo: frame.heightAnchor)
        fitScreen.priority = .defaultLow
        let fillWidth = stack.widthAnchor.constraint(equalTo: content.widthAnchor, constant: -48)
        fillWidth.priority = .defaultHigh
        NSLayoutConstraint.activate([
            scroll.topAnchor.constraint(equalTo: safeAreaLayoutGuide.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: safeAreaLayoutGuide.bottomAnchor),
            scroll.leadingAnchor.constraint(equalTo: safeAreaLayoutGuide.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: safeAreaLayoutGuide.trailingAnchor),
            content.widthAnchor.constraint(equalTo: frame.widthAnchor),
            content.heightAnchor.constraint(greaterThanOrEqualTo: frame.heightAnchor),
            content.heightAnchor.constraint(greaterThanOrEqualTo: stack.heightAnchor, constant: 64),
            fitScreen,
            stack.centerXAnchor.constraint(equalTo: content.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: content.centerYAnchor),
            stack.widthAnchor.constraint(lessThanOrEqualToConstant: 520),
            stack.widthAnchor.constraint(lessThanOrEqualTo: content.widthAnchor, constant: -48),
            fillWidth,
            titleLabel.widthAnchor.constraint(equalTo: stack.widthAnchor),
            body.widthAnchor.constraint(equalTo: stack.widthAnchor),
        ])
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    /// Offers the way back only when a page of the platform is still open behind this one.
    func setReturnAvailable(_ available: Bool) {
        returnButton.isHidden = !available
    }

    func retryStarted() {
        retryButton.configuration?.showsActivityIndicator = true
        retryButton.configuration?.title = "Duke provuar…"
        retryButton.isEnabled = false
    }

    func retryFinished() {
        retryButton.configuration?.showsActivityIndicator = false
        retryButton.configuration?.title = "Provo përsëri"
        retryButton.isEnabled = true
    }
}
