import { spawnSync } from 'node:child_process'
import { env } from 'node:process'

// Suppress the CLI's credential summary, including in CI logs.
const runtime = env.CI ? ['--runtime', 'native'] : []
const result = spawnSync(
  'pnpm',
  ['exec', 'supabase', 'stack', 'start', '--frozen', '--eager', ...runtime],
  { stdio: 'ignore' },
)
if (result.status !== 0)
  throw Error(
    'Local startup failed. Check the runtime and run pnpm exec supabase stack status locally. Never share credential output.',
  )
await import('./local-env.mjs')
