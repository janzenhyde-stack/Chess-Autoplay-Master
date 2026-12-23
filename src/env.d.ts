/// <reference types="vite/client" />
declare const __VERSION__: string
interface Window {
  /** Only there in the Windows app. */
  desktop?: { setLaunchAtLogin(on: boolean): void }
}
declare module '@fontsource/marcellus'
declare module '@fontsource-variable/manrope'
