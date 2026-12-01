import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import helmet from 'helmet'
import { destinations } from '../shared/destinations.js'
import { getConfig } from './config/env.js'
import { authContext } from './middleware/auth.js'
import { errorHandler, HttpError, limiter, protectOrigins, send } from './middleware/http.js'
import { makeAuthRouter } from './routes/auth.js'
import { makeContactRouter } from './routes/contact.js'
import { makeDestinationsRouter, makeShareRouter } from './routes/destinations.js'
import { makePreferenceRouter, makeRoomsRouter } from './routes/rooms.js'
import { makePlanner } from './services/ai.js'
import { createStore } from './services/store.js'
import { makeRealtime } from './sockets/rooms.js'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const entry = path.join(dist, 'index.html')

export async function createApplication(overrides = {}) {
  const config = getConfig(overrides)
  const store = await createStore(config, destinations)
  const app = express()
  const server = createServer(app)
  const events = makeRealtime(server, store, config)
  const planner = makePlanner(config, overrides.aiProvider)
  const context = { config, store, events, planner }
  app.set('trust proxy', config.trustProxy)
  app.disable('x-powered-by')
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        connectSrc: ["'self'", 'wss:', 'https://router.project-osrm.org', ...(config.routingOrigin ? [config.routingOrigin] : [])],
        upgradeInsecureRequests: config.secureCookies ? [] : null,
      },
    },
    strictTransportSecurity: config.secureCookies,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }))
  const api = express.Router()
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  api.use(protectOrigins(config))
  api.use(limiter(360, 60 * 1000))
  api.use(express.json({ limit: '96kb' }))
  api.get('/health', (req, res) => send(res, { ready: true }))
  api.use('/destinations', makeDestinationsRouter())
  api.use('/shared', makeShareRouter(store))
  api.use('/contact', makeContactRouter(context))
  api.use(authContext(store))
  api.use('/auth', makeAuthRouter(context))
  api.use('/rooms', makeRoomsRouter(context))
  api.use('/preferences', makePreferenceRouter(planner))
  api.use((req, res, next) => next(new HttpError(404, 'route_not_found', 'This link could not be found.')))
  app.use('/api', api)

  if (existsSync(entry)) {
    app.use(express.static(dist, {
      index: false,
      setHeaders(res, file) {
        if (file.includes(`${path.sep}assets${path.sep}`)) res.set('Cache-Control', 'public, max-age=31536000, immutable')
        else res.set('Cache-Control', 'public, max-age=1800')
      },
    }))
    app.get('/{*route}', (req, res) => {
      if (path.extname(req.path)) return res.sendStatus(404)
      res.set('Cache-Control', 'no-cache').sendFile(entry)
    })
  } else {
    app.get('/', (req, res) => send(res, { service: 'DouVoyage API' }))
  }
  app.use(errorHandler)
  return {
    app, server, config, store, io: events.io,
    async close() {
      await new Promise(resolve => events.io.close(resolve))
      await store.close()
    },
  }
}
