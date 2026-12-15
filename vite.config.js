import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig(() => {
  // Test e Supabase env lagbe, tai .env.local theke clearly load kore dichhi
  const env = loadEnv('development', process.cwd(), 'VITE_')

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': path.resolve(__dirname, './src') },
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.js',
      env,
    },
  }
})