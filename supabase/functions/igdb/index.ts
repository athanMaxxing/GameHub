// Supabase edge function "igdb": keeps the Twitch/IGDB key on the server.
// It only answers the four fixed questions below, so it can't be used as an open proxy.
// Secrets it needs: TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET.

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const FIELDS =
  'fields name, first_release_date, hypes, total_rating_count, cover.image_id, platforms.name, genres.name, game_type.type, ' +
  'involved_companies.developer, involved_companies.company.name, release_dates.date, release_dates.human;'
const DAY = /^\d{4}-\d{2}-\d{2}$/
const stamp = (day: string) => Date.parse(`${day}T00:00:00Z`) / 1000

// Turns a request into IGDB queries, or null if it isn't one we allow.
export function queries(b: any): string[] | null {
  if (b?.op === 'search' && typeof b.text === 'string' && b.text.trim()) {
    const text = b.text.trim().slice(0, 100).replace(/[\\"]/g, ' ')
    return [`search "${text}"; ${FIELDS} where version_parent = null; limit 40;`]
  }
  if (b?.op === 'ids' && Array.isArray(b.ids) && b.ids.length && b.ids.length <= 500 && b.ids.every((n: unknown) => Number.isInteger(n))) {
    return [`${FIELDS} where id = (${b.ids.join(',')}); limit 500;`]
  }
  if (b?.op === 'between' && DAY.test(b.from) && DAY.test(b.to)) {
    const where = `version_parent = null & release_dates.date >= ${stamp(b.from)} & release_dates.date < ${stamp(b.to)}`
    return [
      `${FIELDS} where ${where} & hypes > 0; sort hypes desc; limit 300;`,
      `${FIELDS} where ${where} & hypes = null & cover != null; limit 300;`,
    ]
  }
  if (b?.op === 'someday' && Number.isInteger(b.year) && b.year > 1950 && b.year < 2100) {
    const ends = ['03-31', '06-30', '09-30', '12-31'].map((d) => stamp(`${b.year}-${d}`))
    return [`${FIELDS} where version_parent = null & hypes > 0 & release_dates.date = (${ends.join(',')}); sort hypes desc; limit 150;`]
  }
  return null
}

let token = { value: '', until: 0 }
const cache = new Map<string, { at: number; data: unknown }>()

async function getToken(env: Record<string, string | undefined>) {
  if (token.value && Date.now() < token.until) return token.value
  const res = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: env.TWITCH_CLIENT_ID ?? '',
      client_secret: env.TWITCH_CLIENT_SECRET ?? '',
      grant_type: 'client_credentials',
    }),
  })
  if (!res.ok) throw new Error(`Twitch refused the key (${res.status})`)
  const t = await res.json()
  token = { value: t.access_token, until: Date.now() + (t.expires_in - 300) * 1000 }
  return token.value
}

async function ask(query: string, env: Record<string, string | undefined>, retry = true): Promise<unknown[]> {
  const hit = cache.get(query)
  if (hit && Date.now() - hit.at < 3600_000) return hit.data as unknown[]
  const res = await fetch('https://api.igdb.com/v4/games', {
    method: 'POST',
    headers: { 'Client-ID': env.TWITCH_CLIENT_ID ?? '', Authorization: `Bearer ${await getToken(env)}`, Accept: 'application/json' },
    body: query,
  })
  if (res.status === 401 && retry) {
    token = { value: '', until: 0 }
    return ask(query, env, false)
  }
  if (res.status === 429 && retry) {
    await new Promise((r) => setTimeout(r, 1100)) // IGDB allows 4 requests a second
    return ask(query, env, false)
  }
  if (!res.ok) throw new Error(`IGDB answered ${res.status}`)
  const data = await res.json()
  if (cache.size > 200) cache.clear()
  cache.set(query, { at: Date.now(), data })
  return data
}

export async function handle(req: Request, env: Record<string, string | undefined>): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'Use POST' }, 405)
  if (!env.TWITCH_CLIENT_ID || !env.TWITCH_CLIENT_SECRET) return reply({ error: 'IGDB keys are not set' }, 503)
  const list = queries(await req.json().catch(() => null))
  if (!list) return reply({ error: 'Unknown request' }, 400)
  try {
    return reply((await Promise.all(list.map((q) => ask(q, env)))).flat())
  } catch (err) {
    return reply({ error: (err as Error).message }, 502)
  }
}

const deno = (globalThis as any).Deno
if (deno) deno.serve((req: Request) => handle(req, deno.env.toObject()))
