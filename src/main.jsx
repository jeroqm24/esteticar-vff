import './lib/sessionCleanup.js'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import './index.css'
import App from './App.jsx'
import { captureAttribution } from './lib/track.js'

// Guarda de dónde llegó la visita (anuncio, Google, Instagram…) antes de pintar la página.
if (!/^\/(admin|hoy)/.test(window.location.pathname)) captureAttribution()

// reducedMotion="user": si la persona activó "reducir movimiento" en su
// celular o computador, las animaciones de entrada se desactivan.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
)
