import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Download, Printer } from 'lucide-react'
import { TripFrame, TripState, useTripData } from './components.jsx'
import { downloadTripPdf } from './export.js'
import { RouteOverview, SummaryDays, SummaryHero } from './Summary.jsx'

export default function SharedSummary() {
  const { token } = useParams()
  const request = useTripData(`/shared/${encodeURIComponent(token)}`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { destination, itinerary } = request.data || {}

  async function download() {
    setBusy(true)
    setError('')
    try { await downloadTripPdf({ destination, itinerary }) }
    catch (failure) { setError(failure.message || 'Could not download this itinerary.') }
    finally { setBusy(false) }
  }

  return (
    <TripFrame>
      <TripState loading={request.loading} error={request.error} retry={request.retry}>
        {destination && itinerary && (
          <>
            <SummaryHero destination={destination} itinerary={itinerary} shared />
            <div className="trip-container trip-narrow trip-content trip-stack">
              <div className="trip-actions trip-no-print">
                <button type="button" className="trip-button" disabled={busy} onClick={download}><Download size={17} /> {busy ? 'Preparing PDF…' : 'Download itinerary PDF'}</button>
                <button type="button" className="trip-button trip-button--outline" onClick={() => window.print()}><Printer size={17} /> Print trip plan</button>
                <Link className="trip-button trip-button--quiet" to="/start">Plan your own journey</Link>
              </div>
              {error && <p className="trip-notice trip-notice--error" role="alert">{error}</p>}
              <SummaryDays days={itinerary.days} />
              <RouteOverview destination={destination} itinerary={itinerary} />
            </div>
          </>
        )}
      </TripState>
    </TripFrame>
  )
}
