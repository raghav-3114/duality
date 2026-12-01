import { mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { getModels } from '../models/models.js'

const empty = () => ({ users: {}, rooms: {}, sessions: {}, resets: {}, inquiries: {} })
const id = 'douvoyage'

async function saveFile(path, state) {
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    const file = await open(temporary, 'wx', 0o600)
    try {
      await file.writeFile(JSON.stringify(state), 'utf8')
      await file.sync()
    } finally {
      await file.close()
    }
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}

async function fileAdapter(path) {
  let state = empty()
  if (path) {
    try {
      state = { ...state, ...JSON.parse(await readFile(path, 'utf8')) }
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  return {
    async load() { return { version: 0, state } },
    async save(next) {
      if (path) await saveFile(path, next)
      state = next
      return true
    },
    async close() {},
  }
}

async function mongoAdapter(config, destinations) {
  const connection = await mongoose.createConnection(config.mongoUri, {
    dbName: config.mongoDatabase,
    serverSelectionTimeoutMS: 5000,
  }).asPromise()
  const { State, Destination } = getModels(connection)
  try {
    await Destination.init()
    if (destinations.length) {
      await Destination.bulkWrite(destinations.map(record => ({
        updateOne: {
          filter: { id: record.id },
          update: { $set: { id: record.id, country: record.country, region: record.region, record } },
          upsert: true,
        },
      })))
    }
    await State.updateOne({ _id: id }, { $setOnInsert: { version: 0, ...empty() } }, { upsert: true })
  } catch (error) {
    await connection.close()
    throw error
  }
  return {
    async load() {
      const { _id, version, ...records } = await State.findById(id).lean()
      return { version, state: { ...empty(), ...records } }
    },
    async save(next, version) {
      const result = await State.updateOne({ _id: id, version }, { $set: next, $inc: { version: 1 } })
      return result.modifiedCount === 1
    },
    close() { return connection.close() },
  }
}

export async function createStore(config, destinations = []) {
  const adapter = config.mongoUri
    ? await mongoAdapter(config, destinations)
    : await fileAdapter(config.dataFile)
  let pending = Promise.resolve()
  return {
    async read(reader) {
      await pending
      return reader((await adapter.load()).state)
    },
    write(mutator) {
      const operation = pending.then(async () => {
        for (let attempt = 0; attempt < 6; attempt += 1) {
          const { version, state } = await adapter.load()
          const next = structuredClone(state)
          const result = mutator(next)
          if (await adapter.save(next, version)) return result
        }
        const error = new Error('Another traveller made a change. Please try again.')
        error.status = 409
        error.code = 'write_conflict'
        throw error
      })
      pending = operation.catch(() => {})
      return operation
    },
    async close() {
      await pending
      await adapter.close()
    },
  }
}
