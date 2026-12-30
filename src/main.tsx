import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './app/app'
import { watchTheme } from './features/settings/preferences'
import './styles/app.css'

const dispose = watchTheme()
import.meta.hot?.dispose(dispose)
const root = document.getElementById('root')
if (!root) throw Error('Missing root')
createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
