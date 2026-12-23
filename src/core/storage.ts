import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'

// iOS may clear a web view's localStorage when space runs low, so the phone uses native storage.
const native = Capacitor.isNativePlatform()

export async function load<T>(key: string): Promise<T | null> {
  try {
    const text = native ? (await Preferences.get({ key })).value : localStorage.getItem(key)
    return text ? (JSON.parse(text) as T) : null
  } catch (error) {
    console.error(`Couldn't read ${key}`, error)
    return null
  }
}

export async function save(key: string, value: unknown): Promise<void> {
  const text = JSON.stringify(value)
  try {
    if (native) await Preferences.set({ key, value: text })
    else localStorage.setItem(key, text)
  } catch (error) {
    console.error(`Couldn't save ${key}`, error)
  }
}
