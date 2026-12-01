import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowDown, ArrowDownUp, ArrowRight, ArrowUp, Check, ChevronDown, GripVertical, Lock,
  MapPin, Plus, RotateCcw, Shuffle, Sparkles, Trash2, Unlock, X,
} from 'lucide-react'
import { findDestination } from '../../shared/destinations.js'
import { preferenceOptions } from '../../shared/preferences.js'
import { useRoom } from '../context/RoomContext.jsx'
import {
  approved, dateLabel, label, Meter, MissingDestination, money, PartnerStatus,
  TripFrame, TripHeading, TripPhoto, TripState, tripPath, useTripAction, useTripData, VoteControls,
} from './components.jsx'

const JourneyMap = lazy(() => import('./JourneyMap.jsx'))
const defaultAllocation = { both: 40, a: 30, b: 30 }
const moments = ['Morning', 'Afternoon', 'Evening']
const activityElement = (id) => `visit-${id}`

function timeWindow(time = '09:00') {
  const hour = Number(time.split(':')[0])
  return hour < 12 ? moments[0] : hour < 17 ? moments[1] : moments[2]
}

function travelNote(transportation) {
  if (typeof transportation === 'string') return transportation
  if (!Array.isArray(transportation)) return 'Allow time between stops for local travel and breaks.'
  return transportation.map((step) => typeof step === 'string' ? step : step.description || step.name).filter(Boolean).join(' · ')
}

function ActivityCard({
  activity, index, total, room, expanded, highlighted, onToggle, onFocus, onVote,
  onEdit, onAlternate, pending, dragging, onDragStart, onDragEnd, onDrop,
}) {
  const reduce = useReducedMotion()
  const votes = room.votes?.activities?.[activity.id] || {}
  const agreed = approved(votes.A) && approved(votes.B)
  const rejected = votes.A === 'reject' || votes.B === 'reject'
  const owner = activity.owner === 'A' ? room.profiles?.A?.name || 'Traveller A'
    : activity.owner === 'B' ? room.profiles?.B?.name || 'Traveller B' : 'Shared'
  const change = (type, values = {}) => onEdit({ type, activityId: activity.id, ...values })

  return (
    <article
      className={`trip-activity ${highlighted ? 'is-highlighted' : ''} ${dragging === activity.id ? 'is-being-dragged' : ''}`}
      id={activityElement(activity.id)}
      tabIndex={-1}
      onDragOver={(event) => { if (dragging && dragging !== activity.id) event.preventDefault() }}
      onDrop={(event) => { event.preventDefault(); onDrop(index) }}
    >
      <div className="trip-activity__summary">
        <div>
          <p className="trip-activity__time">{activity.startTime}–{activity.endTime} · {money(activity.estimatedCost)}</p>
          <button type="button" aria-expanded={expanded} aria-controls={`detail-${activity.id}`} onClick={() => onToggle(activity)}>
            {activity.name} <ChevronDown size={15} className={expanded ? 'trip-chevron-up' : ''} aria-hidden="true" />
          </button>
        </div>
        <div className="trip-activity__badges">
          <span className={`trip-owner trip-owner--${String(activity.owner).toLowerCase()}`}>{owner}</span>
          {activity.locked && <Lock size={15} aria-label="Locked activity" />}
          {!activity.locked && <span className="trip-drag-handle" draggable={!pending} onDragStart={onDragStart} onDragEnd={onDragEnd} title="Drag to reorder" aria-hidden="true"><GripVertical size={17} /></span>}
        </div>
      </div>
      {agreed && <p className="trip-approval"><Check size={15} /> Mutually approved</p>}
      {rejected && <div className="trip-actions">
        <p className="trip-small trip-muted">One traveller prefers a different activity.</p>
        {!expanded && !activity.locked && <button type="button" className="trip-button trip-button--quiet trip-button--compact" onClick={() => onAlternate(activity)}>Explore alternatives</button>}
      </div>}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div className="trip-activity__details" id={`detail-${activity.id}`}
            initial={reduce ? false : { opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}>
            <p>{activity.description}</p>
            {activity.dietaryNote && <p className="trip-notice trip-small">{activity.dietaryNote}</p>}
            <p className="trip-muted trip-small">{activity.location || 'Location to confirm'} · {label(activity.category)} · {activity.estimatedDuration} min</p>
            <VoteControls votes={votes} room={room} disabled={pending} compact onVote={(value, slot) => onVote(activity.id, value, slot)} />
            <div className="trip-actions">
              {activity.coordinates && <button type="button" className="trip-button trip-button--outline trip-button--compact" onClick={() => onFocus(activity.id)}><MapPin size={15} /> Show on map</button>}
              <button type="button" className="trip-button trip-button--outline trip-button--compact" onClick={() => onAlternate(activity)} disabled={pending || activity.locked}><Shuffle size={15} /> Alternatives</button>
              <button type="button" className="trip-button trip-button--outline trip-button--compact" aria-pressed={Boolean(activity.locked)} onClick={() => change('lock', { locked: !activity.locked })} disabled={pending || (!agreed && !activity.locked)}>
                {activity.locked ? <Unlock size={15} /> : <Lock size={15} />}{activity.locked ? 'Unlock' : 'Lock approved'}
              </button>
              <button type="button" className="trip-button trip-button--outline trip-button--icon" aria-label={`Remove ${activity.name}`} onClick={() => change('delete')} disabled={pending || activity.locked}><Trash2 size={15} /></button>
            </div>
            <div className="trip-actions">
              <button type="button" className="trip-button trip-button--outline trip-button--compact" onClick={() => change('move', { toDayNumber: activity.dayNumber, toIndex: index - 1 })} disabled={pending || activity.locked || index < 1}><ArrowUp size={15} /> Move earlier</button>
              <button type="button" className="trip-button trip-button--outline trip-button--compact" onClick={() => change('move', { toDayNumber: activity.dayNumber, toIndex: index + 1 })} disabled={pending || activity.locked || index === total - 1}><ArrowDown size={15} /> Move later</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  )
}

function PlannerDialog({ title, onDismiss, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog ref={ref} className="trip-modal" aria-labelledby="planner-dialog-title" onCancel={(event) => { event.preventDefault(); onDismiss() }}>
      <div className="trip-modal__inner">
        <div className="trip-modal__heading"><h2 id="planner-dialog-title">{title}</h2><button type="button" className="trip-button trip-button--outline trip-button--icon" aria-label="Close dialog" onClick={onDismiss}><X size={18} /></button></div>
        {children}
      </div>
    </dialog>
  )
}

function AlternativesDialog({ room, activity, onDismiss, onReplace, action, cheaperOnly }) {
  const options = useTripData(`/rooms/${room.id}/itinerary/alternatives/${encodeURIComponent(activity.id)}`, room.itinerary.version)
  const candidates = Array.isArray(options.data) ? options.data : options.data?.alternatives || []
  const alternatives = cheaperOnly
    ? candidates.filter((item) => item.estimatedCost < activity.estimatedCost).sort((first, second) => first.estimatedCost - second.estimatedCost)
    : candidates
  return (
    <PlannerDialog title={`Alternatives to ${activity.name}`} onDismiss={onDismiss}>
      <p className="trip-muted">These options match your current plan’s constraints. Costs are estimated in INR for two.</p>
      {action.error && <p className="trip-notice trip-notice--error" role="alert">{action.error}</p>}
      {options.loading ? <p role="status">Finding alternatives…</p> : options.error ? (
        <div className="trip-stack"><p role="alert">{options.error.message}</p><button type="button" className="trip-button" onClick={options.retry}>Try again</button></div>
      ) : alternatives.length ? alternatives.map((candidate) => (
        <button className="trip-list-button" type="button" key={candidate.id} onClick={() => onReplace(candidate.catalogueId || candidate.id)} disabled={Boolean(action.pending)}>
          <span><strong>{candidate.name}</strong><small>{label(candidate.category)} · {money(candidate.estimatedCost)}</small></span><ArrowRight size={17} />
        </button>
      )) : <p className="trip-muted">{cheaperOnly ? 'The catalogue has no cheaper replacement that fits this slot.' : 'The curated catalogue has no replacement that fits this slot.'}</p>}
    </PlannerDialog>
  )
}

function AddActivityDialog({ onDismiss, onAdd, action }) {
  function submit(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const values = Object.fromEntries(data)
    onAdd({ ...values, accessibility: data.getAll('accessibility'), estimatedCost: Number(values.estimatedCost), estimatedDuration: Number(values.estimatedDuration) })
  }
  return (
    <PlannerDialog title="Add an activity" onDismiss={onDismiss}>
      <form className="trip-stack" onSubmit={submit}>
        <label className="trip-field"><span>Name</span><input name="name" required maxLength="120" autoFocus /></label>
        <label className="trip-field"><span>Description</span><textarea name="description" maxLength="600" rows="3" /></label>
        <div className="trip-grid-2">
          <label className="trip-field"><span>Location</span><input name="location" maxLength="130" /></label>
          <label className="trip-field"><span>Category</span><select name="category" defaultValue="Sightseeing">{preferenceOptions.activities.map((option) => <option key={option}>{option}</option>)}</select></label>
          <label className="trip-field"><span>Cost for two (INR)</span><input type="number" name="estimatedCost" min="0" step="1" defaultValue="0" required /></label>
          <label className="trip-field"><span>Time needed (minutes)</span><input type="number" name="estimatedDuration" min="15" max="180" defaultValue="60" required /></label>
        </div>
        <fieldset className="trip-access-fields">
          <legend>Accessibility provisions</legend>
          {preferenceOptions.accessibility.map((option) => <label key={option}><input name="accessibility" type="checkbox" value={option} />{option}</label>)}
        </fieldset>
        <label className="trip-field"><span>Whose preference does it fit?</span><select name="owner"><option value="Both">Shared</option><option value="A">Traveller A</option><option value="B">Traveller B</option></select></label>
        {action.error && <p className="trip-notice trip-notice--error" role="alert">{action.error}</p>}
        <button type="submit" className="trip-button" disabled={Boolean(action.pending)}><Plus size={17} /> {action.pending ? 'Checking availability…' : 'Add to this day'}</button>
      </form>
    </PlannerDialog>
  )
}

function GeneratePlan({ room, destination, action }) {
  const [allocation, setAllocation] = useState(defaultAllocation)
  const total = allocation.a + allocation.b + allocation.both
  function submit(event) {
    event.preventDefault()
    return action.run('generate', `/rooms/${room.id}/itinerary/generate`, { body: { allocation } })
  }
  return (
    <div className="trip-container trip-narrow trip-content">
      <TripHeading eyebrow="Trip itinerary" title={`Make ${destination.name} yours.`}>Set how much of your time to spend on shared interests and on each traveller’s favourites.</TripHeading>
      <form className="trip-panel trip-stack" onSubmit={submit}>
        <h2>Plan your time together</h2>
        <p className="trip-muted">The planner uses your dates, essentials, accessibility requirements and individual budgets to find a workable schedule.</p>
        <div className="trip-grid-3">
          {[
            ['both', 'Shared activities'],
            ['a', room.profiles?.A?.name || 'Traveller A'],
            ['b', room.profiles?.B?.name || 'Traveller B'],
          ].map(([key, text]) => (
            <label className="trip-field" key={key}><span>{text} (%)</span>
              <input type="number" min="0" max="100" required value={allocation[key]} onChange={(event) => setAllocation((current) => ({ ...current, [key]: Number(event.target.value) }))} />
            </label>
          ))}
        </div>
        {total !== 100 && <p className="trip-notice" role="status">Set your three allocation targets to total 100%.</p>}
        {action.error && <p className="trip-notice trip-notice--error" role="alert">{action.error}</p>}
        <div className="trip-actions">
          <button type="submit" className="trip-button" disabled={Boolean(action.pending) || total !== 100}><Sparkles size={18} /> {action.pending ? 'Planning your days…' : 'Generate itinerary'}</button>
        </div>
      </form>
    </div>
  )
}

function PlannedTrip({ room, destination, presence, connected, action }) {
  const navigate = useNavigate()
  const [query, setQuery] = useSearchParams()
  const itinerary = room.itinerary
  const [dayNumber, setDayNumber] = useState(itinerary.days[0]?.number || 1)
  const [open, setOpen] = useState(null)
  const [active, setActive] = useState(null)
  const [dragging, setDragging] = useState(null)
  const [dialog, setDialog] = useState(null)
  const day = itinerary.days.find((entry) => entry.number === dayNumber) || itinerary.days[0]
  const alternativeId = query.get('activity')
  const target = alternativeId ? itinerary.days.flatMap((item) => item.activities).find((item) => item.id === alternativeId) : null

  useEffect(() => {
    if (!target) return
    setDayNumber(target.dayNumber)
    setOpen(target.id)
    setActive(target.id)
    if (!target.locked) setDialog({ type: 'alternatives', activity: target, cheaperOnly: query.get('sort') === 'price' })
    setQuery({}, { replace: true })
  }, [target, query, setQuery])

  async function edit(change) {
    return action.run(change.type, `/rooms/${room.id}/itinerary`, {
      method: 'PATCH',
      body: { action: change, version: itinerary.version },
    })
  }

  async function vote(targetId, value, slot) {
    await action.run('vote', `/rooms/${room.id}/votes`, { method: 'PUT', body: { type: 'activities', targetId, value, slot } })
  }

  function changeDay(number) {
    setDayNumber(number)
    setActive(null)
    setOpen(null)
  }

  function focusMap(id, markerDay, scroll = false) {
    if (markerDay) setDayNumber(markerDay)
    setActive(id)
    setOpen(id)
    if (scroll) requestAnimationFrame(() => document.getElementById(activityElement(id))?.focus())
  }

  function alternate(activity) {
    action.clearError()
    setDialog({ type: 'alternatives', activity })
  }

  function dismiss() {
    action.clearError()
    setDialog(null)
  }

  async function reviewBudget() {
    if (room.stage === 'itinerary') {
      const result = await action.run('budget', `/rooms/${room.id}/stage`, { method: 'PATCH', body: { stage: 'budget' } })
      if (!result) return
    }
    navigate(tripPath(room.id, 'budget'))
  }

  function drop(toIndex) {
    if (dragging && day.activities[toIndex]?.id !== dragging) edit({ type: 'move', activityId: dragging, toDayNumber: day.number, toIndex })
    setDragging(null)
  }

  return (
    <div className="trip-container trip-content">
      <TripHeading eyebrow="Trip itinerary" title={`Your days in ${destination.name}.`} action={
        <button type="button" className="trip-button" onClick={reviewBudget} disabled={Boolean(action.pending)}>Review the budget <ArrowRight size={16} /></button>
      }>
        {itinerary.days.length} days · {itinerary.source === 'ai' ? 'AI-assisted plan using curated activities' : 'Curated activities scheduled for both travellers'}
      </TripHeading>
      <div className="trip-itinerary-layout">
        <nav className="trip-panel" aria-label="Itinerary days">
          <h3>Trip days</h3>
          <div className="trip-day-nav">
            {itinerary.days.map((item) => <button className="trip-button trip-button--outline trip-button--compact" type="button" key={item.number}
              onClick={() => changeDay(item.number)} aria-pressed={day.number === item.number}>
              Day {item.number}{item.date ? ` · ${dateLabel(item.date, { month: 'short', day: 'numeric' })}` : ''}
            </button>)}
          </div>
        </nav>
        <section className="trip-stack" aria-label={`Activities for day ${day.number}`}>
          <header className="trip-day-visual">
            <TripPhoto src={day.image || destination.image} alt="" eager />
            <p className="trip-eyebrow">Day {day.number}{day.date ? ` · ${dateLabel(day.date)}` : ''}</p>
            <h2>{day.title}</h2>
          </header>
          <div className="trip-actions">
            <button type="button" className="trip-button trip-button--compact" onClick={() => { action.clearError(); setDialog({ type: 'add' }) }} disabled={Boolean(action.pending)}><Plus size={16} /> Add activity</button>
            <button type="button" className="trip-button trip-button--outline trip-button--compact" onClick={() => edit({ type: 'shuffle', dayNumber: day.number })} disabled={Boolean(action.pending)}><ArrowDownUp size={16} /> Shuffle day</button>
            <button type="button" className="trip-button trip-button--outline trip-button--compact" onClick={() => edit({ type: 'regenerate', dayNumber: day.number })} disabled={Boolean(action.pending)}><RotateCcw size={16} /> Regenerate day</button>
          </div>
          {action.pending && <p className="trip-small trip-muted" role="status">Saving your itinerary change…</p>}
          {!dialog && action.error && <p className="trip-notice trip-notice--error" role="alert">{action.error}</p>}
          <div className="trip-panel">
            {moments.map((moment) => {
              const activities = day.activities.filter((activity) => timeWindow(activity.startTime) === moment)
              return <div className="trip-timeline-group" key={moment}>
                <h3>{moment}</h3>
                {activities.length ? activities.map((activity) => {
                  const index = day.activities.indexOf(activity)
                  return <ActivityCard key={activity.id} activity={activity} room={room} index={index} total={day.activities.length}
                    expanded={open === activity.id} highlighted={active === activity.id}
                    onToggle={(selected) => { setOpen((id) => id === selected.id ? null : selected.id); setActive(selected.coordinates ? selected.id : null) }}
                    onFocus={focusMap} onVote={vote} onEdit={edit} onAlternate={alternate} pending={Boolean(action.pending)}
                    dragging={dragging} onDragStart={(event) => { event.dataTransfer.setData('text/plain', activity.id); event.dataTransfer.effectAllowed = 'move'; setDragging(activity.id) }}
                    onDragEnd={() => setDragging(null)} onDrop={drop} />
                }) : <p className="trip-small trip-muted">Open time for rest or unplanned stops.</p>}
              </div>
            })}
            <hr className="trip-divider" />
            <p className="trip-small trip-muted">{travelNote(day.transportation)}</p>
            <p className="trip-small"><strong>Estimated activities for two</strong> · {money(day.estimatedCost)}</p>
          </div>
        </section>
        <aside className="trip-stack">
          <section className="trip-panel trip-stack">
            <h3>Day {day.number} map</h3>
            <Suspense fallback={<p role="status">Loading the map…</p>}>
              <JourneyMap destination={destination} days={itinerary.days} dayNumber={day.number} activeId={active} onSelect={focusMap} />
            </Suspense>
          </section>
          <section className="trip-panel trip-stack">
            <h3>Budget estimate</h3>
            <strong>{money(itinerary.budget?.estimatedTotal, itinerary.budget?.currency)} for two</strong>
            <Link className="trip-button trip-button--outline trip-button--compact" to={tripPath(room.id, 'budget')}>See expense breakdown</Link>
          </section>
          <section className="trip-panel trip-stack">
            <h3>Estimated traveller fit</h3>
            {['a', 'b'].map((key) => <div key={key}><p className="trip-small">{room.profiles?.[key.toUpperCase()]?.name || key.toUpperCase()} · {Math.round(itinerary.satisfaction?.[key] || 0)}%</p><Meter value={itinerary.satisfaction?.[key]} tone={key} /></div>)}
          </section>
          <section className="trip-panel trip-stack">
            <h3>Your travel party</h3>
            <PartnerStatus room={room} presence={presence} />
            {room.approvalStatus === 'approved'
              ? <p className="trip-approval"><Check size={15} /> Both travellers approved every activity.</p>
              : <p className="trip-small trip-muted">{room.approvedCount || 0} activities mutually approved.</p>}
            {room.mode === 'collaborative' && !connected && <p role="status" className="trip-small trip-muted">Reconnecting live updates…</p>}
          </section>
        </aside>
      </div>
      {dialog?.type === 'add' && <AddActivityDialog action={action} onDismiss={dismiss} onAdd={async (activity) => { if (await edit({ type: 'add', dayNumber: day.number, activity })) dismiss() }} />}
      {dialog?.type === 'alternatives' && <AlternativesDialog room={room} activity={dialog.activity} action={action} cheaperOnly={dialog.cheaperOnly}
        onDismiss={dismiss} onReplace={async (catalogueId) => { if (await edit({ type: 'replace', activityId: dialog.activity.id, catalogueId })) dismiss() }} />}
    </div>
  )
}

export default function Itinerary() {
  const { room, loading, error, refresh, updateRoom, presence, connected } = useRoom()
  const action = useTripAction(updateRoom)
  const destination = findDestination(room?.destinationId)
  return (
    <TripFrame room={room}>
      <TripState loading={!room && loading} error={!room && error} retry={refresh}>
        {room && (!destination ? <MissingDestination room={room} /> : room.itinerary?.days?.length ? (
          <PlannedTrip key={room.id} room={room} destination={destination} presence={presence} connected={connected} action={action} />
        ) : <GeneratePlan room={room} destination={destination} action={action} />)}
      </TripState>
    </TripFrame>
  )
}
