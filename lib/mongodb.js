import mongoose from "mongoose"
import { MONGO_OPTIONS } from "./mongo-options.js"

const MONGODB_URI = process.env.MONGODB_URI
const globalForMongo = globalThis

if (!globalForMongo.__metaMongo) {
  globalForMongo.__metaMongo = {
    conn: null,
    promise: null,
    lastFailureAt: 0,
  }
}

function getState() {
  return globalForMongo.__metaMongo
}

export async function connectMongoDB() {
  const state = getState()
  if (state.conn) return state.conn

  if (!MONGODB_URI) {
    console.error("[MongoDB] MONGODB_URI is not set")
    return null
  }

  if (state.lastFailureAt && Date.now() - state.lastFailureAt < 15_000) {
    return null
  }

  if (!state.promise) {
    state.promise = mongoose
      // The same settings as lib/db.ts (one shared Mongoose connection): lib/mongo-options.js.
      .connect(MONGODB_URI, MONGO_OPTIONS)
      .then((conn) => {
        state.lastFailureAt = 0
        return conn
      })
      .catch((error) => {
        state.lastFailureAt = Date.now()
        state.promise = null
        console.error("[MongoDB] Connection failed:", error?.message || error)
        return null
      })
  }

  state.conn = await state.promise
  return state.conn
}

export function isMongoConnected() {
  return mongoose.connection.readyState === 1
}
