import { useState } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import { Cover } from './ui'
import { monthName, today } from './lib/dates.js'
import { ratingWord, stats } from './lib/library.js'
import { savePrefs } from './lib/store.js'

function Bars({ title, data, unit }) {
  const max = Math.max(...data.map((d) => d.value), 1)
  return (
    <figure className="bars">
      <figcaption>{title}</figcaption>
      <ol>
        {data.map((d) => (
          <li key={d.long} title={`${d.long}: ${d.value} ${d.value === 1 ? unit : `${unit}s`}`}>
            <span className="n">{d.value || ''}</span>
            <span className="bar" style={{ height: `${(d.value / max) * 120}px` }} />
            <span className="t" aria-label={d.long}>{d.name}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

export default function Stats({ games, prefs, open }) {
  const thisYear = Number(today().slice(0, 4))
  const [year, setYear] = useState(thisYear)
  const s = stats(games, year)
  const goal = prefs.goals?.[year] ?? 12
  const setGoal = (n) => savePrefs({ goals: { ...prefs.goals, [year]: Math.min(365, Math.max(1, n)) } })
  return (
    <>
      <section className="screen goal">
        <div className="month">
          <button className="icon" onClick={() => setYear(year - 1)} aria-label="Previous year"><ChevronLeft /></button>
          <h1>{year}</h1>
          <button className="icon" disabled={year >= thisYear} onClick={() => setYear(year + 1)} aria-label="Next year"><ChevronRight /></button>
        </div>
        <p className="huge"><b>{s.done}</b> of {goal} games finished</p>
        <div className="meter" role="img" aria-label={`${s.done} of ${goal}`}><i style={{ width: `${Math.min(100, (s.done / goal) * 100)}%` }} /></div>
        <div className="row">
          <span>{s.done >= goal ? 'Goal reached.' : `${goal - s.done} to go.`} Change your goal</span>
          <button className="icon" onClick={() => setGoal(goal - 1)} aria-label="Lower goal"><Minus /></button>
          <button className="icon" onClick={() => setGoal(goal + 1)} aria-label="Raise goal"><Plus /></button>
        </div>
      </section>
      <dl className="tiles">
        <div><dt>Hours played, all time</dt><dd>{Math.round(s.hours).toLocaleString('en-GB')}</dd></div>
        <div><dt>Your average score</dt><dd>{s.average ? s.average.toFixed(1) : '–'}</dd></div>
        <div><dt>Still in the backlog</dt><dd>{games.filter((g) => g.status === 'backlog').length}</dd></div>
      </dl>
      <div className="two">
        <Bars title={`Finished per month in ${year}`} unit="game" data={s.byMonth.map((value, i) => {
          const key = `${year}-${String(i + 1).padStart(2, '0')}`
          return { value, name: monthName(key, { month: 'narrow' }), long: monthName(key) }
        })} />
        <Bars title="How you score games" unit="game" data={s.byScore.map((value, i) => ({ value, name: String(i + 1), long: `${i + 1}, ${ratingWord(i + 1)}` }))} />
        {s.top.length > 0 && (
          <section>
            <h2>Your best games</h2>
            <ul className="found">
              {s.top.map((g) => (
                <li key={g.id}><button className="bare" onClick={() => open(g.id)}><Cover game={g} /><span><strong>{g.name}</strong><small>{ratingWord(g.rating)}</small></span></button><b className="big">{g.rating}</b></li>
              ))}
            </ul>
          </section>
        )}
        {s.genres.length > 0 && (
          <section>
            <h2>Genres you rate highest</h2>
            <ul className="genres">
              {s.genres.map((g) => <li key={g.name}><span>{g.name}<small>{g.count} games</small></span><i><i style={{ width: `${g.avg * 10}%` }} /></i><b>{g.avg.toFixed(1)}</b></li>)}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}
