import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database } from '@/lib/database.types'
import { detailSchema, listSchema, saveError, walletsSchema, type SavingsCommand } from './model'

export function savingsStore(client: SupabaseClient<Database, 'api'>) {
  return {
    async list(archived: boolean, page: number, signal: AbortSignal) {
      const { data, error } = await client
        .rpc('savings_list', { archived, page_no: page })
        .abortSignal(signal)
      if (error?.code === 'PGRST202') return null
      if (error) throw Error('Couldn’t load savings goals.')
      return listSchema.parse(data)
    },
    async detail(id: string, page: number, signal: AbortSignal, contribution?: string) {
      if (
        !z.uuid().safeParse(id).success ||
        (contribution && !z.uuid().safeParse(contribution).success)
      )
        throw Error('Savings goal unavailable.')
      const { data, error } = await client
        .rpc('savings_detail', {
          goal_id: id,
          page_no: page,
          ...(contribution ? { contribution_id: contribution } : {}),
        })
        .abortSignal(signal)
      if (error?.code === 'PGRST202') return null
      if (error)
        throw Error(
          error.code === 'P0002' ? 'Savings goal unavailable.' : 'Couldn’t load this goal.',
        )
      return detailSchema.parse(data)
    },
    async wallets(signal: AbortSignal) {
      const { data, error } = await client.rpc('savings_wallets').abortSignal(signal)
      if (error?.code === 'PGRST202') return null
      if (error) throw Error('Couldn’t load funds for savings.')
      return walletsSchema.parse(data)
    },
    async save(operation: string, request: SavingsCommand) {
      const { data, error } = await client.rpc('savings_command', { operation, request })
      if (error) throw Error(saveError(error.code, error.message, request.action))
      return z.uuid().parse(data)
    },
  }
}

export type SavingsStore = ReturnType<typeof savingsStore>
export type SavingsSource = { owner: string; store: SavingsStore }
