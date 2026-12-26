/**
 * Reliable clipboard copy utility with zero-DOM-leak legacy fallback.
 *
 * 1. Tries `navigator.clipboard.writeText(text)` when available.
 * 2. Falls back to a readonly off-screen `<textarea>` + `setSelectionRange`
 *    (required on iOS Safari) + `document.execCommand('copy')`, always cleaning
 *    up the element in `finally`.
 * 3. Returns `true` if copied, `false` if both mechanisms are blocked.
 */
export function legacyCopyText(text: string): boolean {
  if (typeof document === 'undefined' || typeof document.execCommand !== 'function') return false
  const ta = document.createElement('textarea')
  try {
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.setAttribute('aria-hidden', 'true')
    ta.style.position = 'fixed'
    ta.style.top = '0'
    ta.style.left = '-9999px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.focus({ preventScroll: true })
    ta.select()
    ta.setSelectionRange(0, text.length)
    return Boolean(document.execCommand('copy'))
  } catch {
    return false
  } finally {
    ta.remove()
  }
}

export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Clipboard API rejected (in-app webview, denied permission, insecure context) — try legacy fallback.
    }
  }
  return legacyCopyText(text)
}
