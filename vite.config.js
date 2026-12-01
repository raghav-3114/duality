import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_API_TARGET || `http://127.0.0.1:${env.PORT || 3001}`
  // Express compares the browser's Origin with the incoming Host on writes.
  const apiProxy = { target: apiTarget, changeOrigin: false }
  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/api': apiProxy,
        '/socket.io': { ...apiProxy, ws: true },
      },
    },
  }
})
