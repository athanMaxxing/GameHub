// Where game info comes from: IGDB when it's switched on, Wikidata otherwise (and as a backup).
import * as wikidata from './wikidata.js'
import { makeIgdb } from './igdb.js'
import { supabase } from './supabase.js'
import { lastDay, iso, toDate } from './dates.js'

const local = __IGDB_LOCAL__ // the dev server answers itself when .env.local has the Twitch keys
const useIgdb = local || (Boolean(supabase) && import.meta.env.VITE_IGDB === 'on')

const igdb = makeIgdb(async (body) => {
  if (local) {
    const res = await fetch('/igdb', { method: 'POST', body: JSON.stringify(body) })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error)
    return data
  }
  const { data, error } = await supabase.functions.invoke('igdb', { body })
  if (error) throw error
  return data
})

async function run(op, ...args) {
  if (useIgdb) {
    try {
      return { list: await igdb[op](...args), from: 'IGDB' }
    } catch (err) {
      console.warn('IGDB failed, using Wikidata instead:', err)
    }
  }
  return { list: await wikidata[op](...args), from: 'Wikidata' }
}

const HOURS = 3600_000
const PREFIX = 'savepoint.cache.'
const pending = new Map() // two askers at the same moment share one request
function cached(key, hours, load) {
  if (!pending.has(key)) pending.set(key, readOrLoad(key, hours, load).finally(() => pending.delete(key)))
  return pending.get(key)
}
async function readOrLoad(key, hours, load) {
  const name = PREFIX + key
  let old = null
  try {
    old = JSON.parse(localStorage.getItem(name))
  } catch { /* damaged entry: load again */ }
  if (old && Date.now() - old.at < hours * HOURS) return old.value
  try {
    const value = await load()
    const text = JSON.stringify({ at: Date.now(), value })
    try {
      localStorage.setItem(name, text)
    } catch {
      clearCache() // full: the calendar cache goes first, never the library
    }
    return value
  } catch (err) {
    if (old) return old.value // offline: an older calendar beats none
    throw err
  }
}
export function clearCache() {
  for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k)
}

export const searchGames = (text) => run('search', text)
export const monthReleases = (key) => {
  const to = toDate(lastDay(key))
  to.setDate(to.getDate() + 1)
  return cached(`m.${useIgdb}.${key}`, 12, () => run('month', `${key}-01`, iso(to)))
}
export const somedayReleases = (year) => cached(`y.${useIgdb}.${year}`, 24, () => run('someday', year))

// Fresh info for games already in the library, whichever source they came from.
export async function refreshGames(ids) {
  const wd = ids.filter((id) => id.startsWith('wikidata:'))
  const ig = useIgdb ? ids.filter((id) => id.startsWith('igdb:')) : []
  const parts = await Promise.all([wd.length ? wikidata.byIds(wd) : [], ig.length ? igdb.byIds(ig) : []])
  return parts.flat()
}
