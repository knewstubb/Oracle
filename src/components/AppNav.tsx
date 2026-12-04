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
  Library,
  Target,
  ListChecks,
  ArrowLeftRight,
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
import { CardDataLastUpdate } from '@/components/CardDataLastUpdate'
import { OVERLAY_BACKDROP } from '@/lib/overlay-classes'

interface NavItem {
  label: string
  href: string
  icon: LucideIcon
}

const DECKS: NavItem = { label: 'Decks', href: '/', icon: LayoutGrid }
const COLLECTION: NavItem = { label: 'Collection', href: '/collection', icon: BookCopy }
const WISHLIST: NavItem = { label: 'Wishlist', href: '/wishlist', icon: Heart }
const BINDERS: NavItem = { label: 'Binders', href: '/storage', icon: Library }
const CARD_MANAGEMENT: NavItem = { label: 'Card Management', href: '/allocation', icon: Target }
const PICKLIST: NavItem = { label: 'Picklist', href: '/picklist', icon: ListChecks }
const RECONCILE: NavItem = { label: 'Reconcile', href: '/reconcile', icon: ArrowLeftRight }
const NEW_DECK: NavItem = { label: 'New Deck', href: '/decks/new', icon: Plus }
const SETTINGS: NavItem = { label: 'Settings', href: '/settings', icon: Settings }

const primaryItems = [DECKS, COLLECTION, WISHLIST]
const toolItems = [BINDERS, CARD_MANAGEMENT, PICKLIST, RECONCILE]
// Shown in the phone "More" sheet; everything not on the bottom bar.
const moreItems = [...toolItems, SETTINGS]

function isAuthPath(pathname: string) {
  return pathname === '/login' || pathname.startsWith('/auth/')
}

export function isNavItemActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/' || (pathname.startsWith('/decks/') && !pathname.startsWith('/decks/new'))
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

function RailLink({ item, pathname, accent }: { item: NavItem; pathname: string; accent?: boolean }) {
  const active = isNavItemActive(pathname, item.href)
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      aria-label={item.label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        iconBtn,
        active && activeBtn,
        accent && 'mt-1 bg-primary text-primary-foreground hover:bg-primary/85 hover:text-primary-foreground',
        accent && active && 'before:hidden ring-2 ring-primary/50'
      )}
    >
      <Icon className="h-[22px] w-[22px]" strokeWidth={1.6} aria-hidden="true" />
      <Tip>{item.label}</Tip>
    </Link>
  )
}

/** Desktop: slim icon bar on the left. Phone: slim top bar with logo and search. */
export function AppNav() {
  const pathname = usePathname()
  if (isAuthPath(pathname)) return null

  return (
    <>
      <nav
        aria-label="Main navigation"
        className="hidden w-14 shrink-0 flex-col items-center gap-1 border-r border-border bg-sidebar py-2.5 md:flex"
      >
        <Link
          href="/"
          aria-label="The Oracle home"
          className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          O
        </Link>
        {primaryItems.map((item) => (
          <RailLink key={item.href} item={item} pathname={pathname} />
        ))}
        <div className="my-1.5 h-px w-6 bg-border" role="separator" />
        {toolItems.map((item) => (
          <RailLink key={item.href} item={item} pathname={pathname} />
        ))}
        <RailLink item={NEW_DECK} pathname={pathname} accent />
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
              onClick={() => logout()}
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

      <header className="flex shrink-0 items-center justify-between border-b border-border bg-sidebar px-4 pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-12 items-center">
          <Link
            href="/"
            aria-label="The Oracle home"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-[13px] font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            O
          </Link>
        </div>
        <button
          type="button"
          onClick={openSearch}
          aria-label="Search"
          className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Search className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>
    </>
  )
}

function TabLink({ item, pathname, accent }: { item: NavItem; pathname: string; accent?: boolean }) {
  const active = isNavItemActive(pathname, item.href)
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      aria-label={item.label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex h-11 w-14 items-center justify-center rounded-lg text-muted-foreground transition-colors focus-visible:outline-2 focus-visible:outline-primary',
        active && !accent && 'bg-primary/15 text-primary before:absolute before:inset-x-3.5 before:-top-[9px] before:h-[3px] before:rounded-b-[3px] before:bg-primary',
        accent && 'w-11 rounded-full bg-primary text-primary-foreground',
        accent && active && 'ring-2 ring-primary/50'
      )}
    >
      <Icon className="h-[22px] w-[22px]" strokeWidth={1.6} aria-hidden="true" />
    </Link>
  )
}

/** Phone only: bottom icon bar plus a "More" sheet for the remaining destinations. */
export function AppTabBar() {
  const pathname = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)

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

  return (
    <>
      <nav
        aria-label="Main navigation"
        className="flex shrink-0 items-center justify-around border-t border-border bg-sidebar px-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5 md:hidden"
      >
        <TabLink item={DECKS} pathname={pathname} />
        <TabLink item={COLLECTION} pathname={pathname} />
        <TabLink item={NEW_DECK} pathname={pathname} accent />
        <TabLink item={WISHLIST} pathname={pathname} />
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
            className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-[20px] border-t border-border bg-sidebar px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3"
            role="dialog"
            aria-modal="true"
            aria-label="More navigation"
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border" aria-hidden="true" />
            <ul>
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
                  onClick={() => { logout(); setMoreOpen(false) }}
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
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
