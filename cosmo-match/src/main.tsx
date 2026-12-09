import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import { App } from './ui/App.tsx'
import { initialize } from './state/store.ts'
import './ui/style.css'

if (import.meta.env.PROD && 'serviceWorker' in navigator && !Capacitor.isNativePlatform()) {
  void navigator.serviceWorker.register(new URL('sw.js',document.baseURI)).catch(error=>console.info('Offline cache unavailable',error))
}
createRoot(document.getElementById('root')!).render(<App/>)
void initialize()
