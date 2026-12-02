import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';

// Long-form pages, one file per language: `fr/about.md` → id `fr/about`.
const pages = defineCollection({
	loader: glob({ pattern: '**/*.md', base: './src/content/pages' }),
});

export const collections = { pages };
