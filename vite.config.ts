import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { loadEnv } from 'vite'
import { cwd } from 'node:process'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => {
  const config = loadEnv(mode, cwd())
  const url = config.VITE_SUPABASE_URL
  const key = config.VITE_SUPABASE_PUBLISHABLE_KEY
  if (
    (url || key) &&
    (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url ?? '') || !/^sb_publishable_[\w-]+$/.test(key ?? ''))
  )
    throw Error('Phase 2 accepts only a local Supabase URL and a publishable key')
  return {
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: { groups: [{ name: 'supabase', test: /node_modules\/@supabase\// }] },
        },
      },
    },
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['./src/test/setup.ts'],
    },
  }
})
