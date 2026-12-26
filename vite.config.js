import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { handle } from './supabase/functions/igdb/index.ts'

// With Twitch keys in .env.local, `npm run dev` answers IGDB requests itself (same code as the Supabase function).
const localIgdb = (env) => ({
  name: 'local-igdb',
  configureServer(server) {
    server.middlewares.use('/igdb', async (req, res) => {
      const parts = []
      for await (const p of req) parts.push(p)
      const answer = await handle(new Request('http://localhost/igdb', { method: req.method, body: parts.length ? Buffer.concat(parts) : undefined }), env)
      res.statusCode = answer.status
      res.setHeader('Content-Type', 'application/json')
      res.end(await answer.text())
    })
  },
})

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), ['TWITCH_'])
  const local = command === 'serve' && Boolean(env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET)
  return {
    base: './', // works on GitHub Pages, Netlify or any folder
    define: { __IGDB_LOCAL__: JSON.stringify(local) },
    plugins: [react(), ...(local ? [localIgdb(env)] : [])],
  }
})
