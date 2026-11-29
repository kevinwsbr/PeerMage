export interface BrowserStorage {
  read: (key: string) => string | null
  write: (key: string, value: string) => boolean
  remove: (key: string) => boolean
}

export function createBrowserStorage(onUnavailable: () => void): BrowserStorage {
  function read(key: string): string | null {
    try {
      return window.localStorage.getItem(key)
    } catch {
      onUnavailable()
      return null
    }
  }

  function write(key: string, value: string): boolean {
    try {
      window.localStorage.setItem(key, value)
      return true
    } catch {
      onUnavailable()
      return false
    }
  }

  function remove(key: string): boolean {
    try {
      window.localStorage.removeItem(key)
      return true
    } catch {
      onUnavailable()
      return false
    }
  }

  return { read, write, remove }
}
