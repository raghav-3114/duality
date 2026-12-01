import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Building2,
  Check,
  Compass,
  Copy,
  FlaskConical,
  LogOut,
  MapPin,
  Mountain,
  QrCode,
  Trees,
  Waves,
  X,
} from 'lucide-react'
import { useRoom } from '../context/RoomContext.jsx'
import { useApp } from '../context/AppContext.jsx'
import { api, copyText } from '../services/api.js'
import { roomLink } from '../services/room.js'
import { ButtonBusy } from '../components/Common.jsx'
import { personality } from '../../shared/preferences.js'
import '../styles/planning.css'

function Dialog({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      className="flow-dialog"
      ref={ref}
      aria-labelledby="room-dialog-title"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose()
      }}
    >
      <div>
        <header>
          <h2 id="room-dialog-title">{title}</h2>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog">
            <X size={21} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

function InviteQR({ url, onClose }) {
  const [image, setImage] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let mounted = true
    import('qrcode')
      .then(({ default: qr }) =>
        qr.toDataURL(url, { width: 290, margin: 3, color: { dark: '#102b2a', light: '#fffefa' } }),
      )
      .then((code) => {
        if (mounted) setImage(code)
      })
      .catch(() => {
        if (mounted) setFailed(true)
      })
    return () => {
      mounted = false
    }
  }, [url])
  return (
    <Dialog title="Scan to join" onClose={onClose}>
      <p>Your travel partner can scan this code with their phone or open the invitation link directly.</p>
      {image ? (
        <img className="room-qr" src={image} alt="QR code for the travel room invitation" />
      ) : failed ? (
        <p className="error-text">The QR code couldn’t load.</p>
      ) : (
        <div className="skeleton room-qr" aria-label="Generating QR code" />
      )}
      <label className="field">
        Invitation link
        <input readOnly value={url} onFocus={(event) => event.target.select()} />
      </label>
    </Dialog>
  )
}

const avatarIcons = { mountain: Mountain, coast: Waves, forest: Trees, city: Building2 }

function Traveller({ room, slot, online, avatar }) {
  const record = room.slots[slot]
  const editable = room.mode !== 'collaborative' || slot === room.viewerSlot
  const profile = room.profiles[slot]
  const Icon = avatarIcons[avatar] || (slot === 'A' ? Mountain : Waves)
  const progress = record?.progress || 0
  return (
    <article className={`traveller-card traveller-card--${slot.toLowerCase()}`}>
      <div className="traveller-avatar">
        <Icon size={34} strokeWidth={1.3} />
      </div>
      <p className="eyebrow">
        TRAVELLER {slot}
        {room.mode === 'collaborative' && editable && ' · YOU'}
      </p>
      <h2>{record?.name || 'Your travel partner'}</h2>
      {profile && <p className="traveller-personality">{personality(profile).title}</p>}
      <span className="travel-presence">
        <i className={online ? 'online' : ''} />
        {!record
          ? 'Waiting to join'
          : room.mode !== 'collaborative'
            ? 'On this device'
            : online
              ? 'Online'
              : 'Offline'}
      </span>
      <div className="traveller-progress">
        <span>
          {record?.completed ? 'Questionnaire complete' : 'Questionnaire progress'}{' '}
          <strong>{progress}%</strong>
        </span>
        <div
          role="progressbar"
          aria-label={`Traveller ${slot} questionnaire`}
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <motion.i initial={{ width: 0 }} animate={{ width: `${progress}%` }} />
        </div>
      </div>
      {editable && (
        <Link className="button button--outline" to={`/rooms/${room.id}/questionnaire/${slot}`}>
          {record?.completed
            ? 'View Travel Profile'
            : progress
              ? 'Resume Questionnaire'
              : 'Start Questionnaire'}
        </Link>
      )}
    </article>
  )
}

export default function WaitingRoom() {
  const { room, connected, presence, updateRoom } = useRoom()
  const { notify, user } = useApp()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState('')
  const [busy, setBusy] = useState('')
  const [issue, setIssue] = useState('')
  const ready = room.slots.A?.completed && room.slots.B?.completed
  const invite = `${window.location.origin}/start?invite=${encodeURIComponent(room.inviteToken)}`
  const sameDevice = room.mode !== 'collaborative'

  async function copy(value, label) {
    try {
      await copyText(value)
      notify(`${label} copied.`)
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  async function leave() {
    setBusy('leave')
    setIssue('')
    try {
      await api(`/rooms/${room.id}/leave`, { method: 'POST', body: {} })
      notify('You left the travel room.')
      navigate('/dashboard')
    } catch (error) {
      setIssue(error.message)
    } finally {
      setBusy('')
    }
  }

  async function continueJourney() {
    setBusy('continue')
    setIssue('')
    try {
      if (room.stage === 'room') {
        const updated = await api(`/rooms/${room.id}/stage`, {
          method: 'PATCH',
          body: { stage: 'compatibility' },
        })
        updateRoom(updated)
        navigate(roomLink(updated))
      } else navigate(roomLink(room))
    } catch (error) {
      setIssue(error.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="shell flow-page room-page">
      <div className="room-topline">
        <Link className="text-link" to="/dashboard">
          Your Dashboard
        </Link>
        {!sameDevice && (
          <span className="travel-presence">
            <i className={connected ? 'online' : ''} />
            {connected ? 'Live connection' : 'Reconnecting'}
          </span>
        )}
      </div>
      <header className="flow-heading centered">
        <p className="eyebrow">
          {room.mode === 'demo' ? <FlaskConical size={16} /> : <Compass size={16} />}{' '}
          {room.mode === 'demo' ? 'DEMO MODE' : sameDevice ? 'ONE-DEVICE PLANNING' : 'PRIVATE TRAVEL ROOM'}
        </p>
        <h1>{room.mode === 'demo' ? 'Meet your sample travellers.' : 'Your journey starts here.'}</h1>
        <p>
          {ready
            ? 'Both travel profiles are ready. See where your interests meet.'
            : sameDevice
              ? 'Fill in one profile for each traveller, then blend the two sets of preferences.'
              : 'Invite your partner and complete your travel preferences to unlock the next step.'}
        </p>
      </header>
      <div className="traveller-pair">
        <Traveller
          room={room}
          slot="A"
          online={presence?.A ?? room.slots.A?.online}
          avatar={room.viewerSlot === 'A' ? user?.avatar : undefined}
        />
        <div className="traveller-bridge" aria-hidden="true">
          <motion.i initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.65 }} />
          <span>{ready ? <Check size={22} /> : <Compass size={23} />}</span>
          <motion.i initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.65 }} />
        </div>
        <Traveller
          room={room}
          slot="B"
          online={presence?.B ?? room.slots.B?.online}
          avatar={room.viewerSlot === 'B' ? user?.avatar : undefined}
        />
      </div>
      {!sameDevice && (
        <section className="room-invite" aria-labelledby="invite-title">
          <div>
            <p className="eyebrow" id="invite-title">
              ROOM CODE
            </p>
            <button type="button" className="room-code" onClick={() => copy(room.code, 'Room code')}>
              {room.code} <Copy size={18} />
            </button>
          </div>
          <div className="room-invite-actions">
            <button
              type="button"
              className="button button--outline"
              onClick={() => copy(invite, 'Invitation link')}
            >
              <Copy size={16} /> Copy Invitation
            </button>
            <button type="button" className="button button--outline" onClick={() => setDialog('qr')}>
              <QrCode size={17} /> Show QR Code
            </button>
          </div>
        </section>
      )}
      {issue && dialog !== 'leave' && (
        <p className="form-alert" role="alert">
          {issue}
        </p>
      )}
      <div className="room-bottom">
        <p className="muted">
          {ready
            ? 'Your next stop is the compatibility report.'
            : 'Continue when both travellers have submitted their answers.'}
        </p>
        <ButtonBusy
          className="button"
          type="button"
          busy={busy === 'continue'}
          disabled={!ready || !!busy}
          onClick={continueJourney}
        >
          <MapPin size={17} /> {room.destinationId ? 'Resume Journey' : 'Continue to Compatibility'}
        </ButtonBusy>
      </div>
      <button
        className="room-leave text-link"
        type="button"
        onClick={() => {
          setIssue('')
          setDialog('leave')
        }}
      >
        <LogOut size={16} /> Leave Room
      </button>
      {dialog === 'qr' && <InviteQR url={invite} onClose={() => setDialog('')} />}
      {dialog === 'leave' && (
        <Dialog title="Leave this room?" onClose={() => setDialog('')}>
          <p>
            {sameDevice
              ? 'Leaving removes this one-device journey from your dashboard.'
              : 'Leaving ends your participation in this planning room.'}
          </p>
          {issue && (
            <p className="form-alert" role="alert">
              {issue}
            </p>
          )}
          <div className="dialog-actions">
            <button className="button button--outline" type="button" onClick={() => setDialog('')}>
              Stay in Room
            </button>
            <ButtonBusy className="button" type="button" busy={busy === 'leave'} onClick={leave}>
              Leave Room
            </ButtonBusy>
          </div>
        </Dialog>
      )}
    </section>
  )
}
