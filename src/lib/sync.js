// Keeps this device and Supabase the same. Every row is one game; the latest change wins.
import { mergeRecords } from './library.js'

const TABLE = 'gametracker_records'
const PAGE = 1000

export async function pullAll(db) {
  const out = {}
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from(TABLE).select('id, data').order('id').range(from, from + PAGE - 1)
    if (error) throw error
    for (const row of data) out[row.id] = row.data
    if (data.length < PAGE) return out
  }
}

// `store` is passed in so this can be tested without a browser.
export async function syncOnce(db, userId, store) {
  const owner = store.getOwner()
  // Someone else's games are on this device: they are safe in that account, so don't mix them in.
  if (owner && owner !== userId) store.clearLibrary()
  store.setOwner(userId)

  const cloud = await pullAll(db)
  const mine = store.getRecords() // read after the wait, so edits made meanwhile are kept
  const merged = mergeRecords(mine, cloud)
  if (Object.keys(merged).some((id) => merged[id] !== mine[id])) store.mergeIn(cloud)
  const rows = Object.values(merged)
    .filter((r) => !cloud[r.id] || r.updatedAt > cloud[r.id].updatedAt)
    .map((r) => ({ user_id: userId, id: r.id, data: r }))
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from(TABLE).upsert(rows.slice(i, i + 200), { onConflict: 'user_id,id' })
    if (error) throw error
  }
  return { pushed: rows.length }
}
