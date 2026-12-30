import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { parseReplay } from './replay.ts'
import './style.css'

const files = import.meta.glob<string>('../data/replays/*_p0.json', {
  eager: true,
  query: '?raw',
  import: 'default',
})
const replays = Object.values(files)
  .map(parseReplay)
  .filter(({ game }) => game.battleRank === 0)
  .sort((a, b) => b.game.beginTs - a.game.beginTs || b.game.codeId - a.game.codeId)

createRoot(document.getElementById('root')!).render(<App replays={replays} />)
