import { Router } from 'express'
import nodemailer from 'nodemailer'
import { limiter, send } from '../middleware/http.js'
import { opaqueId } from '../services/auth.js'
import { contactSchema } from '../validation/schemas.js'

export function makeContactRouter({ config, store }) {
  const router = Router()
  const transport = config.smtpUrl && config.contactEmail ? nodemailer.createTransport(config.smtpUrl) : null
  router.post('/', limiter(6, 15 * 60 * 1000, 'contact_rate_limit'), async (req, res) => {
    const inquiry = contactSchema.parse(req.body)
    await store.write(state => {
      state.inquiries[opaqueId()] = { ...inquiry, createdAt: new Date().toISOString() }
    })
    if (transport) {
      try {
        await transport.sendMail({
          from: config.mailFrom,
          to: config.contactEmail,
          replyTo: inquiry.email,
          subject: 'New DouVoyage contact inquiry',
          text: `${inquiry.name}\n\n${inquiry.message}`,
        })
      } catch (error) {
        console.error('DouVoyage contact forwarding failed', error.code || error.name)
      }
    }
    send(res, { submitted: true }, 201)
  })
  return router
}
