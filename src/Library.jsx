import { useMemo, useState } from 'react'
import { Dices, Heart, Plus, Search } from 'lucide-react'
import { Cover, Sheet } from './ui'
import { countdown, fmtRelease, isOut } from './lib/dates.js'
import { SORTS, STATUSES, statusName, withStatus } from './lib/library.js'
import { saveGame } from './lib/store.js'

function subline(g, showStatus) {
  if (g.status === 'wishlist') return isOut(g.release) ? 'Out now' : countdown(g.release) || fmtRelease(g.release)
  return [showStatus && statusName(g.status), g.playedOn, g.hours ? `${g.hours} h` : ''].filter(Boolean).join(', ') || g.release?.date?.slice(0, 4) || ''
}

function Picker({ games, onClose, open }) {
  const [game, setGame] = useState(() => games[Math.floor(Math.random() * games.length)])
  const again = () => {
    const others = games.filter((g) => g.id !== game.id)
    setGame(others[Math.floor(Math.random() * others.length)])
  }
  return (
    <Sheet title="Play this one" onClose={onClose}>
      <div className="pick">
        <Cover game={game} />
        <h3>{game.name}</h3>
        <p className="dim">{[game.genres?.slice(0, 2).join(', '), game.platforms?.slice(0, 3).join(', ')].filter(Boolean).join(' · ')}</p>
        <button className="main" onClick={() => { saveGame(withStatus(game, 'playing')); open(game.id) }}>Start playing</button>
        {games.length > 1 && <button onClick={again}><Dices /> Pick another</button>}
      </div>
    </Sheet>
  )
}

export default function Library({ games, open, add }) {
  const [tab, setTab] = useState('all')
  const [text, setText] = useState('')
  const [sort, setSort] = useState('recent')
  const [platform, setPlatform] = useState('')
  const [picking, setPicking] = useState(false)

  const counts = useMemo(() => Object.fromEntries(STATUSES.map((s) => [s.id, games.filter((g) => g.status === s.id).length])), [games])
  const on = (g) => (g.playedOn ? [g.playedOn] : g.platforms ?? [])
  const platforms = useMemo(() => [...new Set(games.flatMap(on))].sort(), [games])
  const backlog = games.filter((g) => g.status === 'backlog')

  if (!games.length) {
    return (
      <div className="empty">
        <Cover game={{ name: 'Your first game' }} />
        <h1>Nothing on the shelf yet</h1>
        <p>Start with what you&apos;re playing now, or the pile you still have to get to.</p>
        <button className="main" onClick={add}><Plus /> Add a game</button>
      </div>
    )
  }

  const filtering = text.trim() !== '' || (platform !== '' && platforms.includes(platform))
  const playing = tab === 'all' && !filtering ? games.filter((g) => g.status === 'playing').sort(SORTS.recent.fn) : []
  const shown = games
    .filter((g) => (tab === 'all' ? !playing.includes(g) : tab === 'fav' ? g.fav : g.status === tab))
    .filter((g) => g.name.toLowerCase().includes(text.trim().toLowerCase()))
    .filter((g) => !platforms.includes(platform) || on(g).includes(platform))
    .sort(SORTS[sort].fn)

  return (
    <>
      <div className="tabs" role="group" aria-label="Show">
        <button aria-pressed={tab === 'all'} onClick={() => setTab('all')}>All <i>{games.length}</i></button>
        {STATUSES.map((s) => (
          <button key={s.id} aria-pressed={tab === s.id} onClick={() => setTab(s.id)}>{s.name} <i>{counts[s.id]}</i></button>
        ))}
        <button aria-pressed={tab === 'fav'} onClick={() => setTab('fav')}><Heart /> Favourites</button>
      </div>

      {playing.length > 0 && (
        <section className="screen">
          <h1>Now playing</h1>
          <ul>
            {playing.map((g) => (
              <li key={g.id}>
                <button className="bare" onClick={() => open(g.id)} aria-label={`Open ${g.name}`}><Cover game={g} /></button>
                <div>
                  <h2>{g.name}</h2>
                  <p>{[g.playedOn, `${g.hours ?? 0} hours`].filter(Boolean).join(', ')}</p>
                  <div className="row">
                    <button onClick={() => saveGame({ ...g, hours: (g.hours ?? 0) + 1 })}>+1 hour</button>
                    <button onClick={() => { saveGame(withStatus(g, 'finished')); open(g.id) }}>Finished it</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="tools">
        <label className="search"><Search /><input id="find" type="search" placeholder="Find in my games" aria-label="Find in my games" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <select id="sort" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>
          {Object.entries(SORTS).map(([id, s]) => <option key={id} value={id}>{s.name}</option>)}
        </select>
        {platforms.length > 1 && (
          <select id="platform" aria-label="Platform" value={platforms.includes(platform) ? platform : ''} onChange={(e) => setPlatform(e.target.value)}>
            <option value="">Every platform</option>
            {platforms.map((p) => <option key={p}>{p}</option>)}
          </select>
        )}
        {backlog.length > 0 && <button onClick={() => setPicking(true)}><Dices /> Pick for me</button>}
      </div>

      {shown.length ? (
        <ul className="shelf">
          {shown.map((g) => (
            <li key={g.id}>
              <button className="bare" onClick={() => open(g.id)}>
                <span className="art">
                  <Cover game={g} />
                  {g.rating && <b className="badge">{g.rating}</b>}
                  {g.fav && <Heart className="fav" aria-label="Favourite" />}
                </span>
                <strong>{g.name}</strong>
                <small>{subline(g, tab === 'all' || tab === 'fav')}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="none">{filtering ? 'No games match.' : tab === 'all' ? 'Add more games with the + button.' : tab === 'fav' ? 'Tap the heart on a game to keep it here.' : `Nothing under ${statusName(tab).toLowerCase()} yet.`}</p>
      )}
      {picking && backlog.length > 0 && <Picker games={backlog} onClose={() => setPicking(false)} open={(id) => { setPicking(false); open(id) }} />}
    </>
  )
}
