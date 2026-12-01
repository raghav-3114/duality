import { Router } from 'express'
import { makeRoomController } from '../controllers/room.js'
import { requireUser } from '../middleware/auth.js'
import { limiter, send } from '../middleware/http.js'
import { roomSchemas } from '../validation/schemas.js'

export function makeRoomsRouter(context) {
  const router = Router()
  const controller = makeRoomController(context)
  const handle = (method, status = 200) => async (req, res) => send(res, await controller[method](req), status)
  const inviteAttempts = limiter(30, 10 * 60 * 1000, 'invite_rate_limit')
  const generationAttempts = limiter(20, 60 * 1000, 'planner_rate_limit')
  router.use(requireUser)
  router.get('/', handle('list'))
  router.post('/', handle('create', 201))
  router.post('/join', inviteAttempts, handle('join'))
  router.get('/:id', handle('get'))
  router.post('/:id/leave', handle('leave'))
  router.patch('/:id/progress', handle('progress'))
  router.put('/:id/preferences', handle('preferences'))
  router.patch('/:id/stage', handle('stage'))
  router.get('/:id/compatibility', handle('compatibility'))
  router.get('/:id/recommendations', handle('recommendations'))
  router.put('/:id/votes', handle('vote'))
  router.post('/:id/destination', generationAttempts, handle('destination'))
  router.post('/:id/itinerary/generate', generationAttempts, handle('generate'))
  router.patch('/:id/itinerary', handle('edit'))
  router.get('/:id/itinerary/alternatives/:activityId', handle('alternatives'))
  router.get('/:id/budget', handle('budget'))
  router.patch('/:id/budget', handle('updateBudget'))
  router.post('/:id/save', handle('save'))
  router.post('/:id/share', handle('share'))
  return router
}

export function makePreferenceRouter(planner) {
  const router = Router()
  router.post('/extract', requireUser, limiter(20, 60 * 1000), async (req, res) => {
    const { description } = roomSchemas.extract.parse(req.body)
    send(res, await planner.extract(description))
  })
  return router
}
