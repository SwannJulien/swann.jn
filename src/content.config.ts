import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Long-form pages, one file per language: `fr/about.md` → id `fr/about`.
const pages = defineCollection({
	loader: glob({ pattern: '**/*.md', base: './src/content/pages' }),
});

// Blog posts, one folder per language: `fr/mon-article.md` → id `fr/mon-article`.
// Never add a `slug` field: the glob loader would use it as the id and break the language split.
const blog = defineCollection({
	loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
	schema: z.object({
		title: z.string(),
		description: z.string(),
		date: z.coerce.date(),
		tags: z.array(z.string()).default([]),
		// Translations only (see src/docs/blog-i18n.md). A translation keeps the French file name.
		sourceHash: z.string().optional(),
		outputHash: z.string().optional(),
	}),
});

export const collections = { pages, blog };
