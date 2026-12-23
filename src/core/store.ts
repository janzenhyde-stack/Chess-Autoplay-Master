import { useSyncExternalStore } from 'react'

/** The smallest useful store: a value, a way to change it, and a hook to read it. */
export class Store<T> {
  private listeners = new Set<() => void>()
  constructor(private value: T) {}

  get = (): T => this.value

  set = (change: Partial<T> | ((old: T) => Partial<T>)): void => {
    const patch = typeof change === 'function' ? change(this.value) : change
    this.value = { ...this.value, ...patch }
    this.listeners.forEach((listener) => listener())
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get)
}
