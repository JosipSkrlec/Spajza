import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// base './' = relative paths, so the site works on GitHub Pages (sub-path) as well as on any other host.
export default defineConfig(({ mode }) => {
  // `npm run dev:mobile` = HTTPS + reachable on the local network (Google sign-in requires https or localhost).
  const mobile = mode === 'mobile';
  return {
    base: './',
    plugins: [react(), ...(mobile ? [basicSsl()] : [])],
    server: mobile ? { host: true, port: 5174, strictPort: true, allowedHosts: ['.nip.io'] } : undefined,
  };
});
