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
export function verdictText(result, inputs, lang = 'en') {
  if (result.gradable === false) {
    return lang === 'ur'
      ? `اس ٹیسٹ میں روشنی بہت کم تھی، اس لیے کوئی گریڈ نہیں دیا گیا۔ خام پاور ${Math.round(result.pmax)} واٹ ہے۔ تیز دھوپ میں دوبارہ ٹیسٹ کریں۔`
      : `Too little sun to grade this panel. Raw peak ${Math.round(result.pmax)} watts. Retest in strong sunlight for a grade and fair price.`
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

// Speak a verdict line. Returns { ok, urduVoice }: ok=false anywhere speech
// does not exist (including non-browser environments — never throws);
// urduVoice reports whether a real Urdu voice was used for lang 'ur', so
// the UI's small print stays honest when the default voice had to read it.
export function speakVerdict(text, { lang = 'en', onEnd = null } = {}) {
  if (!speechAvailable()) return { ok: false, urduVoice: false }
  try {
    const synth = window.speechSynthesis
    synth.cancel()
    const u = new SpeechSynthesisUtterance(text)
    let urduVoice = false
    if (lang === 'ur') {
      u.lang = 'ur-PK'
      const v = findUrduVoice(synth.getVoices())
      if (v) { u.voice = v; urduVoice = true }
    } else {
      u.lang = 'en-US'
    }
    if (onEnd) {
      u.onend = onEnd
      u.onerror = onEnd
    }
    synth.speak(u)
    return { ok: true, urduVoice }
  } catch {
    return { ok: false, urduVoice: false }
  }
}

export function stopSpeaking() {
  try {
    if (speechAvailable()) window.speechSynthesis.cancel()
  } catch { /* nothing to stop */ }
}
