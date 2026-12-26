// IGDB, through our own small server function (the key must never reach the browser).
import { iso } from './dates.js'

const SKIP = new Set(['Mod', 'Fork', 'Pack / Addon', 'Pack', 'Update', 'Bundle', 'Season', 'Episode'])
const KEEP = { Remake: 'Remake', Remaster: 'Remaster', Expansion: 'Expansion', 'Standalone Expansion': 'Expansion', DLC: 'DLC', 'DLC Addon': 'DLC', Port: 'Port' }
const SHORT = { 'PC (Microsoft Windows)': 'PC', 'PlayStation 5': 'PS5', 'PlayStation 4': 'PS4', 'PlayStation 3': 'PS3', 'Xbox Series X|S': 'Xbox Series', 'Nintendo Switch': 'Switch', 'Nintendo Switch 2': 'Switch 2' }

// IGDB stamps are midnight UTC. `human` ("Mar 05, 2027", "Q2 2027", "2027", "TBD") says how exact they are.
export function toRelease({ date, human = '' }) {
  if (!date || /TBD/i.test(human)) return null
  const d = new Date(date * 1000)
  const day = iso(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const h = human.trim()
  const precision = /^\d{4}$/.test(h) ? 'year' : /^Q[1-4]\b/i.test(h) ? 'quarter' : /^[a-z]+,? \d{4}$/i.test(h) ? 'month' : 'day'
  return { date: day, precision }
}

export function shape(g) {
  const dates = (g.release_dates ?? []).map(toRelease).filter(Boolean)
    .sort((a, b) => (a.precision === 'day' ? 0 : 1) - (b.precision === 'day' ? 0 : 1) || a.date.localeCompare(b.date))
  if (!dates.length && g.first_release_date) dates.push(toRelease({ date: g.first_release_date }))
  return {
    id: `igdb:${g.id}`,
    name: g.name,
    kind: KEEP[g.game_type?.type] ?? '',
    release: dates[0] ?? null,
    dates,
    platforms: [...new Set((g.platforms ?? []).map((p) => SHORT[p.name] ?? p.name))],
    genres: (g.genres ?? []).map((x) => x.name).slice(0, 4),
    dev: (g.involved_companies ?? []).filter((c) => c.developer).map((c) => c.company?.name).filter(Boolean).slice(0, 2).join(', '),
    covers: g.cover?.image_id ? [`https://images.igdb.com/igdb/image/upload/t_cover_big_2x/${g.cover.image_id}.jpg`] : [],
    pop: (g.hypes ?? 0) + (g.total_rating_count ?? 0),
  }
}

const usable = (list) => {
  const seen = new Set()
  return list.filter((g) => !SKIP.has(g.game_type?.type) && !seen.has(g.id) && seen.add(g.id)).map(shape)
}

export const makeIgdb = (call) => ({
  search: async (text) => usable(await call({ op: 'search', text })),
  byIds: async (ids) => usable(await call({ op: 'ids', ids: ids.map((id) => Number(id.split(':')[1])) })),
  month: async (from, to) =>
    usable(await call({ op: 'between', from, to })).flatMap((g) => {
      const release = g.dates.find((d) => d.date >= from && d.date < to && (d.precision === 'day' || d.precision === 'month'))
      return release ? [{ ...g, release }] : []
    }).sort((a, b) => b.pop - a.pop),
  someday: async (year) =>
    usable(await call({ op: 'someday', year })).flatMap((g) => {
      const release = g.dates.find((d) => d.date.startsWith(String(year)) && (d.precision === 'quarter' || d.precision === 'year'))
      // a game that already has an exact date belongs in its month, not here
      return release && !g.dates.some((d) => d.precision === 'day') ? [{ ...g, release }] : []
    }),
})
