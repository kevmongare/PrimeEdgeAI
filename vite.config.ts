import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react-swc'
import tailwindcss from '@tailwindcss/vite'

// Fuse visitor tag: shows which companies visit the site. Added to production builds only,
// so visits from `npm run dev` on our own machines are not counted.
const FUSE_TAG_SRC =
  'https://webtraffic-cdn.backend.fuseai.com/api/v1/ingestion/site-loader?puid=%7B%22userId%22%3A%226b14011cff7a32fb3f597397%22%2C%22env%22%3A%22prod%22%7D'

function fuseVisitorTag(): Plugin {
  return {
    name: 'fuse-visitor-tag',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'script', attrs: { async: true, src: FUSE_TAG_SRC }, injectTo: 'head' },
    ],
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    fuseVisitorTag()],
})
