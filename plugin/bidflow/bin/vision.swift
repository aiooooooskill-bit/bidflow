import Foundation
import Vision

// 文字与行框一起返回，坐标以左上角为原点，供原件预览定位。
struct Line: Encodable {
    let text: String
    let box: [CGFloat]
}
do {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["zh-Hans", "en-US"]
    request.usesLanguageCorrection = false
    let data = FileHandle.standardInput.readDataToEndOfFile()
    try VNImageRequestHandler(data: data).perform([request])
    let lines = (request.results ?? []).compactMap { item -> Line? in
        guard let value = item.topCandidates(1).first else { return nil }
        let box = item.boundingBox
        return Line(text: value.string, box: [box.minX, 1 - box.maxY, box.width, box.height])
    }
    FileHandle.standardOutput.write(try JSONEncoder().encode(lines))
} catch {
    FileHandle.standardError.write(Data("无法识别本页文字。".utf8))
    exit(1)
}
