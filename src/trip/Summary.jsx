import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, Check, Clipboard, Download, Pencil, Plus, Printer, Share2 } from 'lucide-react'
import { findDestination } from '../../shared/destinations.js'
import { rankDestinations } from '../../shared/recommendation.js'
import { copyText } from '../services/api.js'
import { useApp } from '../context/AppContext.jsx'
import { useRoom } from '../context/RoomContext.jsx'
import {
  approved, dateLabel, MissingDestination, money, TagList,
  TripFrame, TripPhoto, TripState, tripPath, useTripAction,
} from './components.jsx'
import { downloadTripPdf, tripText } from './export.js'

const JourneyMap = lazy(() => import('./JourneyMap.jsx'))

function travelDates(days) {
  const format = { month: 'short', day: 'numeric', year: 'numeric' }
  const start = dateLabel(days[0]?.date, format)
  const end = dateLabel(days.at(-1)?.date, format)
  return start && end && start !== end ? `${start} – ${end}` : start
}

export function SummaryHero({ destination, itinerary, names, score, shared = false }) {
  return (
    <header className="trip-hero">
      <TripPhoto src={destination.image} alt={destination.representativeImage ? 'Illustrative landscape' : `Landscape associated with ${destination.name}`} eager />
      <div className="trip-container trip-hero__content">
        <p className="trip-eyebrow">{shared ? 'Shared travel journal' : 'Your DouVoyage travel journal'} · {destination.country}</p>
        <h1>{destination.name}</h1>
        {names?.length > 0 && <p>A journey for {names.join(' and ')}.</p>}
        <p>{itinerary.days.length} days{travelDates(itinerary.days) ? ` · ${travelDates(itinerary.days)}` : ''}</p>
        {Number.isFinite(score) && <div><span className="trip-hero__score">{Math.round(score)}% blended destination fit</span></div>}
      </div>
    </header>
  )
}

export function SummaryDays({ days, votes, names }) {
  return (
    <section className="trip-stack">
      <h2>Day by day</h2>
      {days.map((day) => (
        <article className="trip-panel trip-summary-day" key={day.number}>
          <div>
            <p className="trip-eyebrow">Day {day.number}</p>
            <h3>{day.title}</h3>
            {day.date && <p className="trip-muted trip-small">{dateLabel(day.date)}</p>}
          </div>
          <div className="trip-stack">
            {day.activities.length ? <ol>
              {day.activities.map((activity) => {
                const activityVotes = votes?.[activity.id]
                const agreed = approved(activityVotes?.A) && approved(activityVotes?.B)
                const person = activity.owner === 'A' ? names?.[0] : activity.owner === 'B' ? names?.[1] : 'Shared'
                return (
                  <li key={activity.id}>
                    <strong>{activity.startTime}–{activity.endTime}</strong> {activity.name}
                    {activity.location && activity.location !== activity.name && <p className="trip-small trip-muted">{activity.location}</p>}
                    <div className="trip-actions">
                      {activity.owner && <span className={`trip-owner trip-owner--${activity.owner.toLowerCase()}`}>{person}</span>}
                      {agreed && <span className="trip-approval"><Check size={14} /> Mutually approved</span>}
                    </div>
                  </li>
                )
              })}
            </ol> : <p className="trip-muted">Open time for rest or unplanned stops.</p>}
            {typeof day.transportation === 'string' && <p className="trip-muted trip-small">{day.transportation}</p>}
          </div>
        </article>
      ))}
    </section>
  )
}

export function RouteOverview({ destination, itinerary }) {
  return (
    <section className="trip-panel trip-stack trip-no-print">
      <h2>Route overview</h2>
      <Suspense fallback={<p role="status">Loading the map…</p>}>
        <JourneyMap destination={destination} days={itinerary.days} />
      </Suspense>
    </section>
  )
}

function JournalStory({ destination, itinerary, names, votes }) {
  const activities = itinerary.days.flatMap((day) => day.activities)
  const shared = [...new Set(activities.filter(({ owner }) => owner === 'Both').map(({ name }) => name))]
  const personal = ['A', 'B'].map((owner) => [...new Set(activities.filter((activity) => activity.owner === owner).map(({ name }) => name))])
  const approvals = activities.filter(({ id }) => approved(votes?.[id]?.A) && approved(votes?.[id]?.B))
  const opening = shared.length ? `${names.join(' and ')} will see ${destination.name} together through ${shared.slice(0, 3).join(', ')}.` : `${names.join(' and ')} each have their own reasons to look forward to ${destination.name}.`
  const story = personal.map((experiences, index) => experiences.length ? `${names[index]} has time set aside for ${experiences.slice(0, 2).join(' and ')}.` : '')
  return (
    <section className="trip-panel trip-panel--dark trip-stack">
      <h2>Your journey together</h2>
      <p>{[opening, ...story].filter(Boolean).join(' ')}</p>
      <div className="trip-grid-3">
        {[['Shared experiences', shared], ...personal.map((experiences, index) => [`${names[index]}’s experiences`, experiences])].map(([title, experiences], index) => (
          <div key={index}><h3>{title}</h3><TagList values={experiences} fallback="No dedicated activities on this plan." /></div>
        ))}
      </div>
      <p className="trip-small"><strong>{approvals.length} of {activities.length} activities mutually approved.</strong></p>
    </section>
  )
}

function SummaryBudget({ budget, names, roomId }) {
  if (!budget) return null
  return (
    <section className="trip-panel trip-stack">
      <h2>Budget at a glance</h2>
      <div className="trip-grid-3">
        <div className="trip-stat"><span>Estimated total for two</span><strong>{money(budget.estimatedTotal, budget.currency)}</strong></div>
        <div className="trip-stat"><span>{names[0]}’s share</span><strong>{money(budget.shares.a, budget.currency)}</strong></div>
        <div className="trip-stat"><span>{names[1]}’s share</span><strong>{money(budget.shares.b, budget.currency)}</strong></div>
      </div>
      <p className="trip-small trip-muted">Curated planning estimates in {budget.currency}.</p>
      <div className="trip-no-print"><Link className="trip-button trip-button--outline" to={tripPath(roomId, 'budget')}>View budget breakdown</Link></div>
    </section>
  )
}

function ExportActions({ room, data, updateRoom }) {
  const { notify } = useApp()
  const action = useTripAction(updateRoom)
  const [localBusy, setLocalBusy] = useState(false)
  const [localError, setLocalError] = useState('')
  const [sharePath, setSharePath] = useState('')
  const existingPath = room.shareId ? `/shared/${room.shareId}` : ''
  const shareUrl = (sharePath || existingPath) ? new URL(sharePath || existingPath, window.location.origin).href : ''
  const disabled = Boolean(localBusy || action.pending)

  async function exportTrip() {
    setLocalBusy(true)
    setLocalError('')
    try {
      await downloadTripPdf(data)
      notify?.('Itinerary PDF ready.')
    } catch (error) {
      setLocalError(error.message || 'The PDF could not be downloaded. Try again.')
    } finally {
      setLocalBusy(false)
    }
  }

  async function copy(message, success) {
    setLocalError('')
    try { await copyText(message); notify?.(success) }
    catch (error) { setLocalError(error.message || 'Could not copy to the clipboard.') }
  }

  async function share() {
    setLocalError('')
    const result = await action.run('share', `/rooms/${room.id}/share`, { body: {}, update: false })
    if (result) {
      setSharePath(result.path)
      notify?.('Share link created.')
    }
  }

  async function save() {
    setLocalError('')
    const result = await action.run('save', `/rooms/${room.id}/save`, { body: {} })
    if (result) notify?.('Journey saved to your dashboard.')
  }

  return (
    <section className="trip-panel trip-stack trip-no-print">
      <h2>Take your journey with you</h2>
      <p className="trip-muted trip-small">A public share link includes your destination, dates and planned activity descriptions.</p>
      <div className="trip-actions">
        <button className="trip-button" type="button" onClick={exportTrip} disabled={disabled}><Download size={17} /> {localBusy ? 'Preparing PDF…' : 'Download itinerary PDF'}</button>
        <button className="trip-button trip-button--outline" type="button" onClick={() => window.print()}><Printer size={17} /> Print trip plan</button>
        <button className="trip-button trip-button--outline" type="button" onClick={() => copy(tripText(data), 'Trip summary copied.') } disabled={disabled}><Clipboard size={17} /> Copy trip summary</button>
        <button className="trip-button trip-button--outline" type="button" onClick={share} disabled={disabled || Boolean(shareUrl)}><Share2 size={17} /> {shareUrl ? 'Share link ready' : 'Create a share link'}</button>
        <button className="trip-button trip-button--outline" type="button" onClick={save} disabled={disabled}><Bookmark size={17} /> {room.savedAt ? 'Save latest version' : 'Save trip to dashboard'}</button>
      </div>
      {shareUrl && (
        <div className="trip-notice trip-stack">
          <p className="trip-small">Anyone with this link can open the destination and daily plan. Your names, account details, budgets and personal preferences stay private.</p>
          <label className="trip-field"><span>Public itinerary link</span><input value={shareUrl} readOnly onFocus={(event) => event.currentTarget.select()} /></label>
          <div className="trip-actions">
            <button type="button" className="trip-button trip-button--outline trip-button--compact" onClick={() => copy(shareUrl, 'Share link copied.')}><Clipboard size={15} /> Copy link</button>
            <a className="trip-button trip-button--quiet trip-button--compact" href={shareUrl} target="_blank" rel="noreferrer">Open shared view</a>
          </div>
        </div>
      )}
      {(action.error || localError) && <p className="trip-notice trip-notice--error" role="alert">{action.error || localError}</p>}
      <div className="trip-actions">
        <Link className="trip-button trip-button--quiet" to={tripPath(room.id, 'itinerary')}><Pencil size={16} /> Edit trip</Link>
        <Link className="trip-button trip-button--quiet" to="/start"><Plus size={16} /> Create another trip</Link>
      </div>
    </section>
  )
}

export default function Summary() {
  const { room, loading, error, refresh, updateRoom } = useRoom()
  const itinerary = room?.itinerary
  const destination = findDestination(room?.destinationId)
  const names = [room?.profiles?.A?.name || 'Traveller A', room?.profiles?.B?.name || 'Traveller B']
  const score = destination && room?.profiles?.A && room?.profiles?.B
    ? rankDestinations(room.profiles.A, room.profiles.B, { fairness: room.fairness ?? 0.3, catalogue: [destination] }).recommendations[0]?.score
    : null
  return (
    <TripFrame room={room}>
      <TripState loading={!room && loading} error={!room && error} retry={refresh}>
        {room && (!destination ? <MissingDestination room={room} /> : !itinerary ? (
          <div className="trip-container trip-state"><h1>Your journal starts with a plan.</h1><Link className="trip-button" to={tripPath(room.id, 'itinerary')}>Plan the trip</Link></div>
        ) : (
          <>
            <SummaryHero destination={destination} itinerary={itinerary} names={names} score={score} />
            <div className="trip-container trip-narrow trip-content trip-stack">
              <JournalStory destination={destination} itinerary={itinerary} names={names} votes={room.votes?.activities} />
              <ExportActions room={room} data={{ destination, itinerary, names, score, budget: itinerary.budget }} updateRoom={updateRoom} />
              <SummaryDays days={itinerary.days} names={names} votes={room.votes?.activities} />
              <SummaryBudget budget={itinerary.budget} names={names} roomId={room.id} />
              <RouteOverview destination={destination} itinerary={itinerary} />
            </div>
          </>
        ))}
      </TripState>
    </TripFrame>
  )
}
