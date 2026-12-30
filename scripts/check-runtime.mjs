import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { chdir, versions } from 'node:process'
import { fileURLToPath } from 'node:url'

chdir(fileURLToPath(new URL('../', import.meta.url)))
const read = (path) => readFileSync(path, 'utf8').trim()
const { engines, packageManager } = JSON.parse(read('package.json'))
for (const [source, version] of [
  ['.nvmrc', read('.nvmrc')],
  ['.node-version', read('.node-version')],
  ['Node', versions.node],
]) {
  if (version !== engines.node)
    throw Error(source + ' must match Node ' + engines.node + '. Run nvm use.')
}
if (packageManager !== 'pnpm@' + engines.pnpm) throw Error('Align packageManager with engines.pnpm')
for (const name of [
  'package-lock.json',
  'npm-shrinkwrap.json',
  'yarn.lock',
  'bun.lock',
  'bun.lockb',
]) {
  if (existsSync(name)) throw Error('Unexpected ' + name + '. Use pnpm only.')
}
const pnpm = execFileSync('pnpm', ['--version'], { encoding: 'utf8' }).trim()
if (pnpm !== engines.pnpm) throw Error('Expected ' + packageManager + ', got ' + pnpm)
console.log('Node ' + versions.node + ' / pnpm ' + pnpm)
