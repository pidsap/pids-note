import { defineConfig } from 'vitest/config'
import { cwd, env as processEnv } from 'node:process'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, cwd(), 'VITE_')
  if (processEnv.VERCEL && env.VITE_DATA_MODE === 'local') {
    throw new Error('Vercel 배포에서는 로컬 데모 모드를 사용할 수 없습니다.')
  }
  const csp = [
    "default-src 'self'", "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'",
    "form-action 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
    "worker-src 'self' blob:", "img-src 'self' data: blob:",
    "connect-src 'self' blob:",
  ].join('; ')
  const headers = {
    'Content-Security-Policy': csp,
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Strict-Transport-Security': 'max-age=31536000',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  }
  return {
    ...(processEnv.VERCEL ? {
      // Vercel also sets framework-prefixed metadata. Expose only the public push key.
      envPrefix: [],
      define: { 'import.meta.env.VITE_VAPID_PUBLIC_KEY': JSON.stringify(env.VITE_VAPID_PUBLIC_KEY ?? '') },
    } : {}),
    plugins: [react(), {
      name: 'application-security-headers',
      transformIndexHtml(_html, ctx) {
        if (ctx.server) return
        return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy',
          content: csp.split('; ').filter(rule => !rule.startsWith('frame-ancestors')).join('; ') }, injectTo: 'head-prepend' }]
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: '_headers', source: '/*\n' +
          Object.entries(headers).map(([name, value]) => '  ' + name + ': ' + value).join('\n') + '\n' +
          ['/', '/auth/*', '/app', '/app/*', '/admin', '/onboarding', '/sw.js', '/index.html']
            .map(path => path + '\n  Cache-Control: private, no-store\n').join('') +
          '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n' })
      },
    }],
    server: {
      port: 4173,
      fs: { deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/supabase/.temp/**', '**/supabase/.branches/**', '**/supabase/**','**/server/**','**/scripts/**','**/db/**','**/api/**','**/.local/**'] },
    },
    preview: { port: 4173, headers: { ...headers, 'Cache-Control': 'private, no-store' } },
    test: { environment: 'jsdom', globals: true, setupFiles: ['./src/test/setup.ts'] },
  }
})
