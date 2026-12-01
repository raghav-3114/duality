import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { label } from './components.jsx'

const tileUrl = import.meta.env.VITE_MAP_TILES_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const attribution = import.meta.env.VITE_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const routingService = import.meta.env.VITE_ROUTING_API_URL?.replace(/\/$/, '')
const stepColors = ['#087f70', '#ae5632', '#3a6595', '#7b568a', '#966809', '#3a6c3c']
const mapKey = ['destination', 'accommodation', 'restaurant', 'activity']
const routeColor = (day) => stepColors[((day || 1) - 1) % stepColors.length]
const hasCoordinates = (point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)

function classify(category = '') {
  if (/food|restaurant|cuisine|meal|dining/.test(category)) return 'restaurant'
  if (/stay|hotel|accommodation/.test(category)) return 'accommodation'
  return 'activity'
}

function pointsFor(destination, days = []) {
  const destinationPoint = { id: 'destination', name: destination.name, coordinates: destination.coordinates, type: 'destination' }
  const lodging = (destination.accommodation || []).flatMap((option, index) =>
    typeof option === 'object' && hasCoordinates(option.coordinates) ? [{ ...option, type: 'accommodation', id: `stay-${index}` }] : [])
  const visits = days.length
    ? days.flatMap((day) => day.activities.map((activity) => ({ ...activity, day: day.number })))
    : destination.activities || []
  return [
    destinationPoint,
    ...lodging,
    ...visits.filter((activity) => hasCoordinates(activity.coordinates)).map((activity) => ({ ...activity, type: classify(activity.category) })),
  ]
}

function Viewport({ points, selected }) {
  const map = useMap()
  const firstFit = useRef(true)
  const key = points.map(({ coordinates }) => coordinates.join(',')).join('|')
  const position = selected ? selected.coordinates.join(',') : ''
  const selectedRef = useRef(selected)
  const visibleRef = useRef(points)
  selectedRef.current = selected
  visibleRef.current = points

  useEffect(() => {
    const mapElement = map.getContainer()
    const observer = new ResizeObserver(() => map.invalidateSize({ debounceMoveend: true }))
    observer.observe(mapElement)
    return () => observer.disconnect()
  }, [map])

  useEffect(() => {
    const selection = selectedRef.current
    if (selection) {
      const zoom = Math.max(map.getZoom(), 13)
      map.setView(selection.coordinates, zoom, { animate: false })
      return
    }
    const visible = visibleRef.current
    if (visible.length > 1) map.fitBounds(visible.map((point) => point.coordinates), { padding: [28, 28], maxZoom: 13, animate: false })
    else if (visible.length === 1 && firstFit.current) map.setView(visible[0].coordinates, 12)
    firstFit.current = false
  }, [map, key, position])

  return null
}

function VisitMarker({ point, selected, onSelect }) {
  const marker = useRef(null)
  const icon = useMemo(() => {
    const abbreviation = { destination: 'D', accommodation: 'H', restaurant: 'F', activity: '•' }[point.type]
    const badge = point.type === 'activity' && point.day ? point.day : abbreviation
    const color = point.type === 'destination' ? '#102b2a' : routeColor(point.day)
    return L.divIcon({
      className: 'trip-leaflet-icon',
      html: `<span class="trip-map-pin ${selected ? 'is-selected' : ''}" style="background:${color}">${badge}</span>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      popupAnchor: [0, -14],
    })
  }, [point.type, point.day, selected])

  useEffect(() => {
    if (selected) marker.current?.openPopup()
  }, [selected])

  return (
    <Marker
      position={point.coordinates} icon={icon} ref={marker}
      title={point.name} alt={point.name}
      eventHandlers={{ click: () => onSelect?.(point.id, point.day) }}
    >
      <Popup>
        <h3>{point.name}</h3>
        {point.day && <p>Day {point.day}{point.startTime ? ` · ${point.startTime}` : ''}</p>}
        {point.location && <p>{point.location}</p>}
        {point.category && <p>{label(point.category)}</p>}
        {onSelect && point.day && <button className="trip-button trip-button--compact" type="button" onClick={() => onSelect(point.id, point.day, true)}>Show in itinerary</button>}
      </Popup>
    </Marker>
  )
}

export default function JourneyMap({ destination, days = [], dayNumber, activeId, onSelect }) {
  const [shown, setShown] = useState(mapKey)
  const [tileError, setTileError] = useState(false)
  const [dayFilter, setDayFilter] = useState(0)
  const [routing, setRouting] = useState({})
  const [routingKey, setRoutingKey] = useState('')
  const selectedDay = dayNumber || dayFilter
  const allPoints = useMemo(() => pointsFor(destination, days), [destination, days])
  const availableTypes = mapKey.filter((type) => allPoints.some((point) => point.type === type))
  const points = allPoints.filter((point) => hasCoordinates(point.coordinates) && (
    point.id === activeId || (shown.includes(point.type) && (!selectedDay || !point.day || point.day === selectedDay))))
  const routeDays = days.filter((day) => (!selectedDay || day.number === selectedDay))
  const routes = routeDays.map((day) => ({ day: day.number, coordinates: points.filter((point) => point.day === day.number).map((point) => point.coordinates) }))
    .filter((entry) => entry.coordinates.length > 1)
    .map((route) => ({ ...route, key: `${route.day}-${route.coordinates.map((point) => point.join(',')).join(';')}` }))
  const availableRoute = selectedDay ? routes[0] : null
  const currentRoute = routing[availableRoute?.key]
  const showsIllustration = routes.some((route) => !routing[route.key]?.positions)

  if (!hasCoordinates(destination.coordinates)) return <p className="trip-muted">A map location is unavailable for this destination.</p>

  async function traceRoute() {
    if (!availableRoute || !routingService) return
    const { key, coordinates } = availableRoute
    setRoutingKey(key)
    const waypoints = coordinates.map(([lat, lng]) => `${lng},${lat}`).join(';')
    try {
      const response = await fetch(`${routingService}/route/v1/driving/${waypoints}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(6500) })
      const payload = await response.json()
      const result = payload.routes?.[0]
      const locations = result?.geometry?.coordinates
      if (!response.ok || payload.code !== 'Ok' || !Array.isArray(locations) || locations.length < 2 || !locations.every(hasCoordinates)) {
        throw new Error('A road route could not be calculated.')
      }
      const positions = locations.map(([lng, lat]) => [lat, lng])
      setRouting((current) => ({ ...current, [key]: { positions, distance: result.distance, duration: result.duration } }))
    } catch {
      setRouting((current) => ({ ...current, [key]: { error: true } }))
    } finally {
      setRoutingKey('')
    }
  }

  function toggle(type) {
    setShown((list) => list.includes(type) ? list.filter((item) => item !== type) : [...list, type])
  }

  return (
    <div className="trip-map">
      <MapContainer center={destination.coordinates} zoom={12} scrollWheelZoom={false}>
        <TileLayer url={tileUrl} attribution={attribution} eventHandlers={{ tileerror: () => setTileError(true) }} />
        <Viewport points={points} selected={points.find((point) => point.id === activeId)} />
        {points.map((point) => <VisitMarker key={point.id} point={point} selected={activeId === point.id} onSelect={onSelect} />)}
        {routes.map(({ day, coordinates, key }) => <Polyline key={day} positions={routing[key]?.positions || coordinates}
          pathOptions={{ color: routeColor(day), dashArray: routing[key]?.positions ? null : '5 8', weight: 3 }} />)}
      </MapContainer>
      {(availableTypes.length > 1 || (!dayNumber && days.length > 1)) && (
        <div className="trip-map-filters trip-no-print" aria-label="Map filters">
          {availableTypes.map((type) => (
            <button className={`trip-button trip-button--compact ${shown.includes(type) ? '' : 'trip-button--outline'}`} type="button"
              key={type} aria-pressed={shown.includes(type)} onClick={() => toggle(type)}>
              {{ destination: 'Destination', accommodation: 'Stays', restaurant: 'Food', activity: 'Activities' }[type]}
            </button>
          ))}
          {!dayNumber && days.length > 1 && (
            <label className="trip-field"><span>Map day</span>
              <select value={dayFilter} onChange={(event) => setDayFilter(Number(event.target.value))}>
                <option value="0">All days</option>
                {days.map((day) => <option key={day.number} value={day.number}>Day {day.number}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {routingService && availableRoute && !currentRoute?.positions && (
        <button className="trip-button trip-button--outline trip-button--compact trip-no-print" type="button" disabled={Boolean(routingKey)} onClick={traceRoute}>
          {routingKey === availableRoute.key ? 'Calculating road route…' : currentRoute?.error ? 'Retry road route' : 'Show driving route'}
        </button>
      )}
      {currentRoute?.error && <p className="trip-small trip-muted" role="status">The routing provider could not return a driving route for these stops.</p>}
      {currentRoute?.positions && <p className="trip-small trip-muted">Estimated driving route · {(currentRoute.distance / 1000).toFixed(1)} km · {Math.round(currentRoute.duration / 60)} min · Powered by OSRM.</p>}
      <p className="trip-small trip-muted">{showsIllustration ? 'Dotted lines show the planned visit order as illustrative straight-line links.' : 'Pins show locations from the curated catalogue.'} <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Report a map issue</a></p>
      {tileError && <p className="trip-small trip-muted" role="status">Some basemap tiles could not load. Curated pins and itinerary links remain visible.</p>}
    </div>
  )
}
