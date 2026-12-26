// Dates are plain 'YYYY-MM-DD' strings in the user's own time zone.
// A release is { date, precision } with precision day | month | quarter | year.
const pad = (n) => String(n).padStart(2, '0')
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => iso(new Date())
export const toDate = (s) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const monthKey = (y, m) => `${y}-${pad(m + 1)}` // m = 0..11
export const shiftMonth = (key, by) => {
  const [y, m] = key.split('-').map(Number)
  return iso(new Date(y, m - 1 + by, 1)).slice(0, 7)
}
export const monthName = (key, opts = { month: 'long', year: 'numeric' }) => toDate(`${key}-01`).toLocaleDateString('en-GB', opts)
export const lastDay = (key) => iso(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0))

// The last day a release could still fall on. Used for sorting and for "is it out yet".
export function releaseEnd(r) {
  if (!r?.date) return '9999-12-31'
  const y = r.date.slice(0, 4)
  if (r.precision === 'year') return `${y}-12-31`
  if (r.precision === 'quarter') return lastDay(`${y}-${pad(Math.ceil(Number(r.date.slice(5, 7)) / 3) * 3)}`)
  if (r.precision === 'month') return lastDay(r.date.slice(0, 7))
  return r.date
}
export const isOut = (r, now = today()) => Boolean(r?.date) && releaseEnd(r) <= now

export function fmtRelease(r) {
  if (!r?.date) return 'No date yet'
  const y = r.date.slice(0, 4)
  if (r.precision === 'year') return y
  if (r.precision === 'quarter') return `Q${Math.ceil(Number(r.date.slice(5, 7)) / 3)} ${y}`
  if (r.precision === 'month') return monthName(r.date.slice(0, 7))
  return toDate(r.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function daysUntil(r, now = today()) {
  if (r?.precision !== 'day') return null
  return Math.round((toDate(r.date) - toDate(now)) / 86400000)
}
export function countdown(r) {
  const n = daysUntil(r)
  if (n === null || n < 0) return ''
  return n === 0 ? 'Out today' : n === 1 ? 'Tomorrow' : `In ${n} days`
}
