'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useNewDeck } from '@/contexts/NewDeckContext'

/** Old link target: go to the Decks page and open the New Deck modal. */
export default function NewDeckRedirect() {
  const router = useRouter()
  const { openNewDeck } = useNewDeck()
  useEffect(() => {
    router.replace('/')
    openNewDeck()
  }, [router, openNewDeck])
  return null
}
