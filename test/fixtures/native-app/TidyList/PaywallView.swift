import SwiftUI
import RevenueCat

struct PaywallView: View {
    @Environment(\.dismiss) private var dismiss
    let package: Package
    var body: some View {
        VStack {
            Text("TidyList Pro: shared lists for the whole family")
            Text("\(package.storeProduct.localizedPriceString) per month, renews monthly")
            Button("Subscribe") { Task { try? await Purchases.shared.purchase(package: package) } }
            Button("Restore Purchases") { Task { try? await Purchases.shared.restorePurchases() } }
            Link("Terms of Use", destination: URL(string: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")!)
            Link("Privacy Policy", destination: URL(string: "https://tidylist.app/privacy")!)
            Button("Not now") { dismiss() }
        }
    }
}
