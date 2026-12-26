// Pure rules for the library: no storage, no network, easy to test.
import { today } from './dates.js'

export const STATUSES = [
  { id: 'playing', name: 'Playing' },
  { id: 'backlog', name: 'Backlog' },
  { id: 'wishlist', name: 'Wishlist' },
  { id: 'finished', name: 'Finished' },
  { id: 'dropped', name: 'Dropped' },
]
export const statusName = (id) => STATUSES.find((s) => s.id === id)?.name ?? id
export const PARTS = [
  { id: 'story', name: 'Story' },
  { id: 'gameplay', name: 'Gameplay' },
  { id: 'visuals', name: 'Visuals' },
  { id: 'sound', name: 'Music and sound' },
]
const WORDS = ['', 'Awful', 'Bad', 'Poor', 'Weak', 'Okay', 'Decent', 'Good', 'Great', 'Amazing', 'Masterpiece']
export const ratingWord = (r) => (r ? WORDS[Math.max(1, Math.floor(r))] : 'Not rated')
export const PREFS = '_prefs'

export const partsAverage = (parts = {}) => {
  const v = PARTS.map((p) => parts[p.id]).filter(Boolean)
  return v.length < 2 ? null : Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 2) / 2
}

// Changing status fills in the dates people forget, and never overwrites one already set.
export function withStatus(game, status) {
  const next = { ...game, status }
  if (status === 'playing' && !game.startedOn) next.startedOn = today()
  if (status === 'finished' && !game.finishedOn) next.finishedOn = today()
  return next
}

const plain = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const yearOf = (g) => g.release?.date?.slice(0, 4)
// The same game can come from IGDB, Wikidata or be typed in by hand.
export const sameGame = (a, b) =>
  a.id === b.id || (plain(a.name) !== '' && plain(a.name) === plain(b.name) && (!yearOf(a) || !yearOf(b) || yearOf(a) === yearOf(b)))

// Same rule as sameGame, but quick enough to run over a whole month of releases.
export function makeFinder(games) {
  const ids = new Map(games.map((g) => [g.id, g]))
  const names = new Map()
  for (const g of games) names.set(plain(g.name), [...(names.get(plain(g.name)) ?? []), g])
  return (info) => ids.get(info.id) ?? names.get(plain(info.name))?.find((g) => sameGame(g, info))
}

// Two copies of the library become one: for each game the latest change wins, deletes included.
export function mergeRecords(a, b) {
  const out = { ...a }
  for (const [id, r] of Object.entries(b)) if (!out[id] || r.updatedAt > out[id].updatedAt) out[id] = r
  return out
}

export const SORTS = {
  recent: { name: 'Recently changed', fn: (a, b) => b.updatedAt.localeCompare(a.updatedAt) },
  name: { name: 'Name', fn: (a, b) => a.name.localeCompare(b.name) },
  rating: { name: 'Highest rated', fn: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name) },
  release: { name: 'Newest release', fn: (a, b) => (b.release?.date ?? '').localeCompare(a.release?.date ?? '') },
  hours: { name: 'Most hours', fn: (a, b) => (b.hours ?? 0) - (a.hours ?? 0) },
}

// A backup file must look like one before it touches the library.
export function readBackup(text) {
  const data = JSON.parse(text)
  if (data?.app !== 'savepoint' || typeof data.records !== 'object' || !data.records) throw new Error("This isn't a Savepoint backup file.")
  const good = {}
  for (const [id, r] of Object.entries(data.records)) {
    if (!r || r.id !== id || typeof r.updatedAt !== 'string') continue
    if (id !== PREFS && !r.deleted && (typeof r.name !== 'string' || !STATUSES.some((s) => s.id === r.status))) continue
    good[id] = r
  }
  return good
}

export function stats(games, year) {
  const done = games.filter((g) => g.finishedOn?.startsWith(String(year)) && g.status === 'finished')
  const rated = games.filter((g) => g.rating)
  const byScore = Array.from({ length: 10 }, (_, i) => rated.filter((g) => Math.max(1, Math.floor(g.rating)) === i + 1).length)
  const byMonth = Array.from({ length: 12 }, (_, i) => done.filter((g) => Number(g.finishedOn.slice(5, 7)) === i + 1).length)
  const genres = {}
  for (const g of rated) for (const x of g.genres ?? []) (genres[x] ??= []).push(g.rating)
  const avg = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
  return {
    done: done.length,
    hours: games.reduce((a, g) => a + (g.hours ?? 0), 0),
    average: avg(rated.map((g) => g.rating)),
    rated: rated.length,
    byScore,
    byMonth,
    top: [...rated].sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name)).slice(0, 5),
    genres: Object.entries(genres).filter(([, l]) => l.length > 1).map(([name, l]) => ({ name, avg: avg(l), count: l.length })).sort((a, b) => b.avg - a.avg).slice(0, 5),
  }
}
