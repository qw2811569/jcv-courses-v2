// 測試用（macOS）：用 Vision 從 PNG 像素解 QR。輸入 PNG 路徑，輸出 JSON {"<path>":["payload",...]}。
import CoreGraphics
import Foundation
import ImageIO
import Vision

var result: [String: [String]] = [:]
for file in CommandLine.arguments.dropFirst() {
    let url = URL(fileURLWithPath: file)
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { result[file] = []; continue }
    let request = VNDetectBarcodesRequest()
    request.symbologies = [.qr]
    try? VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    result[file] = (request.results ?? []).compactMap { $0.payloadStringValue }
}
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: result, options: [.sortedKeys]))
