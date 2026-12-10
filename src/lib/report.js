// One-page PDF report (feature 24, spec §8d.4): the test on a single A4
// page — identity, curve, readings, grade, verdict, fair price, DNA —
// PowerGrade-branded in the Solar Theme. The sheet itself is a React
// component (components/ReportSheet.jsx) rendered with the same
// html-to-image pipeline the Passport share uses (Round 3); this module
// turns that rendered image into the PDF. jsPDF and html-to-image are
// imported lazily so neither weighs on the main bundle until a report is
// actually requested.

export function reportFileName(record) {
  return `powergrade-report-${record?.dna || 'PG'}.pdf`
}

// Fit an image (pixel size known) onto one A4 page with a margin, centred,
// never stretched and never spilling onto a second page.
export async function buildReportPdf(imageDataUrl, { widthPx, heightPx }) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
  const pageW = 210
  const pageH = 297
  const margin = 10
  const availW = pageW - margin * 2
  const availH = pageH - margin * 2
  const scale = Math.min(availW / widthPx, availH / heightPx)
  const w = widthPx * scale
  const h = heightPx * scale
  doc.addImage(imageDataUrl, 'PNG', margin + (availW - w) / 2, margin + (availH - h) / 2, w, h)
  doc.setProperties({
    title: 'PowerGrade Test Report',
    subject: 'Solar panel test — true watts, health, grade and fair price',
    creator: 'PowerGrade',
  })
  return doc
}

// Render a report-sheet DOM node and return the finished PDF as a Blob.
// Throws on failure — the caller shows the honest fallback note.
export async function reportPdfBlob(node) {
  if (!node) throw new Error('Report sheet not ready')
  const { toPng } = await import('html-to-image')
  const opts = { pixelRatio: 2, cacheBust: true, backgroundColor: '#FFF8EC' }
  let dataUrl
  try {
    dataUrl = await toPng(node, opts)
  } catch {
    // Webfont embedding can fail on some browsers — retry without it
    // (the same fallback the Passport share uses).
    dataUrl = await toPng(node, { ...opts, skipFonts: true })
  }
  const img = new Image()
  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = reject
    img.src = dataUrl
  })
  const doc = await buildReportPdf(dataUrl, { widthPx: img.naturalWidth, heightPx: img.naturalHeight })
  return doc.output('blob')
}
