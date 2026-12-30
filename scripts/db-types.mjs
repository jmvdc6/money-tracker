import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { argv } from 'node:process'
import { format, resolveConfig } from 'prettier'

const path = 'src/lib/database.types.ts'
const source = execFileSync(
  'pnpm',
  ['exec', 'supabase', 'gen', 'types', '--lang', 'typescript', '--schema', 'api,ledger'],
  { encoding: 'utf8' },
)
const types = await format(source, { ...(await resolveConfig(path)), filepath: path })
if (!types.includes('export type Database') || !types.includes('profiles:'))
  throw Error('Missing local database types')
if (argv.includes('--check')) {
  if (readFileSync(path, 'utf8') !== types)
    throw Error('Database types changed. Review migrations and run pnpm db:types.')
} else writeFileSync(path, types)
