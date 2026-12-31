import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { Root } from './app/root'
import { configuredIdentity } from './features/auth/service'
import { watchTheme } from './features/settings/preferences'
import { watchPrivacy } from './features/settings/privacy'
import './styles/app.css'

const dispose = watchTheme()
const disposePrivacy = watchPrivacy()
import.meta.hot?.dispose(() => {
  dispose()
  disposePrivacy()
})
const root = document.getElementById('root')
if (!root) throw Error('Missing root')
createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <Root identity={configuredIdentity()} />
    </BrowserRouter>
  </StrictMode>,
)
