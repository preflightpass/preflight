import AVFoundation
import SwiftUI

struct ScanView: View {
    var body: some View {
        Button("Scan a product") { AVCaptureDevice.requestAccess(for: .video) { _ in } }
    }
}
