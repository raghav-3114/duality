import mongoose from 'mongoose'

const { Schema } = mongoose
const { Mixed } = Schema.Types
const embedded = { _id: false, minimize: false }
const slot = new Schema(
  { userId: String, name: String, progress: Number, completed: Boolean },
  embedded,
)
const user = new Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  email: String,
  passwordHash: String,
  avatar: String,
  isGuest: Boolean,
  personality: Mixed,
  savedDestinations: [String],
  createdAt: String,
}, embedded)
const vote = new Schema({ A: String, B: String, updatedAt: String }, embedded)
const preference = new Schema({
  name: String,
  categories: [String],
  climate: String,
  vibes: [String],
  budget: Number,
  currency: String,
  flexibility: String,
  accommodationBudget: String,
  startingCity: String,
  startingCountry: String,
  departureDate: String,
  returnDate: String,
  duration: Number,
  scope: String,
  transport: [String],
  activities: [String],
  energy: String,
  accommodation: String,
  crowd: String,
  food: String,
  pace: String,
  accessibility: [String],
  avoid: [String],
  mustHave: [String],
  importance: Mixed,
  description: String,
}, embedded)
const expenseSettings = new Schema({
  split: String,
  percentA: Number,
  overrides: Mixed,
  individual: Mixed,
}, embedded)
const activity = new Schema({
  id: { type: String, required: true },
  catalogueId: String,
  dayNumber: Number,
  startTime: String,
  endTime: String,
  name: String,
  description: String,
  location: String,
  coordinates: [Number],
  category: String,
  estimatedCost: Number,
  estimatedDuration: Number,
  scoreA: Number,
  scoreB: Number,
  owner: String,
  alternatives: [String],
  locked: Boolean,
}, { ...embedded, strict: false })
const day = new Schema({
  number: Number,
  date: String,
  title: String,
  image: String,
  activities: [activity],
  transportation: String,
  estimatedCost: Number,
}, { ...embedded, strict: false })
const itinerary = new Schema({
  destinationId: String,
  days: [day],
  allocation: Mixed,
  source: String,
  version: Number,
  budget: Mixed,
  satisfaction: Mixed,
}, { ...embedded, strict: false })
const room = new Schema({
  id: { type: String, required: true },
  code: String,
  inviteToken: String,
  creatorId: String,
  mode: String,
  name: String,
  stage: String,
  slots: { A: slot, B: slot },
  profiles: { A: preference, B: preference },
  drafts: { A: Mixed, B: Mixed },
  votes: {
    destinations: { type: Map, of: vote },
    activities: { type: Map, of: vote },
  },
  destinationId: String,
  fairness: Number,
  preferencesVersion: Number,
  revision: Number,
  itinerary,
  budgetConfig: expenseSettings,
  savedAt: String,
  shareId: String,
  sharedAt: String,
  createdAt: String,
  updatedAt: String,
}, embedded)

// A single versioned document commits room, vote, expense and session changes
// together, including on a standalone Mongo instance without transactions.
const state = new Schema({
  _id: String,
  version: { type: Number, required: true },
  users: { type: Map, of: user },
  rooms: { type: Map, of: room },
  sessions: {
    type: Map,
    of: new Schema({ userId: String, expiresAt: Number }, embedded),
  },
  resets: {
    type: Map,
    of: new Schema({ userId: String, expiresAt: Number }, embedded),
  },
  inquiries: {
    type: Map,
    of: new Schema({ name: String, email: String, message: String, createdAt: String }, embedded),
  },
}, { minimize: false, versionKey: false })

const destination = new Schema({
  id: { type: String, required: true, unique: true },
  country: { type: String, index: true },
  region: { type: String, index: true },
  record: { type: Mixed, required: true },
}, { versionKey: false })

export function getModels(connection) {
  return {
    State: connection.model('WorkspaceState', state),
    Destination: connection.model('Destination', destination),
  }
}
