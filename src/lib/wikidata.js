// Free game data that needs no key: Wikidata for facts, Steam and Wikipedia for covers.
const WD = 'https://www.wikidata.org/w/api.php'
const WP = 'https://en.wikipedia.org/w/api.php'
const SPARQL = 'https://query.wikidata.org/sparql'
const KINDS = { Q7889: '', Q4393107: 'Remake', Q65963104: 'Remaster', Q209163: 'Expansion', Q16070115: 'Collection' }
const TYPES = Object.keys(KINDS).map((q) => `wd:${q}`).join(' ')
const PRECISION = { 11: 'day', 10: 'month', 9: 'year' }
const SHORT = {
  'Microsoft Windows': 'PC', Windows: 'PC', Linux: 'Linux', macOS: 'Mac', 'PlayStation 5': 'PS5', 'PlayStation 4': 'PS4', 'PlayStation 3': 'PS3',
  'Xbox Series X and Series S': 'Xbox Series', 'Xbox Series X/S': 'Xbox Series', 'Nintendo Switch': 'Switch', 'Nintendo Switch 2': 'Switch 2',
}

async function json(url, opts) {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(20000) })
  if (!res.ok) throw new Error(`Game data request failed (${res.status})`)
  return res.json()
}
const api = (base, params) => json(`${base}?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`)
const sparql = async (query) =>
  (await json(SPARQL, { method: 'POST', headers: { Accept: 'application/sparql-results+json' }, body: new URLSearchParams({ query }) })).results.bindings
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n))
const uniq = (list) => [...new Set(list)]

async function wikipediaCovers(titles) {
  const found = {}
  await Promise.all(
    chunks(titles, 50).map(async (part) => {
      const { query } = await api(WP, {
        action: 'query', prop: 'pageimages', piprop: 'thumbnail', pithumbsize: 500, pilimit: 50, pilicense: 'any', redirects: 1, titles: part.join('|'),
      })
      const images = {}
      for (const p of Object.values(query?.pages ?? {})) if (p.thumbnail) images[p.title] = p.thumbnail.source
      const moved = Object.fromEntries([...(query?.normalized ?? []), ...(query?.redirects ?? [])].map((r) => [r.from, r.to]))
      for (const t of part) {
        let title = t
        for (let i = 0; i < 3 && moved[title]; i++) title = moved[title]
        if (images[title]) found[t] = images[title]
      }
    }),
  ).catch(() => {}) // covers are a nice extra: never fail a search over them
  return found
}

async function details(ids) {
  const rows = (
    await Promise.all(
      chunks(ids, 200).map((part) =>
        sparql(`SELECT ?g ?k ?v ?x WHERE {
          VALUES ?g { ${part.map((id) => `wd:${id}`).join(' ')} }
          { VALUES ?t { ${TYPES} } ?g wdt:P31 ?t. BIND("type" AS ?k) BIND(?t AS ?v) }
          UNION { ?g wikibase:sitelinks ?v. BIND("links" AS ?k) }
          UNION { ?g rdfs:label ?v. FILTER(lang(?v) IN ("en","mul")) BIND("name" AS ?k) BIND(lang(?v) AS ?x) }
          UNION { ?g p:P577 ?s. ?s a wikibase:BestRank; psv:P577 ?d. ?d wikibase:timeValue ?v; wikibase:timePrecision ?x. BIND("date" AS ?k) }
          UNION { ?g wdt:P400/rdfs:label ?v. FILTER(lang(?v) IN ("en","mul")) BIND("platform" AS ?k) }
          UNION { ?g wdt:P136/rdfs:label ?v. FILTER(lang(?v) IN ("en","mul")) BIND("genre" AS ?k) }
          UNION { ?g wdt:P178/rdfs:label ?v. FILTER(lang(?v) IN ("en","mul")) BIND("dev" AS ?k) }
          UNION { ?g wdt:P1733 ?v. BIND("steam" AS ?k) }
          UNION { ?a schema:about ?g; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?v. BIND("wiki" AS ?k) }
        }`),
      ),
    )
  ).flat()

  const facts = new Map()
  for (const { g, k, v, x } of rows) {
    const id = g.value.split('/').pop()
    const f = facts.get(id) ?? facts.set(id, { type: [], links: [], name: [], date: [], platform: [], genre: [], dev: [], steam: [], wiki: [] }).get(id)
    f[k.value].push(x ? [v.value, x.value] : v.value)
  }
  const games = ids.filter((id) => facts.get(id)?.type.length && facts.get(id).name.length).map((id) => [id, facts.get(id)])
  const art = await wikipediaCovers(games.map(([, f]) => f.wiki[0]).filter(Boolean))

  return games.map(([id, f]) => {
    const dates = f.date
      .filter(([, p]) => PRECISION[p])
      .map(([v, p]) => ({ date: v.slice(0, 10), precision: PRECISION[p] }))
      // exact dates first, then earliest
      .sort((a, b) => (a.precision === 'day' ? 0 : 1) - (b.precision === 'day' ? 0 : 1) || a.date.localeCompare(b.date))
    return {
      id: `wikidata:${id}`,
      name: (f.name.find(([, l]) => l === 'en') ?? f.name[0])[0],
      kind: f.type.map((t) => KINDS[t.split('/').pop()]).find(Boolean) ?? '',
      release: dates[0] ?? null,
      dates,
      platforms: uniq(f.platform.map((p) => SHORT[p] ?? p)),
      genres: uniq(f.genre.map((g) => (g === 'platform game' ? 'platformer' : g.replace(/ (video )?game$/i, '')))).slice(0, 4),
      dev: uniq(f.dev).slice(0, 2).join(', '),
      covers: [
        ...f.steam.slice(0, 1).map((s) => `https://cdn.cloudflare.steamstatic.com/steam/apps/${s}/library_600x900.jpg`),
        ...(art[f.wiki[0]] ? [art[f.wiki[0]]] : []),
      ],
      pop: Number(f.links[0] ?? 0),
    }
  })
}

export async function search(text) {
  const q = text.trim()
  const types = Object.keys(KINDS).map((k) => `P31=${k}`).join('|')
  const words = q.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim() || q
  // One search matches the start of a name while typing, the other finds words anywhere in it.
  const tries = await Promise.allSettled([
    api(WD, { action: 'wbsearchentities', search: q, language: 'en', uselang: 'en', type: 'item', limit: 40 }).then((r) => (r.search ?? []).map((s) => s.id)),
    api(WD, { action: 'query', list: 'search', srsearch: `${words} haswbstatement:${types}`, srlimit: 30, srprop: '' }).then((r) => (r.query?.search ?? []).map((s) => s.title)),
  ])
  if (tries.every((t) => t.status === 'rejected')) throw tries[0].reason
  const ids = uniq(tries.reverse().flatMap((t) => t.value ?? []))
  if (!ids.length) return []
  const low = q.toLowerCase()
  const score = (g) => {
    const n = g.name.toLowerCase()
    return (n === low ? 60 : n.startsWith(low) ? 25 : n.includes(low) ? 15 : 0) + Math.min(g.pop, 60)
  }
  return (await details(ids)).sort((a, b) => score(b) - score(a)).slice(0, 24)
}

export const byIds = (ids) => details(ids.map((id) => id.split(':')[1]))

// Everything dated from `from` up to (not including) `to`, most talked about first.
async function between(from, to, precisions, cap) {
  const rows = await sparql(`SELECT ?g ?date ?prec ?links WHERE {
    hint:Query hint:optimizer "None".
    ?dv wikibase:timeValue ?date. hint:Prior hint:rangeSafe true.
    FILTER(?date >= "${from}T00:00:00Z"^^xsd:dateTime && ?date < "${to}T00:00:00Z"^^xsd:dateTime)
    ?dv wikibase:timePrecision ?prec. FILTER(?prec IN (${precisions.join(',')}))
    ?st psv:P577 ?dv; a wikibase:BestRank. ?g p:P577 ?st; wdt:P31 ?t; wikibase:sitelinks ?links.
    VALUES ?t { ${TYPES} }
  }`)
  const first = new Map()
  for (const r of rows) {
    const id = r.g.value.split('/').pop()
    const release = { date: r.date.value.slice(0, 10), precision: PRECISION[r.prec.value] }
    const old = first.get(id)
    if (!old || release.date < old.release.date) first.set(id, { release, pop: Number(r.links.value) })
  }
  const ids = [...first.entries()].sort((a, b) => b[1].pop - a[1].pop).slice(0, cap).map(([id]) => id)
  if (!ids.length) return []
  const exact = precisions.includes(11)
  return (await details(ids))
    // a game that also has an exact date belongs in its month, not in "some time this year"
    .filter((g) => exact || !g.dates.some((d) => d.precision === 'day'))
    .map((g) => ({ ...g, release: first.get(g.id.split(':')[1]).release }))
}

export const month = (from, to) => between(from, to, [11, 10], 250)
export const someday = (year) => between(`${year}-01-01`, `${year}-01-02`, [9], 60)
