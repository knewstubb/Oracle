'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Search,
  Settings,
  Ellipsis,
  LogOut,
  LayoutGrid,
  BookCopy,
  Heart,
  ListChecks,
  Plus,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { logout } from '@/app/actions/auth'
import { clearPersistedCache } from '@/lib/persisted-cache'
import { CardDataLastUpdate } from '@/components/CardDataLastUpdate'
import { OVERLAY_BACKDROP } from '@/lib/overlay-classes'
import { useNewDeck } from '@/contexts/NewDeckContext'
import { plusActionForPath, plusLabel, requestAddCard } from '@/lib/plus-action'
import { intentHandlers } from '@/lib/prefetch-intent'
import { useScreenPrefetch } from '@/hooks/useScreenPrefetch'

interface NavItem {
  label: string
  href: string
  icon: LucideIcon
}

const DECKS: NavItem = { label: 'Decks', href: '/', icon: LayoutGrid }
const COLLECTION: NavItem = { label: 'Collection', href: '/collection', icon: BookCopy }
const WISHLIST: NavItem = { label: 'Wishlist', href: '/wishlist', icon: Heart }
const PICKLIST: NavItem = { label: 'Picklist', href: '/picklist', icon: ListChecks }
const SETTINGS: NavItem = { label: 'Settings', href: '/settings', icon: Settings }

const primaryItems = [DECKS, COLLECTION, WISHLIST]
const toolItems = [PICKLIST]
// Shown in the phone "More" sheet (after Search); everything not on the bottom bar.
const moreItems = [...toolItems, SETTINGS]

function isAuthPath(pathname: string) {
  return pathname === '/login' || pathname.startsWith('/auth/')
}

export function isNavItemActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/' || pathname.startsWith('/decks/')
  return pathname === href || pathname.startsWith(href + '/')
}

function openSearch() {
  window.dispatchEvent(new CustomEvent('open-search'))
}

const iconBtn =
  'group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary'
const activeBtn =
  'bg-primary/15 text-primary before:absolute before:-left-2 before:top-[9px] before:bottom-[9px] before:w-[3px] before:rounded-r-[3px] before:bg-primary'

function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute left-12 top-1/2 z-[60] -translate-y-1/2 whitespace-nowrap rounded-md border border-border bg-black px-2 py-1 text-xs text-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 group-data-[popup-open]:opacity-0"
    >
      {children}
    </span>
  )
}

/** Main screens whose data is loaded on hover/focus/press of their nav link. */
const PREFETCH_HREFS = new Set(['/', '/collection', '/wishlist'])

function linkIntent(href: string, active: boolean, onIntent?: (href: string) => void) {
  return intentHandlers(onIntent && !active && PREFETCH_HREFS.has(href) ? () => onIntent(href) : undefined)
}

function RailLink({ item, pathname, onIntent }: { item: NavItem; pathname: string; onIntent?: (href: string) => void }) {
  const active = isNavItemActive(pathname, item.href)
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      {...linkIntent(item.href, active, onIntent)}
      aria-label={item.label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        iconBtn,
        active && activeBtn
      )}
    >
      <Icon className="h-[22px] w-[22px]" strokeWidth={1.6} aria-hidden="true" />
      <Tip>{item.label}</Tip>
    </Link>
  )
}

/** Desktop: slim icon bar on the left. Phone: only a safe-area spacer (navigation is in AppTabBar). */
export function AppNav() {
  const pathname = usePathname()
  const { openNewDeck } = useNewDeck()
  const prefetch = useScreenPrefetch(pathname)
  if (isAuthPath(pathname)) return null
  const plusAction = plusActionForPath(pathname)
  const plusName = plusLabel(plusAction)
  const onPlus = plusAction === 'add-card' ? requestAddCard : openNewDeck

  return (
    <>
      <nav
        aria-label="Main navigation"
        className="relative z-50 hidden w-14 shrink-0 flex-col items-center gap-1 border-r border-border bg-background pb-2.5 pt-[var(--rail-top)] md:flex"
      >
        <Link
          href="/"
          aria-label="The Oracle home"
          className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          O
        </Link>
        {primaryItems.map((item) => (
          <RailLink key={item.href} item={item} pathname={pathname} onIntent={prefetch} />
        ))}
        <div className="my-1.5 h-px w-6 bg-border" role="separator" />
        {toolItems.map((item) => (
          <RailLink key={item.href} item={item} pathname={pathname} onIntent={prefetch} />
        ))}
        <button
          type="button"
          onClick={onPlus}
          aria-label={plusName}
          aria-haspopup="dialog"
          className={cn(iconBtn, 'mt-1 bg-primary text-primary-foreground hover:bg-primary/85 hover:text-primary-foreground')}
        >
          <Plus className="h-[22px] w-[22px]" strokeWidth={1.6} aria-hidden="true" />
          <Tip>{plusName}</Tip>
        </button>
        <div className="flex-1" />
        <button type="button" onClick={openSearch} aria-label="Search" className={iconBtn}>
          <Search className="h-[22px] w-[22px]" strokeWidth={1.6} aria-hidden="true" />
          <Tip>Search</Tip>
        </button>
        <RailLink item={SETTINGS} pathname={pathname} />
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Account and sign out"
            className={cn(iconBtn, 'mt-0.5')}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-primary/45 bg-primary/20 text-xs font-semibold text-primary">
              U
            </span>
            <Tip>Account · Sign out</Tip>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="end" className="w-52">
            <DropdownMenuItem render={<Link href="/settings" className="flex items-center gap-2" />}>
              <Settings className="h-4 w-4" />
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => { clearPersistedCache(); logout() }}
              className="flex items-center gap-2 text-destructive focus:text-destructive"
            >
              <LogOut className="h-4 w-4" />
              Log out
            </DropdownMenuItem>
            <div className="px-2 py-1.5">
              <CardDataLastUpdate />
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>

      {/* Phone: no top bar (search lives in the More sheet); keep content clear of the notch. */}
      <div aria-hidden="true" data-testid="phone-safe-top" className="shrink-0 pt-[env(safe-area-inset-top)] md:hidden" />
    </>
  )
}

function TabLink({ item, pathname, onIntent }: { item: NavItem; pathname: string; onIntent?: (href: string) => void }) {
  const active = isNavItemActive(pathname, item.href)
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      {...linkIntent(item.href, active, onIntent)}
      aria-label={item.label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex h-11 w-14 items-center justify-center rounded-lg text-muted-foreground transition-colors focus-visible:outline-2 focus-visible:outline-primary',
        active && 'bg-primary/15 text-primary before:absolute before:inset-x-3.5 before:-top-[9px] before:h-[3px] before:rounded-b-[3px] before:bg-primary',
      )}
    >
      <Icon className="h-[22px] w-[22px]" strokeWidth={1.6} aria-hidden="true" />
    </Link>
  )
}

/** Phone only: bottom icon bar plus a "More" sheet for the remaining destinations. */
export function AppTabBar() {
  const pathname = usePathname()
  const { openNewDeck } = useNewDeck()
  const [moreOpen, setMoreOpen] = useState(false)
  const prefetch = useScreenPrefetch(pathname)

  // Close the sheet on navigation (adjusted during render, same commit).
  const [prevPathname, setPrevPathname] = useState(pathname)
  if (pathname !== prevPathname) {
    setPrevPathname(pathname)
    setMoreOpen(false)
  }

  useEffect(() => {
    if (!moreOpen) return
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMoreOpen(false)
    }
    window.addEventListener('keydown', handleKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', handleKey)
      document.body.style.overflow = ''
    }
  }, [moreOpen])

  if (isAuthPath(pathname)) return null

  const moreActive = moreItems.some((i) => isNavItemActive(pathname, i.href))
  const plusAction = plusActionForPath(pathname)

  return (
    <>
      <nav
        aria-label="Main navigation"
        className="flex shrink-0 items-center justify-around border-t border-border bg-background px-1.5 pb-[max(0.25rem,calc(env(safe-area-inset-bottom)-0.75rem))] pt-1.5 md:hidden"
      >
        <TabLink item={DECKS} pathname={pathname} onIntent={prefetch} />
        <TabLink item={COLLECTION} pathname={pathname} onIntent={prefetch} />
        <button
          type="button"
          onClick={plusAction === 'add-card' ? requestAddCard : openNewDeck}
          aria-label={plusLabel(plusAction)}
          aria-haspopup="dialog"
          className="relative flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Plus className="h-[22px] w-[22px]" strokeWidth={1.6} aria-hidden="true" />
        </button>
        <TabLink item={WISHLIST} pathname={pathname} onIntent={prefetch} />
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="More"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          aria-current={moreActive ? 'true' : undefined}
          className={cn(
            'relative flex h-11 w-14 items-center justify-center rounded-lg text-muted-foreground transition-colors focus-visible:outline-2 focus-visible:outline-primary',
            moreActive && 'bg-primary/15 text-primary'
          )}
        >
          <Ellipsis className="h-[22px] w-[22px]" strokeWidth={1.6} aria-hidden="true" />
        </button>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className={`absolute inset-0 ${OVERLAY_BACKDROP}`}
            onClick={() => setMoreOpen(false)}
            aria-hidden="true"
          />
          <div
            className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-[20px] border-t border-border bg-background px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3"
            role="dialog"
            aria-modal="true"
            aria-label="More navigation"
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border" aria-hidden="true" />
            <ul>
              <li>
                <button
                  type="button"
                  onClick={() => { setMoreOpen(false); openSearch() }}
                  className="flex h-12 w-full items-center gap-3.5 rounded-lg px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <Search className="h-[22px] w-[22px] text-muted-foreground" strokeWidth={1.6} aria-hidden="true" />
                  Search
                </button>
              </li>
              {moreItems.map((item) => {
                const Icon = item.icon
                const active = isNavItemActive(pathname, item.href)
                return (
                  <li key={item.href} className={item === SETTINGS ? 'mt-1.5 border-t border-border pt-1.5' : undefined}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex h-12 items-center gap-3.5 rounded-lg px-2 text-sm focus-visible:outline-2 focus-visible:outline-primary',
                        active ? 'bg-primary/15 text-primary' : 'text-foreground'
                      )}
                    >
                      <Icon className={cn('h-[22px] w-[22px]', !active && 'text-muted-foreground')} strokeWidth={1.6} aria-hidden="true" />
                      {item.label}
                    </Link>
                  </li>
                )
              })}
              <li>
                <button
                  type="button"
                  onClick={() => { clearPersistedCache(); logout(); setMoreOpen(false) }}
                  className="flex h-12 w-full items-center gap-3.5 rounded-lg px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <LogOut className="h-[22px] w-[22px] text-muted-foreground" strokeWidth={1.6} aria-hidden="true" />
                  Sign out
                </button>
              </li>
            </ul>
            <div className="mt-2 flex items-center justify-between px-2">
              <CardDataLastUpdate />
              <p className="font-mono text-[10px] text-muted-foreground/50">
                v{process.env.NEXT_PUBLIC_APP_VERSION ?? '0.1.0'}
                {process.env.NEXT_PUBLIC_BUILD_ID ? ` · ${process.env.NEXT_PUBLIC_BUILD_ID.slice(0, 7)}` : ''}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
