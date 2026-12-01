import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, CalendarDays, CloudSun, Compass, GitCompareArrows, Wallet } from 'lucide-react'
import { rankDestinations } from '../../shared/recommendation.js'
import { useRoom } from '../context/RoomContext.jsx'
import {
  approved, label, Meter, MissingPreferences, money, TagList, TripFrame, TripHeading, TripPhoto,
  TripState, tripPath, useTripAction, VoteControls,
} from './components.jsx'

const initialFilters = { budget: '', climate: '', category: '', score: '', duration: '' }
const percentage = (value) => `${Math.round(value)}%`

export function MatchMeters({ recommendation, room }) {
  return (
    <div className="trip-match-meters">
      {[
        ['a', room.profiles?.A?.name || 'Traveller A', recommendation.scoreA],
        ['b', room.profiles?.B?.name || 'Traveller B', recommendation.scoreB],
      ].map(([person, name, score]) => (
        <section key={person}>
          <div><strong>{name}</strong><span>{percentage(score)}</span></div>
          <Meter value={score} tone={person} />
        </section>
      ))}
    </div>
  )
}

export function MatchReasons({ recommendation, room }) {
  const { explanationA, explanationB, shared, compromises, optionalUnmet, costs } = recommendation
  return (
    <div className="trip-stack trip-reasons">
      <p><strong>{room.profiles?.A?.name || 'Traveller A'}</strong> · {explanationA}</p>
      <p><strong>{room.profiles?.B?.name || 'Traveller B'}</strong> · {explanationB}</p>
      <p><strong>For both</strong> · {shared?.length ? shared.map(label).join(', ') : 'The ranking balances the overall fit of both profiles.'}</p>
      <p><strong>Potential compromises</strong> · {compromises?.length ? compromises.map(label).join(' · ') : 'Both profiles match the curated highlights.'}</p>
      <p><strong>Budget feasibility</strong> · {costs.uncertain ? 'Some costs are missing. Check the estimate before making a commitment.' : `${money(costs.a, costs.currency)} for ${room.profiles?.A?.name || 'Traveller A'} and ${money(costs.b, costs.currency)} for ${room.profiles?.B?.name || 'Traveller B'} in curated estimates.`}</p>
      {optionalUnmet && (Array.isArray(optionalUnmet) ? optionalUnmet.length > 0 : Object.values(optionalUnmet).some((items) => items?.length)) && (
        <p><strong>Optional preferences to trade</strong> · {(Array.isArray(optionalUnmet) ? optionalUnmet : Object.values(optionalUnmet).flat()).map(label).join(', ')}</p>
      )}
    </div>
  )
}

function MatchCard({ recommendation, room, featured, fairness, compared, compareFull, onCompare, onVote, onSelect, pending }) {
  const { destination, score, costs, shared, compromises, climate } = recommendation
  const votes = room.votes?.destinations?.[destination.id] || {}
  const agreed = approved(votes.A) && approved(votes.B)
  const selected = room.destinationId === destination.id
  const reduceMotion = useReducedMotion()
  return (
    <motion.article layout={!reduceMotion} initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }}
      className={`trip-match-card ${featured ? 'trip-match-card--featured' : ''}`}>
      <div className="trip-match-card__photo">
        <TripPhoto src={destination.image} alt={destination.representativeImage ? 'Illustrative landscape' : `Landscape associated with ${destination.name}`} eager={featured} />
        <span className="trip-match-card__score">{percentage(score)} blended fit</span>
        <div>
          <p className="trip-eyebrow">{featured ? 'Top recommendation' : destination.region} · {destination.country}</p>
          <h2>{destination.name}</h2>
        </div>
      </div>
      <div className="trip-match-card__body">
        <MatchMeters recommendation={recommendation} room={room} />
        <div className="trip-match-meta">
          <span><Wallet size={15} />{costs.uncertain && costs.total == null ? 'Estimate pending' : `Est. ${money(costs.total, costs.currency)} for two`}</span>
          <span><CalendarDays size={15} />{destination.duration.min}–{destination.duration.max} days</span>
          <span><CloudSun size={15} />{label(climate)}</span>
        </div>
        <TagList values={destination.categories} />
        {shared?.length > 0 && <p className="trip-small"><strong>What you can share</strong> · {shared.slice(0, 4).map(label).join(', ')}</p>}
        {featured && compromises?.length > 0 && <p className="trip-small trip-muted">Potential compromises · {compromises.slice(0, 2).map(label).join(' · ')}</p>}
        <details>
          <summary>Why this destination fits</summary>
          <MatchReasons recommendation={recommendation} room={room} />
        </details>
        <VoteControls room={room} votes={votes} disabled={Boolean(pending)} onVote={(value, slot) => onVote(destination.id, value, slot)} />
        <div className="trip-actions">
          <Link className="trip-button trip-button--outline trip-button--compact" to={`${tripPath(room.id, `destinations/${destination.id}`)}?fairness=${fairness}`}>View details</Link>
          <button className="trip-button trip-button--compact" type="button" onClick={() => onSelect(destination.id)} disabled={Boolean(pending) || (!selected && !agreed)}>
            {selected ? 'Open itinerary' : 'Select destination'} <ArrowRight size={15} />
          </button>
        </div>
        {!agreed && !selected && <p className="trip-small trip-muted">Both travellers need to vote Like it or Love it to confirm.</p>}
        <label className="trip-compare-check">
          <input type="checkbox" checked={compared} disabled={compareFull && !compared} onChange={() => onCompare(destination.id)} />
          Compare {destination.name}
        </label>
      </div>
    </motion.article>
  )
}

function DestinationComparison({ entries, onClear }) {
  if (!entries.length) return null
  const rows = [
    ['Blended fit', (item) => percentage(item.score)],
    ['Traveller A', (item) => percentage(item.scoreA)],
    ['Traveller B', (item) => percentage(item.scoreB)],
    ['Estimated total for two', (item) => money(item.costs.total, item.costs.currency)],
    ['Suggested stay', (item) => `${item.destination.duration.min}–${item.destination.duration.max} days`],
    ['Seasonal climate', (item) => label(item.climate)],
    ['Experience', (item) => item.destination.categories.map(label).join(', ')],
  ]
  return (
    <section className="trip-panel">
      <div className="trip-heading trip-heading--compact">
        <h2><GitCompareArrows size={23} /> Compare destinations</h2>
        <button type="button" className="trip-button trip-button--outline trip-button--compact" onClick={onClear}>Clear comparison</button>
      </div>
      <div className="trip-table-wrap" tabIndex={0} aria-label="Destination comparison table">
        <table className="trip-table">
          <thead><tr><th scope="col">Comparison</th>{entries.map((item) => <th scope="col" key={item.destination.id}>{item.destination.name}</th>)}</tr></thead>
          <tbody>{rows.map(([title, render]) => <tr key={title}><th scope="row">{title}</th>{entries.map((item) => <td key={item.destination.id}>{render(item)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>
  )
}

function DestinationFilters({ results, filters, setFilters }) {
  const climates = [...new Set(results.map(({ climate }) => climate))].sort()
  const categories = [...new Set(results.flatMap(({ destination }) => destination.categories))].sort()
  const field = (key) => ({
    value: filters[key],
    onChange: (event) => setFilters((current) => ({ ...current, [key]: event.target.value })),
  })
  return (
    <div className="trip-controls" aria-label="Destination filters">
      <label className="trip-field"><span>Maximum total (INR)</span><input type="number" min="0" step="1000" placeholder="Any budget" {...field('budget')} /></label>
      <label className="trip-field"><span>Trip climate</span><select {...field('climate')}><option value="">Any climate</option>{climates.map((climate) => <option key={climate} value={climate}>{label(climate)}</option>)}</select></label>
      <label className="trip-field"><span>Destination type</span><select {...field('category')}><option value="">All types</option>{categories.map((category) => <option key={category} value={category}>{label(category)}</option>)}</select></label>
      <label className="trip-field"><span>Minimum fit</span><select {...field('score')}><option value="">Any score</option>{[50, 60, 70, 80, 90].map((score) => <option key={score} value={score}>{score}%</option>)}</select></label>
      <label className="trip-field"><span>Available days</span><input type="number" min="1" placeholder="Any duration" {...field('duration')} /></label>
    </div>
  )
}

export default function Recommendations() {
  const { room, loading, error, refresh, updateRoom } = useRoom()
  const navigate = useNavigate()
  const [fairness, setFairness] = useState(null)
  const [filters, setFilters] = useState(initialFilters)
  const [comparison, setComparison] = useState([])
  const action = useTripAction(updateRoom)
  const profileA = room?.profiles?.A
  const profileB = room?.profiles?.B
  const penalty = fairness ?? room?.fairness ?? 0.3
  const ranking = useMemo(() => profileA && profileB ? rankDestinations(profileA, profileB, { fairness: penalty }) : null, [profileA, profileB, penalty])
  const results = ranking?.recommendations || []
  const filtered = results.filter(({ destination, score, costs, climate }) => (
    (!filters.budget || (!costs.uncertain && costs.total <= Number(filters.budget)))
    && (!filters.climate || climate === filters.climate)
    && (!filters.category || destination.categories.includes(filters.category))
    && (!filters.score || score >= Number(filters.score))
    && (!filters.duration || (destination.duration.min <= Number(filters.duration) && destination.duration.max >= Number(filters.duration)))
  ))
  const selectedEntries = results.filter(({ destination }) => comparison.includes(destination.id))
  const selectedIds = selectedEntries.map(({ destination }) => destination.id)

  function toggleComparison(id) {
    setComparison(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : selectedIds.length < 3 ? [...selectedIds, id] : selectedIds)
  }

  async function vote(targetId, value, slot) {
    await action.run(`vote-${targetId}`, `/rooms/${room.id}/votes`, {
      method: 'PUT',
      body: { type: 'destinations', targetId, value, slot },
    })
  }

  async function select(destinationId) {
    const result = room.destinationId === destinationId ? room : await action.run(`select-${destinationId}`, `/rooms/${room.id}/destination`, {
      body: { destinationId, fairness: penalty },
    })
    if (result) navigate(tripPath(room.id, 'itinerary'))
  }

  function renderCard(recommendation, featured = false) {
    const id = recommendation.destination.id
    return <MatchCard key={id} recommendation={recommendation} room={room} featured={featured} fairness={penalty}
      compared={comparison.includes(id)} compareFull={selectedIds.length >= 3} onCompare={toggleComparison}
      onVote={vote} onSelect={select} pending={action.pending} />
  }

  return (
    <TripFrame room={room}>
      <TripState loading={!room && loading} error={!room && error} retry={refresh}>
        {!ranking ? <MissingPreferences room={room} /> : (
          <div className="trip-container trip-content">
            <TripHeading eyebrow="Destination discovery" title="Find your common ground.">
              These matches balance what each of you wants with what you can enjoy together. Costs and seasonal conditions use curated estimates.
            </TripHeading>
            <div className="trip-stack">
              <section className="trip-panel trip-panel--sage trip-fairness">
                <div><h3>Balance between travellers</h3><p className="trip-small trip-muted">A stronger fairness penalty favours destinations with a smaller difference between your individual scores.</p></div>
                <div className="trip-field">
                  <span><label htmlFor="trip-fairness-penalty">Fairness penalty</label> · <output htmlFor="trip-fairness-penalty">{penalty.toFixed(2)}</output></span>
                  <input id="trip-fairness-penalty" type="range" min="0" max="0.5" step="0.01" value={penalty} onChange={(event) => setFairness(Number(event.target.value))} />
                </div>
              </section>
              {action.error && <p className="trip-notice trip-notice--error" role="alert">{action.error}</p>}
              {results.length === 0 ? (
                <section className="trip-panel trip-state">
                  <Compass aria-hidden="true" />
                  <h2>No destination fits both profiles yet.</h2>
                  <p>{ranking.conflict}</p>
                  {ranking.diagnostics?.length > 0 && <ul className="trip-list">{ranking.diagnostics.map(({ reason, suggestion, count }) => <li key={reason}>{suggestion} {count ? `(${count} destinations affected)` : ''}</li>)}</ul>}
                  <Link className="trip-button" to={tripPath(room.id)}>Review travel preferences</Link>
                </section>
              ) : <>
                <section className="trip-panel trip-stack">
                  <DestinationFilters results={results} filters={filters} setFilters={setFilters} />
                  <p aria-live="polite" className="trip-small trip-muted">{filtered.length} of {results.length} recommended destinations · Compare up to three</p>
                </section>
                <DestinationComparison entries={selectedEntries} onClear={() => setComparison([])} />
                {filtered.length ? (
                  <>
                    {renderCard(filtered[0], filtered[0].destination.id === results[0].destination.id)}
                    <div className="trip-card-grid"><AnimatePresence initial={false}>{filtered.slice(1).map((item) => renderCard(item))}</AnimatePresence></div>
                  </>
                ) : (
                  <section className="trip-panel trip-state">
                    <h2>No matches for these filters</h2>
                    <button type="button" className="trip-button trip-button--outline" onClick={() => setFilters(initialFilters)}>Reset filters</button>
                  </section>
                )}
              </>}
            </div>
          </div>
        )}
      </TripState>
    </TripFrame>
  )
}
