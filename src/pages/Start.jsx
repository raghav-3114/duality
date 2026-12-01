import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Compass, FlaskConical, KeyRound, Laptop, Mountain, Users, Waves } from 'lucide-react'
import { ButtonBusy, Photo } from '../components/Common.jsx'
import { useApp } from '../context/AppContext.jsx'
import { api } from '../services/api.js'
import '../styles/planning.css'

export default function Start({ demo = false }) {
  const { user, authLoading, setUser, notify } = useApp()
  const [params] = useSearchParams()
  const invited = params.get('invite') || ''
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const [code, setCode] = useState(invited)
  const [busy, setBusy] = useState('')
  const [issue, setIssue] = useState('')
  const safeReturn = encodeURIComponent(pathname + search)

  async function begin(mode) {
    setBusy(mode)
    setIssue('')
    try {
      if (!user) setUser(await api('/auth/guest', { method: 'POST', body: {} }))
      const room =
        mode === 'join'
          ? await api('/rooms/join', { method: 'POST', body: { code: code.trim() } })
          : await api('/rooms', { method: 'POST', body: { mode } })
      notify(mode === 'join' ? 'You joined the travel room.' : 'Your travel room is ready.')
      navigate(`/rooms/${room.id}`)
    } catch (error) {
      setIssue(error.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="shell flow-page start-page">
      <header className="flow-heading">
        <p className="eyebrow">
          {demo ? <FlaskConical size={16} /> : <Compass size={16} />} {demo ? 'DEMO MODE' : 'TRAVEL TOGETHER'}
        </p>
        <h1>{demo ? 'Two travellers. One demo.' : invited ? 'You’ve been invited.' : 'Start a journey.'}</h1>
        <p>
          {demo
            ? 'Meet two sample travellers and take a trip from first preferences to a downloadable itinerary. You can play both sides.'
            : invited
              ? 'Join your partner’s room to share your travel preferences.'
              : 'Create a room for two, accept an invitation or plan from one device.'}
        </p>
      </header>
      {issue && (
        <p className="form-alert start-alert" role="alert">
          {issue}
        </p>
      )}
      {demo ? (
        <div className="demo-start">
          <div className="demo-start-people">
            <article>
              <Photo src="/images/manali.webp" alt="" />
              <div>
                <span className="eyebrow">
                  <Mountain size={15} /> TRAVELLER A
                </span>
                <h2>The Mountain Explorer</h2>
                <p>Trekking, nature photography and a ₹20,000 budget.</p>
              </div>
            </article>
            <article>
              <Photo src="/images/goa.webp" alt="" />
              <div>
                <span className="eyebrow">
                  <Waves size={15} /> TRAVELLER B
                </span>
                <h2>The Sunset Seeker</h2>
                <p>Spa, local cuisine, sightseeing and a ₹25,000 budget.</p>
              </div>
            </article>
          </div>
          <p className="muted">
            Demo destinations and costs are curated estimates. The demo runs the same recommendation and
            itinerary logic as a regular room.
          </p>
          <ButtonBusy
            type="button"
            className="button"
            busy={busy === 'demo'}
            disabled={authLoading}
            onClick={() => begin('demo')}
          >
            Launch Demo
          </ButtonBusy>
        </div>
      ) : (
        <div className="start-options">
          <article className={`entry-card ${invited ? 'entry-card--secondary' : 'entry-card--featured'}`}>
            <Users size={28} strokeWidth={1.45} />
            <h2>Create a travel room</h2>
            <p>Answer separately, watch your partner’s progress and vote together in real time.</p>
            <ButtonBusy
              type="button"
              className="button"
              busy={busy === 'collaborative'}
              disabled={!!busy || authLoading}
              onClick={() => begin('collaborative')}
            >
              Create Room
            </ButtonBusy>
          </article>
          <article className={`entry-card ${invited ? 'entry-card--featured' : ''}`}>
            <KeyRound size={27} strokeWidth={1.45} />
            <h2>Join your partner</h2>
            <p>Enter the code from your travel partner or open the invitation link they sent.</p>
            <form
              className="join-form"
              onSubmit={(event) => {
                event.preventDefault()
                if (code.trim()) begin('join')
              }}
            >
              <label className="field">
                Room code or invitation token
                <input
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="DV-82C74A"
                  autoComplete="off"
                  maxLength={100}
                  required
                />
              </label>
              <ButtonBusy
                type="submit"
                className="button button--outline"
                busy={busy === 'join'}
                disabled={!!busy || authLoading || !code.trim()}
              >
                Join Room
              </ButtonBusy>
            </form>
          </article>
          <article className="entry-card">
            <Laptop size={28} strokeWidth={1.45} />
            <h2>Plan on one device</h2>
            <p>Switch between the two traveller profiles and fill them in together.</p>
            <ButtonBusy
              type="button"
              className="button button--outline"
              busy={busy === 'local'}
              disabled={!!busy || authLoading}
              onClick={() => begin('local')}
            >
              Start Local Journey
            </ButtonBusy>
          </article>
        </div>
      )}
      <div className="start-aside">
        {user ? (
          <Link className="text-link" to="/dashboard">
            View your dashboard
          </Link>
        ) : (
          <p>
            Already have an account?{' '}
            <Link className="text-link" to={`/signin?next=${safeReturn}`}>
              Sign in
            </Link>
          </p>
        )}
        {demo ? (
          <Link className="text-link" to="/start">
            Start your own journey
          </Link>
        ) : (
          <Link className="text-link" to="/demo">
            Try the full demo
          </Link>
        )}
      </div>
    </section>
  )
}
