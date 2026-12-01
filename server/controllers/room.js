import { findDestination } from '../../shared/destinations.js'
import { compareProfiles, defaultPreferences, personality, preferenceSchema } from '../../shared/preferences.js'
import { rankDestinations } from '../../shared/recommendation.js'
import { calculateBudget, editItinerary, getAlternatives, validateItinerary } from '../../shared/itinerary.js'
import { HttpError } from '../middleware/http.js'
import { roomSchemas } from '../validation/schemas.js'
import { lookupUser, randomToken } from '../services/auth.js'
import {
  actingSlot, approved, clock, invalidateTrip, makeRoom, publicRoom,
  ready, requireProfiles, requireRoom, slotFor,
} from '../services/rooms.js'

function member(state, req) {
  const user = lookupUser(state, req.sessionToken)
  if (!user) throw new HttpError(401, 'authentication_required', 'Sign in to continue planning.')
  return user
}

function activeDestination(room) {
  const destination = findDestination(room.destinationId)
  if (!destination) throw new HttpError(409, 'destination_pending', 'Confirm a destination before planning activities.')
  return destination
}

function activeItinerary(room) {
  if (!room.itinerary) throw new HttpError(409, 'itinerary_pending', 'Generate a day plan first.')
  return room.itinerary
}

function canSelect(room, id, fairness) {
  const profiles = requireProfiles(room)
  const { recommendations } = rankDestinations(...profiles, { fairness, limit: 100 })
  const match = recommendations.find(item => item.destination.id === id)
  if (!match) throw new HttpError(409, 'destination_infeasible', 'This destination does not satisfy both travellers’ essentials.')
  const votes = room.votes.destinations[id]
  if (!approved(votes?.A) || !approved(votes?.B)) {
    throw new HttpError(409, 'destination_not_approved', 'Both travellers must choose Love it or Like it before confirming.')
  }
  return { profiles, destination: match.destination }
}

function checkVersion(room, snapshot) {
  if (room.preferencesVersion !== snapshot.preferencesVersion
    || room.destinationId !== snapshot.destinationId
    || room.itinerary?.version !== snapshot.itinerary?.version) {
    throw new HttpError(409, 'write_conflict', 'The plan changed while this request was running. Refresh and try again.')
  }
}

function validatePlan(itinerary, destination, profiles) {
  const check = validateItinerary(itinerary, destination, ...profiles)
  if (!check.valid) {
    throw new HttpError(422, 'itinerary_constraints', check.errors[0] || 'The itinerary does not satisfy your constraints.', check.errors)
  }
  return check
}

function withBudget(itinerary, budget) {
  const days = itinerary.days.map((day, index) => ({ ...day, estimatedCost: budget.daily[index]?.amount ?? day.estimatedCost }))
  return { ...itinerary, days, budget }
}

function updated(room) {
  room.updatedAt = clock()
  room.revision = (room.revision || 0) + 1
}

function clearChangedActivityVotes(room, previous, updated) {
  const old = new Map(previous.days.flatMap(day => day.activities).map(activity => [activity.id, activity]))
  const next = new Map(updated.days.flatMap(day => day.activities).map(activity => [activity.id, activity]))
  for (const id of Object.keys(room.votes.activities)) {
    const before = old.get(id)
    const after = next.get(id)
    if (!before || !after || before.catalogueId !== after.catalogueId || before.name !== after.name) {
      delete room.votes.activities[id]
    }
  }
}

export function makeRoomController({ store, events, planner }) {
  const serialize = (room, slot) => {
    const presence = events.presence(room.id)
    if (room.mode !== 'collaborative') {
      presence.A = true
      presence.B = true
    }
    return publicRoom(room, slot, presence)
  }
  const read = (req, query) => store.read(state => {
    const user = member(state, req)
    const { room, slot } = requireRoom(state, req.params.id, user.id)
    return query(room, slot)
  })
  const mutate = async (req, update) => {
    const changed = await store.write(state => {
      const user = member(state, req)
      const { room, slot } = requireRoom(state, req.params.id, user.id)
      update(room, slot, user)
      updated(room)
      return { room, slot }
    })
    events.changed(changed.room.id)
    return serialize(changed.room, changed.slot)
  }
  const plan = async (destination, profiles, allocation) => {
    try {
      return await planner.itinerary(destination, ...profiles, allocation)
    } catch (error) {
      throw new HttpError(422, 'itinerary_constraints', error.message)
    }
  }

  return {
    list(req) {
      return store.read(state => {
        const user = member(state, req)
        return Object.values(state.rooms).filter(room => slotFor(room, user.id))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .map(room => serialize(room, slotFor(room, user.id)))
      })
    },
    get(req) { return read(req, serialize) },
    async create(req) {
      const input = roomSchemas.create.parse(req.body || {})
      return store.write(state => serialize(makeRoom(state, member(state, req), input), 'A'))
    },
    async join(req) {
      const { code } = roomSchemas.join.parse(req.body)
      const { room, slot } = await store.write(state => {
        const user = member(state, req)
        const room = Object.values(state.rooms).find(room => room.code === code.toUpperCase() || room.inviteToken === code)
        if (!room) throw new HttpError(404, 'invite_not_found', 'That room code or invitation could not be found.')
        const existing = slotFor(room, user.id)
        if (existing) return { room, slot: existing }
        if (room.mode !== 'collaborative' || room.slots.A && room.slots.B) {
          throw new HttpError(409, 'room_full', 'This journey already has two travellers.')
        }
        const slot = room.slots.A ? 'B' : 'A'
        room.slots[slot] = { userId: user.id, name: user.name, completed: false, progress: 0 }
        updated(room)
        return { room, slot }
      })
      events.changed(room.id)
      return serialize(room, slot)
    },
    async leave(req) {
      const { roomId, userId } = await store.write(state => {
        const user = member(state, req)
        const { room, slot } = requireRoom(state, req.params.id, user.id)
        room.slots[slot] = null
        room.profiles[slot] = null
        if (room.drafts) delete room.drafts[slot]
        if (room.mode !== 'collaborative' || !room.slots.A && !room.slots.B) {
          delete state.rooms[room.id]
        } else {
          invalidateTrip(room)
          room.preferencesVersion += 1
          room.stage = 'room'
          updated(room)
        }
        return { roomId: room.id, userId: user.id }
      })
      events.remove(roomId, userId)
      events.changed(roomId)
      return { left: true }
    },
    progress(req) {
      const { progress, slot, draft, step } = roomSchemas.progress.parse(req.body)
      return mutate(req, (room, viewer) => {
        const activeSlot = actingSlot(room, viewer, slot)
        const traveller = room.slots[activeSlot]
        if (!traveller.completed) traveller.progress = Math.min(progress, 99)
        if (draft && step !== undefined) {
          const profile = Object.fromEntries(Object.entries(draft).filter(([key]) => Object.hasOwn(defaultPreferences, key)))
          room.drafts ||= {}
          room.drafts[activeSlot] = { profile, step }
        }
      })
    },
    preferences(req) {
      const input = roomSchemas.preference.parse(req.body)
      const profile = preferenceSchema.parse(input.profile)
      return mutate(req, (room, viewer, user) => {
        const slot = actingSlot(room, viewer, input.slot)
        const traveller = room.slots[slot]
        const submitted = { ...profile, name: profile.name || traveller.name }
        if (JSON.stringify(room.profiles[slot]) !== JSON.stringify(submitted)) {
          room.profiles[slot] = submitted
          room.preferencesVersion += 1
          invalidateTrip(room)
          room.stage = ready(room) ? 'compatibility' : 'room'
        }
        traveller.name = submitted.name
        traveller.progress = 100
        traveller.completed = true
        if (room.drafts) delete room.drafts[slot]
        if (slot === viewer && room.mode !== 'demo') user.personality = personality(submitted)
      })
    },
    stage(req) {
      const { stage } = roomSchemas.stage.parse(req.body)
      return mutate(req, room => {
        if (stage !== 'room') requireProfiles(room)
        if (['itinerary', 'budget', 'summary'].includes(stage)) activeDestination(room)
        if (['budget', 'summary'].includes(stage)) activeItinerary(room)
        room.stage = stage
      })
    },
    compatibility(req) {
      return read(req, room => compareProfiles(...requireProfiles(room)))
    },
    recommendations(req) {
      const fairness = roomSchemas.fairness.parse(req.query.fairness)
      return read(req, room => rankDestinations(...requireProfiles(room), { fairness }))
    },
    vote(req) {
      const { type, targetId, value, slot } = roomSchemas.vote.parse(req.body)
      return mutate(req, (room, viewer) => {
        requireProfiles(room)
        const selected = actingSlot(room, viewer, slot)
        const known = type === 'destinations'
          ? findDestination(targetId)
          : activeItinerary(room).days.some(day => day.activities.some(activity => activity.id === targetId))
        if (!known) throw new HttpError(404, 'vote_target_not_found', 'That option is no longer available.')
        room.votes[type][targetId] = { ...room.votes[type][targetId], [selected]: value, updatedAt: clock() }
      })
    },
    async destination(req) {
      const { destinationId, fairness, generate, slot } = roomSchemas.destination.parse(req.body)
      const snapshot = await read(req, (room, viewer) => {
        actingSlot(room, viewer, slot)
        return { ...canSelect(room, destinationId, fairness), room }
      })
      const itinerary = generate && !(snapshot.room.destinationId === destinationId && snapshot.room.itinerary)
        ? await plan(snapshot.destination, snapshot.profiles)
        : null
      if (itinerary) validatePlan(itinerary, snapshot.destination, snapshot.profiles)
      return mutate(req, room => {
        checkVersion(room, snapshot.room)
        canSelect(room, destinationId, fairness)
        if (room.destinationId !== destinationId) {
          room.destinationId = destinationId
          room.itinerary = itinerary
          room.budgetConfig = itinerary?.budget?.settings || null
          room.votes.activities = {}
          room.savedAt = null
          room.shareId = null
          room.sharedAt = null
        } else if (itinerary) {
          room.itinerary = itinerary
          room.budgetConfig = itinerary.budget?.settings || null
        }
        room.fairness = fairness
        room.stage = 'itinerary'
      })
    },
    async generate(req) {
      const { allocation } = roomSchemas.generate.parse(req.body || {})
      const room = await read(req, room => room)
      const profiles = requireProfiles(room)
      const destination = activeDestination(room)
      if (room.itinerary?.days.some(day => day.activities.some(activity => activity.locked))) {
        throw new HttpError(409, 'activities_locked', 'Unlock approved activities before generating a new trip-wide plan.')
      }
      let itinerary = await plan(destination, profiles, allocation)
      if (room.budgetConfig) itinerary = withBudget(itinerary, calculateBudget(itinerary, destination, ...profiles, room.budgetConfig))
      validatePlan(itinerary, destination, profiles)
      if (room.itinerary) itinerary.version = room.itinerary.version + 1
      return mutate(req, current => {
        checkVersion(current, room)
        current.itinerary = itinerary
        current.budgetConfig = itinerary.budget?.settings || null
        current.votes.activities = {}
        current.stage = 'itinerary'
      })
    },
    edit(req) {
      const { action, version } = roomSchemas.itineraryEdit.parse(req.body)
      return mutate(req, room => {
        const current = activeItinerary(room)
        if (version && current.version !== version) {
          throw new HttpError(409, 'write_conflict', 'Your partner updated this itinerary. Review the changes and try again.')
        }
        if (action.type === 'lock') {
          const activity = current.days.flatMap(day => day.activities).find(activity => activity.id === action.activityId)
          const votes = room.votes.activities[action.activityId]
          if (activity && (action.locked ?? !activity.locked) && (!approved(votes?.A) || !approved(votes?.B))) {
            throw new HttpError(409, 'activity_not_approved', 'Both travellers need to approve this activity before locking it.')
          }
        }
        const profiles = requireProfiles(room)
        const destination = activeDestination(room)
        let result
        try {
          result = editItinerary(current, action, destination, ...profiles)
        } catch (error) {
          throw new HttpError(422, 'itinerary_constraints', error.message)
        }
        validatePlan(result, destination, profiles)
        clearChangedActivityVotes(room, current, result)
        room.itinerary = result
      })
    },
    alternatives(req) {
      return read(req, room => {
        const itinerary = activeItinerary(room)
        if (!itinerary.days.some(day => day.activities.some(activity => activity.id === req.params.activityId))) {
          throw new HttpError(404, 'activity_not_found', 'This activity is no longer part of your plan.')
        }
        return getAlternatives(itinerary, req.params.activityId, activeDestination(room), ...requireProfiles(room))
      })
    },
    budget(req) {
      return read(req, room => calculateBudget(activeItinerary(room), activeDestination(room), ...requireProfiles(room), room.budgetConfig || undefined))
    },
    updateBudget(req) {
      const { settings, version } = roomSchemas.budget.parse(req.body)
      return mutate(req, room => {
        const itinerary = activeItinerary(room)
        if (version && itinerary.version !== version) {
          throw new HttpError(409, 'write_conflict', 'Your partner updated this plan. Review the changes and try again.')
        }
        const budget = calculateBudget(itinerary, activeDestination(room), ...requireProfiles(room), settings)
        if (budget.remaining.a < 0 || budget.remaining.b < 0) {
          throw new HttpError(422, 'budget_exceeded', 'This split exceeds an individual budget. Adjust the amounts or allocation.', budget)
        }
        room.budgetConfig = budget.settings || settings
        room.itinerary = withBudget({ ...itinerary, version: itinerary.version + 1 }, budget)
      })
    },
    save(req) {
      return mutate(req, room => {
        activeItinerary(room)
        room.savedAt = clock()
        room.stage = 'summary'
      })
    },
    async share(req) {
      const room = await mutate(req, room => {
        activeItinerary(room)
        if (!room.shareId) {
          room.shareId = randomToken()
          room.sharedAt = clock()
        }
      })
      return { token: room.shareId, path: `/shared/${room.shareId}` }
    },
  }
}
