import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyText, legacyCopyText } from './clipboard'

describe('clipboard', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('uses navigator.clipboard.writeText when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await expect(copyText('hello world')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('hello world')
  })

  it('falls back to legacy execCommand and cleans up textarea with zero DOM leaks', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    })
    const exec = vi.fn().mockReturnValue(true)
    ;(document as unknown as { execCommand: unknown }).execCommand = exec
    await expect(copyText('fallback payload')).resolves.toBe(true)
    expect(exec).toHaveBeenCalledWith('copy')
    expect(document.querySelectorAll('textarea')).toHaveLength(0)
  })

  it('removes textarea even if execCommand throws and returns false', () => {
    ;(document as unknown as { execCommand: unknown }).execCommand = vi.fn(() => {
      throw new Error('blocked')
    })
    expect(legacyCopyText('boom')).toBe(false)
    expect(document.querySelectorAll('textarea')).toHaveLength(0)
  })
})
