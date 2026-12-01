import { rateLimit } from 'express-rate-limit'
import { ZodError } from 'zod'

export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

export const send = (res, data, status = 200) => res.status(status).json({ data })

export function limiter(limit, windowMs, code = 'rate_limit') {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({ error: { code, message: 'Please wait a moment before trying again.' } })
    },
  })
}

export function isAllowedOrigin(origin, host, protocol, config) {
  if (!origin) return true
  try {
    const expected = new URL(origin)
    return config.origins.includes(expected.origin)
      || expected.host === host && expected.protocol === protocol
  } catch {
    return false
  }
}

export function protectOrigins(config) {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
    if (!isAllowedOrigin(req.get('origin'), req.get('host'), `${req.protocol}:`, config)
      || req.get('sec-fetch-site') === 'cross-site') {
      return next(new HttpError(403, 'origin_denied', 'This request came from another site.'))
    }
    next()
  }
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)
  if (error instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'validation',
        message: error.issues[0]?.message || 'Check the fields and try again.',
        details: error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })),
      },
    })
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'invalid_json', message: 'The request contains invalid JSON.' } })
  }
  if (error.status && error.status < 500) {
    const { status, code = 'request_error', message, details } = error
    return res.status(status).json({ error: { code, message, details } })
  }
  console.error('DouVoyage request failed', error.name, error.code || '')
  return res.status(500).json({ error: { code: 'server_error', message: 'The request could not be completed. Please try again.' } })
}
