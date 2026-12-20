import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig(() => {
  const env = loadEnv('development', process.cwd(), ['VITE_', 'SUPABASE_'])

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': path.resolve(__dirname, './src') },
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.js',
      env,
      testTimeout: 30000,
      hookTimeout: 60000,
    },
  }
})