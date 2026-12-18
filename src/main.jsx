import './lib/sessionCleanup.js'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { captureAttribution } from './lib/track.js'

// Guarda de dónde llegó la visita (anuncio, Google, Instagram…) antes de pintar la página.
if (!/^\/(admin|hoy)/.test(window.location.pathname)) captureAttribution()

// La librería de animaciones ya no se carga aquí: solo la descarga el panel de reserva
// (que respeta "reducir movimiento" por su cuenta), así la primera carga es más liviana.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
