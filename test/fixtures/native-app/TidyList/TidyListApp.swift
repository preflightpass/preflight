import SwiftUI
import RevenueCat

@main
struct TidyListApp: App {
    init() {
        Purchases.configure(withAPIKey: "appl_AbCdEfGhIjKlMnOp")
        UserDefaults.standard.register(defaults: ["sort": "name"])
    }
    var body: some Scene { WindowGroup { ListView() } }
}

struct ListView: View {
    @State private var items = ["Milk", "Bread"]
    var body: some View { List(items, id: \.self) { Text($0) } }
}

#Preview {
    ListView().environment(\.apiBase, URL(string: "http://192.168.1.20:8080")!)
}
