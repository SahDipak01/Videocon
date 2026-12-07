// vite.config.ts
import { defineConfig } from 'vite'

export default defineConfig({
    base: process.env.VITE_BASE_PATH || '/',
    server: {
        allowedHosts: ['bundle-clambake-dispense.ngrok-free.dev']
    }
})