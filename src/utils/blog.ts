import { getCollection, type CollectionEntry } from 'astro:content';
import type { Lang } from '../i18n/utils';

export type Post = CollectionEntry<'blog'>;

/** `fr/mon-article` → { lang: 'fr', slug: 'mon-article' } */
export function splitId(id: string) {
	const [lang, ...rest] = id.split('/');
	return { lang, slug: rest.join('/') };
}

/** Posts of one language, newest first. */
export async function getPosts(lang: Lang) {
	const posts = await getCollection('blog', (entry) => splitId(entry.id).lang === lang);
	return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** Minutes of reading, at about 200 words a minute. */
export function readingTime(body = '') {
	const words = body.trim().split(/\s+/).filter(Boolean).length;
	return Math.max(1, Math.round(words / 200));
}

/** `2026-11` : dates are read in UTC so that the frontmatter day never shifts. */
export function monthKey(date: Date) {
	return date.toISOString().slice(0, 7);
}
