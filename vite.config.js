import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Páginas de servicio (/servicios/...): el código de esa página se pide junto con el principal,
// en vez de esperar a que arranque la app. Así la página se arma casi al instante.
function preloadServicePage() {
  return {
    name: 'preload-service-page',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html
        const chunks = Object.values(ctx.bundle)
        const page = chunks.find((c) => c.type === 'chunk' && c.facadeModuleId?.replace(/\\/g, '/').endsWith('/components/v2/ServicePage.jsx'))
        if (!page) return html
        const files = [page.fileName, ...(page.imports || [])].map((f) => '/' + f)
        const script = `<script>if(/^\\/servicios\\//.test(location.pathname))${JSON.stringify(files)}.forEach(function(f){var l=document.createElement("link");l.rel="modulepreload";l.href=f;document.head.appendChild(l)})</script>`
        return html.replace('</head>', `    ${script}\n  </head>`)
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), preloadServicePage()],
})
