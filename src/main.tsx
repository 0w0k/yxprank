import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { parseReplay } from './replay.ts'
import raw from '../data/recent.json?raw'
import './style.css'

const replays = (JSON.parse(raw) as string[]).map(parseReplay)

createRoot(document.getElementById('root')!).render(<App replays={replays} />)
