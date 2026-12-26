import { useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { Sheet } from './ui'
import { today } from './lib/dates.js'
import { download } from './lib/ics.js'
import { readBackup } from './lib/library.js'
import { getRecords, mergeIn } from './lib/store.js'
import { supabase } from './lib/supabase.js'

function Account({ sync }) {
  const [mode, setMode] = useState('in') // in | up | forgot
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  if (!supabase) return <p>Your games are saved on this device only. Make a backup now and then, and use it to move them to another device.</p>

  const act = async (e) => {
    e.preventDefault()
    setBusy(true)
    setNote('')
    const back = { redirectTo: location.href.split('#')[0], emailRedirectTo: location.href.split('#')[0] }
    try {
      if (sync.recovery) {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        sync.endRecovery()
        setNote('Your new password is saved.')
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, back)
        if (error) throw error
        setNote('Check your email for a link to pick a new password.')
      } else if (mode === 'up') {
        // DashMaxx (same Supabase project) makes a profile for every new login, named after the email unless we send a name.
        const { data, error } = await supabase.auth.signUp({ email, password, options: { ...back, data: { username: 'Savepoint player' } } })
        if (error) throw error
        if (!data.session) setNote('Check your email and tap the link to finish.')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      }
      setPassword('')
    } catch (err) {
      setNote(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (sync.user && !sync.recovery) {
    return (
      <>
        <p>Logged in as <b>{sync.user.email}</b>. {{ busy: 'Syncing…', ok: 'Everything is synced.', error: "Couldn't sync. Your changes are safe on this device and will be sent later.", idle: '' }[sync.state]}</p>
        <div className="row">
          <button onClick={sync.sync}>Sync now</button>
          <button disabled={busy} onClick={async () => {
            setBusy(true)
            if (!(await sync.signOut())) setNote("Couldn't log out, because your last changes aren't synced yet. Try again when you're online.")
            setBusy(false)
          }}>Log out</button>
        </div>
        {note && <p role="status">{note}</p>}
      </>
    )
  }
  return (
    <form className="own" onSubmit={act}>
      {!sync.recovery && <p>{mode === 'up' ? 'With an account, your games are the same on your phone and computer.' : mode === 'forgot' ? "We'll email you a link." : 'Log in to have the same games on your phone and computer.'}</p>}
      {!sync.recovery && <label>Email<input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
      {(mode !== 'forgot' || sync.recovery) && (
        <label>{sync.recovery ? 'New password' : 'Password'}<input id="password" type="password" minLength={mode === 'up' || sync.recovery ? 8 : undefined} required autoComplete={mode === 'up' || sync.recovery ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      )}
      {note && <p role="status">{note}</p>}
      <button className="main" disabled={busy}>{sync.recovery ? 'Save password' : { in: 'Log in', up: 'Create account', forgot: 'Send link' }[mode]}</button>
      {!sync.recovery && (
        <div className="row">
          {mode !== 'in' && <button type="button" onClick={() => setMode('in')}>I have an account</button>}
          {mode !== 'up' && <button type="button" onClick={() => setMode('up')}>Create an account</button>}
          {mode !== 'forgot' && <button type="button" onClick={() => setMode('forgot')}>Forgot password</button>}
        </div>
      )}
    </form>
  )
}

export default function Settings({ sync, onClose }) {
  const [note, setNote] = useState('')
  const restore = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const records = readBackup(await file.text())
      mergeIn(records, true)
      setNote(`Backup loaded, ${Object.values(records).filter((r) => r.name).length} games checked.`)
    } catch (err) {
      setNote(err instanceof SyntaxError ? "This isn't a Savepoint backup file." : err.message)
    }
  }
  return (
    <Sheet title="Settings" onClose={onClose}>
      <section><h3>Your games on every device</h3><Account sync={sync} /></section>
      <section>
        <h3>Backup</h3>
        <div className="row">
          <button onClick={() => download(`savepoint-${today()}.json`, JSON.stringify({ app: 'savepoint', records: getRecords() }), 'application/json')}><Download /> Save a backup</button>
          <label className="button"><Upload /> Load a backup<input id="restore" type="file" accept=".json,application/json" onChange={restore} /></label>
        </div>
        {note && <p role="status">{note}</p>}
      </section>
      <section>
        <h3>Put it on your phone</h3>
        <p><b>iPhone:</b> open this page in Safari, tap Share, then Add to Home Screen.</p>
        <p><b>Android:</b> open this page in Chrome, tap the menu, then Install app.</p>
      </section>
      <p className="source">Game info and covers come from IGDB.com, Wikidata, Wikipedia and Steam. Covers belong to their publishers.</p>
    </Sheet>
  )
}
