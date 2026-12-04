// Décide, pour chaque article FR et chaque langue cible, s'il faut traduire (voir src/docs/blog-i18n.md, étape 4).
// Pour l'instant, le script annonce seulement ses décisions : il n'écrit rien et n'appelle aucune API.
// Lancement : npm run translate
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import matter from 'gray-matter';

const BLOG_DIR = 'src/content/blog';
const SOURCE_LANG = 'fr';
const TARGET_LANGS = ['en', 'es'];

type Action = 'CREATE' | 'UPDATE' | 'SKIP' | 'KEEP';

export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

/** Hash of a translation as generated: its fields and body, without the two hash fields (otherwise it would depend on itself). */
export function outputHash(data: Record<string, unknown>, body: string) {
	const { sourceHash, outputHash, ...fields } = data;
	const sorted = Object.fromEntries(Object.entries(fields).sort(([a], [b]) => a.localeCompare(b)));
	return sha256(JSON.stringify(sorted) + '\n' + body.trim());
}

/** The decision table: compares the French source with the existing translation, if any. */
export function decide(sourceRaw: string, translationPath: string): Action {
	if (!existsSync(translationPath)) return 'CREATE';
	const { data, content } = matter(readFileSync(translationPath, 'utf8'));
	if (data.sourceHash === sha256(sourceRaw)) return 'SKIP';
	// The source changed: update, unless the translation was edited by hand since it was generated.
	return data.outputHash === outputHash(data, content) ? 'UPDATE' : 'KEEP';
}

function main() {
	const sourceFiles = readdirSync(`${BLOG_DIR}/${SOURCE_LANG}`).filter((file) => file.endsWith('.md'));

	for (const file of sourceFiles) {
		const sourceRaw = readFileSync(`${BLOG_DIR}/${SOURCE_LANG}/${file}`, 'utf8');
		for (const lang of TARGET_LANGS) {
			const target = `${BLOG_DIR}/${lang}/${file}`;
			const action = decide(sourceRaw, target);
			const warning = action === 'KEEP' ? '  ⚠ retouche manuelle : traduction conservée, le FR a changé depuis' : '';
			console.log(`${action.padEnd(6)} ${target}${warning}`);
		}
	}
}

// Only when run directly, not when imported (e.g. by a test)
if (import.meta.main) main();
