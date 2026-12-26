import { useEffect, useMemo, useState } from 'react'
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react'
import { Cover, Sheet, useMedia } from './ui'
import { countdown, fmtRelease, isOut, lastDay, monthName, shiftMonth, toDate, today } from './lib/dates.js'
import { monthReleases, somedayReleases } from './lib/games.js'
import { download, icsFor } from './lib/ics.js'
import { makeFinder, statusName } from './lib/library.js'

const BIGGEST = 30

function useReleases(load, key) {
  const [state, setState] = useState({ key: null })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let stop = false
    load(key).then((r) => !stop && setState({ key, ...r }), () => !stop && setState({ key, list: [], error: true }))
    return () => { stop = true }
  }, [load, key, attempt])
  const ready = state.key === key
  return { list: ready ? state.list : [], from: ready ? state.from : '', error: ready && state.error, loading: !ready, retry: () => { setState({ key: null }); setAttempt(attempt + 1) } }
}

export default function Calendar({ games, open, preview }) {
  const [month, setMonth] = useState(() => today().slice(0, 7))
  const [show, setShow] = useState('big')
  const [platform, setPlatform] = useState('')
  const [day, setDay] = useState(null)
  const wide = useMedia('(min-width: 820px)')
  const year = month.slice(0, 4)
  const dated = useReleases(monthReleases, month)
  const vague = useReleases(somedayReleases, Number(year))
  const find = useMemo(() => makeFinder(games), [games])

  // My own games always show, with the date saved in the library; the rest comes from the game list.
  const pick = (list, fits) => {
    const mine = games.filter((g) => fits(g.release))
    const others = list.map((info) => ({ info, mine: find(info) })).filter((x) => !x.mine)
    const chosen = show === 'mine' ? [] : show === 'big' ? others.slice(0, BIGGEST) : others
    return [...mine.map((g) => ({ info: g, mine: g })), ...chosen].filter(({ info }) => !platform || info.platforms?.includes(platform))
  }
  const inMonth = pick(dated.list, (r) => r?.date.startsWith(month) && (r.precision === 'day' || r.precision === 'month'))
  const someday = pick(vague.list, (r) => r?.date.startsWith(year) && (r.precision === 'quarter' || r.precision === 'year'))
  const exact = inMonth.filter((x) => x.info.release.precision === 'day')
  const loose = inMonth.filter((x) => x.info.release.precision === 'month')
  const byDay = Map.groupBy ? Map.groupBy(exact, (x) => x.info.release.date) : exact.reduce((m, x) => m.set(x.info.release.date, [...(m.get(x.info.release.date) ?? []), x]), new Map())
  const platforms = useMemo(() => {
    const n = {}
    for (const g of [...dated.list, ...vague.list]) for (const p of g.platforms) n[p] = (n[p] ?? 0) + 1
    return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([p]) => p)
  }, [dated.list, vague.list])

  const waiting = games.filter((g) => g.status === 'wishlist' && g.release?.precision === 'day' && !isOut(g.release)).sort((a, b) => a.release.date.localeCompare(b.release.date))
  const go = ({ info, mine }) => { setDay(null); if (mine) open(mine.id); else preview(info) }

  const Row = ({ x }) => (
    <li>
      <button className={x.mine ? 'bare mine' : 'bare'} onClick={() => go(x)}>
        <Cover game={x.info} />
        <span>
          <strong>{x.info.name}</strong>
          <small>{[x.mine && statusName(x.mine.status), x.info.release.precision !== 'day' && fmtRelease(x.info.release), x.info.kind, x.info.platforms?.slice(0, 5).join(', ')].filter(Boolean).join(' · ')}</small>
        </span>
      </button>
    </li>
  )

  const now = today()
  const lead = (toDate(`${month}-01`).getDay() + 6) % 7 // weeks start on Monday
  const count = Number(lastDay(month).slice(8))
  const dayName = (d) => toDate(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <>
      {waiting.length > 0 && (
        <section className="screen next">
          <div className="next-top">
            <h2>Next on your wishlist</h2>
            <button onClick={() => download('wishlist.ics', icsFor(waiting), 'text/calendar')}><CalendarPlus /> Put {waiting.length > 1 ? `all ${waiting.length}` : 'it'} in my calendar</button>
          </div>
          <ul>
            {waiting.slice(0, 4).map((g) => (
              <li key={g.id}><button className="bare" onClick={() => open(g.id)}><Cover game={g} /><span><strong>{g.name}</strong>{countdown(g.release)}<br />{fmtRelease(g.release)}</span></button></li>
            ))}
          </ul>
        </section>
      )}
      <div className="month">
        <button className="icon" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><ChevronLeft /></button>
        <h1>{monthName(month)}</h1>
        <button className="icon" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month"><ChevronRight /></button>
        {month !== now.slice(0, 7) && <button onClick={() => setMonth(now.slice(0, 7))}>This month</button>}
      </div>
      <div className="tools">
        <div className="choices" role="group" aria-label="Which games">
          {[['big', 'Biggest'], ['all', 'Everything'], ['mine', 'Only mine']].map(([id, name]) => <button key={id} aria-pressed={show === id} onClick={() => setShow(id)}>{name}</button>)}
        </div>
        <select id="cal-platform" aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value)}>
          <option value="">Every platform</option>
          {[...new Set([...platforms, ...(platform ? [platform] : [])])].map((p) => <option key={p}>{p}</option>)}
        </select>
      </div>

      <div aria-live="polite">
        {dated.loading && show !== 'mine' && <p className="none">Loading release dates…</p>}
        {dated.error && show !== 'mine' && <p className="none">Can&apos;t load release dates right now. <button onClick={dated.retry}>Try again</button></p>}
      </div>

      {wide ? (
        <div className="grid">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <b key={d}>{d}</b>)}
          {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
          {Array.from({ length: count }, (_, i) => {
            const date = `${month}-${String(i + 1).padStart(2, '0')}`
            const list = byDay.get(date) ?? []
            const cut = list.length > 3 ? 2 : 3
            return (
              <div key={date} className={date === now ? 'cell now' : 'cell'}>
                <time dateTime={date}>{i + 1}</time>
                {list.slice(0, cut).map((x) => (
                  <button key={x.info.id} className={x.mine ? 'bare mine' : 'bare'} onClick={() => go(x)} title={x.info.name}><Cover game={x.info} /><span>{x.info.name}</span></button>
                ))}
                {list.length > cut && <button className="more" onClick={() => setDay(date)}>{list.length - cut} more</button>}
              </div>
            )
          })}
        </div>
      ) : (
        [...byDay.keys()].sort().map((date) => (
          <section key={date} className={date === now ? 'day now' : 'day'}>
            <h2>{date === now ? 'Today' : dayName(date)}</h2>
            <ul className="found">{byDay.get(date).map((x) => <Row key={x.info.id} x={x} />)}</ul>
          </section>
        ))
      )}
      {!dated.loading && !dated.error && !exact.length && !wide && <p className="none">Nothing with an exact date this month.</p>}
      {loose.length > 0 && <section className="day"><h2>In {monthName(month, { month: 'long' })}, day not known</h2><ul className="found cols">{loose.map((x) => <Row key={x.info.id} x={x} />)}</ul></section>}
      {someday.length > 0 && <section className="day"><h2>Some time in {year}</h2><ul className="found cols">{someday.map((x) => <Row key={x.info.id} x={x} />)}</ul></section>}
      {dated.from && <p className="source">Release dates from {dated.from}. They can change.</p>}

      {day && <Sheet title={dayName(day)} onClose={() => setDay(null)}><ul className="found">{(byDay.get(day) ?? []).map((x) => <Row key={x.info.id} x={x} />)}</ul></Sheet>}
    </>
  )
}
