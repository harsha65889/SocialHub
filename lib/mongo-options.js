/**
 * One set of MongoDB connection settings for the whole app (lib/db.ts and lib/mongodb.js share
 * Mongoose's single connection, so they must ask for the same thing).
 *
 * Why these numbers (to keep the database tier small):
 *   - minPoolSize 0 + maxIdleTimeMS 60 s: connections close when idle instead of 5 staying open
 *     per process all day. Every open connection uses memory on the database server.
 *   - maxPoolSize 10: enough for this app's parallel queries; fewer open connections at peaks.
 *   - serverSelectionTimeoutMS / connectTimeoutMS 15 s: when the database is busy or unreachable a
 *     request fails in seconds (and lib/db.ts retries after its cooldown) instead of waiting up to
 *     10 hours while more requests pile up behind it.
 *   - socketTimeoutMS 5 min: a single query may run up to 5 minutes (the longest cron route's
 *     limit), never forever.
 * Each can be changed without a code change through the MONGO_* environment variables below.
 */
const num = (name, fallback) => {
  const v = Number(process.env[name])
  return Number.isFinite(v) && v >= 0 ? v : fallback
}

export const MONGO_OPTIONS = {
  bufferCommands: false,
  maxPoolSize: num("MONGO_MAX_POOL", 10),
  minPoolSize: num("MONGO_MIN_POOL", 0),
  maxIdleTimeMS: num("MONGO_MAX_IDLE_MS", 60_000),
  serverSelectionTimeoutMS: num("MONGO_SERVER_SELECTION_MS", 15_000),
  connectTimeoutMS: num("MONGO_CONNECT_TIMEOUT_MS", 15_000),
  socketTimeoutMS: num("MONGO_SOCKET_TIMEOUT_MS", 300_000),
  // Compress traffic between the app and the database: less data transfer billed when they are in
  // different clouds. zlib is built into Node (zstd and snappy would need extra packages).
  // MONGO_COMPRESSION=off turns it off.
  ...(process.env.MONGO_COMPRESSION === "off" ? {} : { compressors: ["zlib"] }),
}
