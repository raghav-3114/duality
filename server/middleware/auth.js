import { cookieToken, lookupUser } from '../services/auth.js'
import { HttpError } from './http.js'

export function authContext(store) {
  return async (req, res, next) => {
    req.sessionToken = cookieToken(req.headers)
    req.user = await store.read(state => lookupUser(state, req.sessionToken))
    next()
  }
}

export function requireUser(req, res, next) {
  if (!req.user) return next(new HttpError(401, 'authentication_required', 'Sign in or continue as a guest to plan a journey.'))
  next()
}
