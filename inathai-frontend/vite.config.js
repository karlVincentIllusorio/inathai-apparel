import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

const rootEnvDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootEnvDir, '')
  const devPort = Number(env.VITE_DEV_PORT) || 5173
  const backendPort = env.PORT || '8080'
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || `http://localhost:${backendPort}`

  return {
    envDir: rootEnvDir,
    plugins: [react()],
    server: {
      port: devPort,
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
        },
      },
    },
  }
})
