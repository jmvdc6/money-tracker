import { execFileSync } from 'node:child_process'
import { env } from 'node:process'
import { URL } from 'node:url'

const status = execFileSync('pnpm', ['exec', 'supabase', 'stack', 'status', '--env'], {
  encoding: 'utf8',
})
const local = status.match(/^DB_URL=['"]?([^'"\s]+)/m)?.[1]
if (!local) throw Error('No active local stack')
const db = new URL(local)
if (
  db.hostname !== '127.0.0.1' ||
  !db.port ||
  db.protocol !== 'postgresql:' ||
  db.pathname !== '/postgres' ||
  db.search
)
  throw Error('Expected loopback Postgres')
execFileSync(
  'psql',
  [
    '-Xq',
    '-v',
    'ON_ERROR_STOP=1',
    '-h',
    db.hostname,
    '-p',
    db.port,
    '-U',
    db.username,
    '-d',
    'postgres',
    '-f',
    'supabase/tests/core.sql',
    '-f',
    'supabase/tests/wallets.sql',
    '-f',
    'supabase/tests/classification.sql',
    '-f',
    'supabase/tests/activity.sql',
    '-f',
    'supabase/tests/overview.sql',
    '-f',
    'supabase/tests/budgets.sql',
    '-f',
    'supabase/tests/savings.sql',
    '-f',
    'supabase/checks/hosted-savings.sql',
    '-f',
    'supabase/tests/bills.sql',
    '-f',
    'supabase/checks/hosted-bills.sql',
  ],
  { stdio: 'inherit', env: { PATH: env.PATH, PGPASSWORD: decodeURIComponent(db.password) } },
)
console.log('Database integrity and policy checks passed.')
