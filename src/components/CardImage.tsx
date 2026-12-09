'use client'

import Image from 'next/image'
import { useState, useRef } from 'react'
import { cn } from '@/lib/utils'

interface CardImageProps {
  /** Scryfall printing id. When absent, a "No image" placeholder is rendered. */
  scryfallId?: string | null
  alt: string
  width?: number
  height?: number
  className?: string
  priority?: boolean
  /** Disable the hover preview popover */
  noPreview?: boolean
  /** Use art_crop instead of normal card image */
  artCrop?: boolean
  /** Which face of a double-faced card to draw (default front). */
  face?: 'front' | 'back'
  /**
   * Tells the browser how wide the picture is drawn (CSS `sizes`). With it, the browser picks
   * the small Scryfall picture when that is enough and the normal one only when it needs it.
   */
  sizes?: string
}

const SMALL_WIDTH = 146
const NORMAL_WIDTH = 488

function scryfallSizedLoader(scryfallId: string, face: 'front' | 'back') {
  const a = scryfallId.charAt(0)
  const b = scryfallId.charAt(1)
  return ({ width }: { src: string; width: number }) =>
    `https://cards.scryfall.io/${width <= SMALL_WIDTH ? 'small' : 'normal'}/${face}/${a}/${b}/${scryfallId}.jpg`
}

export function getScryfallNormalUrl(scryfallId: string, face: 'front' | 'back' = 'front'): string {
  const a = scryfallId.charAt(0)
  const b = scryfallId.charAt(1)
  return `https://cards.scryfall.io/normal/${face}/${a}/${b}/${scryfallId}.jpg`
}

function getScryfallArtCropUrl(scryfallId: string): string {
  const a = scryfallId.charAt(0)
  const b = scryfallId.charAt(1)
  return `https://cards.scryfall.io/art_crop/front/${a}/${b}/${scryfallId}.jpg`
}

function getScryfallLargeUrl(scryfallId: string): string {
  const a = scryfallId.charAt(0)
  const b = scryfallId.charAt(1)
  return `https://cards.scryfall.io/large/front/${a}/${b}/${scryfallId}.jpg`
}

export function CardImage({
  scryfallId,
  alt,
  width = 200,
  height = 280,
  className,
  priority = false,
  noPreview = false,
  artCrop = false,
  face = 'front',
  sizes,
}: CardImageProps) {
  const [error, setError] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  if (error || !scryfallId) {
    return (
      <div
        className={cn(
          'flex items-center justify-center bg-muted text-muted-foreground text-[length:var(--fs-sm)]',
          className
        )}
        style={{ width, height }}
        role="img"
        aria-label={alt}
      >
        No image
      </div>
    )
  }

  const handleMouseEnter = () => {
    if (noPreview) return
    timeoutRef.current = setTimeout(() => setShowPreview(true), 200)
  }

  const handleMouseLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    setShowPreview(false)
  }

  return (
    <span
      className={cn('relative inline-block', className?.includes('h-full') && 'block h-full w-full')}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <Image
        src={artCrop ? getScryfallArtCropUrl(scryfallId) : getScryfallNormalUrl(scryfallId, face)}
        alt={alt}
        width={width}
        height={height}
        className={cn('object-cover', className)}
        loading={priority ? undefined : 'lazy'}
        priority={priority}
        placeholder="blur"
        blurDataURL="data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjI4MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMjAwIiBoZWlnaHQ9IjI4MCIgZmlsbD0iIzk5OSIvPjwvc3ZnPg=="
        onError={() => setError(true)}
        {...(sizes && !artCrop
          ? { sizes, loader: scryfallSizedLoader(scryfallId, face) }
          : { unoptimized: true })}
      />
      {showPreview && (
        <span
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-3 -translate-x-1/2 rounded-2xl shadow-2xl shadow-black/25"
          aria-hidden="true"
        >
          <Image
            src={getScryfallLargeUrl(scryfallId)}
            alt=""
            width={488}
            height={680}
            className="rounded-2xl"
            unoptimized
          />
        </span>
      )}
    </span>
  )
}
