import { useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Compass, Heart, Sparkles } from 'lucide-react'
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from 'recharts'
import { useRoom } from '../context/RoomContext.jsx'
import {
  dateLabel, label, Meter, MissingPreferences, money, ScoreRing, TagList,
  TripFrame, TripHeading, TripPhoto, TripState, tripPath, useTripAction, useTripData,
} from './components.jsx'

function PersonalityCard({ profile, slot }) {
  const personality = profile.personality
  const isA = slot === 'A'
  const photograph = profile.categories?.includes('Mountains') ? '/images/manali.webp'
    : profile.categories?.includes('Beaches') ? '/images/goa.webp' : '/images/kerala.webp'
  return (
    <article className="trip-personality">
      <div className="trip-personality__image"><TripPhoto src={photograph} alt="" /></div>
      <div className="trip-personality__body">
        <div><span className={`trip-avatar trip-avatar--${slot.toLowerCase()}`}>{profile.name?.charAt(0) || slot}</span><strong>{profile.name || `Traveller ${slot}`}</strong></div>
        <h3>{personality.title}</h3>
        <p className="trip-muted trip-small">{label(personality.energy)} energy · {label(personality.style)}</p>
        <TagList values={personality.experiences} tone={isA ? 'a' : 'b'} />
        {personality.environments?.length > 0 && <p className="trip-small">Drawn to {personality.environments.map(label).join(', ')}.</p>}
      </div>
    </article>
  )
}

function Blending({ room }) {
  const reduceMotion = useReducedMotion()
  return (
    <section className="trip-container trip-state" role="status">
      <Sparkles aria-hidden="true" />
      <div className="trip-blending" aria-hidden="true">
        <motion.span initial={reduceMotion ? false : { x: -38, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="trip-avatar trip-avatar--a">{room.profiles.A.name?.[0] || 'A'}</motion.span>
        <motion.svg viewBox="0 0 88 28" width="88" height="28">
          <motion.path d="M1 14C16 14 17 2 32 2C46 2 40 25 56 25C72 25 72 14 87 14" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" initial={reduceMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} />
        </motion.svg>
        <motion.span initial={reduceMotion ? false : { x: 38, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="trip-avatar trip-avatar--b">{room.profiles.B.name?.[0] || 'B'}</motion.span>
      </div>
      <h1>Finding the middle ground.</h1>
      <p>Comparing preferences, finding shared interests and balancing your budgets.</p>
      <div className="trip-skeleton" aria-hidden="true" />
    </section>
  )
}

function RadarPanel({ report }) {
  const names = report.profiles.map((profile, index) => profile.name || `Traveller ${index ? 'B' : 'A'}`)
  return (
    <section className="trip-panel">
      <h2>Travel style at a glance</h2>
      <div className="trip-accessible-chart" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={report.radar} outerRadius="66%" margin={{ top: 12, right: 27, bottom: 12, left: 27 }}>
            <PolarGrid />
            <PolarAngleAxis dataKey="label" tick={{ fontSize: 11 }} />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            <Radar name={names[0]} dataKey="a" fill="#d48664" stroke="#be6746" fillOpacity={0.23} isAnimationActive={false} />
            <Radar name={names[1]} dataKey="b" fill="#087f70" stroke="#087f70" fillOpacity={0.22} isAnimationActive={false} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      <details>
        <summary>Read preference values</summary>
        <div className="trip-table-wrap">
          <table className="trip-table">
            <thead><tr><th scope="col">Preference</th><th scope="col">{names[0]}</th><th scope="col">{names[1]}</th></tr></thead>
            <tbody>{report.radar.map(({ label: axis, a, b }) => <tr key={axis}><th scope="row">{axis}</th><td>{Math.round(a)} / 100</td><td>{Math.round(b)} / 100</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  )
}

export default function Compatibility() {
  const { room, loading, error, refresh, updateRoom } = useRoom()
  const navigate = useNavigate()
  const action = useTripAction(updateRoom)
  const ready = Boolean(room?.profiles?.A && room?.profiles?.B)
  const reportRequest = useTripData(ready ? `/rooms/${room.id}/compatibility` : null, room?.preferencesVersion)
  const report = reportRequest.data

  async function continueJourney() {
    if (room.stage === 'compatibility') {
      const result = await action.run('continue', `/rooms/${room.id}/stage`, { method: 'PATCH', body: { stage: 'recommendations' } })
      if (!result) return
    }
    navigate(tripPath(room.id, 'recommendations'))
  }

  return (
    <TripFrame room={room}>
      <TripState loading={!room && loading} error={!room && error} retry={refresh}>
        {!ready ? <MissingPreferences room={room} /> : !report && reportRequest.loading ? <Blending room={room} /> : (
          <TripState error={reportRequest.error} retry={reportRequest.retry}>
            {report && (
              <div className="trip-container trip-content">
                <TripHeading eyebrow="Your compatibility report" title="Two styles, one journey." action={
                  <button type="button" className="trip-button" onClick={continueJourney} disabled={Boolean(action.pending)}>Find your destinations <ArrowRight size={16} /></button>
                }>
                  {report.explanation}
                </TripHeading>
                {action.error && <p className="trip-notice trip-notice--error" role="alert">{action.error}</p>}
                <div className="trip-stack">
                  <div className="trip-report-lead">
                    <section className="trip-panel trip-panel--dark">
                      <Heart aria-hidden="true" size={22} />
                      <h2>How you travel together</h2>
                      <ScoreRing value={report.score} caption="Preference overlap" />
                      <p className="trip-muted trip-small">An estimate based on your submitted preferences.</p>
                    </section>
                    <RadarPanel report={report} />
                  </div>
                  <div className="trip-personalities">
                    {report.profiles.map((profile, index) => <PersonalityCard key={index} profile={profile} slot={index ? 'B' : 'A'} />)}
                  </div>
                  <div className="trip-grid-2">
                    <section className="trip-panel">
                      <h2>Where you overlap</h2>
                      <div className="trip-venn" aria-label="Interests unique to each traveller and interests they share">
                        <span>{report.profiles[0].name || 'Traveller A'}</span><span>Shared</span><span>{report.profiles[1].name || 'Traveller B'}</span>
                      </div>
                      <h3>Shared interests</h3>
                      <TagList values={report.shared} fallback="Your profiles point to different interests." />
                      <h3>Common activities</h3>
                      <TagList values={report.commonActivities} fallback="Discover new activities together." />
                      <h3>Contrasting interests</h3>
                      <div className="trip-grid-2">
                        <div><p className="trip-small"><strong>{report.profiles[0].name}</strong></p><TagList values={report.contrasts.a} tone="a" fallback="No additional preferences." /></div>
                        <div><p className="trip-small"><strong>{report.profiles[1].name}</strong></p><TagList values={report.contrasts.b} tone="b" fallback="No additional preferences." /></div>
                      </div>
                    </section>
                    <section className="trip-panel">
                      <h2>Practical preferences</h2>
                      {[
                        ['Budget compatibility', report.budget.score, money(report.budget.a, report.budget.currency), money(report.budget.b, report.budget.currency)],
                        ['Travel pace', report.pace.score, label(report.pace.a), label(report.pace.b)],
                        ['Climate preferences', report.climate.score, label(report.climate.a), label(report.climate.b)],
                      ].map(([title, value, a, b]) => (
                        <div className="trip-compare-pair" key={title}>
                          <div><strong>{title}</strong><span className="trip-muted trip-small">{Math.round(value)} / 100</span></div>
                          <Meter value={value} />
                          <div className="trip-match-meta"><span>{report.profiles[0].name || 'A'} · {a}</span><span>{report.profiles[1].name || 'B'} · {b}</span></div>
                        </div>
                      ))}
                      {report.profiles[0].departureDate && <p className="trip-small trip-muted">From {dateLabel(report.profiles[0].departureDate)}</p>}
                    </section>
                  </div>
                  <section className="trip-panel trip-panel--sage">
                    <Compass size={20} aria-hidden="true" />
                    <h2>Experiences that matter</h2>
                    <div className="trip-grid-2">
                      {[['a', 0], ['b', 1]].map(([slot, index]) => <div key={slot}><h3>{report.profiles[index].name || `Traveller ${slot.toUpperCase()}`}</h3><TagList values={report.mustHave[slot]} tone={slot} fallback="No must-have experiences selected." /></div>)}
                    </div>
                  </section>
                </div>
              </div>
            )}
          </TripState>
        )}
      </TripState>
    </TripFrame>
  )
}
