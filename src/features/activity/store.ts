import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { z } from 'zod'
import { activityError, detailSchema, pageSchema, type Command, type Filters } from './model'

export function activityStore(client: SupabaseClient<Database, 'api'>) {
  return {
    async list(filters: Filters, signal: AbortSignal) {
      const { data, error } = await client.rpc('activity_list', { filters }).abortSignal(signal)
      if (error) throw Error(activityError(error.code))
      return pageSchema.parse(data)
    },
    async detail(id: string, signal: AbortSignal) {
      const { data, error } = await client
        .rpc('activity_detail', { activity_id: id })
        .abortSignal(signal)
      if (error) throw Error(activityError(error.code))
      return detailSchema.parse(data)
    },
    async save(operation: string, request: Command) {
      const { data, error } = await client.rpc('activity_command', { operation, request })
      if (error) throw Error(activityError(error.code))
      return z.uuid().parse(data)
    },
  }
}
export type ActivityStore = ReturnType<typeof activityStore>
