import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { loadEnv } from 'vite'
import { cwd, env } from 'node:process'
import { defineConfig } from 'vitest/config'
import { developmentTarget, localTarget, releaseTarget } from './scripts/target.ts'

export default defineConfig(({ mode, command, isPreview }) => {
  const target =
    mode === 'hosted'
      ? developmentTarget(command, !!isPreview, !!env.CI || !!env.VITEST)
      : mode === 'release'
        ? releaseTarget(command, env)
        : localTarget(loadEnv(mode, cwd()))
  return {
    // Only pass the validated target to the client. Never expose ambient VITE_* values.
    envDir: false,
    envPrefix: [],
    define: { __MONEY_TRACKER_TARGET__: JSON.stringify(target) },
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
