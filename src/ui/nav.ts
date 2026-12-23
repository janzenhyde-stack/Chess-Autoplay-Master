import type { Page } from '../core/settings'
import { Store } from '../core/store'

export const nav = new Store<{ page: Page }>({ page: 'home' })
export const go = (page: Page) => {
  nav.set({ page })
  window.scrollTo(0, 0)
}
