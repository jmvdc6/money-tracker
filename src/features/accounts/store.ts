import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { historySchema, walletsSchema, commandError, type Command } from './model'

export function walletStore(client: SupabaseClient<Database, 'api'>) {
  return {
    async list(signal: AbortSignal) {
      const { data, error } = await client.rpc('wallet_list').abortSignal(signal)
      if (error) throw Error('Accounts unavailable')
      return walletsSchema.parse(data)
    },
    async history(id: string, signal: AbortSignal) {
      const { data, error } = await client
        .rpc('wallet_history', { wallet_id: id })
        .abortSignal(signal)
      if (error) throw Error('History unavailable')
      return historySchema.parse(data)
    },
    async save(operation: string, request: Command) {
      const { data, error } = await client.rpc('wallet_command', { operation, request })
      if (error) throw Error(commandError(error.code))
      return data
    },
  }
}
export type WalletStore = ReturnType<typeof walletStore>
