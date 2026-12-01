import { destinations } from './destinations.js'
import { defaultPreferences, difference, essentialActivities, importanceOf, intersection, normalize, preferenceOptions, toInr } from './preferences.js'

const baseWeights = { interests: 0.30, budget: 0.25, climate: 0.20, vibe: 0.15, convenience: 0.10 }
const dayMilliseconds = 86400000
export const clampScore = (value) => Math.max(0, Math.min(100, value))

export function fairnessScore(a, b, coefficient = 0.3) {
  const lambda = Number.isFinite(Number(coefficient)) ? Math.max(0, Math.min(0.5, Number(coefficient))) : 0.3
  return clampScore((clampScore(a) + clampScore(b)) / 2 - lambda * Math.abs(clampScore(a) - clampScore(b)))
}

export function resolveTripWindow(a, b) {
  const starts = [a.departureDate, b.departureDate].filter(Boolean).sort()
  const ends = [a.returnDate, b.returnDate].filter(Boolean).sort()
  const first = starts.at(-1) || null
  const end = ends[0] || null
  const available = first && end ? Math.round((Date.parse(end) - Date.parse(first)) / dayMilliseconds) + 1 : Infinity
  const durations = [a.duration, b.duration].map((value) => Math.max(1, Math.min(30, Number(value) || 4)))
  const days = Math.max(0, Math.min(...durations, available))
  const start = first || (end && days ? new Date(Date.parse(end) - (days - 1) * dayMilliseconds).toISOString().slice(0, 10) : null)
  // The shared dates are the intersection of both travellers' windows.
  return { start, end, days, conflict: available < 1, durations }
}

export function climateFor(destination, departureDate) {
  const month = departureDate ? new Date(departureDate).getUTCMonth() : 0
  const seasons = ['winter', 'spring', 'summer', 'autumn']
  const season = (Math.floor((month + 1) / 3) + (destination.coordinates?.[0] < -12 ? 2 : 0)) % 4
  return destination.climate?.[seasons[season] ?? 'winter'] ?? 'Moderate'
}

const normalCity = { 'new delhi': 'delhi', bombay: 'mumbai', bangalore: 'bengaluru', 'calcutta': 'kolkata', madras: 'chennai', trivandrum: 'thiruvananthapuram' }
const originCoordinates = {
  delhi: [28.6139, 77.209], mumbai: [19.076, 72.8777], pune: [18.5204, 73.8567], bengaluru: [12.9716, 77.5946],
  chennai: [13.0827, 80.2707], hyderabad: [17.385, 78.4867], kolkata: [22.5726, 88.3639], ahmedabad: [23.0225, 72.5714],
  kochi: [9.9312, 76.2673], thiruvananthapuram: [8.5241, 76.9366], jaipur: [26.9124, 75.7873], lucknow: [26.8467, 80.9462],
  chandigarh: [30.7333, 76.7794], panaji: [15.4909, 73.8278], patna: [25.5941, 85.1376], guwahati: [26.1445, 91.7362],
}

export function distanceKm(from, to) {
  if (!from || !to) return null
  const radians = (degrees) => degrees * Math.PI / 180
  const latitude = radians(to[0] - from[0])
  const longitude = radians(to[1] - from[1])
  const value = Math.sin(latitude / 2) ** 2 + Math.cos(radians(from[0])) * Math.cos(radians(to[0])) * Math.sin(longitude / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(value)))
}

function transportEstimate(destination, profile) {
  const estimates = Object.entries(destination.estimatedTransportation ?? {}).filter(([, cost]) => Number.isFinite(cost) && cost >= 0)
  const home = normalize(profile.startingCountry)
  const destinationCountry = normalize(destination.country)
  if (!estimates.length) return { amount: null, mode: null, uncertain: true }
  const city = normalize(profile.startingCity)
  if (home !== 'india' && home === destinationCountry && city === normalize(destination.name)) return { amount: 0, mode: 'Local', uncertain: false }
  if (home !== 'india') return { amount: null, mode: null, uncertain: true }
  const modes = intersection(estimates.map(([mode]) => mode), profile.transport ?? [])
  const [mode, base] = (modes.length ? estimates.filter(([mode]) => modes.includes(mode)) : estimates).sort((a, b) => a[1] - b[1])[0]
  const origin = originCoordinates[normalCity[city] ?? city]
  const distance = distanceKm(origin, destination.coordinates)
  const factor = destinationCountry !== 'india' || distance === null ? 1 : Math.max(0.2, Math.min(1.8, 0.55 + distance / 1450))
  return { amount: Math.round(base * factor), mode, uncertain: !origin, distance: distance === null ? null : Math.round(distance) }
}

const accommodationRates = { budget: 1, 'mid range': 1.5, premium: 2.4 }
const activityAliases = {
  hiking: 'trekking', hike: 'trekking', trek: 'trekking', surfing: 'water sports', kayaking: 'water sports', snorkeling: 'water sports',
  spa: 'spa and wellness', wellness: 'spa and wellness', yoga: 'spa and wellness', museums: 'museums', museum: 'museums',
  'local food': 'local food exploration', cuisine: 'local food exploration', 'food tasting': 'local food exploration',
  safari: 'wildlife experiences', wildlife: 'wildlife experiences', birdwatching: 'wildlife experiences',
}

export function activityMatches(activity, term) {
  const key = normalize(term)
  return [activity.id, activity.name].some((value) => normalize(value) === key) || normalize(activity.category) === (activityAliases[key] ?? key)
}

export function allowedActivities(destination, a, b) {
  const avoids = [...(a.avoid ?? []), ...(b.avoid ?? [])]
  const access = [...(a.accessibility ?? []), ...(b.accessibility ?? [])]
  return destination.activities.filter((activity) => !avoids.some((term) => activityMatches(activity, term)) && !difference(access, activity.accessibility).length)
}

export function estimateTrip(destination, left, right, days = resolveTripWindow(left, right).days) {
  const a = { ...defaultPreferences, ...left }
  const b = { ...defaultPreferences, ...right }
  const daily = destination.estimatedDaily ?? {}
  const available = allowedActivities(destination, a, b)
  const essentials = [...new Set([...essentialActivities(a), ...essentialActivities(b)]
    .map((key) => available.find((activity) => activityMatches(activity, key))).filter(Boolean))]
  const essentialsCost = essentials.reduce((sum, activity) => sum + activity.estimatedCost, 0)
  const common = Object.fromEntries(['food', 'localTransportation', 'shopping', 'miscellaneous'].map((category) => [category, Math.round((daily[category] ?? 0) * days)]))
  const incompleteDaily = ['accommodation', ...Object.keys(common)].some((key) => !Number.isFinite(daily[key]))
  const individual = (profile) => {
    const travel = transportEstimate(destination, profile)
    const accommodation = Math.round((daily.accommodation ?? 0) * Math.max(0, days - 1) * (accommodationRates[normalize(profile.accommodationBudget)] ?? 1))
    const living = Object.values(common).reduce((sum, value) => sum + value, 0)
    const settled = (travel.amount ?? 0) + accommodation + living + essentialsCost
    const minimum = settled + Math.round(settled * 0.08)
    // Extra headroom makes room for optional activities, without ever moving the cap itself.
    const wanted = Math.max(0, Math.min(Math.round((daily.food ?? 400) * days * 0.75), Math.floor(toInr(profile.budget, profile.currency) / 1.08 - settled)))
    const estimated = settled + wanted + Math.round((settled + wanted) * 0.08)
    return { transport: travel.amount, mode: travel.mode, distance: travel.distance, accommodation, ...common, essentials: essentialsCost, minimum, estimated,
      uncertain: travel.uncertain || incompleteDaily }
  }
  const estimates = [individual(a), individual(b)]
  return {
    a: estimates[0].estimated, b: estimates[1].estimated, total: estimates[0].estimated + estimates[1].estimated, currency: 'INR',
    uncertain: estimates.some((entry) => entry.uncertain), perTraveller: { a: estimates[0], b: estimates[1] },
  }
}

const importanceValues = { essential: 2.2, important: 1.5, optional: 1 }

function weightedAverage(entries, profile, calculate, fallback = 60) {
  if (!entries.length) return fallback
  const weights = entries.map((value) => importanceValues[importanceOf(profile, value)])
  return entries.reduce((sum, value, index) => sum + calculate(value) * weights[index], 0) / weights.reduce((sum, value) => sum + value, 0)
}

function componentWeights(profile) {
  const interests = [...profile.categories, ...profile.activities, ...profile.mustHave]
  const dimensions = {
    interests: [...interests, 'interests', 'activities'], budget: ['budget'], climate: [profile.climate, 'climate'],
    vibe: [...profile.vibes, 'vibe'], convenience: [...profile.transport, profile.accommodation, profile.pace, 'convenience'],
  }
  const boosted = Object.fromEntries(Object.entries(baseWeights).map(([key, base]) => [key, base * Math.max(...dimensions[key].map((entry) => importanceValues[importanceOf(profile, entry)]))]))
  const total = Object.values(boosted).reduce((sum, value) => sum + value, 0)
  return Object.fromEntries(Object.entries(boosted).map(([key, weight]) => [key, weight / total]))
}

function compareClimate(preferred, actual) {
  if (!preferred) return 65
  const list = preferenceOptions.climates.map(normalize)
  const left = list.indexOf(normalize(preferred))
  const right = list.indexOf(normalize(actual))
  if (left < 0 || right < 0) return normalize(preferred) === normalize(actual) ? 100 : 55
  return [100, 78, 50, 23, 8][Math.abs(left - right)]
}

function vibeScoresFor(destination) {
  const vibe = destination.scores
  return {
    adventure: vibe.adventure, relaxation: vibe.relaxation, romantic: (vibe.relaxation + vibe.nature + vibe.luxury) / 3,
    'cultural exploration': vibe.culture, luxury: vibe.luxury, backpacking: (vibe.adventure + vibe.nature + (100 - vibe.luxury * 0.4)) / 3,
    nightlife: vibe.nightlife, 'nature and wellness': (vibe.nature + vibe.relaxation) / 2,
  }
}

function scoreTraveller(destination, profile, estimate, actualClimate, activities) {
  const offeredActivities = activities.map((activity) => activity.category)
  const destinationsInterests = weightedAverage(profile.categories, profile, (key) => intersection([key], destination.categories).length ? 100 : 32)
  const activityInterests = weightedAverage([...new Set([...profile.activities, ...profile.mustHave])], profile, (key) => activities.some((activity) => activityMatches(activity, key)) ? 100 : 12)
  const limit = toInr(profile.budget, profile.currency)
  const vibe = destination.scores
  const vibeScores = vibeScoresFor(destination)
  const travel = !profile.transport.length ? 75 : intersection(profile.transport, Object.keys(destination.estimatedTransportation ?? {})).length ? 95 : 45
  const accommodation = normalize(profile.accommodation) === 'any' || intersection([profile.accommodation], destination.accommodation.filter((type) => typeof type === 'string')).length ? 92 : 42
  const pace = normalize(profile.pace)
  const paceFit = pace === 'slow' ? vibe.relaxation : pace === 'fast' ? (vibe.adventure + vibe.culture) / 2 : (vibe.adventure + vibe.relaxation + vibe.culture) / 3
  const distanceFit = estimate.distance == null ? 70 : Math.max(30, 100 - estimate.distance / 45)
  const crowd = normalize(profile.crowd)
  const urban = destination.categories.includes('Cities')
  const crowdFit = crowd === 'quiet' ? (urban ? 46 : 92) : crowd === 'lively' ? (urban ? 93 : Math.max(45, vibe.nightlife)) : 78
  const budget = estimate.uncertain ? Math.min(70, 85 - 45 * estimate.estimated / Math.max(1, limit))
    : 100 - estimate.estimated / Math.max(1, limit) * (normalize(profile.flexibility) === 'fixed' ? 39 : 32)
  const components = Object.fromEntries(Object.entries({
    interests: profile.categories.length && (profile.activities.length || profile.mustHave.length) ? activityInterests * 0.66 + destinationsInterests * 0.34
      : profile.categories.length ? destinationsInterests : activityInterests,
    budget, climate: compareClimate(profile.climate, actualClimate), vibe: weightedAverage(profile.vibes, profile, (key) => vibeScores[normalize(key)] ?? 55),
    convenience: travel * 0.37 + accommodation * 0.19 + paceFit * 0.16 + distanceFit * 0.15 + crowdFit * 0.13,
  }).map(([key, value]) => [key, clampScore(value)]))
  const weights = componentWeights(profile)
  const score = Object.entries(components).reduce((sum, [key, entry]) => sum + entry * weights[key], 0)
  const suited = [...intersection(profile.categories, destination.categories), ...intersection(profile.activities, offeredActivities), ...profile.mustHave.filter((key) => activities.some((entry) => activityMatches(entry, key)))].slice(0, 8)
  const unmet = [...difference(profile.categories, destination.categories), ...difference(profile.activities, offeredActivities), ...profile.vibes.filter((key) => (vibeScores[normalize(key)] ?? 60) < 48)]
  return { components, weights, suited: [...new Set(suited)], unmet, estimate, score }
}

const suggestionFor = {
  dates: 'Choose travel dates that overlap for both travellers.',
  scope: 'Set one traveller’s domestic/international restriction to Either, or agree on a starting country.',
  duration: 'Agree on a duration within the destination ranges, or find more overlapping days.',
  accessibility: 'Review which access needs are essential, or choose a destination with an accessible option for each must-have.',
  essential: 'Change a must-have to important, remove any conflict with an avoided activity, or broaden the category or climate choices.',
  avoid: 'Review destination-wide restrictions and look for a trip without the activity that must be avoided.',
  budget: 'Shorten the trip, choose a lower accommodation tier or agree on higher individual budget limits.',
}

export function rankDestinations(left, right, options = {}) {
  const a = { ...defaultPreferences, ...left }
  const b = { ...defaultPreferences, ...right }
  const { fairness = 0.3, limit = 5, catalogue = destinations } = options
  const window = resolveTripWindow(a, b)
  const diagnostics = new Map()
  const recommendations = []
  const essential = [...essentialActivities(a), ...essentialActivities(b)]
  for (const destination of catalogue) {
    const reasons = new Set()
    const activities = allowedActivities(destination, a, b)
    const actualClimate = climateFor(destination, window.start)
    const vibeScores = vibeScoresFor(destination)
    if (window.conflict) reasons.add('dates')
    if (!window.conflict && (window.days < destination.duration.min || window.days > destination.duration.max || window.durations.some((days) => days > destination.duration.max))) reasons.add('duration')
    const required = [...new Set(essential.map((key) => activities.find((activity) => activityMatches(activity, key))))]
    if (required.includes(undefined)) reasons.add('essential')
    if (!window.conflict && (required.length > window.days * 3 || required.filter((activity) => activity?.category === 'Nightlife').length > window.days)) reasons.add('duration')
    for (const profile of [a, b]) {
      const sameCountry = normalize(profile.startingCountry) === normalize(destination.country)
      if ((profile.scope === 'domestic' && !sameCountry) || (profile.scope === 'international' && sameCountry)) reasons.add('scope')
      if (difference(profile.accessibility, destination.accessibility).length || (profile.accessibility.length && !activities.length)) reasons.add('accessibility')
      if (intersection(profile.avoid, destination.unavoidableActivities).length) reasons.add('avoid')
      if (profile.categories.some((key) => importanceOf(profile, key) === 'essential' && !intersection([key], destination.categories).length)) reasons.add('essential')
      if (profile.vibes.some((key) => importanceOf(profile, key) === 'essential' && (vibeScores[normalize(key)] ?? 0) < 65)) reasons.add('essential')
      if ([profile.climate, 'climate'].some((key) => importanceOf(profile, key) === 'essential') && compareClimate(profile.climate, actualClimate) < 100) reasons.add('essential')
      if (profile.accommodation !== 'any' && importanceOf(profile, profile.accommodation) === 'essential' && !intersection([profile.accommodation], destination.accommodation.filter((type) => typeof type === 'string')).length) reasons.add('essential')
      const essentialTransport = profile.transport.filter((mode) => importanceOf(profile, mode) === 'essential')
      if (essentialTransport.length && !intersection(essentialTransport, Object.keys(destination.estimatedTransportation ?? {})).length) reasons.add('essential')
    }
    const costs = estimateTrip(destination, a, b, window.days)
    if (window.days === 1 && [costs.perTraveller.a.distance, costs.perTraveller.b.distance].some((distance) => distance > 300)) reasons.add('duration')
    if (costs.perTraveller.a.minimum > toInr(a.budget, a.currency) || costs.perTraveller.b.minimum > toInr(b.budget, b.currency)) reasons.add('budget')
    if (reasons.size) {
      for (const key of reasons) diagnostics.set(key, (diagnostics.get(key) ?? 0) + 1)
      continue
    }
    const detailsA = scoreTraveller(destination, a, costs.perTraveller.a, actualClimate, activities)
    const detailsB = scoreTraveller(destination, b, costs.perTraveller.b, actualClimate, activities)
    const score = fairnessScore(detailsA.score, detailsB.score, fairness)
    const shared = intersection([...a.categories, ...a.vibes, ...a.activities], [...b.categories, ...b.vibes, ...b.activities])
      .filter((key) => intersection([key], [...detailsA.suited, ...detailsB.suited]).length || (a.vibes.includes(key) && (detailsA.components.vibe + detailsB.components.vibe) / 2 >= 70))
    const optionalUnmet = { a: detailsA.unmet, b: detailsB.unmet }
    const compromises = [...new Set([...detailsA.unmet, ...detailsB.unmet])].slice(0, 5)
    if ([a, b].some((profile) => compareClimate(profile.climate, actualClimate) < 70)) compromises.push(`Typical seasonal conditions are ${actualClimate.toLowerCase()}.`)
    if (costs.uncertain) compromises.push('Some costs are uncertain for the available starting-city or destination data.')
    recommendations.push({ destination, score, scoreA: detailsA.score, scoreB: detailsB.score, detailsA, detailsB, costs, shared, compromises, optionalUnmet,
      climate: actualClimate, days: window.days,
      budgetFeasibility: costs.uncertain ? 'Uncertain. Confirm the cost assumptions before booking.' : 'The curated estimate fits both maximum budgets.',
      explanationA: detailsA.suited.length ? `Matches ${detailsA.suited.slice(0, 4).join(', ')}.` : `Offers a ${actualClimate.toLowerCase()} setting and a curated set of experiences.`,
      explanationB: detailsB.suited.length ? `Matches ${detailsB.suited.slice(0, 4).join(', ')}.` : `Offers a ${actualClimate.toLowerCase()} setting and a curated set of experiences.`,
    })
  }
  recommendations.sort((x, y) => y.score - x.score || Math.min(y.scoreA, y.scoreB) - Math.min(x.scoreA, x.scoreB) || x.destination.id.localeCompare(y.destination.id))
  const failures = [...diagnostics.entries()].map(([reason, count]) => ({ reason, count, suggestion: suggestionFor[reason] })).sort((x, y) => y.count - x.count)
  const specific = failures.find((failure) => failure.reason === 'dates') ?? failures[0]
  const resultLimit = Number.isFinite(Number(limit)) ? Math.max(0, Math.floor(Number(limit))) : 5
  return { recommendations: recommendations.slice(0, resultLimit), conflict: recommendations.length ? null : `No destination meets both sets of essential requirements. ${specific?.suggestion ?? 'Try broader destination preferences.'}`, diagnostics: failures }
}
