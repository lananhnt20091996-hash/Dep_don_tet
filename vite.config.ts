import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/** `VITE_TARGET=artifact` → bản một file HTML duy nhất để đưa lên trang Claude (xem README). */
const ARTIFACT = process.env.VITE_TARGET === 'artifact';
const OUT = ARTIFACT ? 'dist-artifact' : 'dist';

/** Gộp JS + CSS vào index.html, bỏ các thẻ chỉ dành cho PWA. */
function singleFile(): Plugin {
  return {
    name: 'nha-tri-single-file',
    apply: 'build',
    enforce: 'post',
    closeBundle() {
      const dir = fileURLToPath(new URL(`./${OUT}`, import.meta.url));
      let html = readFileSync(join(dir, 'index.html'), 'utf8');
      const assets = join(dir, 'assets');
      html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/assets\/([^"]+)"[^>]*>/g, (_m, f: string) =>
        `<style>${readFileSync(join(assets, f), 'utf8')}</style>`);
      const scripts: string[] = [];
      html = html.replace(/<script type="module"[^>]*src="\.\/assets\/([^"]+)"[^>]*><\/script>/g, (_m, f: string) => {
        scripts.push(readFileSync(join(assets, f), 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'));
        return '';
      });
      html = html
        .replace(/\s*<link rel="(icon|apple-touch-icon|modulepreload|manifest)"[^>]*>/g, '')
        .replace(/\s*<meta name="(apple-mobile-web-app[^"]*|mobile-web-app-capable)"[^>]*>/g, '')
        .replace('</body>', () => `${scripts.map((s) => `<script type="module">${s}</script>`).join('\n')}\n</body>`);
      if (/(src|href)="\.\/assets\//.test(html)) throw new Error('Bản artifact vẫn còn tham chiếu file ngoài.');
      writeFileSync(join(dir, 'index.html'), html.replace(/^<!doctype html>/i, '<!DOCTYPE html>'));
      for (const f of readdirSync(dir)) if (f !== 'index.html') rmSync(join(dir, f), { recursive: true, force: true });
    },
  };
}

const pwa = VitePWA({
  registerType: 'autoUpdate',
  includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
  manifest: {
    name: 'Nhà Trí – chăm sóc Trí Anh & Trí Em',
    short_name: 'Nhà Trí',
    description: 'Theo dõi, chăm sóc và dạy học cho hai bé Quốc Trí và Minh Trí.',
    lang: 'vi',
    start_url: '.',
    scope: '.',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f6f3ee',
    theme_color: '#2f7d6d',
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
    navigateFallback: 'index.html',
  },
});

export default defineConfig({
  plugins: [react(), ARTIFACT ? singleFile() : pwa],
  base: './',
  resolve: {
    alias: ARTIFACT ? { 'virtual:pwa-register': fileURLToPath(new URL('./src/lib/no-sw.ts', import.meta.url)) } : {},
  },
  publicDir: ARTIFACT ? false : 'public',
  build: {
    outDir: OUT,
    chunkSizeWarningLimit: ARTIFACT ? 4000 : 900,
    assetsInlineLimit: ARTIFACT ? 100000 : 4096,
    rolldownOptions: ARTIFACT ? { output: { codeSplitting: false } } : {},
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
