import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// base './' = relativne putanje, pa stranica radi i na GitHub Pages (pod-putanja) i na Netlifyju.
export default defineConfig(({ mode }) => {
  // `npm run dev:mobitel` = HTTPS + dostupno na lokalnoj mreži (Google prijava traži https ili localhost).
  const mobile = mode === 'mobitel';
  return {
    base: './',
    plugins: [react(), ...(mobile ? [basicSsl()] : [])],
    server: mobile ? { host: true, port: 5174, strictPort: true, allowedHosts: ['.nip.io'] } : undefined,
  };
});
