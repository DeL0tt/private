import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Overview } from './features/overview/Overview'
import './ui/styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root fehlt')
createRoot(root).render(
  <StrictMode>
    <Overview />
  </StrictMode>,
)
