import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { z } from 'zod'
import { commandError, listSchema, type LabelCommand } from './model'

export function labelStore(client: SupabaseClient<Database, 'api'>) {
  return {
    async list(signal: AbortSignal) {
      const { data, error } = await client.rpc('label_list').abortSignal(signal)
      if (error) throw Error('Labels unavailable')
      return listSchema.parse(data)
    },
    async save(operation: string, request: LabelCommand) {
      const { data, error } = await client.rpc('label_command', { operation, request })
      if (error) throw Error(commandError(error.code))
      return z.uuid().parse(data)
    },
  }
}
export type LabelStore = ReturnType<typeof labelStore>
