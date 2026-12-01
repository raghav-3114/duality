import assert from 'node:assert/strict'
import test from 'node:test'
import { destinations, findDestination } from '../shared/destinations.js'
import { calculateBudget, editItinerary, generateItinerary, getAlternatives, itinerarySatisfaction, validateItinerary } from '../shared/itinerary.js'
import { compareProfiles, demoProfiles, extractPreferences, preferenceSchema } from '../shared/preferences.js'
import { fairnessScore, rankDestinations } from '../shared/recommendation.js'

const [mountain, beach] = demoProfiles
const kerala = findDestination('kerala')

test('curated seed has at least 50 unique and sufficiently described destinations', () => {
  assert.ok(destinations.length >= 50)
  assert.equal(new Set(destinations.map(({ id }) => id)).size, destinations.length)
  for (const destination of destinations) {
    assert.equal(destination.coordinates.length, 2)
    assert.equal(Object.keys(destination.climate).length, 4)
    assert.equal(Object.keys(destination.scores).length, 6)
    assert.ok(destination.activities.length >= 5)
    assert.ok(destination.estimatedDaily.accommodation > 0)
    assert.ok(destination.estimatedTransportation.Flight > 0)
    assert.ok(destination.image.startsWith('/images/'))
  }
})

test('fairness penalizes unequal matches and bounds the coefficient', () => {
  assert.equal(fairnessScore(100, 60), 68)
  assert.equal(fairnessScore(82, 78), 78.8)
  assert.equal(fairnessScore(82, 78, 0), 80)
  assert.equal(fairnessScore(100, 60, 2), 60)
  assert.equal(fairnessScore(100, 60, -1), 80)
})

test('rankings are reproducible, explainable and respond to fairness', () => {
  const ranked = rankDestinations(mountain, beach)
  assert.deepEqual(ranked, rankDestinations(mountain, beach))
  assert.equal(ranked.recommendations.length, 5)
  assert.equal(ranked.conflict, null)
  assert.notDeepEqual(
    rankDestinations(mountain, beach, { fairness: 0 }).recommendations.map(({ destination }) => destination.id),
    rankDestinations(mountain, beach, { fairness: 0.5 }).recommendations.map(({ destination }) => destination.id),
  )
  let prior = Infinity
  for (const result of ranked.recommendations) {
    assert.ok(result.score <= prior)
    prior = result.score
    assert.equal(result.score, fairnessScore(result.scoreA, result.scoreB))
    assert.ok(result.explanationA.length && result.explanationB.length)
    assert.ok(result.costs.a <= mountain.budget)
    assert.ok(result.costs.b <= beach.budget)
    assert.ok(Math.abs(Object.values(result.detailsA.weights).reduce((sum, weight) => sum + weight, 0) - 1) < 1e-9)
    assert.ok(Object.values(result.detailsA.components).every((value) => value >= 0 && value <= 100))
  }
})

test('filters the smaller individual budget even with a large combined budget', () => {
  const ranked = rankDestinations({ ...mountain, budget: 200 }, { ...beach, budget: 200000 })
  assert.deepEqual(ranked.recommendations, [])
  assert.match(ranked.conflict, /budget/i)
  assert.ok(ranked.diagnostics.some(({ reason }) => reason === 'budget'))
})

test('uncertain cost data is explicit and known living costs still enforce individual limits', () => {
  const incomplete = { ...kerala, estimatedTransportation: {} }
  const candidate = rankDestinations(mountain, beach, { catalogue: [incomplete] }).recommendations[0]
  assert.equal(candidate.costs.uncertain, true)
  assert.equal(candidate.costs.perTraveller.a.transport, null)
  assert.match(candidate.budgetFeasibility, /uncertain/i)
  assert.equal(rankDestinations({ ...mountain, budget: 500 }, beach, { catalogue: [incomplete] }).recommendations.length, 0)
})

test('constrains essential activities, scope, accessibility and common dates', () => {
  assert.equal(rankDestinations({ ...mountain, mustHave: ['Trekking'] }, { ...beach, avoid: ['Trekking'] }).recommendations.length, 0)
  assert.equal(rankDestinations({ ...mountain, scope: 'international' }, { ...beach, scope: 'domestic' }).recommendations.length, 0)
  assert.equal(rankDestinations({ ...mountain, accessibility: ['Step-free access'], mustHave: ['Trekking'] }, beach).recommendations.length, 0)
  const dates = rankDestinations({ ...mountain, departureDate: '2027-04-25', returnDate: '2027-04-28' }, beach)
  assert.equal(dates.recommendations.length, 0)
  assert.match(dates.conflict, /overlap/i)
  const ladakh = findDestination('ladakh')
  const avoidAltitude = { ...mountain, duration: 7, departureDate: '', returnDate: '', budget: 85000, avoid: ['High altitude'] }
  assert.equal(rankDestinations(avoidAltitude, { ...beach, duration: 7, departureDate: '', returnDate: '', budget: 85000 }, { catalogue: [ladakh] }).recommendations.length, 0)
})

test('preference extraction and comparison reflect submitted interests and dates validate', () => {
  assert.deepEqual(extractPreferences('I would love a snowy mountain trek and a local museum.'), {
    categories: ['Mountains'], climate: 'Cold and snowy', activities: ['Trekking', 'Museums'],
  })
  assert.equal(preferenceSchema.safeParse({ departureDate: '2027-02-30' }).success, false)
  assert.equal(preferenceSchema.safeParse({ departureDate: '2027-03-10', returnDate: '2027-03-08' }).success, false)
  const report = compareProfiles(mountain, beach)
  assert.deepEqual(report.shared, ['Sightseeing'])
  assert.ok(report.contrasts.a.includes('Trekking'))
  assert.equal(report.profiles[0].personality.title, 'The Mountain Explorer')
  assert.equal(report.profiles[1].personality.title, 'The Sunset Seeker')
})

test('itinerary respects dates, essential and avoided activities, transfers and editable budget', () => {
  const a = { ...mountain, mustHave: ['Trekking'] }
  const b = { ...beach, avoid: ['Water sports'], mustHave: ['Spa and wellness'] }
  const itinerary = generateItinerary(kerala, a, b)
  assert.equal(itinerary.days.length, 4)
  assert.equal(itinerary.days[0].date, mountain.departureDate)
  const allActivities = itinerary.days.flatMap(({ activities }) => activities)
  assert.ok(allActivities.some(({ category }) => category === 'Trekking'))
  assert.ok(allActivities.some(({ category }) => category === 'Spa and wellness'))
  assert.ok(allActivities.every(({ category }) => category !== 'Water sports'))
  assert.equal(validateItinerary(itinerary, kerala, a, b).valid, true)
  assert.equal(itinerary.budget.estimatedTotal, itinerary.budget.daily.reduce((sum, { amount }) => sum + amount, 0))
  const budget = calculateBudget(itinerary, kerala, a, b, { split: 'custom', percentA: 100, overrides: { food: 22000 } })
  assert.ok(budget.remaining.a < 0)
  assert.ok(budget.remaining.b > 0)
  assert.match(budget.warnings[0], /individual budget/i)
  const essential = allActivities.find(({ category }) => category === 'Trekking')
  assert.throws(() => editItinerary(itinerary, { type: 'delete', activityId: essential.id }, kerala, a, b), /required activities/)
})

test('safe itinerary edits and independent votes update computed values', () => {
  const itinerary = generateItinerary(kerala, mountain, beach)
  const activity = itinerary.days[0].activities[0]
  const alternatives = getAlternatives(itinerary, activity.id, kerala, mountain, beach)
  assert.ok(alternatives.length)
  const changed = editItinerary(itinerary, { type: 'replace', activityId: activity.id, catalogueId: alternatives[0].id }, kerala, mountain, beach)
  assert.equal(changed.version, itinerary.version + 1)
  assert.equal(changed.days[0].activities[0].name, alternatives[0].name)
  const locked = editItinerary(changed, { type: 'lock', activityId: activity.id }, kerala, mountain, beach)
  assert.throws(() => editItinerary(locked, { type: 'delete', activityId: activity.id }, kerala, mountain, beach), /unlock/i)
  assert.equal(getAlternatives(locked, activity.id, kerala, mountain, beach).length, 0)
  const declined = itinerarySatisfaction(itinerary, { [activity.id]: { A: 'reject' } })
  assert.ok(declined.a < itinerary.satisfaction.a)
  assert.equal(declined.b, itinerary.satisfaction.b)
  const invalid = structuredClone(changed)
  invalid.days[0].activities[1].startTime = invalid.days[0].activities[0].startTime
  assert.equal(validateItinerary(invalid, kerala, mountain, beach).valid, false)
})
