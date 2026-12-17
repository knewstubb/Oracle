import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { CardListSection } from './CardListSection'

describe('CardListSection caret', () => {
  it('is smaller on mobile and keeps the desktop size', () => {
    const { container } = render(<CardListSection title="Ramp" count={2}><div /></CardListSection>)
    const caret = container.querySelector('button svg')!
    expect(caret.getAttribute('class')).toContain('size-3.5')
    expect(caret.getAttribute('class')).toContain('max-md:size-3')
  })
})
