import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// Without keys the app still works: everything just stays on this device.
// Its own storageKey, because ProjectHub and DashMaxx use the same Supabase project and the same web address:
// without it, logging in or out here would do the same there.
export const supabase = url && key ? createClient(url, key, { auth: { storageKey: 'savepoint.auth' } }) : null
