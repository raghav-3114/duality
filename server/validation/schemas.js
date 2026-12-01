import { z } from 'zod'

const compact = (length, minimum = 0) => z.string().trim().min(minimum).max(length)
const name = compact(64, 1).refine(value => !/[\u0000-\u001f\u007f]/.test(value), 'Enter a name without control characters.')
const email = z.string().trim().email().max(254).transform(value => value.toLowerCase())
const password = z.string().min(8, 'Use at least eight characters for your password.').max(128)
const slot = z.enum(['A', 'B']).optional()
const identifier = compact(100, 1).regex(/^[a-zA-Z0-9_-]+$/, 'Invalid identifier.')
const fairness = z.number().finite().min(0).max(0.5).default(0.3)
const amount = z.number().finite().nonnegative().max(10_000_000)
const draftField = z.union([
  compact(2000), z.number().finite(), z.array(compact(80)).max(24),
  z.record(compact(80, 1), z.enum(['essential', 'important', 'optional'])),
])

export const authSchemas = {
  register: z.object({ name, email, password }),
  login: z.object({ email, password: z.string().min(1).max(128) }),
  guest: z.object({ name: name.optional() }),
  forgot: z.object({ email }),
  reset: z.object({ token: z.string().regex(/^[\w-]{43}$/), password }),
  profile: z.object({
    name: name.optional(),
    avatar: compact(300).refine(value => value.length <= 8 || /^https:\/\/[^\s]+$/.test(value), 'Enter an emoji or HTTPS image URL.').optional(),
    savedDestinations: z.array(identifier).max(100).optional(),
  }),
}

export const roomSchemas = {
  create: z.object({
    mode: z.enum(['collaborative', 'local', 'demo']).default('collaborative'),
    names: z.tuple([name, name]).optional(),
    name: compact(100, 1).optional(),
  }),
  join: z.object({ code: compact(100, 1) }),
  progress: z.object({
    progress: z.number().int().min(0).max(100),
    slot,
    draft: z.record(compact(40, 1), draftField).optional(),
    step: z.number().int().min(0).max(8).optional(),
  }),
  stage: z.object({ stage: z.enum(['room', 'compatibility', 'recommendations', 'itinerary', 'budget', 'summary']) }),
  preference: z.object({ profile: z.unknown(), slot }),
  extract: z.object({ description: compact(2000, 1) }),
  fairness: z.coerce.number().finite().min(0).max(0.5).default(0.3),
  destination: z.object({ destinationId: identifier, slot, fairness, generate: z.boolean().default(false) }),
  vote: z.object({
    type: z.enum(['destinations', 'activities']),
    targetId: identifier,
    value: z.enum(['love', 'like', 'neutral', 'reject']),
    slot,
  }),
  generate: z.object({
    allocation: z.object({
      a: z.number().finite().min(0).max(100),
      b: z.number().finite().min(0).max(100),
      both: z.number().finite().min(0).max(100),
    }).refine(allocation => allocation.a + allocation.b + allocation.both > 0, 'Allocate at least one activity.').optional(),
  }),
  itineraryEdit: z.object({
    version: z.number().int().positive().optional(),
    action: z.object({
      type: z.enum(['delete', 'add', 'replace', 'move', 'shuffle', 'regenerate', 'lock']),
      activityId: identifier.optional(),
      catalogueId: identifier.optional(),
      dayNumber: z.number().int().positive().max(30).optional(),
      toDayNumber: z.number().int().positive().max(30).optional(),
      toIndex: z.number().int().nonnegative().max(99).optional(),
      locked: z.boolean().optional(),
      activity: z.object({
        name: compact(120, 1),
        description: compact(600).optional(),
        location: compact(130).optional(),
        category: compact(80).optional(),
        estimatedCost: amount,
        estimatedDuration: z.number().int().min(15).max(180),
        owner: z.enum(['A', 'B', 'Both']).default('Both'),
        accessibility: z.array(compact(80)).max(8).optional(),
        coordinates: z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]).optional(),
      }).optional(),
    }),
  }),
  budget: z.object({
    version: z.number().int().positive().optional(),
    settings: z.object({
      split: z.enum(['equal', 'custom']).default('equal'),
      percentA: z.number().finite().min(0).max(100).default(50),
      overrides: z.record(identifier, amount).default({}),
      individual: z.object({
        a: z.record(identifier, amount).default({}),
        b: z.record(identifier, amount).default({}),
      }).default({ a: {}, b: {} }),
    }),
  }),
}

export const contactSchema = z.object({ name, email, message: compact(3000, 5) })
