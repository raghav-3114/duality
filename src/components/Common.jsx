import { Component } from 'react'
import { Compass, LoaderCircle, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'

export function Brand({ to = '/', onClick }) {
  return (
    <Link className="brand" to={to} onClick={onClick} aria-label="DouVoyage home">
      <Compass size={30} strokeWidth={1.45} />
      <span>
        Dou<span>Voyage</span>
      </span>
    </Link>
  )
}

export function Photo({ src, alt, eager = false, ...props }) {
  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={(event) => {
        const image = event.currentTarget
        if (!image.dataset.fallback) {
          image.dataset.fallback = 'true'
          image.src = '/images/road.webp'
        }
      }}
      {...props}
    />
  )
}

export function StatusPanel({ title, message, loading, retry }) {
  return (
    <section className="status-panel shell" aria-live="polite">
      {loading ? (
        <>
          <div className="skeleton status-skeleton" />
          <LoaderCircle className="spinner" size={24} />
        </>
      ) : (
        <MapPin size={28} />
      )}
      <h1>{title}</h1>
      {message && <p>{message}</p>}
      {retry && (
        <button type="button" className="button" onClick={retry}>
          Try again
        </button>
      )}
      {!loading && (
        <Link className="text-link" to="/dashboard">
          Go to dashboard
        </Link>
      )}
    </section>
  )
}

export function ButtonBusy({ busy, children, ...props }) {
  return (
    <button {...props} disabled={busy || props.disabled}>
      {busy && <LoaderCircle className="spinner" size={17} aria-hidden="true" />}
      {children}
    </button>
  )
}

export function Reveal({ children, className, ...props }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-28px' }}
      transition={{ duration: 0.55, ease: 'easeOut' }}
      {...props}
    >
      {children}
    </motion.div>
  )
}

export class ErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <StatusPanel
        title="Your journey hit a detour"
        message="Refresh this page to pick up from your last saved step."
        retry={() => window.location.reload()}
      />
    )
  }
}
