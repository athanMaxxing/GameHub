import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChartNoAxesColumn, LibraryBig, Plus, Settings as Cog } from 'lucide-react'
import AddSheet from './AddSheet'
import Calendar from './Calendar'
import GameSheet, { PreviewSheet } from './GameSheet'
import Library from './Library'
import Settings from './Settings'
import Stats from './Stats'
import { isOut } from './lib/dates.js'
import { refreshGames } from './lib/games.js'
import { getGames, removeGame, saveGame, saveGames, useLibrary } from './lib/store.js'
import { useSync } from './useSync'

const PAGES = [
  { id: 'games', name: 'My games', icon: LibraryBig },
  { id: 'calendar', name: 'Releases', icon: CalendarDays },
  { id: 'stats', name: 'Stats', icon: ChartNoAxesColumn },
]
const pageFromUrl = () => PAGES.find((p) => `#${p.id}` === location.hash)?.id ?? 'games'

// Release dates move all the time: once a day, look up the games that aren't out yet.
async function updateDates() {
  const KEY = 'savepoint.checked'
  if (Date.now() - Number(localStorage.getItem(KEY)) < 20 * 3600_000) return
  const waiting = getGames().filter((g) => !g.id.startsWith('own:') && !isOut(g.release))
  if (!waiting.length) return
  const fresh = new Map((await refreshGames(waiting.slice(0, 200).map((g) => g.id))).map((g) => [g.id, g]))
  localStorage.setItem(KEY, Date.now())
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const changed = getGames().flatMap((g) => {
    const f = fresh.get(g.id)
    if (!f) return []
    const release = f.release ?? g.release
    const next = { ...g, release, platforms: f.platforms.length ? f.platforms : g.platforms, covers: f.covers.length ? f.covers : g.covers }
    if (g.release && !same(release, g.release)) next.moved = g.release
    return same(next, g) ? [] : [next]
  })
  if (changed.length) saveGames(changed)
}

export default function App() {
  const { games, prefs } = useLibrary()
  const [page, setPage] = useState(pageFromUrl)
  const [sheet, setSheet] = useState(null)
  const [undo, setUndo] = useState(null)
  const timer = useRef(0)
  const sync = useSync()

  useEffect(() => {
    const f = () => { setPage(pageFromUrl()); window.scrollTo(0, 0) }
    addEventListener('hashchange', f)
    updateDates().catch(() => {}) // offline: try again next time
    return () => removeEventListener('hashchange', f)
  }, [])

  const close = () => setSheet(null)
  const open = (id) => setSheet({ type: 'game', id })
  const preview = (info) => setSheet({ type: 'preview', info })
  const add = () => setSheet({ type: 'add' })
  const remove = (game) => {
    removeGame(game.id)
    close()
    setUndo(game)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setUndo(null), 8000)
  }
  const game = sheet?.type === 'game' && games.find((g) => g.id === sheet.id)

  return (
    <>
      <nav>
        <a className="brand" href="#games"><img src="./icon-192.png" alt="" /> Savepoint</a>
        {PAGES.map(({ id, name, icon: Icon }) => <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined}><Icon /> {name}</a>)}
        <button className="main" onClick={add}><Plus /> <span>Add game</span></button>
        <button className="cog" onClick={() => setSheet({ type: 'settings' })}><Cog /> <span>Settings</span>{sync.state === 'error' && <i className="warn" aria-label="Not synced" />}</button>
      </nav>
      <main>
        {page === 'games' && <Library games={games} open={open} add={add} />}
        {page === 'calendar' && <Calendar games={games} open={open} preview={preview} />}
        {page === 'stats' && <Stats games={games} prefs={prefs} open={open} />}
      </main>
      {sheet?.type === 'add' && <AddSheet games={games} onClose={close} open={open} preview={preview} />}
      {sheet?.type === 'preview' && <PreviewSheet info={sheet.info} onClose={close} open={open} />}
      {(sheet?.type === 'settings' || sync.recovery) && <Settings sync={sync} onClose={() => { close(); sync.endRecovery() }} />}
      {game && <GameSheet key={game.id} game={game} onClose={close} remove={remove} />}
      {undo && <div className="toast" role="status">{undo.name} removed <button onClick={() => { saveGame(undo); setUndo(null) }}>Undo</button></div>}
    </>
  )
}
