import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Activity, Camera, Check, CloudSun, Compass, Feather, Mountain, Sparkles, Waves } from 'lucide-react'
import { ButtonBusy, Photo, StatusPanel } from '../components/Common.jsx'
import { useRoom } from '../context/RoomContext.jsx'
import { useApp } from '../context/AppContext.jsx'
import { api, copyText } from '../services/api.js'
import { money } from '../services/room.js'
import {
  defaultPreferences,
  inrRates,
  personality,
  preferenceOptions as options,
  preferenceSchema,
} from '../../shared/preferences.js'
import '../styles/planning.css'

const steps = [
  ['What calls to you?', 'Choose the landscapes and places you’re excited to explore.'],
  ['What’s your ideal climate?', 'Think about the weather you’d most like to spend your trip in.'],
  ['How should this trip feel?', 'Choose the moods that sound right for this journey.'],
  ['What’s your travel budget?', 'Set your own maximum for transport, stays, meals and activities.'],
  ['When and where do you start?', 'Give us the details that shape what’s possible.'],
  ['What would you love to do?', 'Choose activities you’d look forward to on this trip.'],
  ['How do you like to travel?', 'Add the practical details, priorities and boundaries that matter to you.'],
  ['Describe your dream vacation.', 'Use your own words. You can review any suggestions before adding them.'],
]

const categoryPhotos = {
  Mountains: 'manali',
  Beaches: 'goa',
  Forests: 'road',
  Cities: 'jaipur',
  Deserts: 'desert',
  Islands: 'bali',
  Countryside: 'switzerland',
  'Historical destinations': 'srilanka',
}
const climatePhotos = {
  'Cold and snowy': 'manali',
  'Cool and pleasant': 'switzerland',
  Moderate: 'road',
  'Warm and sunny': 'goa',
  Tropical: 'kerala',
}
const vibePhotos = {
  Adventure: 'manali',
  Relaxation: 'goa',
  Romantic: 'hero',
  'Cultural exploration': 'jaipur',
  Luxury: 'kerala',
  Backpacking: 'switzerland',
  Nightlife: 'jaipur',
  'Nature and wellness': 'bali',
}

const showLabel = (value) => (value ? value[0].toUpperCase() + value.slice(1) : value)
const splitList = (value) =>
  value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
const addUnique = (value, entry) => [...new Set([...value, entry])]

function ChoiceGrid({ label, values, selected, onSelect, photos, single = false }) {
  return (
    <div className={`choice-grid ${photos ? 'choice-grid--photos' : ''}`} role="group" aria-label={label}>
      {values.map((value) => {
        const active = single ? selected === value : selected.includes(value)
        return (
          <button
            className={`choice ${active ? 'is-selected' : ''}`}
            type="button"
            aria-pressed={active}
            key={value}
            onClick={() => onSelect(value)}
          >
            {photos && <Photo src={`/images/${photos[value]}.webp`} alt="" />}
            {!photos && (active ? <Check size={17} /> : <span className="choice-indicator" />)}
            <span>{showLabel(value)}</span>
            {photos && <span className="photo-check">{active && <Check size={16} />}</span>}
          </button>
        )
      })}
    </div>
  )
}

function SelectField({ name, title, value, choices, update }) {
  return (
    <label className="field">
      {title}
      <select value={value} onChange={(event) => update(name, event.target.value)}>
        {choices.map((choice) => (
          <option key={choice} value={choice}>
            {showLabel(choice)}
          </option>
        ))}
      </select>
    </label>
  )
}

function TextList({ label, value, onChange }) {
  const [text, setText] = useState(value.join(', '))
  return (
    <label className="field">
      {label}
      <input
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          onChange(splitList(event.target.value))
        }}
        maxLength={300}
      />
      <span className="field-hint">Separate entries with commas.</span>
    </label>
  )
}

function BudgetStep({ profile, update }) {
  const rate = inrRates[profile.currency] || 1
  const floor = Math.max(1, Math.round(1000 / rate))
  const ceiling = Math.max(floor + 1, Math.round(300000 / rate), profile.budget)
  const increment = Math.max(1, Math.round(500 / rate))
  return (
    <div className="journey-fields">
      <label className="budget-slider">
        <span>
          Maximum individual budget <strong>{money(profile.budget || 0, profile.currency)}</strong>
        </span>
        <input
          type="range"
          min={floor}
          max={ceiling}
          step={increment}
          value={profile.budget || floor}
          onChange={(event) => update('budget', Number(event.target.value))}
        />
        <span>
          <small>{money(floor, profile.currency)}</small>
          <small>{money(ceiling, profile.currency)}</small>
        </span>
      </label>
      <div className="form-columns">
        <label className="field">
          Exact budget amount
          <input
            type="number"
            min="1"
            max="100000000"
            value={profile.budget}
            onChange={(event) =>
              update('budget', event.target.value === '' ? '' : Number(event.target.value))
            }
          />
        </label>
        <label className="field">
          Preferred currency
          <select
            value={profile.currency}
            onChange={(event) => {
              const next = event.target.value
              update({
                currency: next,
                budget: Math.max(1, Math.round(((Number(profile.budget) || 0) * rate) / inrRates[next])),
              })
            }}
          >
            {options.currencies.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <SelectField
          name="flexibility"
          title="Budget flexibility"
          value={profile.flexibility}
          choices={options.flexibility}
          update={update}
        />
        <SelectField
          name="accommodationBudget"
          title="Accommodation budget"
          value={profile.accommodationBudget}
          choices={options.accommodationBudget}
          update={update}
        />
      </div>
      <p className="field-hint">
        Currency conversions use planning estimates. Your maximum remains a hard limit.
      </p>
    </div>
  )
}

function TripDetails({ profile, update, toggle }) {
  function setDate(name, value) {
    const updated = { ...profile, [name]: value }
    const days = (Date.parse(updated.returnDate) - Date.parse(updated.departureDate)) / 86400000 + 1
    const duration = Number.isFinite(days) && days >= 1 ? days : profile.duration
    update({ [name]: value, duration })
  }
  return (
    <div className="journey-fields">
      <div className="form-columns">
        <label className="field">
          Starting city
          <input
            value={profile.startingCity}
            onChange={(event) => update('startingCity', event.target.value)}
            maxLength={80}
            placeholder="e.g. Mumbai"
          />
        </label>
        <label className="field">
          Starting country
          <input
            value={profile.startingCountry}
            onChange={(event) => update('startingCountry', event.target.value)}
            maxLength={80}
          />
        </label>
        <label className="field">
          Departure date
          <input
            type="date"
            value={profile.departureDate}
            onChange={(event) => setDate('departureDate', event.target.value)}
          />
        </label>
        <label className="field">
          Return date
          <input
            type="date"
            min={profile.departureDate || undefined}
            value={profile.returnDate}
            onChange={(event) => setDate('returnDate', event.target.value)}
          />
        </label>
        <label className="field">
          Trip duration in days
          <input
            type="number"
            min="1"
            max="30"
            value={profile.duration}
            readOnly={!!(profile.departureDate && profile.returnDate)}
            onChange={(event) =>
              update('duration', event.target.value === '' ? '' : Number(event.target.value))
            }
          />
        </label>
        <SelectField
          name="scope"
          title="Where are you willing to travel?"
          value={profile.scope}
          choices={options.scope}
          update={update}
        />
      </div>
      <fieldset className="journey-fieldset">
        <legend>Preferred transportation</legend>
        <ChoiceGrid
          label="Preferred transportation"
          values={options.transport}
          selected={profile.transport}
          onSelect={(value) => toggle('transport', value)}
        />
      </fieldset>
    </div>
  )
}

function TravelStyle({ profile, update, toggle }) {
  const priorities = [
    ...new Set(
      [...profile.categories, profile.climate, ...profile.vibes, ...profile.activities].filter(Boolean),
    ),
  ]
  return (
    <div className="journey-fields">
      <div className="form-columns">
        <SelectField
          name="energy"
          title="Energy level"
          value={profile.energy}
          choices={options.energy}
          update={update}
        />
        <SelectField
          name="accommodation"
          title="Accommodation preference"
          value={profile.accommodation}
          choices={options.accommodation}
          update={update}
        />
        <SelectField
          name="crowd"
          title="Crowd tolerance"
          value={profile.crowd}
          choices={options.crowd}
          update={update}
        />
        <SelectField
          name="food"
          title="Food preference"
          value={profile.food}
          choices={options.food}
          update={update}
        />
        <SelectField
          name="pace"
          title="Travel pace"
          value={profile.pace}
          choices={options.pace}
          update={update}
        />
      </div>
      <fieldset className="journey-fieldset">
        <legend>Accessibility requirements</legend>
        <ChoiceGrid
          label="Accessibility requirements"
          values={options.accessibility}
          selected={profile.accessibility}
          onSelect={(value) => toggle('accessibility', value)}
        />
      </fieldset>
      <div className="form-columns">
        <TextList
          label="Activities to avoid"
          value={profile.avoid}
          onChange={(value) => update('avoid', value)}
        />
        <TextList
          label="Must-have experiences"
          value={profile.mustHave}
          onChange={(value) => update('mustHave', value)}
        />
      </div>
      {priorities.length > 0 && (
        <fieldset className="journey-fieldset">
          <legend>What matters most?</legend>
          <p className="field-hint">
            Essential preferences become hard constraints. Important ones influence the results more.
          </p>
          <div className="priority-grid">
            {priorities.map((value) => (
              <label key={value} className="field">
                <span>{value}</span>
                <select
                  value={profile.importance[value] || 'optional'}
                  onChange={(event) =>
                    update('importance', { ...profile.importance, [value]: event.target.value })
                  }
                >
                  {options.importance.map((choice) => (
                    <option key={choice} value={choice}>
                      {showLabel(choice)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  )
}

function DescriptionStep({ profile, update }) {
  const [review, setReview] = useState(null)
  const [source, setSource] = useState('')
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  const [applied, setApplied] = useState(false)
  const suggestionFields = [
    ['categories', 'Places', options.categories],
    ['vibes', 'Travel vibe', options.vibes],
    ['activities', 'Activities', options.activities],
  ]
  const hasSuggestions =
    review && Object.values(review).some((value) => (Array.isArray(value) ? value.length : Boolean(value)))

  async function extract() {
    setBusy(true)
    setIssue('')
    setApplied(false)
    try {
      const result = await api('/preferences/extract', {
        method: 'POST',
        body: { description: profile.description.trim() },
      })
      setReview(result.preferences)
      setSource(result.source)
    } catch (error) {
      setIssue(error.message)
    } finally {
      setBusy(false)
    }
  }

  function apply() {
    const additions = Object.fromEntries(
      suggestionFields.map(([key]) => [key, [...new Set([...profile[key], ...(review[key] || [])])]]),
    )
    if (review.climate) additions.climate = review.climate
    update(additions)
    setReview(null)
    setApplied(true)
  }

  return (
    <div className="journey-fields">
      <label className="field">
        Describe your dream vacation in your own words.
        <textarea
          rows={5}
          value={profile.description}
          onChange={(event) => {
            update('description', event.target.value)
            setReview(null)
            setApplied(false)
          }}
          maxLength={2000}
          placeholder="I’d love a few quiet mornings, local food and a long walk somewhere green…"
        />
        <span className="field-hint">Optional · {profile.description.length}/2000</span>
      </label>
      <ButtonBusy
        type="button"
        className="button button--outline extract-button"
        busy={busy}
        disabled={!profile.description.trim()}
        onClick={extract}
      >
        <Sparkles size={17} /> Review Suggested Preferences
      </ButtonBusy>
      {issue && (
        <p className="form-alert" role="alert">
          {issue}
        </p>
      )}
      {applied && (
        <p className="success-note" role="status">
          <Check size={16} /> Your reviewed suggestions were added.
        </p>
      )}
      {review && (
        <div className="extract-review">
          <h3>Review the suggestions</h3>
          <p className="field-hint">
            {source === 'gemini' ? 'Suggested using Gemini.' : 'Suggested from matching words and phrases.'}{' '}
            Edit the selections you want to add.
          </p>
          {suggestionFields.map(([key, label, values]) => (
            <label className="field" key={key}>
              {label}
              <select
                multiple
                size="4"
                value={review[key] || []}
                onChange={(event) =>
                  setReview({
                    ...review,
                    [key]: Array.from(event.target.selectedOptions).map(({ value }) => value),
                  })
                }
              >
                {values.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          ))}
          <SelectField
            name="climate"
            title="Climate suggestion"
            value={review.climate || ''}
            choices={['', ...options.climates]}
            update={(_key, value) => setReview({ ...review, climate: value })}
          />
          <button className="button button--small" type="button" onClick={apply} disabled={!hasSuggestions}>
            Apply Reviewed Suggestions
          </button>
        </div>
      )}
    </div>
  )
}

function PersonalityReveal({ profile, slot, room, edit }) {
  const { notify } = useApp()
  const traits = personality(profile)
  const Icon = slot === 'A' ? Mountain : Waves
  async function share() {
    const text = [
      `${profile.name} · ${traits.title}`,
      `Favourite experiences: ${traits.experiences.join(', ') || 'Open to exploring'}`,
      `Travel energy: ${traits.energy}`,
      `Travel style: ${traits.style}`,
      `Preferred places: ${traits.environments.join(', ') || 'Open to exploring'}`,
      'DouVoyage',
    ].join('\n')
    try {
      if (navigator.share) await navigator.share({ title: traits.title, text })
      else {
        await copyText(text)
        notify('Personality card details copied.')
      }
    } catch (error) {
      if (error.name !== 'AbortError') notify(error.message, 'error')
    }
  }
  return (
    <section className="shell flow-page reveal-page">
      <header className="flow-heading centered">
        <p className="eyebrow">
          <Sparkles size={16} /> YOUR TRAVEL PERSONALITY
        </p>
        <h1>Meet your travel self.</h1>
        <p>Your answers are saved to the travel room.</p>
      </header>
      <motion.article
        className="personality-reveal"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <Photo src={`/images/${categoryPhotos[traits.environments[0]] || 'hero'}.webp`} alt="" />
        <div>
          <span className="traveller-avatar">
            <Icon size={30} />
          </span>
          <p className="eyebrow">
            TRAVELLER {slot} · {profile.name}
          </p>
          <h2>{traits.title}</h2>
          <dl>
            <div>
              <dt>Favourite experiences</dt>
              <dd>{traits.experiences.join(' · ') || 'Open to exploring'}</dd>
            </div>
            <div>
              <dt>Travel energy</dt>
              <dd>{showLabel(traits.energy)}</dd>
            </div>
            <div>
              <dt>Travel style</dt>
              <dd>{showLabel(traits.style)}</dd>
            </div>
            <div>
              <dt>Preferred places</dt>
              <dd>{traits.environments.join(' · ') || 'Open to exploring'}</dd>
            </div>
          </dl>
        </div>
      </motion.article>
      <div className="profile-reveal-actions">
        <Link to={`/rooms/${room.id}`} className="button">
          Return to Room
        </Link>
        <button type="button" className="button button--outline" onClick={share}>
          Share Personality
        </button>
        <button type="button" className="text-link" onClick={edit}>
          Edit Preferences
        </button>
      </div>
    </section>
  )
}

function QuestionnaireForm({ slot, room: initialRoom }) {
  const { room, updateRoom } = useRoom()
  const { notify, refreshUser } = useApp()
  const storageKey = `douvoyage:questionnaire:${initialRoom.id}:${slot}`
  const [saved] = useState(() => {
    try {
      const local = JSON.parse(localStorage.getItem(storageKey) || 'null')
      if (local) return local
    } catch {
      /* Ignore a damaged or unavailable browser draft. */
    }
    return initialRoom.drafts?.[slot] || null
  })
  const [step, setStep] = useState(() => Math.max(0, Math.min(steps.length - 1, Number(saved?.step) || 0)))
  const [profile, setProfile] = useState({
    ...defaultPreferences,
    name: initialRoom.slots[slot].name,
    ...initialRoom.profiles[slot],
    ...saved?.profile,
  })
  const [revealed, setRevealed] = useState(Boolean(initialRoom.profiles[slot] && !saved))
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')

  useEffect(() => {
    if (revealed) return
    try {
      localStorage.setItem(storageKey, JSON.stringify({ step, profile }))
    } catch {
      /* Server draft saves remain available. */
    }
  }, [profile, step, storageKey, revealed])

  function update(name, value) {
    setIssue('')
    setProfile((current) => ({ ...current, ...(typeof name === 'string' ? { [name]: value } : name) }))
  }

  function toggle(key, value) {
    const choices = profile[key]
    const removed = choices.includes(value)
    const next = removed ? choices.filter((choice) => choice !== value) : addUnique(choices, value)
    const importance = { ...profile.importance }
    if (removed) delete importance[value]
    update({ [key]: next, importance })
  }

  async function move(next) {
    setBusy(true)
    setIssue('')
    try {
      updateRoom(
        await api(`/rooms/${room.id}/progress`, {
          method: 'PATCH',
          body: { progress: Math.round((next / steps.length) * 100), slot, step: next, draft: profile },
        }),
      )
      setStep(next)
    } catch (error) {
      setIssue(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function advance() {
    setIssue('')
    if (step === 0 && !profile.categories.length) return setIssue('Choose at least one destination type.')
    if (step === 2 && !profile.vibes.length) return setIssue('Choose at least one travel vibe.')
    if (step === 3 && (!profile.budget || profile.budget < 1 || profile.budget > 100000000))
      return setIssue('Enter a budget from 1 to 100,000,000 in the selected currency.')
    if (step === 4) {
      if (!profile.startingCity.trim() || !profile.startingCountry.trim())
        return setIssue('Enter a starting city and country.')
      if (Boolean(profile.departureDate) !== Boolean(profile.returnDate))
        return setIssue('Enter both dates or leave both blank if they’re undecided.')
      if (profile.departureDate && profile.returnDate < profile.departureDate)
        return setIssue('Return date must be on or after departure.')
      if (!Number.isInteger(profile.duration) || profile.duration < 1 || profile.duration > 30)
        return setIssue('Choose a duration of 1 to 30 days.')
    }
    if (step === 6 || step === steps.length - 1) {
      const checked = preferenceSchema.safeParse(profile)
      if (!checked.success) return setIssue(checked.error.issues[0].message)
    }
    if (step < steps.length - 1) return move(step + 1)
    setBusy(true)
    try {
      const updated = await api(`/rooms/${room.id}/preferences`, { method: 'PUT', body: { slot, profile } })
      updateRoom(updated)
      try {
        localStorage.removeItem(storageKey)
      } catch {
        /* The submission is already saved. */
      }
      setProfile(updated.profiles[slot])
      setRevealed(true)
      refreshUser().catch(() => {})
      notify('Travel preferences saved.')
    } catch (error) {
      setIssue(error.message)
    } finally {
      setBusy(false)
    }
  }

  if (revealed)
    return (
      <PersonalityReveal
        profile={profile}
        slot={slot}
        room={room}
        edit={() => {
          setStep(0)
          setRevealed(false)
        }}
      />
    )

  const stepContent = [
    <ChoiceGrid
      label="Destination preferences"
      values={options.categories}
      photos={categoryPhotos}
      selected={profile.categories}
      onSelect={(value) => toggle('categories', value)}
    />,
    <ChoiceGrid
      label="Preferred climate"
      values={options.climates}
      photos={climatePhotos}
      selected={profile.climate}
      onSelect={(value) => {
        const importance = { ...profile.importance }
        delete importance[profile.climate]
        update({ climate: value, importance })
      }}
      single
    />,
    <ChoiceGrid
      label="Travel vibe"
      values={options.vibes}
      photos={vibePhotos}
      selected={profile.vibes}
      onSelect={(value) => toggle('vibes', value)}
    />,
    <BudgetStep profile={profile} update={update} />,
    <TripDetails profile={profile} update={update} toggle={toggle} />,
    <ChoiceGrid
      label="Activities"
      values={options.activities}
      selected={profile.activities}
      onSelect={(value) => toggle('activities', value)}
    />,
    <TravelStyle profile={profile} update={update} toggle={toggle} />,
    <DescriptionStep profile={profile} update={update} />,
  ]
  const StepIcon = [Compass, CloudSun, Feather, Activity, Compass, Camera, Mountain, Sparkles][step]

  return (
    <section className="shell flow-page questionnaire">
      <div className="question-topline">
        <Link className="text-link" to={`/rooms/${room.id}`}>
          Back to Room
        </Link>
        <span className="eyebrow">
          TRAVELLER {slot} · STEP {step + 1} OF {steps.length}
        </span>
      </div>
      <div
        className="question-progress"
        role="progressbar"
        aria-label="Questionnaire progress"
        aria-valuenow={step + 1}
        aria-valuemin={0}
        aria-valuemax={8}
      >
        {steps.map(([title], index) => (
          <motion.span
            className={index <= step ? 'is-complete' : ''}
            animate={{ opacity: index <= step ? 1 : 0.55 }}
            key={title}
          />
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 14 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -10 }}
          transition={{ duration: 0.17 }}
        >
          <header className="flow-heading question-heading">
            <StepIcon size={25} strokeWidth={1.5} />
            <h1>{steps[step][0]}</h1>
            <p>{steps[step][1]}</p>
          </header>
          {step === 0 && (
            <label className="field question-name">
              Traveller name
              <input
                value={profile.name}
                maxLength={64}
                onChange={(event) => update('name', event.target.value)}
              />
            </label>
          )}
          {stepContent[step]}
        </motion.div>
      </AnimatePresence>
      {issue && (
        <p className="form-alert" role="alert">
          {issue}
        </p>
      )}
      {step === steps.length - 1 && room.itinerary && (
        <p className="form-alert">
          Changing submitted preferences will reset destination selection, votes and the current itinerary.
        </p>
      )}
      <div className="question-bottom">
        <button
          type="button"
          className="button button--outline"
          disabled={step === 0 || busy}
          onClick={() => move(step - 1)}
        >
          Previous Step
        </button>
        <ButtonBusy type="button" className="button" busy={busy} onClick={advance}>
          {step === steps.length - 1 ? 'Reveal My Personality' : 'Continue'}
        </ButtonBusy>
      </div>
    </section>
  )
}

export default function Questionnaire() {
  const { room } = useRoom()
  const { slot } = useParams()
  if (
    !['A', 'B'].includes(slot) ||
    !room.slots[slot] ||
    (room.mode === 'collaborative' && slot !== room.viewerSlot)
  ) {
    return (
      <StatusPanel
        title="This profile is private"
        message="Open your own questionnaire from the travel room."
      />
    )
  }
  return <QuestionnaireForm key={`${room.id}:${slot}`} slot={slot} room={room} />
}
