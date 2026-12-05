'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { NewDeckModal } from '@/components/NewDeckModal'

interface NewDeckContextValue {
  openNewDeck: () => void
}

const NewDeckContext = createContext<NewDeckContextValue | null>(null)

/** Mounted once in the app layout so every "New deck" button, on any page, opens the same modal. */
export function NewDeckProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const openNewDeck = useCallback(() => setOpen(true), [])
  const value = useMemo(() => ({ openNewDeck }), [openNewDeck])
  return (
    <NewDeckContext.Provider value={value}>
      {children}
      <NewDeckModal open={open} onOpenChange={setOpen} />
    </NewDeckContext.Provider>
  )
}

export function useNewDeck(): NewDeckContextValue {
  const ctx = useContext(NewDeckContext)
  if (!ctx) throw new Error('useNewDeck must be used inside NewDeckProvider')
  return ctx
}
