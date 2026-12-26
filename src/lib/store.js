// The library lives on the device first, so the app opens instantly and works offline. sync.js copies it to Supabase.
import { useSyncExternalStore } from 'react'
import { mergeRecords, PREFS } from './library.js'

const KEY = 'savepoint.library'
const OWNER = 'savepoint.owner'
const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {}
  } catch {
    return {}
  }
}

let records = read()
let view = build()
const listeners = new Set()
const editListeners = new Set()

function build() {
  const all = Object.values(records).filter((r) => !r.deleted)
  return { games: all.filter((r) => r.id !== PREFS), prefs: records[PREFS] ?? {} }
}
function commit(next, edited) {
  localStorage.setItem(KEY, JSON.stringify(next)) // throws when full, before anything on screen changes
  records = next
  view = build()
  listeners.forEach((f) => f())
  if (edited) editListeners.forEach((f) => f())
}
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  records = read()
  view = build()
  listeners.forEach((f) => f())
})

export const onEdit = (f) => {
  editListeners.add(f)
  return () => editListeners.delete(f)
}
const subscribe = (f) => {
  listeners.add(f)
  return () => listeners.delete(f)
}
export const useLibrary = () => useSyncExternalStore(subscribe, () => view)
export const getRecords = () => records
export const getGames = () => view.games

const now = () => new Date().toISOString()
export const saveGame = (game) => commit({ ...records, [game.id]: { ...game, deleted: false, updatedAt: now() } }, true)
export const saveGames = (games) => {
  const at = now()
  commit({ ...records, ...Object.fromEntries(games.map((g) => [g.id, { ...g, updatedAt: at }])) }, true)
}
export const removeGame = (id) => commit({ ...records, [id]: { id, deleted: true, updatedAt: now() } }, true)
export const savePrefs = (patch) => commit({ ...records, [PREFS]: { ...records[PREFS], id: PREFS, ...patch, updatedAt: now() } }, true)
export const mergeIn = (incoming, edited = false) => commit(mergeRecords(records, incoming), edited)

export const getOwner = () => localStorage.getItem(OWNER)
export const setOwner = (id) => (id ? localStorage.setItem(OWNER, id) : localStorage.removeItem(OWNER))
export const clearLibrary = () => commit({}, false)

export const newGame = (info, status) => ({
  id: info.id ?? `own:${crypto.randomUUID()}`,
  name: info.name,
  kind: info.kind ?? '',
  release: info.release ?? null,
  platforms: info.platforms ?? [],
  genres: info.genres ?? [],
  dev: info.dev ?? '',
  covers: info.covers ?? [],
  status,
  rating: null,
  parts: {},
  notes: '',
  hours: null,
  playedOn: '',
  startedOn: '',
  finishedOn: '',
  fav: false,
  addedAt: now(),
})
