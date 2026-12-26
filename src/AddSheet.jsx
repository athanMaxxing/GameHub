import { useEffect, useMemo, useState } from 'react'
import { PencilLine, Plus, Search } from 'lucide-react'
import OwnForm from './OwnForm'
import { Cover, Sheet } from './ui'
import { fmtRelease, isOut } from './lib/dates.js'
import { searchGames } from './lib/games.js'
import { makeFinder, statusName } from './lib/library.js'
import { newGame, saveGame } from './lib/store.js'

export default function AddSheet({ games, onClose, open, preview }) {
  const [text, setText] = useState('')
  const [state, setState] = useState({ for: '', list: [], from: '', error: false })
  const [own, setOwn] = useState(false)
  const find = useMemo(() => makeFinder(games), [games])
  const query = text.trim()

  useEffect(() => {
    if (query.length < 2) return
    let stop = false
    const t = setTimeout(async () => {
      try {
        const { list, from } = await searchGames(query)
        if (!stop) setState({ for: query, list, from, error: false })
      } catch {
        if (!stop) setState({ for: query, list: [], from: '', error: true })
      }
    }, 350)
    return () => { stop = true; clearTimeout(t) }
  }, [query])

  if (own) {
    return (
      <Sheet title="Add your own game" onClose={onClose}>
        <OwnForm start={{ name: query }} button="Add to my games" onSave={(info) => {
          const game = newGame(info, info.release && !isOut(info.release) ? 'wishlist' : 'backlog')
          saveGame(game)
          open(game.id)
        }} />
      </Sheet>
    )
  }

  const active = query.length > 1
  const waiting = active && state.for !== query
  return (
    <Sheet title="Add a game" onClose={onClose}>
      <label className="search"><Search /><input id="add-search" data-focus type="search" placeholder="Search for a game" aria-label="Search for a game" value={text} onChange={(e) => setText(e.target.value)} /></label>
      <div aria-live="polite">
        {waiting && <p className="none">Searching…</p>}
        {active && !waiting && state.error && <p className="none">Can&apos;t reach the game list right now. You can still add the game yourself.</p>}
        {active && !waiting && !state.error && !state.list.length && <p className="none">No game called “{query}” in the list.</p>}
      </div>
      {active && state.list.length > 0 && (
        <ul className={waiting ? 'found old' : 'found'}>
          {state.list.map((g) => {
            const mine = find(g)
            const next = g.release && isOut(g.release) ? 'backlog' : 'wishlist'
            return (
              <li key={g.id}>
                <button className="bare" onClick={() => (mine ? open(mine.id) : preview(g))}>
                  <Cover game={g} />
                  <span>
                    <strong>{g.name}</strong>
                    <small>{[g.kind, isOut(g.release) ? g.release.date.slice(0, 4) : fmtRelease(g.release), g.platforms.slice(0, 4).join(', ')].filter(Boolean).join(' · ')}</small>
                  </span>
                </button>
                {mine ? <em>{statusName(mine.status)}</em> : <button onClick={() => saveGame(newGame(g, next))} aria-label={`Add ${g.name} to ${next}`}><Plus /> {statusName(next)}</button>}
              </li>
            )
          })}
        </ul>
      )}
      <button className="own-link" onClick={() => setOwn(true)}><PencilLine /> Not in the list? Add your own game</button>
    </Sheet>
  )
}
