import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { countdown, daysUntil, fmtRelease, isOut, iso, lastDay, releaseEnd, shiftMonth } from '../src/lib/dates.js'
import { mergeRecords, partsAverage, readBackup, sameGame, stats, withStatus } from '../src/lib/library.js'
import { shape, toRelease } from '../src/lib/igdb.js'
import { syncOnce } from '../src/lib/sync.js'
import { icsFor } from '../src/lib/ics.js'
import { handle, queries } from '../supabase/functions/igdb/index.ts'

const day = (date) => ({ date, precision: 'day' })

test('release dates that are not exact', () => {
  assert.equal(releaseEnd({ date: '2027-04-01', precision: 'quarter' }), '2027-06-30')
  assert.equal(releaseEnd({ date: '2028-02-01', precision: 'month' }), '2028-02-29')
  assert.equal(fmtRelease({ date: '2027-12-31', precision: 'quarter' }), 'Q4 2027')
  assert.equal(isOut({ date: '2026-01-01', precision: 'year' }, '2026-12-26'), false)
  assert.equal(isOut(day('2026-12-26'), '2026-12-26'), true)
  assert.equal(isOut(null), false)
  assert.equal(daysUntil(day('2027-03-30'), '2027-03-27'), 3) // over the clock change
  assert.equal(countdown(null), '')
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(lastDay('2026-12'), '2026-12-31')
  assert.equal(iso(new Date(2026, 0, 5, 0, 30)), '2026-01-05')
})

test('IGDB dates keep their precision and their day', () => {
  const at = (s) => Date.parse(`${s}T00:00:00Z`) / 1000
  assert.deepEqual(toRelease({ date: at('2027-03-05'), human: 'Mar 05, 2027' }), day('2027-03-05'))
  assert.deepEqual(toRelease({ date: at('2027-06-30'), human: 'Q2 2027' }), { date: '2027-06-30', precision: 'quarter' })
  assert.equal(toRelease({ date: at('2027-12-31'), human: '2027' }).precision, 'year')
  assert.equal(toRelease({ date: at('2027-03-31'), human: 'Mar 2027' }).precision, 'month')
  assert.equal(toRelease({ human: 'TBD' }), null)
  const g = shape({ id: 5, name: 'X', release_dates: [{ date: at('2026-12-31'), human: '2026' }, { date: at('2027-01-09'), human: 'Jan 09, 2027' }] })
  assert.deepEqual(g.release, day('2027-01-09'))
})

test('library rules', () => {
  assert.equal(partsAverage({ story: 8 }), null)
  assert.equal(partsAverage({ story: 8, sound: 9 }), 8.5)
  assert.equal(withStatus({ finishedOn: '2020-01-01' }, 'finished').finishedOn, '2020-01-01')
  assert.ok(withStatus({}, 'finished').finishedOn)
  assert.ok(sameGame({ id: 'a', name: 'Pokémon: Red' }, { id: 'b', name: 'pokemon red' }))
  assert.ok(!sameGame({ id: 'a', name: 'Fable', release: day('2004-09-14') }, { id: 'b', name: 'Fable', release: day('2027-02-23') }))
  assert.ok(sameGame({ id: 'a', name: '原神' }, { id: 'b', name: '原神' }))
  assert.ok(!sameGame({ id: 'a', name: '!!!' }, { id: 'b', name: '???' }))
  const m = mergeRecords({ x: { updatedAt: '2', v: 'mine' }, y: { updatedAt: '1' } }, { x: { updatedAt: '1' }, y: { updatedAt: '3', deleted: true } })
  assert.equal(m.x.v, 'mine')
  assert.equal(m.y.deleted, true)
  const s = stats([{ status: 'finished', finishedOn: '2026-02-01', rating: 8.5, hours: 10, genres: ['RPG'], name: 'a' }, { status: 'playing', rating: 10, genres: ['RPG'], name: 'b' }], 2026)
  assert.equal(s.done, 1)
  assert.equal(s.byScore[7], 1)
  assert.equal(s.byScore[9], 1)
  assert.equal(s.byMonth[1], 1)
  assert.equal(s.genres[0].avg, 9.25)
})

test('backup files are checked', () => {
  assert.throws(() => readBackup('{"app":"other","records":{}}'))
  const ok = { id: 'a', name: 'A', status: 'backlog', updatedAt: '1' }
  assert.deepEqual(readBackup(JSON.stringify({ app: 'savepoint', records: { a: ok, b: { id: 'b' }, c: { ...ok, id: 'c', status: 'nope' } } })), { a: ok })
})

test('calendar file', () => {
  const text = icsFor([{ id: 'x', name: 'A, B; C', release: day('2026-12-31') }, { id: 'y', name: 'Vague', release: { date: '2027-01-01', precision: 'year' } }])
  assert.match(text, /DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101/)
  assert.match(text, /SUMMARY:A\\, B\\; C is out/)
  assert.doesNotMatch(text, /Vague/)
})

// A tiny stand-in for Supabase, one table shared by all devices.
const fakeDb = (rows = new Map()) => ({
  rows,
  from: () => ({
    select: () => ({ order: () => ({ range: async (a, b) => ({ data: [...rows.values()].sort((x, y) => (x.id < y.id ? -1 : 1)).slice(a, b + 1) }) }) }),
    upsert: async (list) => {
      list.forEach((r) => rows.set(r.id, structuredClone(r)))
      return { error: null }
    },
  }),
})
const device = (records = {}, owner = null) => ({
  getOwner: () => owner, setOwner: (o) => { owner = o }, clearLibrary: () => { records = {} },
  getRecords: () => records, mergeIn: (r) => { records = mergeRecords(records, r) }, set: (r) => { records = { ...records, [r.id]: r } },
})

test('two devices end up the same', async () => {
  const db = fakeDb()
  const phone = device({ a: { id: 'a', updatedAt: '1' } })
  const pc = device({ b: { id: 'b', updatedAt: '1' } })
  await syncOnce(db, 'u', phone)
  await syncOnce(db, 'u', pc)
  phone.set({ id: 'a', updatedAt: '5', deleted: true })
  await syncOnce(db, 'u', phone)
  await syncOnce(db, 'u', pc)
  assert.deepEqual(phone.getRecords(), pc.getRecords())
  assert.equal(pc.getRecords().a.deleted, true)
  assert.equal((await syncOnce(db, 'u', pc)).pushed, 0) // nothing left to send
})

test('more than one page of games is read, and another account is never mixed in', async () => {
  const db = fakeDb(new Map(Array.from({ length: 2300 }, (_, i) => [`g${i}`, { id: `g${i}`, data: { id: `g${i}`, updatedAt: '1' } }])))
  const d = device({ old: { id: 'old', updatedAt: '9' } }, 'someone-else')
  await syncOnce(db, 'u', d)
  assert.equal(Object.keys(d.getRecords()).length, 2300)
  assert.equal(db.rows.has('old'), false)
})

const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })
const post = (body) => new Request('http://x/igdb', { method: 'POST', body: JSON.stringify(body) })
const env = { TWITCH_CLIENT_ID: 'id', TWITCH_CLIENT_SECRET: 'secret' }

test('the IGDB function only answers known questions', async () => {
  assert.equal(queries({ op: 'raw', query: 'fields *;' }), null)
  assert.equal(queries({ op: 'ids', ids: ['1); fields *'] }), null)
  assert.equal(queries({ op: 'between', from: '2027-01-01', to: 'x' }), null)
  assert.match(queries({ op: 'search', text: 'a"; fields *; \\' })[0], /^search "a {1,2}; fields \*;\s+"; fields name/)
  assert.equal((await handle(post({ op: 'search', text: 'x' }), {})).status, 503)
  assert.equal((await handle(post({}), env)).status, 400)
  assert.equal((await handle(new Request('http://x', { method: 'OPTIONS' }), env)).status, 200)
})

test('the IGDB function renews an expired token and hides the secret', async () => {
  let tokens = 0
  globalThis.fetch = async (url, o) => {
    if (String(url).includes('twitch')) return Response.json({ access_token: `t${++tokens}`, expires_in: 9999 })
    return o.headers.Authorization === 'Bearer t1' ? new Response('', { status: 401 }) : Response.json([{ id: 1, name: 'Hades' }])
  }
  const res = await handle(post({ op: 'search', text: 'hades' }), env)
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), [{ id: 1, name: 'Hades' }])
  assert.equal(tokens, 2)
})
