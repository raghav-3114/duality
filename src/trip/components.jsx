import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { animate, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft, ArrowRight, CircleAlert, Compass, Heart, LoaderCircle,
  MapPinned, NotebookPen, WalletCards,
} from 'lucide-react'
import { api } from '../services/api.js'
import './trip.css'

export const tripPath = (roomId, page = '') => `/rooms/${roomId}${page ? `/${page}` : ''}`
export const approved = (value) => value === 'love' || value === 'like'
export const voteOptions = [
  ['love', 'Love it'], ['like', 'Like it'], ['neutral', 'Neutral'], ['reject', 'Not interested'],
]

export function label(value) {
  return String(value ?? '').replace(/[-_]/g, ' ')
}

export function money(value, currency = 'INR') {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return 'Estimate pending'
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value)
}

export function dateLabel(value, options = { weekday: 'long', month: 'long', day: 'numeric' }) {
  if (!value) return ''
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(date)
}

export function useTripData(path, refreshKey = '') {
  const [request, setRequest] = useState({ path: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!path) return
    let active = true
    const controller = new AbortController()
    setRequest((current) => ({ ...current, path, error: null, loading: true }))
    api(path, { signal: controller.signal })
      .then((data) => active && setRequest({ path, data, loading: false }))
      .catch((error) => active && !controller.signal.aborted && setRequest({ path, error, loading: false }))
    return () => {
      active = false
      controller.abort()
    }
  }, [path, refreshKey, attempt])

  return request.path === path
    ? { ...request, retry: () => setAttempt((value) => value + 1) }
    : { loading: Boolean(path), retry: () => setAttempt((value) => value + 1) }
}

export function useTripAction(updateRoom) {
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')

  async function run(key, path, { method = 'POST', body, update = true } = {}) {
    setPending(key)
    setError('')
    try {
      const result = await api(path, { method, body })
      if (update) updateRoom?.(result)
      return result
    } catch (failure) {
      setError(failure.message || 'The change could not be saved. Try again.')
      return null
    } finally {
      setPending('')
    }
  }

  return { pending, error, run, clearError: () => setError('') }
}

export function TripFrame({ room, className = '', children }) {
  const reducedMotion = useReducedMotion()
  const links = [
    ['', 'Travel room', Compass, true],
    ['compatibility', 'Compatibility', Heart, room?.profiles?.A && room?.profiles?.B],
    ['recommendations', 'Destinations', MapPinned, room?.profiles?.A && room?.profiles?.B],
    ['itinerary', 'Itinerary', NotebookPen, room?.destinationId],
    ['budget', 'Budget', WalletCards, room?.itinerary],
    ['summary', 'Trip summary', null, room?.itinerary],
  ]
  return (
    <motion.div
      className={`trip-area ${className}`}
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26 }}
    >
      {room && (
        <nav className="trip-navigation" aria-label="Trip navigation">
          <div className="trip-container trip-navigation__inner">
            {links.filter(([, , , available]) => available).map(([path, name, Icon]) => (
              <NavLink end={path === ''} className="trip-nav-link" key={path} to={tripPath(room.id, path)}>
                {Icon && <Icon size={16} aria-hidden="true" />}{name}
              </NavLink>
            ))}
            {room.mode === 'demo' && <span className="trip-demo">Demo room</span>}
          </div>
        </nav>
      )}
      {children}
    </motion.div>
  )
}

export function TripHeading({ eyebrow, title, children, action }) {
  return (
    <header className="trip-heading">
      <div>
        <span className="trip-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {action && <div className="trip-heading__action">{action}</div>}
    </header>
  )
}

export function TripState({ loading, error, retry, children }) {
  if (loading) return (
    <div className="trip-container trip-state" role="status">
      <LoaderCircle className="trip-spin" aria-hidden="true" />
      <span>Preparing your journey…</span>
      <div className="trip-skeleton" aria-hidden="true" />
    </div>
  )
  if (error) return (
    <div className="trip-container trip-state" role="alert">
      <CircleAlert aria-hidden="true" />
      <h2>We couldn’t load this part of your journey.</h2>
      <p>{error.message || error}</p>
      {retry && <button className="trip-button" type="button" onClick={retry}>Try again</button>}
    </div>
  )
  return children
}

export function MissingPreferences({ room }) {
  return (
    <section className="trip-container trip-state">
      <Compass aria-hidden="true" />
      <h1>Two perspectives make the journey.</h1>
      <p>Both travellers need to finish their travel profiles before you can blend your preferences.</p>
      <Link className="trip-button" to={room ? tripPath(room.id) : '/dashboard'}><ArrowLeft size={16} /> Return to your travel room</Link>
    </section>
  )
}

export function MissingDestination({ room }) {
  return (
    <section className="trip-container trip-state">
      <MapPinned aria-hidden="true" />
      <h1>Where will you go together?</h1>
      <p>Agree on one of your destination matches to start planning the days ahead.</p>
      <Link className="trip-button" to={tripPath(room.id, 'recommendations')}>Find a destination <ArrowRight size={16} /></Link>
    </section>
  )
}

export function TripPhoto({ src, alt, className = '', eager = false }) {
  return (
    <img
      className={`trip-photo ${className}`}
      src={src || '/images/hero.webp'}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={(event) => {
        if (event.currentTarget.dataset.fallback) return
        event.currentTarget.dataset.fallback = 'true'
        event.currentTarget.src = '/images/hero.webp'
      }}
    />
  )
}

export function ScoreRing({ value, caption, tone }) {
  const score = Number(value || 0)
  const circumference = 2 * Math.PI * 45
  const reduce = useReducedMotion()
  const [display, setDisplay] = useState(reduce ? score : 0)

  useEffect(() => {
    if (reduce) return
    const count = animate(0, score, { duration: 0.55, onUpdate: setDisplay })
    return () => count.stop()
  }, [score, reduce])

  return (
    <div className={`trip-score-ring ${tone ? `trip-score-ring--${tone}` : ''}`} aria-label={`${caption} ${Math.round(score)} out of 100`}>
      <svg width="108" height="108" viewBox="0 0 108 108" aria-hidden="true">
        <circle cx="54" cy="54" r="45" fill="none" stroke="currentColor" strokeOpacity=".16" strokeWidth="5" />
        <motion.circle
          cx="54" cy="54" r="45" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round"
          transform="rotate(-90 54 54)" strokeDasharray={circumference}
          initial={reduce ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - score / 100) }}
          transition={{ duration: 0.7 }}
        />
      </svg>
      <strong>{Math.round(reduce ? score : display)}<span>%</span></strong>
      <div>{caption}</div>
    </div>
  )
}

export function Meter({ value = 0, tone = 'shared' }) {
  const reduced = useReducedMotion()
  return (
    <div className={`trip-meter trip-meter--${tone}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, Math.max(0, value)))} aria-label="Score out of 100">
      <motion.span initial={reduced ? false : { width: '0%' }} animate={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

export function TagList({ values = [], fallback, tone }) {
  if (!values.length) return fallback ? <p className="trip-muted">{fallback}</p> : null
  return (
    <ul className={`trip-tags ${tone ? `trip-tags--${tone}` : ''}`}>
      {values.map((value) => <li key={value}>{label(value)}</li>)}
    </ul>
  )
}

export function PartnerStatus({ room, presence }) {
  return (
    <ul className="trip-partner-list" aria-label="Travel partners">
      {['A', 'B'].map((slot) => {
        const member = room.slots?.[slot]
        const online = (presence && !Array.isArray(presence) ? presence[slot] : undefined) ?? member?.online
        return (
          <li key={slot}>
            <span className={`trip-avatar trip-avatar--${slot.toLowerCase()}`}>{(room.profiles?.[slot]?.name || member?.name || slot).charAt(0).toUpperCase()}</span>
            <div><strong>{room.profiles?.[slot]?.name || member?.name || `Traveller ${slot}`}</strong><span>{room.mode === 'demo' ? 'Demo traveller' : online ? 'Online' : 'Offline'}</span></div>
          </li>
        )
      })}
    </ul>
  )
}

export function VoteControls({ votes = {}, room, disabled, onVote, compact = false }) {
  return (
    <div className={`trip-votes ${compact ? 'trip-votes--compact' : ''}`}>
      {['A', 'B'].map((slot) => {
        const name = room.profiles?.[slot]?.name || room.slots?.[slot]?.name || `Traveller ${slot}`
        const vote = votes[slot]
        const canVote = room.mode !== 'collaborative' || room.viewerSlot === slot
        return (
          <div className="trip-vote-row" key={slot}>
            <span className={`trip-avatar trip-avatar--${slot.toLowerCase()}`} aria-hidden="true">{name[0]}</span>
            {canVote ? (
              <label><span>{name}</span>
                <select aria-label={`${name}’s vote`} value={vote || ''} disabled={disabled} onChange={(event) => onVote(event.target.value, slot)}>
                  <option value="" disabled>Cast a vote</option>
                  {voteOptions.map(([value, title]) => <option key={value} value={value}>{title}</option>)}
                </select>
              </label>
            ) : <div><span>{name}</span><strong>{voteOptions.find(([value]) => value === vote)?.[1] || 'Awaiting vote'}</strong></div>}
          </div>
        )
      })}
    </div>
  )
}
