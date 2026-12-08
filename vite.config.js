import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './', // relative URLs: the build runs from any host or subfolder
  build: { chunkSizeWarningLimit: 4000 },
})
