import { useEffect, useRef, useState } from 'react'

interface Props { onCode: (code: string) => void }

interface Detector { detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]> }
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']

/** EAN/UPC check digit, so a misread doesn't trigger a lookup. */
export function validCode(c: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(c)) return false
  if (c.length === 8 && c[0] === '0') return true // UPC-E: check digit needs expansion; trust the reader
  const digits = c.split('').map(Number)
  const check = digits.pop()!
  const sum = digits.reverse().reduce((a, d, i) => a + d * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check
}

async function makeDetector(): Promise<Detector> {
  const Native = (globalThis as unknown as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector
  if (Native) {
    const ok = await Native.getSupportedFormats().catch(() => [] as string[])
    if (FORMATS.some((f) => ok.includes(f))) return new Native({ formats: FORMATS })
  }
  // iPhone Safari has no native detector: use the WebAssembly one (loaded only when needed).
  const { BarcodeDetector } = await import('barcode-detector/ponyfill')
  return new BarcodeDetector({ formats: FORMATS as never }) as unknown as Detector
}

export default function Scanner({ onCode }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const cb = useRef(onCode)
  cb.current = onCode
  const [err, setErr] = useState('')
  const [manual, setManual] = useState('')
  const [torch, setTorch] = useState<boolean | null>(null) // null: not supported
  const track = useRef<MediaStreamTrack | null>(null)

  useEffect(() => {
    let stream: MediaStream | null = null
    let stop = false
    let timer = 0
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
        if (stop) return
        const t = stream.getVideoTracks()[0]
        track.current = t
        const caps = (t.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] }
        if (caps.focusMode?.includes('continuous')) t.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {})
        if (caps.torch) setTorch(false)
        const v = video.current!
        v.srcObject = stream
        await v.play()
        const det = await makeDetector()
        const tick = async () => {
          if (stop) return
          try {
            const found = await det.detect(v)
            const code = found.map((b) => b.rawValue).find(validCode)
            if (code) { navigator.vibrate?.(60); cb.current(code); return }
          } catch { /* frame not ready */ }
          timer = window.setTimeout(tick, 180)
        }
        tick()
      } catch (e) {
        setErr((e as Error).name === 'NotAllowedError' ? 'Camera permission was denied. You can type the barcode below.' : 'Camera unavailable. You can type the barcode below.')
      }
    })()
    return () => { stop = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [])

  return (
    <div className="scanner">
      {!err ? (
        <div className="cam">
          <video ref={video} playsInline muted />
          <div className="aim" />
          {torch != null && <button className="torch" onClick={() => { const on = !torch; track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).then(() => setTorch(on)).catch(() => {}) }}>{torch ? 'Light off' : 'Light on'}</button>}
        </div>
      ) : <p className="warn">{err}</p>}
      {!err && <p className="small muted">Fill the box with the barcode and hold steady. Move back a little if it looks blurry.</p>}
      <form className="addrow" onSubmit={(e) => { e.preventDefault(); const c = manual.replace(/\D/g, ''); if (c.length >= 8) onCode(c) }}>
        <input inputMode="numeric" placeholder="Or type the barcode number" value={manual} onChange={(e) => setManual(e.target.value)} />
        <button className="ghost">Look up</button>
      </form>
    </div>
  )
}
