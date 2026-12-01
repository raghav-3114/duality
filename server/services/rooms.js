import { randomBytes } from 'node:crypto'
import { itinerarySatisfaction } from '../../shared/itinerary.js'
import { demoProfiles } from '../../shared/preferences.js'
import { HttpError } from '../middleware/http.js'
import { opaqueId, randomToken } from './auth.js'

export const approved = vote => vote === 'love' || vote === 'like'
export const slotFor = (room, id) => ['A', 'B'].find(slot => room.slots[slot]?.userId === id)
export const clock = () => new Date().toISOString()
export const ready = room => Boolean(room.profiles.A && room.profiles.B)
export const initialVotes = () => ({ destinations: {}, activities: {} })

export function requireRoom(state, id, userId) {
  const room = /^[a-f0-9]{32}$/.test(id) && state.rooms[id]
  const slot = room && slotFor(room, userId)
  if (!slot) throw new HttpError(404, 'room_not_found', 'This travel room could not be found.')
  return { room, slot }
}

export function requireProfiles(room) {
  if (!ready(room)) {
    throw new HttpError(409, 'profiles_pending', 'Both travellers need to submit their preferences first.')
  }
  return [room.profiles.A, room.profiles.B]
}

export function actingSlot(room, viewer, requested) {
  if (room.mode === 'collaborative' && requested && requested !== viewer) {
    throw new HttpError(403, 'traveller_forbidden', 'Choose an action for your own traveller profile.')
  }
  return requested || viewer
}

export function makeRoom(state, user, options) {
  let code
  do { code = `DV-${randomBytes(3).toString('hex').toUpperCase()}` }
  while (Object.values(state.rooms).some(room => room.code === code))

  const { mode, names } = options
  const id = opaqueId()
  const createdAt = clock()
  const prefilled = mode === 'demo'
  const local = mode !== 'collaborative'
  const nameA = names?.[0] || (prefilled ? demoProfiles[0].name : user.name)
  const nameB = names?.[1] || (prefilled ? demoProfiles[1].name : 'Traveller B')
  const room = {
    id,
    code,
    inviteToken: randomToken(),
    creatorId: user.id,
    mode,
    name: options.name || (prefilled ? 'DouVoyage sample journey' : 'Our next journey'),
    stage: prefilled ? 'compatibility' : 'room',
    slots: {
      A: { userId: user.id, name: nameA, progress: prefilled ? 100 : 0, completed: prefilled },
      B: local ? { userId: null, name: nameB, progress: prefilled ? 100 : 0, completed: prefilled } : null,
    },
    profiles: {
      A: prefilled ? { ...demoProfiles[0], name: nameA } : null,
      B: prefilled ? { ...demoProfiles[1], name: nameB } : null,
    },
    drafts: {},
    votes: initialVotes(),
    destinationId: null,
    fairness: 0.3,
    preferencesVersion: prefilled ? 1 : 0,
    revision: 1,
    itinerary: null,
    budgetConfig: null,
    savedAt: null,
    shareId: null,
    sharedAt: null,
    createdAt,
    updatedAt: createdAt,
  }
  state.rooms[id] = room
  return room
}

export function publicRoom(room, slot, presence) {
  const {
    id, code, inviteToken, mode, stage, name, createdAt, updatedAt, profiles,
    votes, destinationId, fairness, preferencesVersion, revision, itinerary, budgetConfig, savedAt, shareId,
  } = room
  const slots = Object.fromEntries(['A', 'B'].map(key => {
    const traveller = room.slots[key]
    if (!traveller) return [key, null]
    return [key, { name: traveller.name, online: presence[key], progress: traveller.progress, completed: traveller.completed }]
  }))
  const activities = itinerary?.days.flatMap(day => day.activities) || []
  const approvedCount = activities.filter(({ id }) => approved(votes.activities[id]?.A) && approved(votes.activities[id]?.B)).length
  const drafts = room.mode === 'collaborative' ? { [slot]: room.drafts?.[slot] } : room.drafts || {}
  return {
    id, code, inviteToken, mode, stage, name, createdAt, updatedAt, profiles, votes, destinationId, fairness,
    preferencesVersion, revision, budgetConfig, savedAt, shareId, viewerSlot: slot, slots, drafts,
    itinerary: itinerary ? { ...itinerary, satisfaction: itinerarySatisfaction(itinerary, votes.activities) } : null,
    approvalStatus: activities.length > 0 && approvedCount === activities.length ? 'approved' : 'pending',
    approvedCount,
  }
}

export function invalidateTrip(room) {
  room.destinationId = null
  room.itinerary = null
  room.budgetConfig = null
  room.savedAt = null
  room.shareId = null
  room.sharedAt = null
  room.votes = initialVotes()
}

export function shareJourney(room, destination) {
  const days = room.itinerary.days.map(day => ({
    number: day.number,
    date: day.date,
    title: day.title,
    image: day.image,
    transportation: day.transportation,
    activities: day.activities.map(({ id, startTime, endTime, name, description, location, coordinates, category }) => ({
      id, startTime, endTime, name, description, location, coordinates, category,
    })),
  }))
  return { destination, itinerary: { destinationId: destination.id, days }, sharedAt: room.sharedAt }
}
