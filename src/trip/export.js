import { dateLabel, money } from './components.jsx'

const page = { width: 595, height: 842, margin: 42 }
const palette = { forest: '#102b2a', paper: '#faf9f6', gold: '#e8b86d', body: '#1c2927', muted: '#526662', rule: '#dce4dc' }

export function tripText({ destination, itinerary, names, score, budget }) {
  return [
    `DouVoyage · ${destination.name}, ${destination.country}`,
    names?.length ? names.join(' & ') : null,
    Number.isFinite(score) ? `Blended preference fit: ${Math.round(score)}%` : null,
    budget ? `Estimated trip total: ${money(budget.estimatedTotal, budget.currency)} for two` : null,
    ...itinerary.days.map((day) => [
      `Day ${day.number} · ${day.title}${day.date ? ` · ${dateLabel(day.date)}` : ''}`,
      ...day.activities.map((activity) => `${activity.startTime}–${activity.endTime}  ${activity.name}${activity.location && activity.location !== activity.name ? ` · ${activity.location}` : ''}`),
    ].join('\n')),
  ].filter(Boolean).join('\n\n')
}

function loadPhoto(path) {
  if (!path?.startsWith('/images/')) return Promise.resolve(null)
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = path
  })
}

function linesFor(context, value, width) {
  const lines = []
  for (const paragraph of String(value).split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/)
    let current = ''
    for (const word of words) {
      const combined = current ? `${current} ${word}` : word
      if (context.measureText(combined).width <= width) {
        current = combined
        continue
      }
      if (current) lines.push(current)
      current = ''
      for (const character of word) {
        if (context.measureText(current + character).width > width) {
          lines.push(current)
          current = ''
        }
        current += character
      }
    }
    if (current) lines.push(current)
  }
  return lines
}

export async function downloadTripPdf({ destination, itinerary, names, score, budget }) {
  const [{ jsPDF }, photo] = await Promise.all([import('jspdf'), loadPhoto(destination.image)])
  await document.fonts?.ready
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const canvas = document.createElement('canvas')
  const ratio = 2
  canvas.width = page.width * ratio
  canvas.height = page.height * ratio
  const context = canvas.getContext('2d')
  if (!context) throw new Error('PDF rendering is unavailable in this browser.')
  context.scale(ratio, ratio)
  const columnWidth = page.width - 2 * page.margin
  const bodyFont = 'Manrope, system-ui, sans-serif'
  const headingFont = '"Playfair Display", Georgia, serif'
  let pageNumber = 0
  let y = 0

  function text(value, x, baseline, color, font) {
    context.fillStyle = color
    context.font = font
    context.fillText(value, x, baseline)
  }

  function finishPage() {
    text(`DouVoyage · Page ${pageNumber}`, page.margin, page.height - 23, palette.muted, `10px ${bodyFont}`)
    if (pageNumber > 1) pdf.addPage()
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, page.width, page.height)
  }

  function newPage() {
    if (pageNumber) finishPage()
    pageNumber += 1
    context.fillStyle = palette.paper
    context.fillRect(0, 0, page.width, page.height)
    context.fillStyle = palette.forest
    context.fillRect(0, 0, page.width, 44)
    text('DOUVOYAGE  /  YOUR TRAVEL JOURNAL', page.margin, 28, palette.gold, `700 11px ${bodyFont}`)
    y = 76
  }

  function write(value, { font = `12px ${bodyFont}`, gap = 18, color = palette.body, margin = 5 } = {}) {
    if (!value) return
    context.font = font
    for (const line of linesFor(context, value, columnWidth)) {
      if (y > page.height - 50) newPage()
      text(line, page.margin, y, color, font)
      y += gap
    }
    y += margin
  }

  newPage()
  if (photo) {
    const height = 150
    const scale = Math.max(columnWidth / photo.width, height / photo.height)
    const cropWidth = columnWidth / scale
    const cropHeight = height / scale
    context.drawImage(photo, (photo.width - cropWidth) / 2, (photo.height - cropHeight) / 2, cropWidth, cropHeight, page.margin, 67, columnWidth, height)
    y = 260
  }
  write(destination.name, { font: `600 39px ${headingFont}`, gap: 45, color: palette.forest })
  write(destination.country, { font: `700 13px ${bodyFont}`, color: palette.muted })
  if (names?.length) write(names.join(' & '))
  if (Number.isFinite(score)) write(`Blended preference fit: ${Math.round(score)}%`)
  if (budget) write(`Estimated total for two: ${money(budget.estimatedTotal, budget.currency)}`)

  for (const day of itinerary.days) {
    if (y > page.height - 143) newPage()
    y += 17
    context.fillStyle = palette.rule
    context.fillRect(page.margin, y - 11, columnWidth, 1)
    write(`Day ${day.number} · ${day.title}`, { font: `600 22px ${headingFont}`, gap: 29, color: palette.forest })
    write(dateLabel(day.date), { color: palette.muted, font: `11px ${bodyFont}` })
    for (const activity of day.activities) {
      if (y > page.height - 75) newPage()
      write(`${activity.startTime}–${activity.endTime}  ${activity.name}`, { font: `700 12px ${bodyFont}`, margin: 0 })
      if (activity.location !== activity.name) write(activity.location, { color: palette.muted, margin: 1 })
      write(activity.description, { color: palette.muted, font: `11px ${bodyFont}`, gap: 16, margin: 8 })
    }
    if (typeof day.transportation === 'string') write(day.transportation, { color: palette.muted, font: `11px ${bodyFont}` })
  }

  finishPage()
  pdf.setProperties({ title: `DouVoyage · ${destination.name}`, subject: 'Travel itinerary', creator: 'DouVoyage' })
  pdf.save(`DouVoyage-${destination.id}-itinerary.pdf`)
}
