import { defineConfig, loadEnv } from 'vite'
import solid from 'vite-plugin-solid'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const dev = new URL(env.VITE_REDIRECT_URI || 'http://127.0.0.1:5173/')
  return {
    base: './',
    server: { host: dev.hostname, port: Number(dev.port) || 5173, watch: { usePolling: true } },
    plugins: [solid()],
  }
})
