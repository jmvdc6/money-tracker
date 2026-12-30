import { expect, it, vi } from 'vitest'
import { developmentTarget, hostedTarget, localTarget } from '../../scripts/target'

const ref = 'a'.repeat(20)
const org = { id: 'org', name: 'Money Tracker' }
const project = {
  id: ref,
  ref,
  organization_id: org.id,
  name: 'money-tracker-dev',
  status: 'ACTIVE_HEALTHY',
}
const key = 'sb_publishable_fixture'
const publicKey = { type: 'publishable', api_key: key }

it('only returns the verified hosted URL and publishable key', () => {
  const read = vi
    .fn()
    .mockReturnValueOnce([project])
    .mockReturnValueOnce([org])
    .mockReturnValueOnce([{ type: 'secret', api_key: 'redacted' }, publicKey])
  expect(hostedTarget(ref, read)).toEqual({ url: 'https://' + ref + '.supabase.co', key })
  expect(read.mock.calls).toEqual(
    [
      ['projects', 'list'],
      ['orgs', 'list'],
      ['projects', 'api-keys', '--remote=' + ref],
    ].map((args) => [args]),
  )
})

it('rejects malformed references before making a request', () => {
  const read = vi.fn()
  for (const invalid of ['', ref + '.example.com', '--remote', 'https://' + ref + '.supabase.co'])
    expect(() => hostedTarget(invalid, read)).toThrow()
  expect(read).not.toHaveBeenCalled()
})

it.each([
  { name: 'Little Chasen POS' },
  { id: 'b'.repeat(20) },
  { ref: 'c'.repeat(20) },
  { status: 'INACTIVE' },
])('does not request keys for mismatched metadata %o', (change) => {
  const read = vi.fn().mockReturnValue([{ ...project, ...change }])
  expect(() => hostedTarget(ref, read)).toThrow(/healthy/)
  expect(read).toHaveBeenCalledTimes(1)
})

it('refuses to fetch keys after a transfer to another organization', () => {
  const read = vi
    .fn()
    .mockReturnValueOnce([project])
    .mockReturnValueOnce([{ ...org, id: 'another' }])
  expect(() => hostedTarget(ref, read)).toThrow(/organization/)
  expect(read).toHaveBeenCalledTimes(2)
})

it('rejects missing, privileged or ambiguous keys without displaying them', () => {
  for (const items of [
    [],
    [{ ...publicKey, api_key: 'sb_secret_fixture' }],
    [publicKey, publicKey],
  ]) {
    const read = vi
      .fn()
      .mockReturnValueOnce([project])
      .mockReturnValueOnce([org])
      .mockReturnValueOnce(items)
    expect(() => hostedTarget(ref, read)).toThrow(
      /^Expected one publishable key for money-tracker-dev$/,
    )
  }
})

it('keeps hosted settings out of production builds, previews and CI', () => {
  expect(() => developmentTarget('build', false, false)).toThrow(/interactive/)
  expect(() => developmentTarget('serve', true, false)).toThrow(/interactive/)
  expect(() => developmentTarget('serve', false, true)).toThrow(/interactive/)
})

it('requires a complete loopback configuration for normal development and builds', () => {
  const config = { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: key }
  expect(localTarget({})).toBeNull()
  expect(localTarget(config)).toEqual({ url: config.VITE_SUPABASE_URL, key })
  expect(() =>
    localTarget({ ...config, VITE_SUPABASE_URL: 'https://' + ref + '.supabase.co' }),
  ).toThrow()
  for (const invalid of ['', 'sb_secret_fixture', 'legacy'])
    expect(() => localTarget({ ...config, VITE_SUPABASE_PUBLISHABLE_KEY: invalid })).toThrow()
})
