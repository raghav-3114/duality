import 'dotenv/config'
import path from 'node:path'

const read = (key, fallback = '') => process.env[key] || fallback
const flag = key => read(key).toLowerCase() === 'true'
const httpsOrigin = value => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.origin : ''
  } catch {
    return ''
  }
}

export function getConfig(overrides = {}) {
  const production = process.env.NODE_ENV === 'production'
  // Render provides this URL to the named service at runtime.
  const defaultAppUrl = read('RENDER_EXTERNAL_URL') === 'https://duovoyage-api.onrender.com'
    ? 'https://duovoyage.vercel.app'
    : 'http://localhost:5173'
  const appUrl = read('APP_URL', defaultAppUrl).replace(/\/$/, '')
  return {
    port: Number(read('PORT', '3001')),
    production,
    appUrl,
    origins: [appUrl, ...read('APP_ORIGINS').split(',')].map(value => value.trim()).filter(Boolean),
    secureCookies: flag('SECURE_COOKIES') || production && appUrl.startsWith('https://'),
    trustProxy: read('TRUST_PROXY') ? Number(read('TRUST_PROXY')) || false : false,
    mongoUri: read('MONGODB_URI'),
    mongoDatabase: read('MONGODB_DATABASE', 'douvoyage'),
    dataFile: path.resolve(read('DOUVOYAGE_DATA_FILE', 'data/douvoyage.json')),
    geminiKey: read('GEMINI_API_KEY'),
    geminiModel: read('GEMINI_MODEL', 'gemini-2.5-flash'),
    smtpUrl: read('SMTP_URL'),
    mailFrom: read('MAIL_FROM', 'DouVoyage <hello@douvoyage.local>'),
    contactEmail: read('CONTACT_EMAIL'),
    routingOrigin: httpsOrigin(read('VITE_ROUTING_API_URL')),
    ...overrides,
  }
}
