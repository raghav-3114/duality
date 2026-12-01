import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CalendarDays, Compass, FolderHeart, Mail, Mountain, Settings, Users } from 'lucide-react'
import { api } from '../services/api.js'
import { dateLabel, roomLink } from '../services/room.js'
import { ButtonBusy, Photo } from '../components/Common.jsx'
import { useApp } from '../context/AppContext.jsx'
import { findDestination } from '../../shared/destinations.js'
import '../styles/planning.css'

const fallback = '/images/road.webp'

function destinationImage(destination) {
  const image = destination?.images?.[0] || destination?.image || fallback
  return typeof image === 'string' ? image : image.url
}

function TripCard({ room }) {
  const selected = findDestination(room.destinationId)
  const roomDate = room.profiles.A?.departureDate || room.profiles.B?.departureDate
  const name = selected?.name || room.name || 'Two-traveller journey'
  return (
    <article className="dashboard-trip">
      <Photo src={destinationImage(selected)} alt={selected ? `Landscape in ${selected.name}` : ''} />
      <div>
        <p className="eyebrow">
          {room.mode === 'demo' ? 'DEMO JOURNEY' : room.savedAt ? 'SAVED JOURNEY' : 'IN PROGRESS'}
        </p>
        <h3>{name}</h3>
        <p className="muted">
          <CalendarDays size={15} /> {dateLabel(roomDate)}
        </p>
        <p className="muted">
          <Users size={15} /> {room.slots.A?.name || 'Traveller A'} ·{' '}
          {room.slots.B?.name || 'Waiting for a partner'}
        </p>
        <Link className="button button--outline button--small" to={roomLink(room)}>
          Resume Journey
        </Link>
      </div>
    </article>
  )
}

function RoomCollection({ rooms, heading, empty }) {
  return (
    <section className="dashboard-group">
      <h2>{heading}</h2>
      {rooms.length ? (
        <div className="dashboard-cards">
          {rooms.map((room) => (
            <TripCard key={room.id} room={room} />
          ))}
        </div>
      ) : (
        <div className="empty-note">
          <Compass size={23} />
          <p>{empty}</p>
        </div>
      )}
    </section>
  )
}

function SettingsPage() {
  const { user, setUser, notify } = useApp()
  const [name, setName] = useState(user.name)
  const [avatar, setAvatar] = useState(user.avatar || '')
  const [busy, setBusy] = useState('')
  const [issue, setIssue] = useState('')
  const choices = [
    ['', 'Default compass'],
    ['mountain', 'Mountain'],
    ['coast', 'Coast'],
    ['forest', 'Forest'],
    ['city', 'City'],
  ]

  async function save(event) {
    event.preventDefault()
    setIssue('')
    setBusy('save')
    try {
      setUser(await api('/auth/profile', { method: 'PATCH', body: { name: name.trim(), avatar } }))
      notify('Your profile was updated.')
    } catch (error) {
      setIssue(error.message)
    } finally {
      setBusy('')
    }
  }

  async function signOut() {
    setIssue('')
    setBusy('logout')
    try {
      await api('/auth/logout', { method: 'POST', body: {} })
      window.location.replace('/')
    } catch (error) {
      setIssue(error.message)
      setBusy('')
    }
  }

  return (
    <section className="shell flow-page">
      <Link className="text-link back-link" to="/dashboard">
        Back to Dashboard
      </Link>
      <header className="flow-heading">
        <p className="eyebrow">
          <Settings size={16} /> ACCOUNT SETTINGS
        </p>
        <h1>Your travel profile.</h1>
        <p>Manage how your travel partner sees you in a room.</p>
      </header>
      <div className="settings-card">
        <form className="flow-form" onSubmit={save}>
          <label className="field">
            Display name
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} required />
          </label>
          {!user.isGuest && (
            <div className="field">
              Sign-in email<p className="muted">{user.email}</p>
            </div>
          )}
          <label className="field">
            Avatar
            <select value={avatar} onChange={(event) => setAvatar(event.target.value)}>
              {choices.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {issue && (
            <p className="form-alert" role="alert">
              {issue}
            </p>
          )}
          <ButtonBusy
            className="button"
            type="submit"
            busy={busy === 'save'}
            disabled={!!busy || !name.trim()}
          >
            Save Profile
          </ButtonBusy>
        </form>
        <div className="settings-actions">
          {user.isGuest ? (
            <Link className="text-link" to="/signup">
              Create an account and keep your journeys
            </Link>
          ) : (
            <Link className="text-link" to="/forgot-password">
              Reset your password
            </Link>
          )}
          <ButtonBusy
            className="button button--outline"
            type="button"
            busy={busy === 'logout'}
            disabled={!!busy}
            onClick={signOut}
          >
            Sign Out
          </ButtonBusy>
        </div>
      </div>
    </section>
  )
}

function Journeys() {
  const { user } = useApp()
  const [params] = useSearchParams()
  const invited = params.get('invite')
  const [rooms, setRooms] = useState(null)
  const [issue, setIssue] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    api('/rooms', { signal: controller.signal })
      .then((result) => {
        setIssue('')
        setRooms(result)
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setIssue(error.message)
      })
    return () => controller.abort()
  }, [retry])
  const today = new Date().toLocaleDateString('en-CA')
  const saved = (rooms || []).filter((room) => room.savedAt)
  const openingDate = (room) => room.profiles.A?.departureDate || room.profiles.B?.departureDate || ''
  const upcoming = saved.filter((room) => openingDate(room) >= today)
  const history = saved.filter((room) => !upcoming.includes(room))
  const active = (rooms || []).filter((room) => !room.savedAt)
  const savedPlaces = (user.savedDestinations || []).map(findDestination).filter(Boolean)
  const title = typeof user.personality === 'string' ? user.personality : user.personality?.title

  return (
    <section className="shell flow-page">
      <header className="flow-heading dashboard-heading">
        <div>
          <p className="eyebrow">
            <Compass size={16} /> YOUR TRAVEL DESK
          </p>
          <h1>Welcome, {user.name}.</h1>
          <p>Pick up a plan or find a new place to go together.</p>
        </div>
        <div className="dashboard-actions">
          <Link className="button" to="/start">
            Start a Journey
          </Link>
          <Link className="button button--outline" to="/settings">
            <Settings size={17} /> Account Settings
          </Link>
        </div>
      </header>
      {user.isGuest && (
        <div className="dashboard-guest">
          <p>You’re planning as a guest. Create an account to open the same journeys from another device.</p>
          <Link className="text-link" to="/signup">
            Create an Account
          </Link>
        </div>
      )}
      <div className="dashboard-sidecards">
        <article>
          <Mountain size={23} />
          <div>
            <h2>Travel personality</h2>
            <p className="muted">
              {title || 'Complete a questionnaire to discover your travel personality.'}
            </p>
          </div>
        </article>
        <article>
          <Mail size={22} />
          <div>
            <h2>Pending invitations</h2>
            {invited ? (
              <Link className="text-link" to={`/start?invite=${encodeURIComponent(invited)}`}>
                Review your invitation
              </Link>
            ) : (
              <p className="muted">
                Open an invitation from your travel partner or{' '}
                <Link className="text-link" to="/start">
                  join with a room code
                </Link>
                .
              </p>
            )}
          </div>
        </article>
      </div>
      {issue ? (
        <div className="form-alert">
          <p>{issue}</p>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setIssue('')
              setRetry((value) => value + 1)
            }}
          >
            Try again
          </button>
        </div>
      ) : !rooms ? (
        <div className="skeleton dashboard-skeleton" aria-label="Loading journeys" />
      ) : (
        <>
          <RoomCollection
            rooms={active}
            heading="Active rooms"
            empty="Your unfinished journeys will appear here."
          />
          <RoomCollection
            rooms={upcoming}
            heading="Upcoming trips"
            empty="Your saved future trips will appear here."
          />
          <RoomCollection
            rooms={history}
            heading="Previously planned trips"
            empty="Trips you save without a future departure will stay here."
          />
        </>
      )}
      <section className="dashboard-group">
        <h2>Saved destinations</h2>
        {savedPlaces.length ? (
          <div className="saved-places">
            {savedPlaces.map((place) => (
              <Link key={place.id} to={`/destinations/${place.id}`}>
                <Photo src={destinationImage(place)} alt="" />
                <span>{place.name}</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="empty-note">
            <FolderHeart size={22} />
            <p>Save places from the destination details page to find them here.</p>
            <Link to="/#discover" className="text-link">
              Discover Destinations
            </Link>
          </div>
        )}
      </section>
    </section>
  )
}

export default function Dashboard({ settings = false }) {
  return settings ? <SettingsPage /> : <Journeys />
}
