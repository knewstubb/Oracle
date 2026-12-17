import { isBasicLand } from '@/lib/basic-lands'
import { parseCategoriesCapped } from '@/lib/categoryUtils'
import { isCompanion } from '@/lib/command-zone'

export interface UncategorizableCard {
  card_name: string
  categories: string
  is_commander: boolean | number
  command_zone_role?: string | null
}

/** Cards eligible for Auto-Categorize (excludes basics, commanders, companions, and already-categorized cards). */
export function getUncategorizedCards<T extends UncategorizableCard>(cards: T[]): T[] {
  return cards.filter((card) => {
    if (isBasicLand(card.card_name)) return false
    if (card.is_commander || isCompanion(card)) return false

    const parsed = parseCategoriesCapped(card.categories)
    return parsed.primary_category === 'Other' || parsed.primary_category === ''
  })
}
