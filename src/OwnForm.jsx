import { useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { Cover } from './ui'
import { lastDay, monthName } from './lib/dates.js'

// A photo from the phone is far too big to keep: shrink it to cover size first.
async function shrink(file) {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 400 / img.width, 600 / img.height)
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * scale), height: Math.round(img.height * scale) })
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
  for (const quality of [0.8, 0.6, 0.4]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length < 80000) return url
  }
  throw new Error('too big')
}

export default function OwnForm({ start = {}, button, onSave }) {
  const [name, setName] = useState(start.name ?? '')
  const [platforms, setPlatforms] = useState((start.platforms ?? []).join(', '))
  const [genres, setGenres] = useState((start.genres ?? []).join(', '))
  const [dev, setDev] = useState(start.dev ?? '')
  const r = start.release
  const [year, setYear] = useState(r?.date.slice(0, 4) ?? '')
  const [month, setMonth] = useState(r && r.precision !== 'year' ? r.date.slice(5, 7) : '')
  const [day, setDay] = useState(r?.precision === 'day' ? r.date.slice(8) : '')
  const [cover, setCover] = useState(start.covers?.[0] ?? '')
  const [error, setError] = useState('')
  const pad = (n) => String(n).padStart(2, '0')
  const list = (s) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))]

  function submit(e) {
    e.preventDefault()
    if (!name.trim()) return setError('Give the game a name.')
    if (year && !/^(19|20)\d\d$/.test(year)) return setError('Write the year as four digits, like 2027.')
    if (!year && (month || day)) return setError('Add the year too.')
    if (day && !month) return setError('Add the month too.')
    if (day && `${year}-${month}-${day}` > lastDay(`${year}-${month}`)) return setError("That day doesn't exist in that month.")
    if (cover && !/^(https:\/\/|data:image\/)/.test(cover)) return setError('A cover link has to start with https://')
    onSave({
      name: name.trim(), platforms: list(platforms), genres: list(genres), dev: dev.trim(), covers: cover ? [cover] : [],
      release: year ? { date: `${year}-${month || '01'}-${day || '01'}`, precision: day ? 'day' : month ? 'month' : 'year' } : null,
    })
  }

  return (
    <form className="own" onSubmit={submit} onChange={() => setError('')} noValidate>
      <div className="own-top">
        <Cover game={{ name: name || 'Your game', covers: cover ? [cover] : [] }} />
        <div>
          <label>Name<input id="own-name" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} /></label>
          <label className="button"><ImagePlus /> Choose a cover
            <input id="own-file" type="file" accept="image/*" onChange={async (e) => {
              const file = e.target.files[0]
              e.target.value = ''
              if (!file) return
              try { setCover(await shrink(file)); setError('') } catch { setError("That picture couldn't be used. Try another one.") }
            }} />
          </label>
          {cover && <button type="button" onClick={() => setCover('')}>Remove cover</button>}
        </div>
      </div>
      {!cover.startsWith('data:') && <label>Or paste a cover link<input id="own-cover" inputMode="url" placeholder="https://" value={cover} onChange={(e) => setCover(e.target.value.trim())} /></label>}
      <fieldset>
        <legend>Release date, as far as you know it</legend>
        <select id="own-day" aria-label="Day" value={day} onChange={(e) => setDay(e.target.value)}>
          <option value="">Day</option>
          {Array.from({ length: 31 }, (_, i) => <option key={i} value={pad(i + 1)}>{i + 1}</option>)}
        </select>
        <select id="own-month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="">Month</option>
          {Array.from({ length: 12 }, (_, i) => <option key={i} value={pad(i + 1)}>{monthName(`2026-${pad(i + 1)}`, { month: 'long' })}</option>)}
        </select>
        <input id="own-year" aria-label="Year" placeholder="Year" inputMode="numeric" maxLength={4} value={year} onChange={(e) => setYear(e.target.value)} />
      </fieldset>
      <label>Platforms, with commas between<input id="own-platforms" placeholder="PC, Switch 2" value={platforms} onChange={(e) => setPlatforms(e.target.value)} /></label>
      <label>Genres, with commas between<input id="own-genres" value={genres} onChange={(e) => setGenres(e.target.value)} /></label>
      <label>Made by<input id="own-dev" value={dev} onChange={(e) => setDev(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="main">{button}</button>
    </form>
  )
}
