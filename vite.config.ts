import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev server proxies API calls to the backend so the browser never hits CORS.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    // Hosts allowed to reach the dev server (when served behind a domain).
    // A leading dot allows all subdomains of aeturns.com.
    allowedHosts: ['monigo.whatsapp.aeturns.com', '.aeturns.com'],
    proxy: {
      '/v1': 'http://localhost:1337',
    },
  },
});
