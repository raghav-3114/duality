import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Bookmark, CalendarDays, Compass, MapPinned, Wallet } from 'lucide-react'
import { rankDestinations } from '../../shared/recommendation.js'
import { useApp } from '../context/AppContext.jsx'
import { useRoom } from '../context/RoomContext.jsx'
import {
  approved, label, Meter, money, ScoreRing, TagList, TripFrame, TripPhoto, TripState,
  tripPath, useTripAction, useTripData, VoteControls,
} from './components.jsx'
import JourneyMap from './JourneyMap.jsx'
import { MatchMeters, MatchReasons } from './Recommendations.jsx'

const makeTitle = (value) => {
  const text = label(value)
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : ''
}

function DestinationHero({ destination, recommendation, action }) {
  return (
    <header className="trip-hero">
      <TripPhoto src={destination.image} alt={destination.representativeImage ? 'Illustrative landscape' : `Landscape associated with ${destination.name}`} eager />
      <div className="trip-container trip-hero__content">
        <p className="trip-eyebrow"><MapPinned size={15} /> {destination.region} · {destination.country}</p>
        <h1>{destination.name}</h1>
        <TagList values={destination.categories} />
        <div className="trip-actions">
          {recommendation && <span className="trip-hero__score">{Math.round(recommendation.score)}% blended fit</span>}
          {action}
        </div>
      </div>
    </header>
  )
}

function ExpenseOverview({ destination }) {
  return (
    <section className="trip-panel">
      <div className="trip-eyebrow"><Wallet size={16} /> Curated estimates</div>
      <h2>Estimated expenses</h2>
      <p className="trip-muted trip-small">Amounts are in INR per traveller. Daily estimates exclude transportation to the destination.</p>
      <table className="trip-table">
        <tbody>
          {Object.entries(destination.estimatedTransportation || {}).map(([method, estimate]) => (
            <tr key={method}><th scope="row">{makeTitle(method)} transport</th><td>{money(estimate)}</td></tr>
          ))}
          {Object.entries(destination.estimatedDaily || {}).map(([category, estimate]) => (
            <tr key={category}><th scope="row">{makeTitle(category.replace(/([a-z])([A-Z])/g, '$1 $2'))} per day</th><td>{money(estimate)}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function DetailsContent({ destination, recommendation, room }) {
  const category = destination.categories.join(', ')
  return (
    <div className="trip-container trip-narrow trip-content trip-stack">
      <div className="trip-grid-2">
        <section className="trip-panel">
          <span className="trip-eyebrow"><Compass size={16} /> Orientation</span>
          <h2>Explore {destination.name}</h2>
          <p>{destination.description}</p>
          <p className="trip-detail-meta"><CalendarDays size={16} /> A stay of {destination.duration.min}–{destination.duration.max} days</p>
          <TagList values={destination.accessibility} fallback="Ask operators about current accessibility conditions before visiting." />
        </section>
        <section className="trip-panel trip-panel--sage">
          <h2>Climate by season</h2>
          <p className="trip-small trip-muted">Typical conditions from the destination catalogue.</p>
          <table className="trip-table">
            <tbody>{Object.entries(destination.climate).map(([season, climate]) => <tr key={season}><th scope="row">{makeTitle(season)}</th><td>{makeTitle(climate)}</td></tr>)}</tbody>
          </table>
        </section>
      </div>
      {recommendation && (
        <section className="trip-panel">
          <div className="trip-grid-2">
            <div className="trip-stack">
              <h2>How it fits both of you</h2>
              <MatchMeters recommendation={recommendation} room={room} />
              <MatchReasons recommendation={recommendation} room={room} />
            </div>
            <div className="trip-stack">
              <ScoreRing value={recommendation.score} caption="Blended fit" />
              {Object.entries(recommendation.detailsA.components).map(([key, value]) => (
                <div key={key} className="trip-detail-scores">
                  <span>{makeTitle(key)}</span>
                  <Meter value={value} tone="a" />
                  <Meter value={recommendation.detailsB.components[key]} tone="b" />
                  <span className="trip-small trip-muted">{Math.round(value)} / {Math.round(recommendation.detailsB.components[key])}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
      <section className="trip-panel trip-stack">
        <div><h2>Map of {destination.name}</h2><p className="trip-muted">Explore the curated locations associated with this destination.</p></div>
        <JourneyMap key={destination.id} destination={destination} />
      </section>
      <div className="trip-grid-2">
        <ExpenseOverview destination={destination} />
        <section className="trip-panel">
          <h2>Where to stay</h2>
          <TagList values={destination.accommodation.map((entry) => typeof entry === 'string' ? entry : entry.name)} />
          <p className="trip-muted trip-small">Accommodation categories in the curated destination guide.</p>
          <div className="trip-detail-landscape"><TripPhoto src={destination.images?.[1] || destination.image} alt={category ? `${destination.name} destination imagery` : ''} /></div>
        </section>
      </div>
      <section className="trip-panel trip-stack">
        <h2>Experiences to make time for</h2>
        <div className="trip-grid-2">
          {destination.activities.map((activity) => <div key={activity.id} className="trip-detail-experience">
            <p className="trip-eyebrow">{label(activity.category)}</p>
            <h3>{activity.name}</h3>
            <p className="trip-muted trip-small">{activity.description}</p>
            <p className="trip-small">{activity.location} · {money(activity.estimatedCost)} per traveller</p>
          </div>)}
        </div>
      </section>
    </div>
  )
}

function SaveDestination({ destination }) {
  const { user, setUser, notify } = useApp()
  const action = useTripAction()
  if (!user || user.guest || user.isGuest) return null
  const saved = user.savedDestinationIds || user.savedDestinations || []
  const exists = saved.includes(destination.id)

  async function toggle() {
    const list = exists ? saved.filter((id) => id !== destination.id) : [...saved, destination.id]
    const result = await action.run('save', '/auth/profile', { method: 'PATCH', body: { savedDestinations: list } })
    if (result) {
      setUser(result)
      notify?.(exists ? 'Destination removed from your saved list.' : 'Destination saved to your dashboard.')
    }
  }

  return (
    <>
      <button type="button" className="trip-button trip-button--accent" onClick={toggle} disabled={Boolean(action.pending)} aria-pressed={exists}><Bookmark size={16} /> {exists ? 'Saved destination' : 'Save destination'}</button>
      {action.error && <span className="trip-notice trip-notice--error" role="alert">{action.error}</span>}
    </>
  )
}

function PublicDetails({ destinationId }) {
  const request = useTripData(`/destinations/${encodeURIComponent(destinationId)}`)
  const destination = request.data
  return (
    <TripFrame>
      <TripState loading={request.loading} error={request.error} retry={request.retry}>
        {destination && (
          <>
            <DestinationHero destination={destination} action={
              <><Link className="trip-button" to="/start">Start a journey <ArrowRight size={16} /></Link><SaveDestination destination={destination} /></>
            } />
            <DetailsContent destination={destination} />
          </>
        )}
      </TripState>
    </TripFrame>
  )
}

function RoomDetails({ destinationId }) {
  const { room, loading, error, refresh, updateRoom } = useRoom()
  const [query] = useSearchParams()
  const navigate = useNavigate()
  const action = useTripAction(updateRoom)
  const request = useTripData(`/destinations/${encodeURIComponent(destinationId)}`)
  const destination = request.data
  const input = query.get('fairness')
  const fairness = input !== null && Number.isFinite(Number(input)) ? Math.min(0.5, Math.max(0, Number(input))) : room?.fairness ?? 0.3
  const recommendation = room?.profiles?.A && room.profiles.B && destination
    ? rankDestinations(room.profiles.A, room.profiles.B, { fairness, catalogue: [destination] }).recommendations[0] : null
  const votes = room?.votes?.destinations?.[destinationId] || {}
  const selected = room?.destinationId === destinationId
  const agreed = approved(votes.A) && approved(votes.B)

  async function vote(value, slot) {
    await action.run('vote', `/rooms/${room.id}/votes`, { method: 'PUT', body: { type: 'destinations', targetId: destinationId, value, slot } })
  }

  async function select() {
    const result = selected ? room : await action.run('select', `/rooms/${room.id}/destination`, { body: { destinationId, fairness } })
    if (result) navigate(tripPath(room.id, 'itinerary'))
  }

  return (
    <TripFrame room={room}>
      <TripState loading={(!room && loading) || request.loading} error={(!room && error) || request.error} retry={request.error ? request.retry : refresh}>
        {destination && room && (
          <>
            <DestinationHero destination={destination} recommendation={recommendation} action={<SaveDestination destination={destination} />} />
            <div className="trip-container trip-narrow trip-destination-actions">
              <Link className="trip-button trip-button--quiet" to={tripPath(room.id, 'recommendations')}><ArrowLeft size={16} /> All recommendations</Link>
              {(recommendation || selected) && <section className="trip-panel trip-stack">
                <h2>{selected ? 'Your chosen destination' : `Are you both ready for ${destination.name}?`}</h2>
                <VoteControls room={room} votes={votes} disabled={Boolean(action.pending)} onVote={vote} />
                {action.error && <p className="trip-notice trip-notice--error" role="alert">{action.error}</p>}
                <div className="trip-actions">
                  <button className="trip-button" type="button" disabled={Boolean(action.pending) || (!selected && !agreed)} onClick={select}>{selected ? 'Open itinerary' : 'Select destination'} <ArrowRight size={16} /></button>
                  {!selected && !agreed && <span className="trip-small trip-muted">Both travellers must approve this destination.</span>}
                </div>
              </section>}
            </div>
            <DetailsContent destination={destination} room={room} recommendation={recommendation} />
          </>
        )}
      </TripState>
    </TripFrame>
  )
}

export default function DestinationDetail() {
  const { roomId, destinationId } = useParams()
  return roomId ? <RoomDetails destinationId={destinationId} /> : <PublicDetails destinationId={destinationId} />
}
