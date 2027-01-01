import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { z } from 'zod'
import { detailSchema, listSchema, saveError, type BudgetCommand, type PeriodStatus } from './model'

export function budgetStore(client: SupabaseClient<Database, 'api'>) {
  return {
    async list(status: PeriodStatus, page: number, signal: AbortSignal) {
      const { data, error } = await client
        .rpc('budget_list', { page_no: page, period_status: status })
        .abortSignal(signal)
      if (error?.code === 'PGRST202') return null
      if (error) throw Error('Couldn’t load budgets.')
      return listSchema.parse(data)
    },
    async detail(id: string, page: number, signal: AbortSignal) {
      const { data, error } = await client
        .rpc('budget_detail', { budget_id: id, page_no: page })
        .abortSignal(signal)
      if (error?.code === 'PGRST202') return null
      if (error)
        throw Error(error.code === 'P0002' ? 'Budget unavailable.' : 'Couldn’t load this budget.')
      return detailSchema.parse(data)
    },
    async save(operation: string, command: BudgetCommand) {
      const { data, error } = await client.rpc('budget_command', { operation, request: command })
      if (error) throw Error(saveError(error.code))
      return z.uuid().parse(data)
    },
  }
}
export type BudgetStore = ReturnType<typeof budgetStore>
