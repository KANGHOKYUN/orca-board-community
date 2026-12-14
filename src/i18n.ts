export type Locale = 'ko' | 'en'
const key = 'orca-board.language'

export function resolveLocale(requested?: string | null, saved?: string | null): Locale {
  if (requested === 'ko' || requested === 'en') return requested
  return saved === 'en' ? 'en' : 'ko'
}

function currentLocale(): Locale {
  if (typeof window === 'undefined') return 'ko'
  const requested = new URLSearchParams(window.location.search).get('lang')
  try {
    return resolveLocale(requested, window.localStorage.getItem(key))
  } catch {
    return resolveLocale(requested)
  }
}

export const locale = currentLocale()

export function t(ko: string, en: string): string {
  return locale === 'en' ? en : ko
}

if (typeof document !== 'undefined') document.documentElement.lang = locale

export function localizedPath(path: string): string {
  return new URLSearchParams(window.location.search).has('lang') ? path + '?lang=' + locale : path
}

export function switchLanguage() {
  const url = new URL(window.location.href)
  const next = locale === 'en' ? 'ko' : 'en'
  try {
    window.localStorage.setItem(key, next)
    url.searchParams.delete('lang')
  } catch {
    // An embedded browser may disallow storage. Keep the choice on this page.
    url.searchParams.set('lang', next)
  }
  // Skin labels and model metadata are initialized when their modules load.
  window.history.replaceState(window.history.state, '', url)
  window.location.reload()
}
