import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { io } from 'socket.io-client'
import { createApplication } from '../server/app.js'
import { demoProfiles } from '../shared/preferences.js'

async function start(overrides = {}) {
  const application = await createApplication({
    dataFile: null, mongoUri: '', production: false, secureCookies: false,
    geminiKey: '', smtpUrl: '', ...overrides,
  })
  application.server.listen(0, '127.0.0.1')
  await once(application.server, 'listening')
  return { ...application, url: `http://127.0.0.1:${application.server.address().port}` }
}

function client(url) {
  let cookie = ''
  return {
    get cookie() { return cookie },
    async request(method, path, body, headers = {}) {
      const response = await fetch(`${url}/api${path}`, {
        method,
        headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
      })
      const nextCookie = response.headers.get('set-cookie')
      if (nextCookie) cookie = nextCookie.split(';', 1)[0]
      const { data, error } = await response.json()
      return { status: response.status, data, error, headers: response.headers }
    },
  }
}

async function data(client, method, path, body, status = 200) {
  const response = await client.request(method, path, body)
  assert.equal(response.status, status, JSON.stringify(response.error))
  return response.data
}

function live(application, traveller) {
  return io(application.url, { transports: ['websocket'], extraHeaders: { Cookie: traveller.cookie }, reconnection: false })
}

function nextEvent(socket, event, test) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, receive)
      reject(new Error(`Timed out waiting for ${event}`))
    }, 3500)
    function receive(value) {
      if (test && !test(value)) return
      clearTimeout(timer)
      socket.off(event, receive)
      resolve(value)
    }
    socket.on(event, receive)
  })
}

test('room membership protects data and live updates, and both travellers keep their own preferences and votes', async t => {
  const app = await start()
  t.after(() => app.close())
  const a = client(app.url)
  const b = client(app.url)
  const outsider = client(app.url)
  await data(a, 'POST', '/auth/guest', { name: 'Leena' }, 201)
  await data(b, 'POST', '/auth/guest', { name: 'Sam' }, 201)
  await data(outsider, 'POST', '/auth/guest', { name: 'Private viewer' }, 201)
  const room = await data(a, 'POST', '/rooms', { mode: 'collaborative' }, 201)
  const path = `/rooms/${room.id}`
  assert.match(room.code, /^DV-[A-F0-9]{6}$/)
  assert.equal(room.viewerSlot, 'A')
  assert.equal((await outsider.request('GET', path)).status, 404)
  assert.equal((await a.request('GET', `${path}/recommendations`)).error.code, 'profiles_pending')

  const userSocket = live(app, a)
  const strangerSocket = live(app, outsider)
  t.after(() => {
    userSocket.close()
    strangerSocket.close()
  })
  assert.equal((await userSocket.timeout(3000).emitWithAck('room:subscribe', { roomId: room.id })).ok, true)
  assert.equal((await strangerSocket.timeout(3000).emitWithAck('room:subscribe', { roomId: room.id })).ok, false)

  const connected = nextEvent(userSocket, 'room:update', event => event.roomId === room.id)
  const joined = await data(b, 'POST', '/rooms/join', { code: room.inviteToken })
  assert.equal(joined.viewerSlot, 'B')
  await connected
  assert.equal((await outsider.request('POST', '/rooms/join', { code: room.code })).error.code, 'room_full')
  assert.equal((await a.request('PUT', `${path}/preferences`, { slot: 'B', profile: demoProfiles[1] })).status, 403)

  const partnerSocket = live(app, b)
  t.after(() => partnerSocket.close())
  const online = nextEvent(userSocket, 'room:presence', event => event.slots.B)
  assert.equal((await partnerSocket.timeout(3000).emitWithAck('room:subscribe', { roomId: room.id })).ok, true)
  assert.deepEqual((await online).slots, { A: true, B: true })

  await data(a, 'PATCH', `${path}/progress`, { progress: 37, step: 2, draft: { activities: ['Photography'] } })
  assert.equal((await data(a, 'GET', path)).drafts.A.step, 2)
  assert.equal((await data(b, 'GET', path)).drafts.A, undefined)
  assert.equal((await data(b, 'GET', path)).slots.A.progress, 37)
  await Promise.all([
    data(a, 'PUT', `${path}/preferences`, { profile: demoProfiles[0] }),
    data(b, 'PUT', `${path}/preferences`, { profile: demoProfiles[1] }),
  ])
  const ready = await data(a, 'GET', path)
  assert.equal(ready.stage, 'compatibility')
  assert.equal(ready.slots.B.completed, true)
  assert.equal(ready.drafts.A, undefined)
  const comparison = await data(a, 'GET', `${path}/compatibility`)
  assert.ok(comparison.score > 0 && comparison.score <= 100)
  const ranked = await data(a, 'GET', `${path}/recommendations`)
  const destinationId = ranked.recommendations[0].destination.id
  await data(a, 'PUT', `${path}/votes`, { type: 'destinations', targetId: destinationId, value: 'love' })
  assert.equal((await a.request('POST', `${path}/destination`, { destinationId })).error.code, 'destination_not_approved')
  const votes = await data(b, 'PUT', `${path}/votes`, { type: 'destinations', targetId: destinationId, value: 'like' })
  assert.equal(votes.votes.destinations[destinationId].A, 'love')
  assert.equal(votes.votes.destinations[destinationId].B, 'like')
  await data(a, 'POST', `${path}/destination`, { destinationId })
  await data(b, 'POST', `${path}/leave`, {})
  assert.equal((await b.request('GET', path)).status, 404)
  assert.equal((await data(a, 'GET', path)).slots.B, null)
})

test('the development proxy allows same-origin signup and preserves the origin check', async t => {
  const app = await start({ origins: [] })
  t.after(() => app.close())
  const { createServer } = await import('vite')
  const { default: configureVite } = await import('../vite.config.js')
  const { proxy } = configureVite({ mode: 'development' }).server
  const apiProxy = typeof proxy['/api'] === 'string' ? app.url : { ...proxy['/api'], target: app.url }
  const vite = await createServer({
    configFile: false,
    logLevel: 'silent',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { host: '127.0.0.1', port: 0, hmr: false, proxy: { '/api': apiProxy } },
  })
  t.after(() => vite.close())
  await vite.listen()
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`
  const visitor = client(origin)
  const signup = { name: 'Proxy Tester', email: 'proxy-test@example.test', password: 'sample-password-123' }

  const blocked = await visitor.request('POST', '/auth/register', signup, {
    Origin: 'https://example.test',
  })
  assert.equal(blocked.status, 403)
  assert.equal(blocked.error.code, 'origin_denied')

  const response = await visitor.request('POST', '/auth/register', signup, {
    Origin: origin,
    'Sec-Fetch-Site': 'same-origin',
  })
  assert.equal(response.status, 201, JSON.stringify(response.error))
  assert.equal((await data(visitor, 'GET', '/auth/me')).id, response.data.id)
})

test('demo exercises the real planner, itinerary edits, budget and scrubbed sharing without external AI', async t => {
  const app = await start()
  t.after(() => app.close())
  const traveller = client(app.url)
  await data(traveller, 'POST', '/auth/guest', {}, 201)
  const room = await data(traveller, 'POST', '/rooms', { mode: 'demo' }, 201)
  const path = `/rooms/${room.id}`
  assert.equal(room.profiles.A.budget, 20000)
  assert.equal(room.profiles.B.budget, 25000)
  const inferred = await data(traveller, 'POST', '/preferences/extract', { description: 'A mountain hike and spa evening' })
  assert.match(inferred.source, /deterministic/)
  assert.ok(inferred.preferences.activities.includes('Trekking'))
  const ranked = await data(traveller, 'GET', `${path}/recommendations?fairness=0.4`)
  assert.ok(ranked.recommendations.length > 0 && ranked.recommendations.length <= 5)
  const destinationId = ranked.recommendations[0].destination.id
  await data(traveller, 'PUT', `${path}/votes`, { type: 'destinations', targetId: destinationId, value: 'love', slot: 'A' })
  await data(traveller, 'PUT', `${path}/votes`, { type: 'destinations', targetId: destinationId, value: 'like', slot: 'B' })
  const planned = await data(traveller, 'POST', `${path}/destination`, { destinationId, fairness: 0.4, generate: true })
  assert.ok(planned.itinerary.days.length > 0)
  const activityId = planned.itinerary.days[0].activities[0].id
  const lock = { action: { type: 'lock', activityId, locked: true }, version: planned.itinerary.version }
  assert.equal((await traveller.request('PATCH', `${path}/itinerary`, lock)).error.code, 'activity_not_approved')
  await data(traveller, 'PUT', `${path}/votes`, { type: 'activities', targetId: activityId, value: 'love', slot: 'A' })
  const voted = await data(traveller, 'PUT', `${path}/votes`, { type: 'activities', targetId: activityId, value: 'like', slot: 'B' })
  assert.equal(voted.approvedCount, 1)
  const updated = await data(traveller, 'PATCH', `${path}/itinerary`, lock)
  assert.equal(updated.itinerary.days[0].activities[0].locked, true)
  assert.equal((await traveller.request('PATCH', `${path}/itinerary`, lock)).status, 409)
  const budget = await data(traveller, 'GET', `${path}/budget`)
  assert.ok(budget.estimatedTotal > 0)
  assert.ok(budget.shares.a <= 20000 && budget.shares.b <= 25000)
  const settings = { split: 'custom', percentA: 45 }
  const stale = await traveller.request('PATCH', `${path}/budget`, { settings, version: planned.itinerary.version })
  assert.equal(stale.error?.code, 'write_conflict')
  const itemized = await data(traveller, 'PATCH', `${path}/budget`, { settings, version: updated.itinerary.version })
  assert.equal(itemized.itinerary.budget.settings.split, 'custom')
  assert.equal(itemized.itinerary.days[0].estimatedCost, itemized.itinerary.budget.daily[0].amount)
  const overrun = await traveller.request('PATCH', `${path}/budget`, { settings: { overrides: { accommodation: 1000000 } } })
  assert.equal(overrun.error?.code, 'budget_exceeded')
  await data(traveller, 'POST', `${path}/save`, {})
  const shared = await data(traveller, 'POST', `${path}/share`, {})
  const publicTrip = await data(client(app.url), 'GET', shared.path)
  assert.equal(publicTrip.destination.id, destinationId)
  assert.equal(publicTrip.itinerary.days[0].activities[0].id, activityId)
  assert.equal(publicTrip.itinerary.days[0].activities[0].estimatedCost, undefined)
  assert.equal(publicTrip.itinerary.days[0].activities[0].owner, undefined)
  assert.equal(publicTrip.profiles, undefined)
  assert.equal(publicTrip.itinerary.budget, undefined)
})

test('a guest can register without losing a trip and a reset invalidates old sessions', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'douvoyage-'))
  const dataFile = join(directory, 'store.json')
  const app = await start({ dataFile })
  let restarted
  t.after(async () => {
    if (app.server.listening) await app.close()
    if (restarted?.server.listening) await restarted.close()
    await rm(directory, { recursive: true, force: true })
  })
  const user = client(app.url)
  const guest = await data(user, 'POST', '/auth/guest', { name: 'Guest' }, 201)
  const room = await data(user, 'POST', '/rooms', { mode: 'local' }, 201)
  const password = 'an old passphrase'
  const email = 'traveller@example.com'
  const account = await data(user, 'POST', '/auth/register', { name: 'Traveller', email, password }, 201)
  assert.equal(account.isGuest, false)
  assert.equal(account.id, guest.id)
  assert.ok((await data(user, 'GET', '/rooms')).some(item => item.id === room.id))

  const untrusted = await user.request('POST', '/auth/logout', {}, { Origin: 'https://unrelated.example' })
  assert.equal(untrusted.status, 403)
  const session = user.cookie
  await app.close()
  restarted = await start({ dataFile })
  const resumed = client(restarted.url)
  const previous = await resumed.request('GET', '/auth/me', undefined, { Cookie: session })
  assert.equal(previous.data.id, guest.id)
  const result = await data(resumed, 'POST', '/auth/forgot-password', { email })
  const token = new URL(result.developmentResetUrl).searchParams.get('token')
  await data(resumed, 'POST', '/auth/reset-password', { token, password: 'a new passphrase' })
  const expired = await resumed.request('GET', '/auth/me', undefined, { Cookie: session })
  assert.equal(expired.data, null)
  assert.equal((await resumed.request('POST', '/auth/login', { email, password })).status, 401)
  await data(resumed, 'POST', '/auth/login', { email, password: 'a new passphrase' })
})

test('structured AI output is validated before using it and contact submissions remain available locally', async t => {
  const aiProvider = { structured: async () => ({ activities: ['An unknown option'] }) }
  const app = await start({ aiProvider })
  t.after(() => app.close())
  const traveller = client(app.url)
  await data(traveller, 'POST', '/auth/guest', {}, 201)
  const extracted = await data(traveller, 'POST', '/preferences/extract', { description: 'A beach trip with surfing' })
  assert.deepEqual(extracted, { source: 'deterministic', preferences: { categories: ['Beaches'], activities: ['Water sports'] } })
  assert.deepEqual(await data(traveller, 'POST', '/contact', {
    name: 'Ray', email: 'ray@example.com', message: 'Can I invite a traveller with a guest profile?',
  }, 201), { submitted: true })
  const inquiries = await app.store.read(state => Object.values(state.inquiries))
  assert.equal(inquiries[0].email, 'ray@example.com')
})
