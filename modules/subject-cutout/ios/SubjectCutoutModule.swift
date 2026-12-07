import CoreImage
import ExpoModulesCore
import UIKit
import Vision

/// The phone's own subject cut-out (D89). Apple's Vision lifts the product off its background
/// (iOS 17+), then it's trimmed like the admin's cut-out: 2% clear at the sides and top, none
/// below so it stands on the glass, at most 900 px on its long edge, as a PNG.
public class SubjectCutoutModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SubjectCutout")

    Function("isAvailable") { () -> Bool in
      if #available(iOS 17.0, *) { return true }
      return false
    }

    AsyncFunction("cutOut") { (uri: String) -> [String: Any] in
      guard #available(iOS 17.0, *) else { return ["reason": "unsupported"] }
      return Cutter.cut(uri: uri)
    }
  }
}

enum Cutter {
  static let maxEdge: CGFloat = 900
  static let padShare: CGFloat = 0.02
  static let context = CIContext()

  @available(iOS 17.0, *)
  static func cut(uri: String) -> [String: Any] {
    guard let url = URL(string: uri) else { return ["reason": "failed", "detail": "bad uri \(uri)"] }
    guard let input = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]) else {
      return ["reason": "failed", "detail": "couldn't read \(url.absoluteString)"]
    }
    let size = input.extent.size
    if max(size.width, size.height) < 200 || min(size.width, size.height) < 120 { return ["reason": "small"] }

    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(ciImage: input)
    do { try handler.perform([request]) } catch { return ["reason": "failed", "detail": "vision: \(error)"] }
    guard let observation = request.results?.first, !observation.allInstances.isEmpty else {
      return ["reason": "too_little"]
    }
    let buffer: CVPixelBuffer
    do {
      buffer = try observation.generateMaskedImage(
        ofInstances: observation.allInstances, from: handler, croppedToInstancesExtent: true
      )
    } catch { return ["reason": "failed", "detail": "mask: \(error)"] }

    let cropped = CIImage(cvPixelBuffer: buffer)
    guard let cg = context.createCGImage(cropped, from: cropped.extent) else {
      return ["reason": "failed", "detail": "couldn't render the mask"]
    }
    let bw = CGFloat(cg.width), bh = CGFloat(cg.height)

    // The same doubts as the other cut-outs: almost nothing found, or the whole photo.
    if bw * bh < size.width * size.height * 0.05 { return ["reason": "too_little"] }
    if bw >= size.width * 0.98 && bh >= size.height * 0.98 { return ["reason": "too_much"] }
    if bw / bh > 2.4 { return ["reason": "wide"] }

    let pad = (max(bw, bh) * padShare).rounded()
    let full = CGSize(width: bw + pad * 2, height: bh + pad)
    let scale = min(1, maxEdge / max(full.width, full.height))
    let out = CGSize(width: (full.width * scale).rounded(), height: (full.height * scale).rounded())

    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = false
    let image = UIGraphicsImageRenderer(size: out, format: format).image { _ in
      UIImage(cgImage: cg).draw(in: CGRect(x: pad * scale, y: pad * scale, width: bw * scale, height: bh * scale))
    }
    guard let png = image.pngData() else { return ["reason": "failed"] }
    return ["base64": png.base64EncodedString(), "width": Int(out.width), "height": Int(out.height)]
  }
}
