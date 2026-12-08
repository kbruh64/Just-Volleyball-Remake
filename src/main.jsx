import { createRoot } from 'react-dom/client'
import App from './App'
import { game } from './game/match'
import { useGame } from './store'
import './styles.css'

game.applyCustom(useGame.getState()) // show your custom athlete in the title demo too

if (import.meta.env.DEV) Object.assign(window, { __game: game, __store: useGame })

createRoot(document.getElementById('root')).render(<App />)
