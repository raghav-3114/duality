import { Compass, Mail, Share2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { copyText } from '../services/api.js'
import { Brand } from './Common.jsx'
import { siteLinks } from './Header.jsx'

export default function Footer() {
  const { notify } = useApp()
  async function share() {
    const url = window.location.origin
    try {
      if (navigator.share)
        await navigator.share({ title: 'DouVoyage', text: 'Different Dreams. One Destination.', url })
      else {
        await copyText(url)
        notify('DouVoyage link copied.')
      }
    } catch (error) {
      if (error.name !== 'AbortError') notify(error.message, 'error')
    }
  }
  return (
    <footer className="site-footer">
      <div className="shell footer-main">
        <div>
          <Brand />
          <p>
            Two Travellers. Different Dreams.
            <br />
            One Perfect Journey.
          </p>
        </div>
        <nav aria-label="Explore DouVoyage">
          <span>Explore</span>
          {siteLinks.map(([label, to]) => (
            <Link key={to} to={to}>
              {label}
            </Link>
          ))}
        </nav>
        <nav aria-label="DouVoyage support">
          <span>Get in touch</span>
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/demo">Try the demo</Link>
        </nav>
        <div className="footer-social">
          <span>Pass it on</span>
          <div>
            <button type="button" className="icon-button" aria-label="Share DouVoyage" onClick={share}>
              <Share2 size={18} />
            </button>
            <a
              className="icon-button"
              aria-label="Share DouVoyage by email"
              href={`mailto:?subject=Plan%20a%20trip%20with%20DouVoyage&body=${encodeURIComponent(window.location.origin)}`}
            >
              <Mail size={18} />
            </a>
          </div>
        </div>
      </div>
      <div className="shell footer-base">
        <span>© {new Date().getFullYear()} DouVoyage</span>
        <span>
          <Compass size={14} /> Made for two travellers
        </span>
      </div>
    </footer>
  )
}
