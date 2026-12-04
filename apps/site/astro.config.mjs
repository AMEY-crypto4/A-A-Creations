// Astro config for the public A&A Creations site.
// Security: no inline scripts or styles may reach the HTML (strict CSP in /netlify.toml), so
// stylesheets are never inlined and Vite never inlines assets or small scripts.
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const contentDir = fileURLToPath(new URL('../../content/', import.meta.url));
const business = JSON.parse(readFileSync(`${contentDir}business.json`, 'utf8'));
const buildDate = new Date();

// Pages that must never appear in the sitemap.
const NOT_IN_SITEMAP = ['/thanks/', '/404/', '/enquiry-error/', '/privacy/request/received/'];

/**
 * The quote estimator runs estimate() from @aa/core in the browser. That module imports
 * content/pricing.json, which also holds internal cost and hour figures. For the client bundle only,
 * serve a copy without them, so internal numbers never ship to visitors.
 */
function publicPricingForClient() {
  return {
    name: 'aa:public-pricing-for-client',
    enforce: 'pre',
    applyToEnvironment(environment) {
      return environment.name === 'client';
    },
    load(id) {
      const clean = id.split('?')[0].replace(/\\/g, '/');
      if (!clean.endsWith('/content/pricing.json')) return null;
      const data = JSON.parse(readFileSync(clean, 'utf8'));
      delete data.internal;
      delete data.$comment;
      for (const list of [data.packages, data.addons]) {
        for (const item of list) delete item.estHours;
      }
      if (data.usd) delete data.usd.$comment;
      return JSON.stringify(data);
    }
  };
}

export default defineConfig({
  site: business.site.url,
  trailingSlash: 'always',
  compressHTML: true,
  devToolbar: { enabled: false },
  prefetch: false,
  build: {
    format: 'directory',
    inlineStylesheets: 'never',
    assets: '_astro'
  },
  server: { host: '127.0.0.1', port: 4321 },
  // English today. Hindi and Marathi pages go in src/pages/hi/ and src/pages/mr/ with copy in
  // src/copy/hi and src/copy/mr; add hreflang links only once a translated page exists.
  i18n: {
    locales: ['en', 'hi', 'mr'],
    defaultLocale: 'en',
    routing: { prefixDefaultLocale: false }
  },
  markdown: {
    // Shiki writes inline style= attributes, which the strict CSP forbids. Code blocks stay plain.
    syntaxHighlight: false
  },
  integrations: [
    sitemap({
      filter: (page) => {
        const path = new URL(page).pathname;
        return !NOT_IN_SITEMAP.includes(path) && !path.startsWith('/demos/');
      },
      serialize: (item) => ({ ...item, lastmod: buildDate.toISOString() })
    })
  ],
  vite: {
    build: { assetsInlineLimit: 0 },
    plugins: [publicPricingForClient()]
  }
});
