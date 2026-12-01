export function roomLink(room) {
  const base = `/rooms/${room.id}`
  if (['compatibility', 'recommendations', 'itinerary', 'summary'].includes(room.stage))
    return `${base}/${room.stage}`
  if (room.stage === 'budget') return `${base}/budget`
  const editableSlots = room.mode === 'collaborative' ? [room.viewerSlot] : ['A', 'B']
  const draftSlot = editableSlots.find((slot) => room.drafts?.[slot] && room.slots[slot])
  if (draftSlot) return `${base}/questionnaire/${draftSlot}`
  return base
}

export function money(amount, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(
    amount,
  )
}

export function dateLabel(value) {
  if (!value) return 'Dates to be decided'
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value)
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
    : 'Dates to be decided'
}
