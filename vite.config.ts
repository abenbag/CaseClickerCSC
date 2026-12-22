import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
export default defineConfig({
  base: './',
  plugins: [{
    name: 'offline-cache',
    apply: 'build',
    generateBundle(_, bundle) {
      const template=readFileSync(new URL('./tools/sw-template.js',import.meta.url),'utf8');
      const hash=createHash('sha256').update(template+Object.keys(bundle).join('|'))
        .update(readFileSync(new URL('./public/data/game.json',import.meta.url))).digest('hex').slice(0,12);
      this.emitFile({type:'asset',fileName:'sw.js',source:template.replace('__BUILD_ID__',hash)});
    }
  }],
  server: { watch: { ignored: ['**/.tools/**', '**/cs2-assets-main/**', '**/data-cache/**', '**/dist/**', '**/docs/**'] } }
});
