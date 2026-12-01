import { Router } from 'express'
import { findDestination } from '../../shared/destinations.js'
import { HttpError, limiter, send } from '../middleware/http.js'
import { requireUser } from '../middleware/auth.js'
import { authSchemas } from '../validation/schemas.js'
import {
  clearSessionCookie, digest, hashPassword, lookupUser, makeResetSender,
  newReset, newSession, opaqueId, publicUser, setSessionCookie, verifyPassword,
} from '../services/auth.js'

export function makeAuthRouter({ store, config, events }) {
  const router = Router()
  const attempts = limiter(24, 15 * 60 * 1000, 'auth_rate_limit')
  const resetAttempts = limiter(8, 15 * 60 * 1000, 'reset_rate_limit')
  const deliver = makeResetSender(config)
  const existingUser = (state, email) => Object.values(state.users).find(user => user.email === email && !user.isGuest)

  router.get('/me', (req, res) => send(res, publicUser(req.user)))

  router.post('/register', attempts, async (req, res) => {
    const { name, email, password } = authSchemas.register.parse(req.body)
    const passwordHash = await hashPassword(password)
    const result = await store.write(state => {
      if (existingUser(state, email)) throw new HttpError(409, 'email_registered', 'An account already uses that email.')
      const current = lookupUser(state, req.sessionToken)
      const previous = current?.isGuest ? current : null
      const userId = previous?.id || opaqueId()
      const user = {
        id: userId,
        name,
        email,
        passwordHash,
        isGuest: false,
        avatar: previous?.avatar || '',
        personality: previous?.personality || null,
        savedDestinations: previous?.savedDestinations || [],
        createdAt: previous?.createdAt || new Date().toISOString(),
      }
      state.users[userId] = user
      return { user, token: newSession(state, userId, req.sessionToken) }
    })
    events.revoke(req.sessionToken)
    setSessionCookie(res, result.token, config)
    send(res, publicUser(result.user), 201)
  })

  router.post('/login', attempts, async (req, res) => {
    const { email, password } = authSchemas.login.parse(req.body)
    const user = await store.read(state => existingUser(state, email))
    if (!await verifyPassword(password, user?.passwordHash)) {
      throw new HttpError(401, 'invalid_credentials', 'That email and password did not match.')
    }
    const token = await store.write(state => {
      const current = state.users[user.id]
      if (current?.passwordHash !== user.passwordHash) {
        throw new HttpError(401, 'invalid_credentials', 'That email and password did not match.')
      }
      return newSession(state, user.id, req.sessionToken)
    })
    events.revoke(req.sessionToken)
    setSessionCookie(res, token, config)
    send(res, publicUser(user))
  })

  router.post('/guest', attempts, async (req, res) => {
    const { name = 'Guest traveller' } = authSchemas.guest.parse(req.body || {})
    if (req.user) return send(res, publicUser(req.user))
    const { user, token } = await store.write(state => {
      const id = opaqueId()
      const user = { id, name, isGuest: true, avatar: '', personality: null, savedDestinations: [], createdAt: new Date().toISOString() }
      state.users[id] = user
      return { user, token: newSession(state, id, req.sessionToken) }
    })
    setSessionCookie(res, token, config)
    send(res, publicUser(user), 201)
  })

  router.post('/logout', async (req, res) => {
    if (req.sessionToken) {
      await store.write(state => { delete state.sessions[digest(req.sessionToken)] })
      events.revoke(req.sessionToken)
    }
    clearSessionCookie(res, config)
    send(res, { signedOut: true })
  })

  router.post('/forgot-password', resetAttempts, async (req, res) => {
    const { email } = authSchemas.forgot.parse(req.body)
    const token = await store.write(state => {
      const user = existingUser(state, email)
      return user ? newReset(state, user.id) : null
    })
    const loopback = /^(?:127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || '')
    const host = req.get('host') || ''
    const localOrigin = loopback && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)
      ? `${req.protocol}://${host}` : null
    const developmentResetUrl = token ? await deliver(email, token, localOrigin) : undefined
    send(res, { sent: true, developmentResetUrl })
  })

  router.post('/reset-password', resetAttempts, async (req, res) => {
    const { token, password } = authSchemas.reset.parse(req.body)
    const passwordHash = await hashPassword(password)
    const result = await store.write(state => {
      const key = digest(token)
      const reset = state.resets[key]
      const user = reset && state.users[reset.userId]
      if (!user || reset.expiresAt <= Date.now()) {
        throw new HttpError(400, 'reset_expired', 'This reset link is invalid or expired. Request a new link.')
      }
      delete state.resets[key]
      user.passwordHash = passwordHash
      for (const [sessionKey, session] of Object.entries(state.sessions)) {
        if (session.userId === user.id) delete state.sessions[sessionKey]
      }
      return { user, token: newSession(state, user.id, req.sessionToken) }
    })
    events.revokeUser(result.user.id)
    setSessionCookie(res, result.token, config)
    send(res, publicUser(result.user))
  })

  router.patch('/profile', requireUser, async (req, res) => {
    const patch = authSchemas.profile.parse(req.body)
    if (patch.savedDestinations?.some(id => !findDestination(id))) {
      throw new HttpError(400, 'unknown_destination', 'One of the destinations could not be found.')
    }
    const user = await store.write(state => {
      const current = lookupUser(state, req.sessionToken)
      if (!current) throw new HttpError(401, 'authentication_required', 'Sign in to update your profile.')
      Object.assign(current, patch)
      if (patch.savedDestinations) current.savedDestinations = [...new Set(patch.savedDestinations)]
      return current
    })
    send(res, publicUser(user))
  })

  return router
}
