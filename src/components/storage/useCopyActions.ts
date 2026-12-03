'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { summariseResults, type CopyActionRequest, type CopyActionResult } from '@/lib/storage/copy-actions'

/** Sends one Move / Pull / Lost / Found it for one or many cards, then refreshes every Binders list. */
export function useCopyActions(onDone?: (results: CopyActionResult[]) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (req: CopyActionRequest) => {
      const res = await fetch('/api/storage/copy-actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
      })
      const json = (await res.json().catch(() => ({}))) as { results?: CopyActionResult[]; message?: string }
      if (!res.ok || !json.results) throw new Error(json.message || "Couldn't save that. Nothing was changed.")
      return { req, results: json.results }
    },
    onSuccess: ({ req, results }) => {
      const { text, allFailed } = summariseResults(req.action, results)
      if (allFailed) toast.error(text)
      else toast.success(text)
      void queryClient.invalidateQueries({ queryKey: ['storage'] })
      void queryClient.invalidateQueries({ queryKey: ['locations', 'system'] })
      void queryClient.invalidateQueries({ queryKey: ['collection'] })
      onDone?.(results)
    },
    onError: (err: Error) => toast.error(err.message),
  })
}
