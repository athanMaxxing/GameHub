// Release dates as a calendar file, for the phone's own calendar app.
import { iso, toDate } from './dates.js'

const clean = (s) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => `\\${c}`).replace(/\r?\n/g, ' ')
const flat = (s) => s.replaceAll('-', '')

export function icsFor(games) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '')
  const events = games.filter((g) => g.release?.precision === 'day').flatMap((g) => {
    const end = toDate(g.release.date)
    end.setDate(end.getDate() + 1)
    return [
      'BEGIN:VEVENT', `UID:${clean(g.id)}@savepoint`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${flat(g.release.date)}`, `DTEND;VALUE=DATE:${flat(iso(end))}`,
      `SUMMARY:${clean(g.name)} is out`, 'TRANSP:TRANSPARENT', 'END:VEVENT',
    ]
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Savepoint//Releases//EN', ...events, 'END:VCALENDAR', ''].join('\r\n')
}

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
