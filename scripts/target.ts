import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { z } from 'zod'

const publishable = /^sb_publishable_[\w-]+$/
const projectRef = /^[a-z]{20}$/
const releaseUrl = 'https://etpnskvitcoczngpfuve.supabase.co'
const pagesOrigin = /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.pages\.dev$/
const organizations = z.array(z.object({ id: z.string(), name: z.string() }))
const projects = z.array(
  z.object({
    id: z.string(),
    organization_id: z.string(),
    ref: z.string().optional(),
    name: z.string(),
    status: z.string(),
  }),
)
const keys = z.array(
  z.object({
    api_key: z.string().nullable().optional(),
    type: z.string().nullable().optional(),
  }),
)

// The CLI also lists unrelated projects and key metadata. Never echo its output.
function query(args: string[]): unknown {
  const result = spawnSync('pnpm', ['exec', 'supabase', ...args, '--output', 'json'], {
    encoding: 'utf8',
    timeout: 30000,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (result.status !== 0)
    throw Error('Cannot verify Supabase settings. Check CLI login and network access.')
  try {
    return JSON.parse(result.stdout) as unknown
  } catch {
    throw Error('Unexpected Supabase CLI response')
  }
}

export function hostedTarget(ref: string, read = query) {
  if (!projectRef.test(ref)) throw Error('Expected the 20-letter Money Tracker project reference')
  const list = projects.safeParse(read(['projects', 'list']))
  const matches = list.success ? list.data.filter((p) => p.id === ref) : []
  const project = matches[0]
  if (
    matches.length !== 1 ||
    !project ||
    (project.ref && project.ref !== ref) ||
    project.name !== 'money-tracker-dev' ||
    project.status !== 'ACTIVE_HEALTHY'
  ) {
    throw Error('Expected a healthy money-tracker-dev project matching the pinned reference')
  }
  const orgs = organizations.safeParse(read(['orgs', 'list']))
  if (
    !orgs.success ||
    !orgs.data.some(
      (org) => org.id === project.organization_id && /^money[ _-]tracker$/i.test(org.name),
    )
  )
    throw Error('Expected the dedicated Money Tracker organization')
  const result = keys.safeParse(read(['projects', 'api-keys', '--remote=' + ref]))
  const candidates = result.success
    ? result.data.filter((k) => k.type === 'publishable' && publishable.test(k.api_key ?? ''))
    : []
  const key = candidates[0]?.api_key
  if (candidates.length !== 1 || !key)
    throw Error('Expected one publishable key for money-tracker-dev')
  return { url: 'https://' + ref + '.supabase.co', key }
}

export function developmentTarget(command: string, preview: boolean, ci: boolean) {
  if (command !== 'serve' || preview || ci)
    throw Error('Hosted Supabase is available only in interactive development')
  const path = '.env.hosted.local'
  if (!existsSync(path)) throw Error('Configure .env.hosted.local using docs/HOSTED_SUPABASE.md')
  const config = parseEnv(readFileSync(path, 'utf8'))
  if (Object.keys(config).length !== 1 || !config.MONEY_TRACKER_PROJECT_REF)
    throw Error('Only MONEY_TRACKER_PROJECT_REF belongs in .env.hosted.local')
  return hostedTarget(config.MONEY_TRACKER_PROJECT_REF)
}

export function localTarget(config: Record<string, string>) {
  const url = config.VITE_SUPABASE_URL
  const key = config.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url && !key) return null
  if (!url || !key || !/^http:\/\/127\.0\.0\.1:\d+$/.test(url) || !publishable.test(key))
    throw Error(
      'Expected a local Supabase URL and publishable key. Use dev:hosted for hosted development.',
    )
  return { url, key }
}

export function releaseTarget(command: string, config: NodeJS.ProcessEnv) {
  if (command !== 'build') throw Error('Release configuration is only available for a build')
  const url = config.MONEY_TRACKER_RELEASE_SUPABASE_URL
  const key = config.MONEY_TRACKER_RELEASE_SUPABASE_PUBLISHABLE_KEY
  const origin = config.MONEY_TRACKER_RELEASE_ORIGIN
  if (url !== releaseUrl || !key || !publishable.test(key))
    throw Error('Release requires the dedicated Money Tracker URL and a publishable key')
  if (!origin || !pagesOrigin.test(origin) || new URL(origin).origin !== origin)
    throw Error('Release requires the canonical HTTPS Pages origin')
  return { url, key, origin }
}
