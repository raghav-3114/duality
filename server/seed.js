import { destinations } from '../shared/destinations.js'
import { getConfig } from './config/env.js'
import { createStore } from './services/store.js'

const config = getConfig()
const store = await createStore(config, destinations)
if (!config.mongoUri) await store.write(() => {})
await store.close()
console.log(`DouVoyage has ${destinations.length} curated destinations ready in ${config.mongoUri ? 'MongoDB' : 'the bundled catalogue'}.`)
