import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { detailSchema, exportSchema, reportSchema, type Selection } from './model'

export function overviewStore(client: SupabaseClient<Database, 'api'>) {
  return {
    async report(month: string, signal: AbortSignal) {
      const { data, error } = await client
        .rpc('overview', { month_start: month })
        .abortSignal(signal)
      if (error)
        throw Error(
          error.code === 'PGRST202'
            ? 'The overview database migration is pending.'
            : 'Couldn’t load the ledger overview.',
        )
      return reportSchema.parse(data)
    },
    async detail(month: string, selection: Selection, page: number, signal: AbortSignal) {
      const category = selection.category
      const { data, error } = await client
        .rpc('overview_detail', {
          month_start: month,
          metric: selection.metric,
          page_no: page,
          ...(category?.id ? { category_id: category.id } : {}),
          ...(category ? { category_name: category.name } : {}),
        })
        .abortSignal(signal)
      if (error) throw Error('Couldn’t load the contributing records.')
      return detailSchema.parse(data)
    },
    async download(signal: AbortSignal) {
      const { data, error } = await client.rpc('personal_export').abortSignal(signal)
      if (error)
        throw Error(
          error.code === 'PT413'
            ? 'The MVP export limit is 5,000 records.'
            : 'Couldn’t prepare the personal data download.',
        )
      return exportSchema.parse(data)
    },
  }
}
export type OverviewStore = ReturnType<typeof overviewStore>
