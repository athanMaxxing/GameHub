import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { PARTS, partsAverage, ratingWord } from './lib/library.js'

const SHELLS = ['#a3245f', '#2f3a7d', '#2d6a6a', '#8a4b1f', '#5c5f66', '#6b2f2f']
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7)

// Tries each cover in turn; with none left it draws a cartridge with the title on it.
export function Cover({ game }) {
  const covers = game.covers ?? []
  return <CoverImage key={covers.join('|')} covers={covers} name={game.name} />
}
function CoverImage({ covers, name }) {
  const [at, setAt] = useState(0)
  const [wide, setWide] = useState(false)
  const src = covers[at]
  return (
    <span className="cover" style={{ background: SHELLS[hash(name) % SHELLS.length] }}>
      {src ? (
        <img
          key={src} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className={wide ? 'wide' : ''}
          onLoad={(e) => setWide(e.target.naturalWidth > e.target.naturalHeight)} onError={() => setAt(at + 1)}
        />
      ) : (
        <span className="label">{name}</span>
      )}
    </span>
  )
}

export function Sheet({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el.open) el.showModal()
    el.querySelector('[data-focus]')?.focus() // showModal would pick the close button
    document.documentElement.classList.add('locked')
    return () => {
      document.documentElement.classList.remove('locked')
      el.close()
    }
  }, [])
  // Only a press that starts on the backdrop closes it, so selecting text and letting go outside doesn't.
  const down = useRef(false)
  return (
    <dialog
      ref={ref} aria-label={title}
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose() } }}
      onPointerDown={(e) => { down.current = e.target === ref.current }}
      onClick={(e) => { if (e.target === ref.current && down.current) onClose() }}
    >
      <div className="sheet">
        <header>
          <h2>{title}</h2>
          <button className="icon" onClick={onClose} aria-label="Close"><X /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

function Ten({ value, onChange, label }) {
  return (
    <div className="ten" role="group" aria-label={label}>
      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
        <button
          key={n} type="button" aria-label={`${n} out of 10`} aria-pressed={Math.floor(value ?? 0) === n}
          className={n <= (value ?? 0) ? 'on' : n - 0.5 === value ? 'half' : ''} onClick={() => onChange(n)}
        >
          {n}
        </button>
      ))}
    </div>
  )
}

export function Rating({ game, save }) {
  const { rating, parts = {} } = game
  const average = partsAverage(parts)
  const [openParts] = useState(() => PARTS.some((p) => parts[p.id])) // only decides how it starts
  return (
    <section className="rating">
      <div className="score">
        <strong>{rating ?? '–'}</strong>
        <span>{ratingWord(rating)}</span>
        {rating && (
          <>
            <button type="button" className="small" aria-pressed={rating % 1 !== 0} disabled={rating === 10} onClick={() => save({ rating: rating % 1 ? rating - 0.5 : rating + 0.5 })}>+½</button>
            <button type="button" className="small" onClick={() => save({ rating: null })}>Clear</button>
          </>
        )}
      </div>
      <Ten value={rating} label="Your score" onChange={(n) => save({ rating: n })} />
      <details open={openParts}>
        <summary>Rate it in detail</summary>
        {PARTS.map((p) => (
          <div className="part" key={p.id}>
            <span>{p.name}<b>{parts[p.id] ?? ''}</b></span>
            <Ten value={parts[p.id]} label={p.name} onChange={(n) => save({ parts: { ...parts, [p.id]: parts[p.id] === n ? null : n } })} />
          </div>
        ))}
        {average !== null && average !== rating && (
          <button type="button" onClick={() => save({ rating: average })}>Use the average, {average}, as the score</button>
        )}
      </details>
    </section>
  )
}

export function useMedia(query) {
  const [hit, setHit] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const m = matchMedia(query)
    const f = () => setHit(m.matches)
    f()
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [query])
  return hit
}
