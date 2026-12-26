import { useState } from 'react'
import { CalendarPlus, Heart, Pencil, Trash2 } from 'lucide-react'
import OwnForm from './OwnForm'
import { Cover, Rating, Sheet } from './ui'
import { countdown, fmtRelease, isOut } from './lib/dates.js'
import { download, icsFor } from './lib/ics.js'
import { STATUSES, withStatus } from './lib/library.js'
import { newGame, saveGame } from './lib/store.js'

const Facts = ({ game }) => (
  <div className="facts">
    <Cover game={game} />
    <div>
      <p className="when"><b>{fmtRelease(game.release)}</b> {countdown(game.release)}</p>
      {game.moved && !isOut(game.release) && <p className="moved">Moved from {fmtRelease(game.moved)}</p>}
      <p>{[game.kind, game.dev].filter(Boolean).join(' · ')}</p>
      <p>{game.platforms?.join(', ')}</p>
      <p className="dim">{game.genres?.join(', ')}</p>
      {game.release?.precision === 'day' && !isOut(game.release) && (
        <button onClick={() => download('release.ics', icsFor([game]), 'text/calendar')}><CalendarPlus /> Put in my calendar</button>
      )}
    </div>
  </div>
)

// A game from the calendar or search that isn't in the library yet.
export function PreviewSheet({ info, onClose, open }) {
  return (
    <Sheet title={info.name} onClose={onClose}>
      <Facts game={info} />
      <h3>Add it to</h3>
      <div className="choices">
        {STATUSES.map((s) => (
          <button key={s.id} onClick={() => {
            const game = withStatus(newGame(info, s.id), s.id)
            saveGame(game)
            open(game.id)
          }}>{s.name}</button>
        ))}
      </div>
    </Sheet>
  )
}

export default function GameSheet({ game, onClose, remove }) {
  const [editing, setEditing] = useState(false)
  const save = (patch) => saveGame({ ...game, ...patch })
  if (editing) {
    return (
      <Sheet title="Edit details" onClose={() => setEditing(false)}>
        <OwnForm start={game} button="Save" onSave={(info) => { save(info); setEditing(false) }} />
      </Sheet>
    )
  }
  const played = game.status !== 'wishlist'
  return (
    <Sheet title={game.name} onClose={onClose}>
      <Facts game={game} />
      <div className="choices" role="group" aria-label="Status">
        {STATUSES.map((s) => <button key={s.id} aria-pressed={game.status === s.id} onClick={() => saveGame(withStatus(game, s.id))}>{s.name}</button>)}
      </div>
      {played && <Rating game={game} save={save} />}
      <label>{played ? 'What did you think?' : 'Why do you want it?'}
        <textarea id="notes" rows={4} maxLength={20000} value={game.notes} onChange={(e) => save({ notes: e.target.value })} />
      </label>
      {played && (
        <div className="fields">
          <label>Hours played<input id="hours" type="number" min="0" max="99999" step="0.5" inputMode="decimal" value={game.hours ?? ''} onChange={(e) => save({ hours: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} /></label>
          <label>Played on
            <input id="played-on" list="played-on-list" value={game.playedOn} maxLength={40} onChange={(e) => save({ playedOn: e.target.value })} />
            <datalist id="played-on-list">{game.platforms?.map((p) => <option key={p} value={p} />)}</datalist>
          </label>
          <label>Started<input id="started" type="date" value={game.startedOn} onChange={(e) => save({ startedOn: e.target.value })} /></label>
          <label>Finished<input id="finished" type="date" value={game.finishedOn} onChange={(e) => save({ finishedOn: e.target.value })} /></label>
        </div>
      )}
      <div className="row">
        <button aria-pressed={game.fav} onClick={() => save({ fav: !game.fav })}><Heart /> Favourite</button>
        {game.id.startsWith('own:') && <button onClick={() => setEditing(true)}><Pencil /> Edit details</button>}
        <button className="danger" onClick={() => remove(game)}><Trash2 /> Remove</button>
      </div>
    </Sheet>
  )
}
