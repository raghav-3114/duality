import { z } from 'zod'

export const preferenceOptions = {
  categories: ['Mountains', 'Beaches', 'Forests', 'Cities', 'Deserts', 'Islands', 'Countryside', 'Historical destinations'],
  climates: ['Cold and snowy', 'Cool and pleasant', 'Moderate', 'Warm and sunny', 'Tropical'],
  vibes: ['Adventure', 'Relaxation', 'Romantic', 'Cultural exploration', 'Luxury', 'Backpacking', 'Nightlife', 'Nature and wellness'],
  currencies: ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'AED', 'CHF', 'JPY'],
  flexibility: ['fixed', 'somewhat flexible', 'flexible'],
  accommodationBudget: ['budget', 'mid-range', 'premium'],
  scope: ['either', 'domestic', 'international'],
  transport: ['Train', 'Bus', 'Car', 'Flight', 'Ferry'],
  activities: ['Trekking', 'Camping', 'Sightseeing', 'Shopping', 'Water sports', 'Photography', 'Local food exploration', 'Spa and wellness', 'Nightlife', 'Wildlife experiences', 'Museums', 'Cultural experiences'],
  energy: ['low', 'moderate', 'high'],
  accommodation: ['any', 'hostel', 'guesthouse', 'hotel', 'resort', 'homestay', 'camping'],
  crowd: ['quiet', 'balanced', 'lively'],
  food: ['any', 'vegetarian', 'vegan', 'halal', 'gluten-free', 'local cuisine'],
  pace: ['slow', 'balanced', 'fast'],
  accessibility: ['Step-free access', 'Wheelchair-friendly transport', 'Low walking distance'],
  importance: ['essential', 'important', 'optional'],
}

// Fixed conversion assumptions for comparing estimates, never advertised as current FX.
export const inrRates = Object.freeze({ INR: 1, USD: 85, EUR: 94, GBP: 110, AUD: 55, CAD: 61, SGD: 64, AED: 23, CHF: 100, JPY: 0.57 })
export const toInr = (amount, currency = 'INR') => Math.round(Number(amount) * (inrRates[currency] ?? 1))

export const defaultPreferences = {
  name: '', categories: [], climate: 'Moderate', vibes: [], budget: 25000, currency: 'INR',
  flexibility: 'fixed', accommodationBudget: 'budget', startingCity: '', startingCountry: 'India',
  departureDate: '', returnDate: '', duration: 4, scope: 'either', transport: [], activities: [],
  energy: 'moderate', accommodation: 'any', crowd: 'balanced', food: 'any', pace: 'balanced',
  accessibility: [], avoid: [], mustHave: [], importance: {}, description: '',
}

const strings = (max = 80) => z.array(z.string().trim().min(1).max(max)).max(24)
const date = z.string().refine((value) => {
  if (!value) return true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const milliseconds = Date.parse(value)
  return Number.isFinite(milliseconds) && new Date(milliseconds).toISOString().slice(0, 10) === value
}, 'Enter a valid date')

export const preferenceSchema = z.object({
  name: z.string().trim().max(80), categories: strings(), climate: z.string().trim().max(80), vibes: strings(),
  budget: z.coerce.number().finite().positive().max(100000000), currency: z.enum(preferenceOptions.currencies),
  flexibility: z.string().trim().max(40), accommodationBudget: z.string().trim().max(40),
  startingCity: z.string().trim().max(80), startingCountry: z.string().trim().min(1).max(80),
  departureDate: date, returnDate: date, duration: z.coerce.number().int().min(1).max(30),
  scope: z.enum(preferenceOptions.scope), transport: strings(), activities: strings(), energy: z.string().trim().max(40),
  accommodation: z.string().trim().max(40), crowd: z.string().trim().max(40), food: z.string().trim().max(80),
  pace: z.string().trim().max(40), accessibility: strings(), avoid: strings(), mustHave: strings(),
  importance: z.record(z.string().trim().min(1).max(80), z.enum(preferenceOptions.importance)),
  description: z.string().trim().max(2000),
}).partial().transform((value) => ({ ...defaultPreferences, ...value })).superRefine((profile, context) => {
  if (profile.departureDate && profile.returnDate && profile.returnDate < profile.departureDate) {
    context.addIssue({ code: 'custom', path: ['returnDate'], message: 'Return date must be on or after departure.' })
  }
  if (Object.keys(profile.importance).length > 60) {
    context.addIssue({ code: 'custom', path: ['importance'], message: 'Prioritize up to 60 preferences.' })
  }
  const avoided = new Set(profile.avoid.map(normalize))
  if ([...profile.mustHave, ...Object.keys(profile.importance).filter((key) => profile.importance[key] === 'essential')].some((entry) => avoided.has(normalize(entry)))) {
    context.addIssue({ code: 'custom', path: ['mustHave'], message: 'A must-have experience cannot also be marked to avoid.' })
  }
})

export function normalize(value) {
  return String(value ?? '').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

export function intersection(left = [], right = []) {
  const keys = new Set(right.map(normalize))
  return [...new Set(left.filter((entry) => keys.has(normalize(entry))))]
}

export function difference(left = [], right = []) {
  const keys = new Set(right.map(normalize))
  return [...new Set(left.filter((entry) => !keys.has(normalize(entry))))]
}

function overlapScore(left, right) {
  const denominator = new Set([...left, ...right].map(normalize)).size
  return denominator ? (100 * intersection(left, right).length) / denominator : 50
}

const titleRules = [
  ['The Mountain Explorer', ['Mountains', 'Adventure', 'Trekking', 'Camping']],
  ['The Sunset Seeker', ['Beaches', 'Islands', 'Relaxation', 'Romantic', 'Warm and sunny', 'Tropical']],
  ['The Cultural Wanderer', ['Cultural exploration', 'Historical destinations', 'Cultural experiences', 'Museums', 'Sightseeing']],
  ['The Peaceful Escapist', ['Forests', 'Countryside', 'Nature and wellness', 'Spa and wellness', 'low']],
  ['The Urban Adventurer', ['Cities', 'Nightlife', 'Shopping', 'Local food exploration']],
  ['The Luxury Nomad', ['Luxury', 'resort', 'premium']],
]

export function personality(input = {}) {
  const profile = { ...defaultPreferences, ...input }
  const traits = [...profile.categories, ...profile.vibes, ...profile.activities, profile.climate, profile.energy, profile.accommodation, profile.accommodationBudget]
  const [winner] = titleRules.map(([title, keys], index) => ({ title, index, points: intersection(keys, traits).length }))
    .sort((left, right) => right.points - left.points || left.index - right.index)
  return {
    title: winner.points ? winner.title : 'The Open-Road Traveller',
    experiences: profile.activities.slice(0, 4), energy: profile.energy,
    style: profile.vibes.join(' · ') || profile.pace, environments: profile.categories,
  }
}

export function compareProfiles(left, right) {
  const a = { ...defaultPreferences, ...left }
  const b = { ...defaultPreferences, ...right }
  const aInterests = [...a.categories, ...a.vibes, ...a.activities]
  const bInterests = [...b.categories, ...b.vibes, ...b.activities]
  const shared = intersection(aInterests, bInterests)
  const contrasts = { a: difference(aInterests, bInterests), b: difference(bInterests, aInterests) }
  const aBudget = toInr(a.budget, a.currency)
  const bBudget = toInr(b.budget, b.currency)
  const budgetScore = 100 * Math.min(aBudget, bBudget) / Math.max(aBudget, bBudget, 1)
  const paces = preferenceOptions.pace
  const climates = preferenceOptions.climates
  const paceScore = 100 - 35 * Math.abs(Math.max(0, paces.indexOf(a.pace)) - Math.max(0, paces.indexOf(b.pace)))
  const climateScore = 100 - 25 * Math.abs(Math.max(0, climates.indexOf(a.climate)) - Math.max(0, climates.indexOf(b.climate)))
  const interestScore = overlapScore(aInterests, bInterests)
  const score = Math.round(interestScore * 0.45 + budgetScore * 0.25 + paceScore * 0.15 + climateScore * 0.15)
  const radar = [
    { label: 'Nature', options: ['Mountains', 'Forests', 'Countryside', 'Trekking', 'Nature and wellness', 'Wildlife experiences'] },
    { label: 'Adventure', options: ['Adventure', 'Camping', 'Trekking', 'Water sports', 'Backpacking', 'high'] },
    { label: 'Culture', options: ['Cultural exploration', 'Historical destinations', 'Museums', 'Cultural experiences', 'Local food exploration', 'Sightseeing'] },
    { label: 'Relaxation', options: ['Beaches', 'Relaxation', 'Romantic', 'Spa and wellness', 'slow', 'low'] },
    { label: 'City life', options: ['Cities', 'Nightlife', 'Shopping', 'Museums', 'Local food exploration', 'Sightseeing'] },
  ].map(({ label, options }) => ({ label,
    a: Math.min(100, intersection(options, [...aInterests, a.energy, a.pace]).length * 25),
    b: Math.min(100, intersection(options, [...bInterests, b.energy, b.pace]).length * 25),
  }))
  const explanation = shared.length
    ? `You both selected ${shared.slice(0, 3).join(', ')}. Your budget limits, preferred pace and climate also contribute to this score.`
    : 'Your selected interests differ. Your budget limits, preferred pace and climate still give the planner ways to find common ground.'
  return { score, shared, contrasts, commonActivities: intersection(a.activities, b.activities),
    mustHave: { a: essentialActivities(a), b: essentialActivities(b) },
    budget: { score: Math.round(budgetScore), a: aBudget, b: bBudget, currency: 'INR' },
    pace: { score: paceScore, a: a.pace, b: b.pace }, climate: { score: climateScore, a: a.climate, b: b.climate },
    profiles: [{ ...a, personality: personality(a) }, { ...b, personality: personality(b) }], radar, explanation,
  }
}

export function importanceOf(profile, key) {
  const match = Object.entries(profile.importance ?? {}).find(([name]) => normalize(name) === normalize(key))
  return match?.[1] ?? 'optional'
}

export function essentialActivities(profile) {
  const selected = [...(profile.mustHave ?? []), ...(profile.activities ?? []).filter((entry) => importanceOf(profile, entry) === 'essential')]
  return [...new Set(selected)]
}

const descriptionTerms = {
  Mountains: ['mountains', 'mountain', 'alpine', 'himalaya'], Beaches: ['beach', 'beaches', 'coast', 'ocean'],
  Forests: ['forest', 'jungle', 'woodland'], Cities: ['cities', 'city', 'urban'], Islands: ['island', 'islands'],
  Deserts: ['desert', 'dunes'], Countryside: ['village', 'countryside'], 'Historical destinations': ['ruins', 'historical', 'history', 'heritage'],
  Adventure: ['adventure', 'adventurous'], Relaxation: ['relax', 'relaxing', 'relaxation', 'unwind'], Romantic: ['romantic', 'romance', 'honeymoon'],
  'Cultural exploration': ['culture', 'cultural', 'heritage'], Luxury: ['luxury', 'luxurious', 'five star'], Backpacking: ['backpacking', 'backpack'],
  Nightlife: ['nightlife', 'clubs'], 'Nature and wellness': ['wellness', 'yoga', 'nature'], Trekking: ['trek', 'trekking', 'hike', 'hiking'],
  Camping: ['camp', 'camping'], Sightseeing: ['sightseeing', 'landmarks'], Shopping: ['shopping', 'markets'], 'Water sports': ['surf', 'surfing', 'kayaking', 'diving', 'snorkeling'],
  Photography: ['photo', 'photography', 'photos'], 'Local food exploration': ['food', 'cuisine', 'cooking'], 'Spa and wellness': ['spa', 'massage', 'wellness'],
  'Wildlife experiences': ['wildlife', 'safari', 'birdwatching'], Museums: ['museum', 'museums'], 'Cultural experiences': ['culture', 'cultural', 'workshop'],
  'Cold and snowy': ['snow', 'snowy', 'ski', 'cold'], 'Cool and pleasant': ['cool', 'crisp'], Moderate: ['moderate', 'mild'],
  'Warm and sunny': ['warm', 'sunny', 'sunshine'], Tropical: ['tropical', 'rainforest'],
}

export function extractPreferences(description) {
  const text = ` ${normalize(description)} `
  const matches = (key) => descriptionTerms[key]?.some((term) => text.includes(` ${term} `))
  const result = {}
  for (const key of ['categories', 'vibes', 'activities']) {
    const values = preferenceOptions[key].filter(matches)
    if (values.length) result[key] = values
  }
  const climate = preferenceOptions.climates.find(matches)
  if (climate) result.climate = climate
  return result
}

export const demoProfiles = [
  { ...defaultPreferences, name: 'Aarav', categories: ['Mountains', 'Forests'], climate: 'Cool and pleasant',
    vibes: ['Adventure', 'Nature and wellness'], activities: ['Trekking', 'Photography', 'Sightseeing'],
    budget: 20000, startingCity: 'Mumbai', duration: 4, departureDate: '2027-02-12', returnDate: '2027-02-15', transport: ['Train', 'Car', 'Bus'],
    energy: 'high', pace: 'fast', importance: { Trekking: 'important' } },
  { ...defaultPreferences, name: 'Mira', categories: ['Beaches', 'Islands'], climate: 'Warm and sunny',
    vibes: ['Relaxation', 'Cultural exploration'], activities: ['Spa and wellness', 'Local food exploration', 'Sightseeing'],
    budget: 25000, startingCity: 'Mumbai', duration: 4, departureDate: '2027-02-12', returnDate: '2027-02-15', transport: ['Train', 'Car', 'Flight'],
    energy: 'low', pace: 'slow', accommodation: 'resort', importance: { 'Spa and wellness': 'important' } },
]
