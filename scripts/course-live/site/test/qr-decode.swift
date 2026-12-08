// macOS 專用：用 Vision 從實際像素解 QR。輸入 PNG 路徑，輸出 JSON {"<path>":["payload",...]}。
// 只給測試用；Linux CI 會略過依賴本檔的測試。
import CoreGraphics
import Foundation
import ImageIO
import Vision

var result: [String: [String]] = [:]
for file in CommandLine.arguments.dropFirst() {
    let url = URL(fileURLWithPath: file)
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
        result[file] = []
        continue
    }
    let request = VNDetectBarcodesRequest()
    request.symbologies = [.qr]
    let handler = VNImageRequestHandler(cgImage: image, options: [:])
    try? handler.perform([request])
    result[file] = (request.results ?? []).compactMap { $0.payloadStringValue }
}
let data = try JSONSerialization.data(withJSONObject: result, options: [.sortedKeys])
FileHandle.standardOutput.write(data)
