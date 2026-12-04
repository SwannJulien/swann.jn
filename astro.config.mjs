// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  site: "https://www.swannjn.fr",
  i18n: {
    defaultLocale: "fr",
    locales: ["es", "en", "fr"],
    routing: {
      prefixDefaultLocale: false,
    }
  }
});
