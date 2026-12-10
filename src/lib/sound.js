// Fake Label Alarm beep (feature 23, spec §8e.4): a short Web Audio alert
// for the Result screen's FAKE LABEL SUSPECTED banner. Browsers only let
// audio start from a user gesture, so this is called from the banner's
// tap target — never automatically. Returns true when the beep actually
// started, false anywhere audio is unavailable (including non-browser
// environments), and never throws.
export function playAlarmBeep() {
  try {
    const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
    if (!Ctx) return false
    const ctx = new Ctx()
    if (ctx.state === 'suspended') ctx.resume()
    const t0 = ctx.currentTime
    // Three short square-wave chirps — unmistakably an alarm, not a ringtone.
    for (const off of [0, 0.22, 0.44]) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'square'
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0.0001, t0 + off)
      gain.gain.exponentialRampToValueAtTime(0.1, t0 + off + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.16)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t0 + off)
      osc.stop(t0 + off + 0.18)
    }
    return true
  } catch {
    return false
  }
}
