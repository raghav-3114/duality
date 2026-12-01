import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail, Shield } from 'lucide-react'
import { ButtonBusy } from '../components/Common.jsx'
import Footer from '../components/Footer.jsx'
import { useApp } from '../context/AppContext.jsx'
import { api } from '../services/api.js'
import '../styles/planning.css'

function Contact() {
  const { user } = useApp()
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  const contact = import.meta.env.VITE_CONTACT_EMAIL

  async function submit(event) {
    event.preventDefault()
    setIssue('')
    setBusy(true)
    try {
      await api('/contact', { method: 'POST', body: Object.fromEntries(new FormData(event.currentTarget)) })
      setSent(true)
    } catch (error) {
      setIssue(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className="shell flow-page">
        <header className="flow-heading">
          <p className="eyebrow">
            <Mail size={16} /> CONTACT
          </p>
          <h1>Get in touch.</h1>
          <p>Ask about a planning issue, report a problem or share an idea for DouVoyage.</p>
        </header>
        {contact && (
          <p className="contact-address">
            Email{' '}
            <a className="text-link" href={`mailto:${contact}`}>
              {contact}
            </a>
          </p>
        )}
        {sent ? (
          <p className="auth-result settings-card" role="status">
            Your message was received.
          </p>
        ) : (
          <form className="settings-card flow-form" onSubmit={submit}>
            <label className="field">
              Name
              <input
                name="name"
                type="text"
                autoComplete="name"
                defaultValue={user?.name || ''}
                required
                maxLength={64}
              />
            </label>
            <label className="field">
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                defaultValue={user?.email || ''}
                required
                maxLength={254}
              />
            </label>
            <label className="field">
              Message
              <textarea name="message" required minLength={5} maxLength={3000} />
            </label>
            {issue && (
              <p className="form-alert" role="alert">
                {issue}
              </p>
            )}
            <ButtonBusy className="button" type="submit" busy={busy}>
              Send Message
            </ButtonBusy>
          </form>
        )}
      </section>
      <Footer />
    </>
  )
}

function Privacy() {
  return (
    <>
      <section className="shell flow-page legal-page">
        <header className="flow-heading">
          <p className="eyebrow">
            <Shield size={16} /> PRIVACY POLICY
          </p>
          <h1>Your travel data.</h1>
          <p>How DouVoyage uses the information you enter while planning a trip.</p>
        </header>
        <article>
          <h2>Accounts and guest sessions</h2>
          <p>
            DouVoyage stores account details, such as your display name and sign-in email, and uses a session
            cookie to keep you signed in. Draft questionnaires and your theme choice can also be saved on your
            device.
          </p>
        </article>
        <article>
          <h2>Your travel room</h2>
          <p>
            Submitted preferences, the itinerary, votes and budget details are visible to the two participants
            in a private room. An invitation link or code lets someone claim the open partner spot, so share
            it with the person you intend to travel with.
          </p>
        </article>
        <article>
          <h2>Public trip links</h2>
          <p>
            Sharing a trip creates a link anyone with that link can open. The shared view includes the
            destination and scheduled activities. It omits personal preferences, private budgets, account
            details and votes.
          </p>
        </article>
        <article>
          <h2>External services</h2>
          <p>
            Maps request tiles from the map provider. If the site operator configures Gemini, travel
            descriptions you ask DouVoyage to interpret and selected trip-planning data can be sent to that
            provider to generate suggestions.
          </p>
        </article>
        <article>
          <h2>Questions or requests</h2>
          <p>
            Use{' '}
            <Link className="text-link" to="/contact">
              Contact
            </Link>{' '}
            for questions about your information.
          </p>
        </article>
      </section>
      <Footer />
    </>
  )
}

export default function Info({ page }) {
  return page === 'contact' ? <Contact /> : <Privacy />
}
