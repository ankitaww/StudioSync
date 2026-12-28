import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  // Anything starting with VITE_ ends up in the page for everyone to read.
  const key = loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_PUBLISHABLE_KEY
  if (key && !key.startsWith('sb_publishable_')) throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY must be the publishable key, which starts with sb_publishable_. Never put a secret key here.')
  return { plugins: [react()], envPrefix: ['VITE_', 'DEMO_'] }
})
