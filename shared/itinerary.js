import { defaultPreferences, difference, essentialActivities, normalize, toInr } from './preferences.js'
import { activityMatches, allowedActivities, distanceKm, estimateTrip, rankDestinations, resolveTripWindow } from './recommendation.js'

const slots = [[540, 735], [810, 1020], [1110, 1320]]
const ownerKey = { A: 'a', B: 'b', Both: 'both' }
const dayMilliseconds = 86400000
const round = (value) => Math.round(value)
const time = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
const asMinutes = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value ?? '') ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : NaN

export const budgetCategories = [
  { id: 'transportation', label: 'Transportation' }, { id: 'accommodation', label: 'Accommodation' },
  { id: 'food', label: 'Food' }, { id: 'activities', label: 'Activities' },
  { id: 'localTransportation', label: 'Local transportation' }, { id: 'shopping', label: 'Shopping' },
  { id: 'miscellaneous', label: 'Miscellaneous expenses' }, { id: 'emergency', label: 'Emergency buffer' },
]

function prepare(left, right) {
  return [{ ...defaultPreferences, ...left }, { ...defaultPreferences, ...right }]
}

function money(value, fallback = 0) {
  const amount = Number(value)
  return value === null || value === '' || !Number.isFinite(amount) || amount < 0 ? fallback : Math.min(100000000, round(amount))
}

function budgetSettings(settings = {}) {
  const parse = (source) => Object.fromEntries(budgetCategories.flatMap(({ id }) => Object.hasOwn(source ?? {}, id) ? [[id, money(source[id])]] : []))
  const percent = Number(settings.percentA)
  return {
    split: settings.split === 'custom' ? 'custom' : 'equal',
    percentA: Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 50,
    overrides: parse(settings.overrides), individual: { a: parse(settings.individual?.a), b: parse(settings.individual?.b) },
  }
}

export function calculateBudget(itinerary, destination, left, right, input = itinerary?.budget?.settings) {
  const [a, b] = prepare(left, right)
  const days = itinerary?.days?.length || resolveTripWindow(a, b).days
  const estimates = estimateTrip(destination, a, b, days)
  const settings = budgetSettings(input)
  const ratio = settings.split === 'equal' ? 0.5 : settings.percentA / 100
  const activityCosts = (itinerary?.days ?? []).map((day) => day.activities.reduce((sum, activity) => sum + money(activity.estimatedCost), 0))
  const activityTotal = activityCosts.reduce((sum, amount) => sum + amount, 0)
  const categories = []
  const totals = { a: 0, b: 0 }
  for (const { id, label } of budgetCategories) {
    let costA
    let costB
    const override = settings.overrides[id]
    if (id === 'emergency' && override == null) {
      costA = round(totals.a * 0.08)
      costB = round(totals.b * 0.08)
    } else if (override == null && ['transportation', 'accommodation'].includes(id)) {
      const key = id === 'transportation' ? 'transport' : 'accommodation'
      costA = estimates.perTraveller.a[key] ?? 0
      costB = estimates.perTraveller.b[key] ?? 0
    } else {
      const total = override ?? (id === 'activities' ? activityTotal : estimates.perTraveller.a[id] + estimates.perTraveller.b[id])
      costA = round(total * ratio)
      costB = total - costA
    }
    costA += settings.individual.a[id] ?? 0
    costB += settings.individual.b[id] ?? 0
    totals.a += costA
    totals.b += costB
    categories.push({ id, label, amount: costA + costB, a: costA, b: costB })
  }
  const individualBudgets = { a: toInr(a.budget, a.currency), b: toInr(b.budget, b.currency) }
  const combinedBudget = individualBudgets.a + individualBudgets.b
  const estimatedTotal = totals.a + totals.b
  const remaining = { a: individualBudgets.a - totals.a, b: individualBudgets.b - totals.b, total: combinedBudget - estimatedTotal }
  const daily = activityCosts.map((_, index) => ({ day: index + 1, amount: 0 }))
  const activityCategory = categories.find(({ id }) => id === 'activities')
  // Allocate the editable activity estimate in proportion to the activity schedule.
  for (const row of categories) {
    const candidates = row.id === 'accommodation' && daily.length > 1 ? daily.slice(0, -1) : daily
    if (!candidates.length) continue
    const weight = (day) => row !== activityCategory || activityTotal === 0 ? 1 / candidates.length : activityCosts[day.day - 1] / activityTotal
    let distributed = 0
    for (const [index, day] of candidates.entries()) {
      const share = index === candidates.length - 1 ? row.amount - distributed : Math.floor(row.amount * weight(day))
      day.amount += share
      distributed += share
    }
  }
  const warnings = []
  if (remaining.a < 0) warnings.push(`${a.name || 'Traveller A'} exceeds the individual budget by ₹${-remaining.a}.`)
  if (remaining.b < 0) warnings.push(`${b.name || 'Traveller B'} exceeds the individual budget by ₹${-remaining.b}.`)
  if (estimates.uncertain) warnings.push('Some transportation or living costs are uncertain and could increase this estimate.')
  if (a.currency !== 'INR' || b.currency !== 'INR') warnings.push('Budgets were converted to INR using fixed planning exchange rates.')
  return { currency: 'INR', combinedBudget, individualBudgets, estimatedTotal, shares: totals, remaining, categories, daily, warnings, settings, uncertain: estimates.uncertain }
}

function preferenceScore(activity, profile) {
  const essential = essentialActivities(profile).some((key) => activityMatches(activity, key))
  const selected = profile.activities.some((key) => activityMatches(activity, key))
  if (essential) return 100
  if (selected) return 92
  const group = activity.group
  const vibe = profile.vibes.map(normalize)
  if (group === 'outdoor' && (vibe.includes('adventure') || vibe.includes('backpacking'))) return 79
  if (group === 'rest' && (vibe.includes('nature and wellness') || vibe.includes('relaxation'))) return 82
  if (group === 'culture' && vibe.includes('cultural exploration')) return 84
  if (group === 'city' && vibe.includes('nightlife')) return 78
  if (group === 'outdoor' && profile.energy === 'low') return 42
  if (group === 'rest' && profile.energy === 'high') return 54
  return group === 'food' || group === 'explore' ? 69 : 58
}

function decorate(activity, a, b) {
  const scoreA = preferenceScore(activity, a)
  const scoreB = preferenceScore(activity, b)
  const diets = [...new Set([a.food, b.food].filter((value) => value && !['any', 'local cuisine'].includes(normalize(value))))]
  const dietaryNote = activity.group === 'food' && diets.length ? `Ask about ${diets.join(' and ')} options before visiting.` : null
  return { ...activity, dietaryNote, scoreA, scoreB, owner: Math.abs(scoreA - scoreB) < 14 ? 'Both' : scoreA > scoreB ? 'A' : 'B' }
}

function scheduled(activity, day, id, alternatives = []) {
  return {
    id, catalogueId: activity.id, dayNumber: day, startTime: '', endTime: '', name: activity.name,
    description: activity.description, dietaryNote: activity.dietaryNote ?? null, location: activity.location, coordinates: activity.coordinates,
    category: activity.category, group: activity.group, estimatedCost: activity.estimatedCost * 2,
    estimatedDuration: activity.duration, scoreA: activity.scoreA, scoreB: activity.scoreB, owner: activity.owner,
    alternatives, accessibility: activity.accessibility, approximateLocation: activity.approximateLocation ?? false, transferMinutes: activity.transferMinutes, locked: false,
  }
}

function transferTime(previous, next) {
  const distance = distanceKm(previous?.coordinates, next?.coordinates)
  if (distance == null) return Math.max(20, next.transferMinutes ?? 25)
  // This is planning time for straight-line distance. No verified routing is implied.
  return Math.max(20, Math.min(480, Math.ceil(distance * 2.5 + 12)))
}

function scheduleDay(day, ordered = day.activities) {
  if (ordered.length > slots.length) return null
  const assigned = []
  let slotIndex = 0
  for (const activity of ordered) {
    const previous = assigned.at(-1)
    const earliest = previous ? asMinutes(previous.endTime) + transferTime(previous, activity) : 0
    let slot = slots[slotIndex]
    while (slot && (Math.max(slot[0], earliest, activity.group === 'city' && activity.category === 'Nightlife' ? 1110 : 0) + activity.estimatedDuration > slot[1])) {
      slot = slots[++slotIndex]
    }
    if (!slot) return null
    const start = Math.max(slot[0], earliest, activity.category === 'Nightlife' ? 1110 : 0)
    if (activity.locked && activity.startTime && start > asMinutes(activity.startTime)) return null
    const fixedStart = activity.locked && activity.startTime ? asMinutes(activity.startTime) : start
    if (fixedStart + activity.estimatedDuration > slot[1]) {
      while (slots[slotIndex] && fixedStart >= slots[slotIndex][1]) slotIndex += 1
      slot = slots[slotIndex]
      if (!slot || fixedStart < slot[0] || fixedStart + activity.estimatedDuration > slot[1]) return null
    }
    assigned.push({ ...activity, dayNumber: day.number, startTime: time(fixedStart), endTime: time(fixedStart + activity.estimatedDuration), transferMinutes: previous ? transferTime(previous, activity) : (activity.transferMinutes ?? 25) })
    slotIndex += 1
  }
  return { ...day, activities: assigned, transportation: 'Allow time for local transfers. Route times are planning estimates.', estimatedCost: assigned.reduce((sum, activity) => sum + activity.estimatedCost, 0) }
}

export function itinerarySatisfaction(itinerary, votes = {}) {
  const itineraryActivities = itinerary?.days?.flatMap(({ activities }) => activities).filter((activity) => activity.category !== 'Rest') ?? []
  if (!itineraryActivities.length) return { a: 0, b: 0 }
  const voteScores = { love: 100, 'love it': 100, like: 82, 'like it': 82, neutral: 55, reject: 15, 'not interested': 15 }
  return Object.fromEntries(['a', 'b'].map((key) => {
    const scoreKey = key === 'a' ? 'scoreA' : 'scoreB'
    const total = itineraryActivities.reduce((sum, activity) => {
      const vote = votes[activity.id]?.[key] ?? votes[activity.id]?.[key.toUpperCase()]
      const voteScore = voteScores[normalize(vote)]
      return sum + (voteScore == null ? activity[scoreKey] : 0.45 * activity[scoreKey] + 0.55 * voteScore)
    }, 0)
    return [key, round(total / itineraryActivities.length)]
  }))
}

function withComputed(itinerary, destination, a, b) {
  const budget = calculateBudget(itinerary, destination, a, b)
  const days = itinerary.days.map((day, index) => {
    const previous = itinerary.days[index - 1]?.activities.at(-1)
    const first = day.activities[0]
    const separation = distanceKm(previous?.coordinates, first?.coordinates)
    const transfer = separation > 25 ? `Allow about ${transferTime(previous, first)} minutes for the estimated transfer from the previous day's last stop. ` : ''
    return { ...day, transportation: `${transfer}Local transfer times are planning estimates.`, estimatedCost: budget.daily[index]?.amount ?? day.estimatedCost }
  })
  return { ...itinerary, days, budget, satisfaction: itinerarySatisfaction(itinerary) }
}

function itineraryId(itinerary, base) {
  const ids = new Set(itinerary.days.flatMap((day) => day.activities.map((activity) => activity.id)))
  let id = base
  let suffix = 2
  while (ids.has(id)) id = `${base}-${suffix++}`
  return id
}

function fitsBudget(itinerary, destination, a, b) {
  const { remaining } = calculateBudget(itinerary, destination, a, b)
  return remaining.a >= 0 && remaining.b >= 0
}

function alternativeIds(categoryItem, catalogue) {
  return catalogue.filter((item) => item.id !== categoryItem.id)
    .sort((left, right) => Number(right.category === categoryItem.category) - Number(left.category === categoryItem.category) || left.estimatedCost - right.estimatedCost)
    .slice(0, 4).map(({ id }) => id)
}

const defaultAllocation = { both: 0.4, a: 0.3, b: 0.3 }

function readAllocation(input = {}) {
  const portion = (value) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0
  const a = portion(input.a ?? input.A ?? defaultAllocation.a)
  const b = portion(input.b ?? input.B ?? defaultAllocation.b)
  const both = portion(input.both ?? input.Both ?? defaultAllocation.both)
  const total = a + b + both
  return total ? { a: a / total, b: b / total, both: both / total } : defaultAllocation
}

export function generateItinerary(destination, left, right, options = {}) {
  const [a, b] = prepare(left, right)
  if (!destination) throw new Error('Choose a destination first.')
  const feasibility = rankDestinations(a, b, { catalogue: [destination] })
  if (!feasibility.recommendations.length) throw new Error(feasibility.conflict)
  const window = resolveTripWindow(a, b)
  const days = Array.from({ length: window.days }, (_, index) => ({
    number: index + 1, date: window.start ? new Date(Date.parse(window.start) + index * dayMilliseconds).toISOString().slice(0, 10) : null,
    title: index === 0 ? `Arrive in ${destination.name}` : index === window.days - 1 ? `A final day in ${destination.name}` : `Explore ${destination.name}`,
    image: destination.image, activities: [], transportation: 'Leave room for local transfers and rest.', estimatedCost: 0,
  }))
  const allocation = readAllocation(options.allocation)
  const itinerary = { destinationId: destination.id, days, allocation, source: 'curated', version: 1, budget: { settings: options.budgetSettings } }
  const catalogue = allowedActivities(destination, a, b).map((item) => decorate(item, a, b))
  const requirements = [...new Set([...essentialActivities(a), ...essentialActivities(b)])]
  const essential = [...new Set(requirements.map((key) => catalogue.find((item) => activityMatches(item, key))))]
  const used = new Set()
  const counts = { a: 0, b: 0, both: 0 }
  const place = (item, dayIndex, position = days[dayIndex].activities.length) => {
    const day = days[dayIndex]
    const activity = scheduled(item, day.number, `${day.number}-${item.id}`, alternativeIds(item, catalogue))
    const ordered = day.activities.slice()
    ordered.splice(position, 0, activity)
    const next = scheduleDay(day, ordered)
    if (!next) return false
    days[dayIndex] = next
    if (!fitsBudget(itinerary, destination, a, b)) {
      days[dayIndex] = day
      return false
    }
    used.add(item.id)
    counts[ownerKey[item.owner]] += 1
    return true
  }
  let essentialSearches = 0
  function placeEssential(position) {
    if (position === essential.length) return true
    if (++essentialSearches > 2500) return false
    const item = essential[position]
    const indices = days.map((day, index) => ({ index, size: day.activities.length })).sort((x, y) => x.size - y.size)
    for (const { index, size } of indices) {
      const previous = days[index]
      for (let insertAt = 0; insertAt <= size; insertAt += 1) {
        if (!place(item, index, insertAt)) continue
        if (placeEssential(position + 1)) return true
        days[index] = previous
        used.delete(item.id)
        counts[ownerKey[item.owner]] -= 1
      }
    }
    return false
  }
  if (!placeEssential(0)) throw new Error('The current dates, travel distances and budget cannot fit every required activity.')
  const pace = [a, b].map((profile) => profile.pace === 'slow' || profile.energy === 'low' ? 1 : profile.pace === 'fast' && profile.energy === 'high' ? 3 : 2)
  const activityRounds = round((pace[0] + pace[1]) / 2)
  for (let roundIndex = 0; roundIndex < activityRounds; roundIndex += 1) {
    for (let dayIndex = 0; dayIndex < days.length; dayIndex += 1) {
      if (days[dayIndex].activities.length >= activityRounds) continue
      const total = used.size + 1
      const deficit = (item) => allocation[ownerKey[item.owner]] * total - counts[ownerKey[item.owner]]
      const last = days[dayIndex].activities.at(-1)
      const domainScore = (item) => (item.scoreA + item.scoreB) / 2 + deficit(item) * 20 - item.estimatedCost / 350 - (distanceKm(last?.coordinates, item.coordinates) ?? 0) * 0.2
      const options = catalogue.filter((item) => !used.has(item.id)).sort((x, y) => domainScore(y) - domainScore(x) || x.id.localeCompare(y.id))
      options.some((item) => place(item, dayIndex))
    }
  }
  for (const [index, day] of days.entries()) {
    if (day.activities.length) continue
    const rest = { id: null, name: 'Free time and rest', description: 'Keep this time free to rest, transfer or explore at a comfortable pace.', location: destination.name,
      coordinates: null, category: 'Rest', group: 'rest', estimatedCost: 0, duration: 60, scoreA: 75, scoreB: 75, owner: 'Both', accessibility: [...a.accessibility, ...b.accessibility] }
    days[index] = scheduleDay(day, [scheduled(rest, day.number, `${day.number}-rest`)])
  }
  const result = withComputed(itinerary, destination, a, b)
  const validation = validateItinerary(result, destination, a, b)
  if (!validation.valid) throw new Error(validation.errors[0])
  return result
}

export function validateItinerary(itinerary, destination, left, right) {
  const [a, b] = prepare(left, right)
  const validActivities = allowedActivities(destination, a, b)
  const window = resolveTripWindow(a, b)
  const errors = []
  if (!Array.isArray(itinerary?.days) || itinerary?.destinationId !== destination.id) return { valid: false, errors: ['The trip schedule does not match this destination.'], budget: null }
  const feasibility = rankDestinations(a, b, { catalogue: [destination] })
  if (feasibility.conflict) errors.push(feasibility.conflict)
  if (window.conflict || itinerary.days.length !== window.days) errors.push('The schedule must fit both travellers’ available dates and trip lengths.')
  const ids = new Set()
  const catalogueIds = new Set()
  const required = [...essentialActivities(a), ...essentialActivities(b)]
  const present = new Set()
  for (const [index, day] of itinerary.days.entries()) {
    const date = window.start ? new Date(Date.parse(window.start) + index * dayMilliseconds).toISOString().slice(0, 10) : null
    if (day?.number !== index + 1 || day.date !== date || !Array.isArray(day.activities) || day.activities.length > slots.length) {
      errors.push('Every day needs a unique chronological position, the planned date and at most three activities.')
      continue
    }
    let previous
    for (const activity of day.activities) {
      if (!activity || typeof activity !== 'object') {
        errors.push('Every activity needs structured scheduling details.')
        continue
      }
      const start = asMinutes(activity.startTime)
      const end = asMinutes(activity.endTime)
      const matched = validActivities.find((item) => item.id === activity.catalogueId)
      if (!activity.id || ids.has(activity.id) || activity.dayNumber !== day.number || !String(activity.name ?? '').trim() || !Object.hasOwn(ownerKey, activity.owner)) errors.push('Every activity needs a unique ID, name and preference owner.')
      if (!slots.some(([left, right]) => start >= left && end <= right) || end - start !== activity.estimatedDuration || end <= start || (previous && start < asMinutes(previous.endTime) + transferTime(previous, activity))) errors.push(`Day ${day.number} needs enough time for each activity, rest and local transfers.`)
      if (!Number.isFinite(activity.estimatedCost) || activity.estimatedCost < 0) errors.push('Activity costs must be positive amounts or zero.')
      if (activity.catalogueId && (!matched || catalogueIds.has(activity.catalogueId) || activity.name !== matched.name || activity.category !== matched.category || activity.estimatedCost !== matched.estimatedCost * 2 || activity.estimatedDuration !== matched.duration || JSON.stringify(activity.coordinates) !== JSON.stringify(matched.coordinates))) errors.push(`${activity.name} does not match an available curated experience.`)
      if (!activity.catalogueId && [...a.avoid, ...b.avoid].some((term) => activityMatches(activity, term))) errors.push(`${activity.name} matches an activity one traveller needs to avoid.`)
      if (!activity.catalogueId && difference([...a.accessibility, ...b.accessibility], activity.accessibility).length) errors.push(`${activity.name} needs accessibility details that meet both profiles.`)
      if (matched) for (const term of required.filter((term) => activityMatches(matched, term))) present.add(term)
      ids.add(activity.id)
      if (activity.catalogueId) catalogueIds.add(activity.catalogueId)
      previous = activity
    }
  }
  if (required.some((term) => !present.has(term))) errors.push(`Keep all required activities in the plan: ${required.filter((term) => !present.has(term)).join(', ')}.`)
  const budget = itinerary.days.every((day) => Array.isArray(day?.activities) && day.activities.every((item) => item && typeof item === 'object')) ? calculateBudget(itinerary, destination, a, b) : null
  if (budget?.remaining.a < 0 || budget?.remaining.b < 0) errors.push('This change would exceed a traveller’s maximum budget.')
  return { valid: !errors.length, errors: [...new Set(errors)], budget }
}

function customActivity(input, day, id) {
  const name = String(input?.name ?? '').trim().slice(0, 120)
  const duration = Number(input?.estimatedDuration ?? 60)
  const cost = Number(input?.estimatedCost ?? 0)
  if (!name || !Number.isInteger(duration) || duration < 15 || duration > 180 || !Number.isFinite(cost) || cost < 0) throw new Error('Enter an activity name, a duration of 15–180 minutes and a valid cost.')
  const category = String(input.category || 'Custom').trim().slice(0, 80)
  const owner = Object.hasOwn(ownerKey, input.owner) ? input.owner : 'Both'
  const coordinates = Array.isArray(input.coordinates) && input.coordinates.length === 2 && input.coordinates.every(Number.isFinite) && Math.abs(input.coordinates[0]) <= 90 && Math.abs(input.coordinates[1]) <= 180 ? input.coordinates : null
  return { id, catalogueId: null, dayNumber: day, startTime: '', endTime: '', name, description: String(input.description ?? '').trim().slice(0, 800),
    location: String(input.location ?? '').trim().slice(0, 160), coordinates, category, group: category === 'Nightlife' ? 'city' : 'custom', estimatedCost: money(cost),
    estimatedDuration: duration, scoreA: owner === 'B' ? 60 : 82, scoreB: owner === 'A' ? 60 : 82, owner, alternatives: [],
    locked: false, accessibility: Array.isArray(input.accessibility) ? input.accessibility.slice(0, 8).map(String) : [], transferMinutes: 25,
  }
}

function distributeDay(day, catalogue, itinerary, destination, a, b, regenerate) {
  const required = [...essentialActivities(a), ...essentialActivities(b)]
  const alterable = (activity) => !activity.locked && !required.some((term) => activityMatches({ ...activity, id: activity.catalogueId }, term))
  const state = day.activities.slice()
  if (!regenerate) {
    const queue = state.filter(alterable)
    if (queue.length < 2) throw new Error('This day needs two flexible activities to shuffle.')
    const first = queue.shift()
    queue.push(first)
    const shuffled = state.map((activity) => alterable(activity) ? queue.shift() : activity)
    const next = scheduleDay(day, shuffled)
    if (!next) throw new Error('This order would leave too little time for travel or a locked activity.')
    return next
  }
  let next = day
  for (const [index, activity] of state.entries()) {
    if (!alterable(activity)) continue
    const used = itinerary.days.flatMap((entry) => entry.number === day.number ? next.activities : entry.activities).map(({ catalogueId }) => catalogueId)
    const candidates = catalogue.filter((item) => !used.includes(item.id)).sort((x, y) => (y.scoreA + y.scoreB) - (x.scoreA + x.scoreB) || x.estimatedCost - y.estimatedCost)
    for (const item of candidates) {
      const changed = next.activities.slice()
      changed[index] = scheduled(item, day.number, activity.id, alternativeIds(item, catalogue))
      const proposed = scheduleDay(day, changed)
      if (!proposed) continue
      const days = itinerary.days.map((entry) => entry.number === day.number ? proposed : entry)
      if (!fitsBudget({ ...itinerary, days }, destination, a, b)) continue
      next = proposed
      break
    }
  }
  if (next === day) throw new Error('There are no unused activities that fit this day’s timing, locks and budget.')
  return next
}

export function editItinerary(itinerary, action, destination, left, right) {
  if (!itinerary) throw new Error('Generate an itinerary first.')
  const [a, b] = prepare(left, right)
  const catalogue = allowedActivities(destination, a, b).map((item) => decorate(item, a, b))
  const key = action.activityId
  const days = itinerary.days.map((day) => ({ ...day, activities: day.activities.slice() }))
  const nextItinerary = { ...itinerary, days, version: (itinerary.version ?? 0) + 1 }
  const originalDay = days.find((day) => day.activities.some((activity) => activity.id === key))
  const original = originalDay?.activities.find((activity) => activity.id === key)
  const target = days.find((day) => day.number === Number(action.toDayNumber ?? action.dayNumber ?? originalDay?.number))
  const actions = ['delete', 'add', 'replace', 'move', 'shuffle', 'regenerate', 'lock']
  if (!actions.includes(action.type)) throw new Error('Choose a supported itinerary action.')
  if (!target) throw new Error('Choose a valid day for this change.')
  if (!original && ['delete', 'replace', 'move', 'lock'].includes(action.type)) throw new Error('This activity has already changed. Refresh the itinerary and try again.')
  if (original?.locked && ['delete', 'replace', 'move'].includes(action.type)) throw new Error('Unlock this activity before changing it.')
  if (action.type === 'lock') {
    originalDay.activities = originalDay.activities.map((activity) => activity.id === key ? { ...activity, locked: action.locked ?? !activity.locked } : activity)
  } else if (['shuffle', 'regenerate'].includes(action.type)) {
    days[target.number - 1] = distributeDay(target, catalogue, nextItinerary, destination, a, b, action.type === 'regenerate')
  } else {
    if (['delete', 'replace', 'move'].includes(action.type)) originalDay.activities = originalDay.activities.filter((activity) => activity.id !== key)
    if (action.type === 'move') {
      const index = Math.max(0, Math.min(target.activities.length, Number(action.toIndex) || 0))
      target.activities.splice(index, 0, original)
    }
    if (action.type === 'add' || action.type === 'replace') {
      const available = catalogue.find((item) => item.id === action.catalogueId)
      if ((action.catalogueId || action.type === 'replace') && !available) throw new Error('Choose an available activity from the destination catalogue.')
      const id = action.type === 'replace' ? key : itineraryId(itinerary, `custom-${target.number}-${nextItinerary.version}`)
      const activity = available ? scheduled(available, target.number, id, alternativeIds(available, catalogue)) : customActivity(action.activity, target.number, id)
      const originalIndex = itinerary.days[originalDay?.number - 1]?.activities.findIndex((item) => item.id === key)
      const position = action.toIndex ?? (action.type === 'replace' && originalDay === target ? originalIndex : target.activities.length)
      target.activities.splice(position, 0, activity)
    }
    for (const day of new Set([originalDay, target].filter(Boolean))) {
      const scheduledDay = scheduleDay(day)
      if (!scheduledDay) throw new Error('This day has no available time for the change. Try fewer activities or a different day.')
      days[day.number - 1] = scheduledDay
    }
  }
  const result = withComputed(nextItinerary, destination, a, b)
  const validation = validateItinerary(result, destination, a, b)
  if (!validation.valid) throw new Error(validation.errors[0])
  return result
}

export function getAlternatives(itinerary, activityId, destination, left, right) {
  if (!itinerary) return []
  const [a, b] = prepare(left, right)
  const current = itinerary.days.flatMap((day) => day.activities).find((item) => item.id === activityId)
  if (!current || current.locked) return []
  const used = new Set(itinerary.days.flatMap((day) => day.activities).map(({ catalogueId }) => catalogueId))
  const catalogue = allowedActivities(destination, a, b).filter((item) => !used.has(item.id)).map((item) => decorate(item, a, b))
  return catalogue.sort((x, y) => Number(y.category === current.category) - Number(x.category === current.category) || x.estimatedCost - y.estimatedCost)
    .filter((item) => {
      try {
        editItinerary(itinerary, { type: 'replace', activityId, catalogueId: item.id }, destination, a, b)
        return true
      } catch {
        return false
      }
    }).slice(0, 5).map((item) => ({ ...item, catalogueId: item.id, estimatedCost: item.estimatedCost * 2, estimatedDuration: item.duration }))
}
