import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    headers: {
      apikey: supabaseAnonKey,
    },
    fetch: (url, options = {}) => {
      const headers = new Headers(options.headers)
      headers.set('apikey', supabaseAnonKey)
      // Remove Authorization if it contains the publishable key (not a user JWT)
      const auth = headers.get('Authorization')
      if (auth && auth.includes(supabaseAnonKey)) {
        headers.delete('Authorization')
      }
      return fetch(url, { ...options, headers })
    },
  },
})
