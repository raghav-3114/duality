import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Mountain, Shuffle, Waves } from 'lucide-react'
import { demoProfiles } from '../../shared/preferences.js'
import { rankDestinations } from '../../shared/recommendation.js'
import { calculateBudget } from '../../shared/itinerary.js'
import { Photo } from './Common.jsx'

const presets = {
  Mountains: {
    categories: ['Mountains', 'Forests'],
    vibes: ['Adventure'],
    activities: ['Trekking', 'Photography'],
    climate: 'Cool and pleasant',
  },
  Beaches: {
    categories: ['Beaches', 'Islands'],
    vibes: ['Relaxation'],
    activities: ['Spa and wellness', 'Local food exploration', 'Sightseeing'],
    climate: 'Warm and sunny',
  },
  Culture: {
    categories: ['Historical destinations', 'Cities'],
    vibes: ['Cultural exploration'],
    activities: ['Museums', 'Cultural experiences', 'Sightseeing'],
    climate: 'Moderate',
  },
  Nature: {
    categories: ['Forests', 'Countryside'],
    vibes: ['Nature and wellness'],
    activities: ['Wildlife experiences', 'Photography', 'Camping'],
    climate: 'Moderate',
  },
}

const [demoA, demoB] = demoProfiles
const [sampleMatch] = rankDestinations(demoA, demoB, { limit: 1 }).recommendations

export function DemoFairnessPreview() {
  if (!sampleMatch) return null
  const scores = [
    ['Traveller A', sampleMatch.scoreA],
    ['Traveller B', sampleMatch.scoreB],
    ['Shared fit', sampleMatch.score],
  ]
  return (
    <div className="feature-bars" aria-label={`Sample match scores for ${sampleMatch.destination.name}`}>
      {scores.map(([label, score]) => (
        <span key={label}>
          {label} <i style={{ '--size': `${Math.round(score)}%` }} /> <b>{Math.round(score)}%</b>
        </span>
      ))}
    </div>
  )
}

export function DemoBudgetPreview() {
  if (!sampleMatch) return null
  const budget = calculateBudget(null, sampleMatch.destination, demoA, demoB)
  const portion = (id) =>
    (100 * (budget.categories.find((item) => item.id === id)?.amount || 0)) /
    Math.max(1, budget.estimatedTotal)
  const stay = portion('accommodation')
  const transport = portion('transportation') + portion('localTransportation')
  return (
    <div
      className="feature-donut"
      aria-label={`Sample budget: ${Math.round(stay)}% stay and ${Math.round(transport)}% transportation`}
    >
      <i style={{ '--stay': `${stay}%`, '--travel': `${stay + transport}%` }} />
      <span>
        Stay
        <br />
        Travel
        <br />
        Other expenses
      </span>
    </div>
  )
}

export default function LandingDemo() {
  const [styleA, setStyleA] = useState('Mountains')
  const [styleB, setStyleB] = useState('Beaches')
  const [fairness, setFairness] = useState(0.3)
  const result = useMemo(
    () =>
      rankDestinations(
        { ...demoProfiles[0], ...presets[styleA], mustHave: [], importance: {} },
        { ...demoProfiles[1], ...presets[styleB], mustHave: [], importance: {} },
        { fairness, limit: 3 },
      ),
    [styleA, styleB, fairness],
  )
  const [best, ...more] = result.recommendations
  const destination = best?.destination
  const image = destination?.images?.[0] || destination?.image || '/images/kerala.webp'

  return (
    <div className="landing-demo">
      <div className="demo-controls">
        <span className="eyebrow">
          <Shuffle size={15} /> INTERACTIVE DEMO
        </span>
        <h2>Try blending two styles.</h2>
        <p>
          Choose what each traveller likes and see how the algorithm ranks a sample from our destination
          catalogue.
        </p>
        <div className="demo-selects">
          <label>
            <span>
              <Mountain size={16} /> Traveller A
            </span>
            <select value={styleA} onChange={(event) => setStyleA(event.target.value)}>
              {Object.keys(presets).map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            <span>
              <Waves size={16} /> Traveller B
            </span>
            <select value={styleB} onChange={(event) => setStyleB(event.target.value)}>
              {Object.keys(presets).map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="demo-fairness">
          <span>
            <label htmlFor="demo-fairness">Fairness penalty</label>
            <output htmlFor="demo-fairness">{fairness.toFixed(2)}</output>
          </span>
          <input
            id="demo-fairness"
            type="range"
            min="0"
            max=".5"
            step=".01"
            value={fairness}
            onChange={(event) => setFairness(Number(event.target.value))}
          />
        </div>
        <Link className="text-link" to="/demo">
          Open the full demo
        </Link>
      </div>
      <div className="demo-result" aria-live="polite">
        {best ? (
          <>
            <Photo src={typeof image === 'string' ? image : image.url} alt="" />
            <div className="demo-result-shade" />
            <div className="demo-result-content">
              <span className="eyebrow">TOP SAMPLE MATCH</span>
              <h3>{destination.name}</h3>
              <p className="demo-score">
                <strong>{Math.round(best.score)}%</strong> blended fit
              </p>
              <p>
                Traveller A {Math.round(best.scoreA)}% · Traveller B {Math.round(best.scoreB)}%
              </p>
              {more.length > 0 && (
                <p className="demo-other">
                  Also ranked {more.map(({ destination: place }) => place.name).join(' · ')}
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="demo-result-content">
            <h3>No joint match</h3>
            <p>Try another pair of travel styles.</p>
          </div>
        )}
      </div>
    </div>
  )
}
