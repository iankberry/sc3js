// Pulls still frames out of a video with macOS's own AVFoundation (no ffmpeg needed).
//
//   swift tools/video_frames.swift VIDEO OUTDIR START END STEP [--crop x,y,w,h] [--width W] [--png] [--sheet COLS]
//
// START, END and STEP are seconds (fractions allowed).  Frames are written as OUTDIR/t0780.00.jpg and so on, named by
// their time in the video.  --crop cuts a rectangle (in the video's pixels, from the top left) before --width scales it.
// --sheet COLS also writes OUTDIR/sheet.jpg, all the frames in a grid with their times, for looking over a stretch at once.
// The frames show the game's artwork: write them somewhere git ignores (local/), never into the repository.
import AVFoundation
import AppKit

let a = CommandLine.arguments
guard a.count >= 6, let t0 = Double(a[3]), let t1 = Double(a[4]), let step = Double(a[5]), step > 0 else {
  FileHandle.standardError.write("usage: video_frames.swift VIDEO OUTDIR START END STEP [--crop x,y,w,h] [--width W] [--png] [--sheet COLS]\n".data(using: .utf8)!); exit(2)
}
var crop: CGRect? = nil, width: CGFloat? = nil, png = false, sheet = 0
var i = 6
while i < a.count {
  switch a[i] {
  case "--crop": let p = a[i + 1].split(separator: ",").compactMap { Double($0) }; crop = CGRect(x: p[0], y: p[1], width: p[2], height: p[3]); i += 2
  case "--width": width = CGFloat(Double(a[i + 1])!); i += 2
  case "--png": png = true; i += 1
  case "--sheet": sheet = Int(a[i + 1])!; i += 2
  default: i += 1
  }
}
let asset = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let gen = AVAssetImageGenerator(asset: asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero
try FileManager.default.createDirectory(atPath: a[2], withIntermediateDirectories: true)

func shaped(_ img: CGImage) -> CGImage {
  var out = img
  if let c = crop, let cut = out.cropping(to: c) { out = cut }
  if let w = width, CGFloat(out.width) != w {
    let h = (CGFloat(out.height) * w / CGFloat(out.width)).rounded()
    let ctx = CGContext(data: nil, width: Int(w), height: Int(h), bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    ctx.interpolationQuality = .high
    ctx.draw(out, in: CGRect(x: 0, y: 0, width: w, height: h))
    out = ctx.makeImage()!
  }
  return out
}
func write(_ img: CGImage, _ path: String) {
  let rep = NSBitmapImageRep(cgImage: img)
  let data = png ? rep.representation(using: .png, properties: [:])! : rep.representation(using: .jpeg, properties: [.compressionFactor: 0.9])!
  try! data.write(to: URL(fileURLWithPath: path))
}
var kept: [(Double, CGImage)] = []
var t = t0
while t <= t1 + 1e-9 {
  do {
    let img = shaped(try gen.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 600), actualTime: nil))
    write(img, "\(a[2])/t\(String(format: "%07.2f", t)).\(png ? "png" : "jpg")")
    if sheet > 0 { kept.append((t, img)) }
  } catch { FileHandle.standardError.write("no frame at \(t): \(error.localizedDescription)\n".data(using: .utf8)!) }
  t += step
}
if sheet > 0, let f = kept.first {
  let w = f.1.width, h = f.1.height, rows = (kept.count + sheet - 1) / sheet
  let ctx = CGContext(data: nil, width: w * sheet, height: h * rows, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  let ns = NSGraphicsContext(cgContext: ctx, flipped: false)
  for (n, (time, img)) in kept.enumerated() {
    let x = (n % sheet) * w, y = (rows - 1 - n / sheet) * h
    ctx.draw(img, in: CGRect(x: x, y: y, width: w, height: h))
    NSGraphicsContext.current = ns
    let label = String(format: " %d:%05.2f ", Int(time) / 60, time.truncatingRemainder(dividingBy: 60)) as NSString
    label.draw(at: NSPoint(x: x + 4, y: y + h - 22), withAttributes: [.font: NSFont.boldSystemFont(ofSize: 16), .foregroundColor: NSColor.yellow, .backgroundColor: NSColor.black])
  }
  write(ctx.makeImage()!, "\(a[2])/sheet.\(png ? "png" : "jpg")")
}
print("\(a[2]): frames from \(t0) to \(t1) every \(step) s")
