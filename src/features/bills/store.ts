import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database } from '@/lib/database.types'
import {
  billError,
  detailSchema,
  listSchema,
  syncSchema,
  type BillCommand,
  type BillView,
} from './model'

export function billsStore(client: SupabaseClient<Database, 'api'>) {
  return {
    async list(view: BillView, page: number, signal: AbortSignal) {
      const { data, error } = await client
        .rpc('bill_list', { view_name: view, page_no: page })
        .abortSignal(signal)
      if (error?.code === 'PGRST202') return null
      if (error) throw Error('Couldn’t load bills.')
      return listSchema.parse(data)
    },
    async detail(id: string, page: number, signal: AbortSignal, occurrence?: string) {
      if (
        !z.uuid().safeParse(id).success ||
        (occurrence && !z.uuid().safeParse(occurrence).success)
      )
        throw Error('Schedule unavailable.')
      const { data, error } = await client
        .rpc('bill_detail', {
          schedule_id: id,
          page_no: page,
          ...(occurrence ? { occurrence_id: occurrence } : {}),
        })
        .abortSignal(signal)
      if (error?.code === 'PGRST202') return null
      if (error)
        throw Error(
          error.code === 'P0002'
            ? 'Schedule or occurrence unavailable.'
            : 'Couldn’t load this schedule.',
        )
      return detailSchema.parse(data)
    },
    async sync(signal: AbortSignal) {
      const { data, error } = await client.rpc('bill_sync').abortSignal(signal)
      if (error?.code === 'PGRST202') return null
      if (error) throw Error('Couldn’t check for due payments.')
      return syncSchema.parse(data)
    },
    async save(operation: string, request: BillCommand) {
      const { data, error } = await client.rpc('bill_command', { operation, request })
      if (error) throw Error(billError(error.code))
      return z.uuid().parse(data)
    },
  }
}
export type BillsStore = ReturnType<typeof billsStore>
export type BillSource = { owner: string; store: BillsStore }
