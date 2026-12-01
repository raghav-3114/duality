import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CircleAlert, Save, WalletCards } from 'lucide-react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { findDestination } from '../../shared/destinations.js'
import { budgetCategories, calculateBudget } from '../../shared/itinerary.js'
import { useApp } from '../context/AppContext.jsx'
import { useRoom } from '../context/RoomContext.jsx'
import {
  Meter, MissingDestination, money, TripFrame, TripHeading, TripState, tripPath, useTripAction, useTripData,
} from './components.jsx'

const chartColors = ['#087f70', '#c77554', '#b28c37', '#528681', '#76a268', '#7b708c', '#53697c', '#ab9776']
const defaultSettings = { split: 'equal', percentA: 50, overrides: {}, individual: { a: {}, b: {} } }

function BudgetChart({ budget }) {
  const [active, setActive] = useState(null)
  return (
    <section className="trip-panel">
      <h2>Where it goes</h2>
      {budget.estimatedTotal > 0 ? (
        <div className="trip-accessible-chart" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={budget.categories} dataKey="amount" nameKey="label" innerRadius="61%" outerRadius="91%" paddingAngle={2}
                onMouseEnter={(_, index) => setActive(index)} onMouseLeave={() => setActive(null)} isAnimationActive={false}>
                {budget.categories.map((row, index) => <Cell key={row.id} fill={chartColors[index]} opacity={active === null || active === index ? 1 : 0.52} stroke="none" />)}
              </Pie>
              <Tooltip formatter={(amount) => money(amount, budget.currency)} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      ) : <p className="trip-muted">No expenses are currently estimated.</p>}
      <ul className="trip-budget-chart-legend">
        {budget.categories.map((item, index) => <li key={item.id}><span style={{ background: chartColors[index] }} /><div>{item.label}</div></li>)}
      </ul>
    </section>
  )
}

function IndividualBudget({ budget, names }) {
  return (
    <section className="trip-panel trip-stack">
      <h2>Individual budget limits</h2>
      {['a', 'b'].map((key) => {
        const limit = budget.individualBudgets[key]
        const share = budget.shares[key]
        const remaining = budget.remaining[key]
        return (
          <div className="trip-stack trip-budget-person" key={key}>
            <div className="trip-match-meta"><strong>{names[key]}</strong><span>{money(share)} of {money(limit)}</span></div>
            <Meter value={100 * share / Math.max(1, limit)} tone={key} />
            <p className={`trip-small ${remaining < 0 ? 'trip-over-budget' : 'trip-muted'}`}>{money(Math.abs(remaining))} {remaining < 0 ? 'over the individual limit' : 'left in the individual budget'}</p>
          </div>
        )
      })}
    </section>
  )
}

export function BudgetTable({ budget, names }) {
  return (
    <div className="trip-table-wrap" tabIndex={0} aria-label="Expense allocation table">
      <table className="trip-table trip-budget-categories">
        <thead><tr><th scope="col">Category</th><th scope="col">Total</th><th scope="col">{names.a}</th><th scope="col">{names.b}</th></tr></thead>
        <tbody>{budget.categories.map((row) => <tr key={row.id}><th scope="row">{row.label}</th><td>{money(row.amount)}</td><td>{money(row.a)}</td><td>{money(row.b)}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

function ExpenseEditor({ settings, change, names, busy, canSave, onSave, onReset }) {
  const [category, setCategory] = useState('transportation')

  function changeAmount(section, key, value) {
    const property = section === 'shared' ? { ...settings.overrides } : { ...settings.individual[section] }
    if (value === '') delete property[key]
    else property[key] = Number(value)
    if (section === 'shared') change({ ...settings, overrides: property })
    else change({ ...settings, individual: { ...settings.individual, [section]: property } })
  }

  return (
    <form className="trip-panel trip-stack" onSubmit={(event) => { event.preventDefault(); onSave() }}>
      <div><h2>Adjust your estimates</h2><p className="trip-muted">Choose how to split shared expenses and add any traveller-specific costs. Leave a shared estimate blank to use the catalogue value.</p></div>
      <label className="trip-field"><span>Shared expense split</span>
        <select value={settings.split} onChange={(event) => change({ ...settings, split: event.target.value })}>
          <option value="equal">Equal split</option><option value="custom">Custom split</option>
        </select>
      </label>
      {settings.split === 'custom' && (
        <label className="trip-field"><span>{names.a} · {settings.percentA}% / {names.b} · {100 - settings.percentA}%</span>
          <input type="range" min="0" max="100" step="1" value={settings.percentA} onChange={(event) => change({ ...settings, percentA: Number(event.target.value) })} />
        </label>
      )}
      <label className="trip-field"><span>Expense category</span>
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          {budgetCategories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <div className="trip-grid-3">
        <label className="trip-field"><span>Shared total (INR)</span><input type="number" min="0" max="10000000" placeholder="Use estimate" value={settings.overrides[category] ?? ''} onChange={(event) => changeAmount('shared', category, event.target.value)} /></label>
        {['a', 'b'].map((key) => <label className="trip-field" key={key}><span>{names[key]}’s extra (INR)</span>
          <input type="number" min="0" max="10000000" placeholder="0" value={settings.individual[key]?.[category] ?? ''} onChange={(event) => changeAmount(key, category, event.target.value)} />
        </label>)}
      </div>
      <p className="trip-muted trip-small">Travel and accommodation keep their individual estimates until you set a shared total.</p>
      <div className="trip-actions">
        <button className="trip-button" type="submit" disabled={!canSave || busy}><Save size={16} /> {busy ? 'Saving…' : 'Save budget changes'}</button>
        <button className="trip-button trip-button--outline" type="button" onClick={onReset} disabled={busy}>Discard edits</button>
      </div>
    </form>
  )
}

function BudgetWorkspace({ room, destination, budget }) {
  const [draft, setDraft] = useState(null)
  const { updateRoom } = useRoom()
  const { notify } = useApp()
  const navigate = useNavigate()
  const action = useTripAction(updateRoom)
  const settings = draft?.settings || budget.settings || defaultSettings
  const names = { a: room.profiles.A.name || 'Traveller A', b: room.profiles.B.name || 'Traveller B' }
  const preview = useMemo(() => draft ? calculateBudget(room.itinerary, destination, room.profiles.A, room.profiles.B, settings) : budget,
    [budget, draft, room.itinerary, room.profiles.A, room.profiles.B, settings, destination])
  const withinLimits = preview.remaining.a >= 0 && preview.remaining.b >= 0
  const costly = room.itinerary.days.flatMap((day) => day.activities).filter((activity) => !activity.locked && activity.estimatedCost > 0).sort((left, right) => right.estimatedCost - left.estimatedCost).slice(0, 3)

  function setBudgetDraft(nextSettings) {
    setDraft((current) => ({ settings: nextSettings, version: current?.version ?? room.itinerary.version }))
  }

  async function save() {
    const result = await action.run('budget', `/rooms/${room.id}/budget`, { method: 'PATCH', body: { settings, version: draft?.version } })
    if (result) {
      setDraft(null)
      notify?.('Budget changes saved.')
    }
  }

  async function summary() {
    if (room.stage !== 'summary') {
      const result = await action.run('summary', `/rooms/${room.id}/stage`, { method: 'PATCH', body: { stage: 'summary' } })
      if (!result) return
    }
    navigate(tripPath(room.id, 'summary'))
  }

  return (
    <div className="trip-container trip-content">
      <TripHeading eyebrow="Budget planner" title="Make the numbers work." action={
        <button type="button" className="trip-button" onClick={summary} disabled={Boolean(action.pending || draft)}>Review trip summary <ArrowRight size={16} /></button>
      }>Planning estimates for {destination.name}, shown in INR. Your individual limits guide the plan.</TripHeading>
      <div className="trip-stack">
        <section className="trip-panel trip-panel--sage trip-grid-3" aria-label="Budget totals">
          <div className="trip-stat"><span>Combined budget</span><strong>{money(preview.combinedBudget)}</strong></div>
          <div className="trip-stat"><span>{draft ? 'Draft estimated total' : 'Estimated total'}</span><strong>{money(preview.estimatedTotal)}</strong></div>
          <div className="trip-stat"><span>Remaining total</span><strong>{money(preview.remaining.total)}</strong></div>
        </section>
        {preview.warnings?.length > 0 && (
          <div className={`trip-notice ${!withinLimits ? 'trip-notice--error' : ''}`} role="status">
            <h3><CircleAlert size={17} /> Budget notes</h3>
            <ul className="trip-list">{preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
          </div>
        )}
        {action.error && <p className="trip-notice trip-notice--error" role="alert">{action.error}</p>}
        <div className="trip-budget-layout">
          <section className="trip-panel">
            <h2>Expense breakdown</h2>
            <BudgetTable budget={preview} names={names} />
          </section>
          <BudgetChart budget={preview} />
        </div>
        <div className="trip-budget-layout">
          <ExpenseEditor settings={settings} change={setBudgetDraft} names={names} busy={Boolean(action.pending)}
            canSave={Boolean(draft && withinLimits)} onSave={save} onReset={() => { setDraft(null); action.clearError() }} />
          <IndividualBudget budget={preview} names={names} />
        </div>
        <div className="trip-grid-2">
          <section className="trip-panel trip-stack">
            <h2>Daily estimates</h2>
            {preview.daily.map(({ day, amount }) => (
              <div className="trip-budget-person" key={day}>
                <div className="trip-match-meta"><strong>Day {day}</strong><span>{money(amount)}</span></div>
                <Meter value={100 * amount / Math.max(1, ...preview.daily.map((item) => item.amount))} />
              </div>
            ))}
          </section>
          <section className="trip-panel trip-stack">
            <div><WalletCards aria-hidden="true" size={21} /><h2>Find lower-cost activities</h2><p className="trip-muted">Check the alternatives that fit your schedule and personal constraints.</p></div>
            {costly.length ? costly.map((item) => (
              <Link key={item.id} className="trip-list-button" to={`${tripPath(room.id, 'itinerary')}?activity=${encodeURIComponent(item.id)}&sort=price`}>
                <span><strong>{item.name}</strong><small>{money(item.estimatedCost)} for two · Day {item.dayNumber}</small></span><ArrowRight size={15} />
              </Link>
            )) : <p className="trip-muted">There are no unlocked paid activities in your plan.</p>}
          </section>
        </div>
      </div>
    </div>
  )
}

export default function Budget() {
  const { room, loading, error, refresh } = useRoom()
  const destination = findDestination(room?.destinationId)
  const budgetRequest = useTripData(room?.itinerary && !room.itinerary.budget ? `/rooms/${room.id}/budget` : null, room?.itinerary?.version)
  const budget = room?.itinerary?.budget || budgetRequest.data
  return (
    <TripFrame room={room}>
      <TripState loading={(!room && loading) || budgetRequest.loading} error={(!room && error) || budgetRequest.error} retry={budgetRequest.error ? budgetRequest.retry : refresh}>
        {room && (!destination ? <MissingDestination room={room} /> : !budget ? (
          <div className="trip-container trip-state"><h1>Start with your itinerary.</h1><Link className="trip-button" to={tripPath(room.id, 'itinerary')}>Plan your days <ArrowRight size={16} /></Link></div>
        ) : <BudgetWorkspace key={room.id} room={room} destination={destination} budget={budget} />)}
      </TripState>
    </TripFrame>
  )
}
