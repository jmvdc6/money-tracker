import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { Root } from './app/root'
import { localIdentity } from './features/auth/service'
import { watchTheme } from './features/settings/preferences'
import './styles/app.css'

const dispose = watchTheme()
import.meta.hot?.dispose(dispose)
const root = document.getElementById('root')
if (!root) throw Error('Missing root')
createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <Root identity={localIdentity()} />
    </BrowserRouter>
  </StrictMode>,
)
