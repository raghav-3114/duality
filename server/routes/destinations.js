import { Router } from 'express'
import { destinations, findDestination } from '../../shared/destinations.js'
import { HttpError, send } from '../middleware/http.js'
import { shareJourney } from '../services/rooms.js'

export function makeDestinationsRouter() {
  const router = Router()
  router.get('/', (req, res) => {
    res.set('Cache-Control', 'public, max-age=300')
    send(res, destinations)
  })
  router.get('/:id', (req, res) => {
    const destination = findDestination(req.params.id)
    if (!destination) throw new HttpError(404, 'destination_not_found', 'That destination is not in the catalogue.')
    res.set('Cache-Control', 'public, max-age=300')
    send(res, destination)
  })
  return router
}

export function makeShareRouter(store) {
  const router = Router()
  router.get('/:token', async (req, res) => {
    const { token } = req.params
    const shared = /^[\w-]{43}$/.test(token) && await store.read(state => {
      const room = Object.values(state.rooms).find(room => room.shareId === token && room.itinerary)
      return room && shareJourney(room, findDestination(room.destinationId))
    })
    if (!shared) throw new HttpError(404, 'share_not_found', 'This journey link is no longer available.')
    res.set('Cache-Control', 'no-store')
    send(res, shared)
  })
  return router
}
