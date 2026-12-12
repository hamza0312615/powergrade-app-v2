// Voice Verdict (feature 24, spec §8d.4 / §9.4): the phone speaks the
// result aloud — for the customer who cannot read a graph, the verdict is
// heard, not just seen. The TEXT is built here from the real result values
// (pure, unit-checkable); the speech itself is a thin honest wrapper over
// speechSynthesis: an Urdu voice is used when the device actually has one,
// and the caller is told when it does not, so the UI can say so in small
// print instead of pretending.

const rsSpoken = (n) => Math.round(n).toLocaleString('en-US')

// The spoken lines. English mirrors the Result screen's own words; the Urdu
// line is Urdu script built from the same live values, in the shape of the
// spec's example: "Is panel ki asal power 187 watt hai. Grade B. Is ki sahi
// qeemat 17,765 rupay hai."
export function verdictText(result, inputs, lang = 'en', { demo = false } = {}) {
  if (result.gradable === false) {
    const base = lang === 'ur'
      ? `اس ٹیسٹ میں روشنی بہت کم تھی، اس لیے کوئی گریڈ نہیں دیا گیا۔ خام پاور ${Math.round(result.pmax)} واٹ ہے۔ اگلا قدم: تیز دھوپ میں دوبارہ ٹیسٹ کریں۔`
      : `Too little sun to grade this panel. Raw peak ${Math.round(result.pmax)} watts. Next step: retest in strong sunlight for a grade and fair price.`
    return demo ? (lang === 'ur' ? `یہ ڈیمو نتیجہ ہے۔ ${base}` : `This is a demo result. ${base}`) : base
  }
  const trueW = Math.round(result.correctedPmax)
  const health = result.health.toFixed(1)
  const { labelW } = inputs

  if (lang === 'ur') {
    const gradeWord = result.grade === 'Reject' ? 'ریجیکٹ' : result.grade
    const parts = [
      `اس پینل کی اصل پاور ${trueW} واٹ ہے۔`,
      `گریڈ ${gradeWord} ہے۔`,
      `اس کی صحت ${health} فیصد ہے۔`,
      `اس کی صحیح قیمت ${rsSpoken(result.fairPrice)} روپے ہے۔`,
    ]
    if (result.saved > 0) parts.push(`آپ کے ${rsSpoken(result.saved)} روپے بچ گئے۔`)
    parts.push(result.grade === 'Reject'
      ? 'اگلا قدم: یہ پینل نہ خریدیں۔'
      : 'اگلا قدم: صحیح قیمت پر سودا کریں، اس سے زیادہ نہ دیں۔')
    if (demo) parts.unshift('یہ ڈیمو نتیجہ ہے۔')
    return parts.join(' ')
  }

  const classLine = result.health >= 90
    ? ` — a genuine ${labelW} watt panel`
    : result.wattClass < labelW
      ? ` — really a ${result.wattClass} watt class panel`
      : ''
  const parts = [
    'PowerGrade verdict.',
    `The sticker says ${labelW} watts. Physics says ${trueW} watts${classLine}.`,
    `Grade ${result.grade === 'Reject' ? 'Reject' : result.grade}. Health ${health} percent.`,
    `Fair price ${rsSpoken(result.fairPrice)} rupees.`,
  ]
  if (result.saved > 0) parts.push(`You just saved ${rsSpoken(result.saved)} rupees.`)
  parts.push(result.grade === 'Reject'
    ? 'Next step: do not buy this panel.'
    : 'Next step: deal at the fair price, do not pay more.')
  if (demo) parts.unshift('This is a demo result.')
  return parts.join(' ')
}

export function speechAvailable() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

// Find a voice that can actually read Urdu (ur-PK, ur-IN, plain "ur"…).
export function findUrduVoice(voices) {
  return (voices || []).find((v) => (v.lang || '').toLowerCase().replace('_', '-').startsWith('ur')) || null
}

export function urduVoiceAvailable() {
  if (!speechAvailable()) return false
  return !!findUrduVoice(window.speechSynthesis.getVoices())
}

// Best English voice on the device: prefer natural/neural voices,
// then en-GB / en-US, then any English voice.
export function findEnglishVoice(voices) {
  const en = (voices || []).filter((v) => (v.lang || '').toLowerCase().replace('_', '-').startsWith('en'))
  if (!en.length) return null
  const score = (v) => {
    const name = (v.name || '').toLowerCase()
    const lang = (v.lang || '').toLowerCase().replace('_', '-')
    let s = 0
    if (/natural|neural|premium|enhanced/.test(name)) s += 40
    if (/google|microsoft/.test(name)) s += 20
    if (lang === 'en-gb') s += 12
    else if (lang === 'en-us') s += 10
    else if (lang.startsWith('en-')) s += 4
    if (v.default) s += 2
    return s
  }
  return [...en].sort((a, b) => score(b) - score(a))[0]
}

// Voices load asynchronously on many browsers — wait briefly for the
// list so the best voice can be chosen, never block the tap for long.
export function ensureVoices(timeoutMs = 600) {
  if (!speechAvailable()) return Promise.resolve([])
  const synth = window.speechSynthesis
  const now = synth.getVoices()
  if (now.length) return Promise.resolve(now)
  return new Promise((resolve) => {
    const done = () => { cleanup(); resolve(synth.getVoices()) }
    const cleanup = () => {
      synth.removeEventListener?.('voiceschanged', done)
      clearTimeout(timer)
    }
    const timer = setTimeout(done, timeoutMs)
    synth.addEventListener?.('voiceschanged', done)
  })
}

// Speak a verdict line. Returns { ok, urduVoice }: ok=false anywhere speech
// does not exist (including non-browser environments — never throws);
// urduVoice reports whether a real Urdu voice was used for lang 'ur', so
// the UI's small print stays honest when the default voice had to read it.
// This is the single speech entry point: a Gemini TTS backend can replace
// the browser-speech body later without touching any screen.
export function speakVerdict(text, { lang = 'en', onEnd = null } = {}) {
  if (!speechAvailable()) return { ok: false, urduVoice: false }
  try {
    const synth = window.speechSynthesis
    synth.cancel()
    const speakNow = (voices) => {
      const u = new SpeechSynthesisUtterance(text)
      u.rate = 0.95
      u.pitch = 1
      let urduVoice = false
      if (lang === 'ur') {
        u.lang = 'ur-PK'
        const v = findUrduVoice(voices)
        if (v) { u.voice = v; urduVoice = true }
      } else {
        u.lang = 'en-US'
        const v = findEnglishVoice(voices)
        if (v) { u.voice = v; u.lang = v.lang }
      }
      if (onEnd) {
        u.onend = onEnd
        u.onerror = onEnd
      }
      synth.speak(u)
      return urduVoice
    }
    const voices = synth.getVoices()
    if (voices.length) return { ok: true, urduVoice: speakNow(voices) }
    // Voice list still loading: speak as soon as it arrives (or timeout).
    ensureVoices().then((v) => speakNow(v))
    return { ok: true, urduVoice: lang === 'ur' ? urduVoiceAvailable() : false }
  } catch {
    return { ok: false, urduVoice: false }
  }
}

// Convenience wrapper: build the full verdict text from the computed
// result and speak it in the given language. Demo results are spoken
// as demo; no-grade results are spoken as no grade.
export function speakResultVerdict(result, inputs, lang = 'en', { demo = false, onEnd = null } = {}) {
  return speakVerdict(verdictText(result, inputs, lang, { demo }), { lang, onEnd })
}

export function isSpeaking() {
  return speechAvailable() && (window.speechSynthesis.speaking || window.speechSynthesis.pending)
}

export function stopSpeaking() {
  try {
    if (speechAvailable()) window.speechSynthesis.cancel()
  } catch { /* nothing to stop */ }
}
