'use client'

/**
 * Phone-only bottom sheet: the one place small screens put filters, stats, settings and card details
 * so the page itself stays calm. Built on the shared Dialog (focus trap, Escape, tap outside to close).
 */
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { DialogOverlay, DialogPortal } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export function BottomSheet({ open, onOpenChange, title, tall, children, footer }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  /** Taller sheet for long content (card details, filters). */
  tall?: boolean
  children: React.ReactNode
  /** Pinned under the scrolling body, e.g. a Done button. */
  footer?: React.ReactNode
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Popup
          data-slot="bottom-sheet"
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-[20px] border-t border-border bg-background text-foreground outline-none md:hidden',
            'pb-[max(0.75rem,env(safe-area-inset-bottom))] data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom duration-150',
            tall ? 'h-[85dvh]' : 'max-h-[85dvh]'
          )}
        >
          <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-border" aria-hidden="true" />
          <div className="flex shrink-0 items-center gap-2 px-4 pt-1">
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate text-[length:var(--fs-md)] font-semibold">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close
              aria-label="Close"
              className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="size-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-2">{children}</div>
          {footer && <div className="shrink-0 px-4 pt-2">{footer}</div>}
        </DialogPrimitive.Popup>
      </DialogPortal>
    </DialogPrimitive.Root>
  )
}

export function SheetLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-1.5 mt-4 text-[length:var(--fs-xs)] font-semibold uppercase tracking-wide text-muted-foreground first:mt-1">{children}</p>
}

/** Pill choice used inside sheets (status, folder, sort). */
export function SheetChip({ active, onClick, children, ...rest }: { active?: boolean } & React.ComponentProps<'button'>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[length:var(--fs-sm)]',
        active ? 'border-primary bg-primary/15 text-primary' : 'border-[var(--border-default)] text-foreground'
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/** Full-width tappable row for sheet menus. */
export function SheetRow({ icon, children, trailing, danger, className, ...rest }: {
  icon?: React.ReactNode
  trailing?: React.ReactNode
  danger?: boolean
} & React.ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(
        'flex min-h-12 w-full items-center gap-3 border-b border-[var(--border-default)] px-1 py-1.5 text-left text-[length:var(--fs-md)] last:border-b-0',
        danger && 'text-destructive',
        className
      )}
      {...rest}
    >
      {icon && <span className="flex w-5 shrink-0 justify-center text-muted-foreground" aria-hidden="true">{icon}</span>}
      <span className="min-w-0 flex-1 break-words">{children}</span>
      {trailing && <span className="ml-2 shrink-0">{trailing}</span>}
    </button>
  )
}
