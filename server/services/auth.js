import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import nodemailer from 'nodemailer'

const derive = promisify(scrypt)
const lifetime = 7 * 24 * 60 * 60 * 1000
const resetLifetime = 30 * 60 * 1000
const cookieName = 'douvoyage_session'
const cookieFlags = config => ({ path: '/', httpOnly: true, sameSite: 'lax', secure: config.secureCookies })
const fallbackHash = `00000000000000000000000000000000:${'0'.repeat(128)}`
export const opaqueId = () => randomBytes(16).toString('hex')
export const randomToken = () => randomBytes(32).toString('base64url')
export const digest = token => createHash('sha256').update(token).digest('hex')

export function cookieToken(headers) {
  const entry = headers.cookie?.split(';').find(value => value.trim().startsWith(`${cookieName}=`))
  const value = entry?.trim().slice(cookieName.length + 1)
  return value && /^[\w-]{43}$/.test(value) ? value : null
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = await derive(password, salt, 64)
  return `${salt}:${hash.toString('hex')}`
}

export async function verifyPassword(password, stored) {
  const [salt, expected] = (stored || fallbackHash).split(':')
  const attempt = await derive(password, salt, 64)
  return timingSafeEqual(attempt, Buffer.from(expected, 'hex')) && Boolean(stored)
}

export function lookupUser(state, token) {
  if (!token) return null
  const session = state.sessions[digest(token)]
  return session?.expiresAt > Date.now() ? state.users[session.userId] || null : null
}

export function publicUser(user) {
  if (!user) return null
  const { id, name, email, isGuest, avatar, personality, createdAt, savedDestinations } = user
  return { id, name, email: email || null, isGuest, avatar, personality, createdAt, savedDestinations: savedDestinations || [] }
}

function prune(records) {
  const now = Date.now()
  for (const [key, record] of Object.entries(records)) {
    if (record.expiresAt <= now) delete records[key]
  }
}

export function newSession(state, userId, oldToken) {
  prune(state.sessions)
  if (oldToken) delete state.sessions[digest(oldToken)]
  const token = randomToken()
  state.sessions[digest(token)] = { userId, expiresAt: Date.now() + lifetime }
  return token
}

export function setSessionCookie(res, token, config) {
  res.cookie(cookieName, token, { ...cookieFlags(config), maxAge: lifetime })
}

export function clearSessionCookie(res, config) {
  res.clearCookie(cookieName, cookieFlags(config))
}

export function newReset(state, userId) {
  prune(state.resets)
  for (const [key, reset] of Object.entries(state.resets)) {
    if (reset.userId === userId) delete state.resets[key]
  }
  const token = randomToken()
  state.resets[digest(token)] = { userId, expiresAt: Date.now() + resetLifetime }
  return token
}

export function makeResetSender(config) {
  const transport = config.smtpUrl ? nodemailer.createTransport(config.smtpUrl) : null
  return async (email, token, localOrigin) => {
    const localApp = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(config.appUrl).hostname)
    const devUrl = !transport && !config.production && localApp && localOrigin
    const url = new URL('/reset-password', devUrl || config.appUrl)
    url.searchParams.set('token', token)
    if (!transport) return devUrl ? url.href : undefined
    try {
      await transport.sendMail({
        from: config.mailFrom,
        to: email,
        subject: 'Reset your DouVoyage password',
        text: `Use this link within 30 minutes to choose a new password: ${url.href}\n\nIf you did not request a reset, you can ignore this email.`,
      })
    } catch (error) {
      console.error('DouVoyage password reset email failed', error.code || error.name)
    }
  }
}
