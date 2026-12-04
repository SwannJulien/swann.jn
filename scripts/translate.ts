// Traduit les articles FR du blog en anglais et en espagnol avec Claude (voir src/docs/blog-i18n.md, étapes 4 et 5).
// Pour chaque article et chaque langue cible, la table de décision dit s'il faut créer, mettre à jour, sauter
// ou garder la traduction existante (retouchée à la main).
// Lancement : npm run translate (identifiants : ANTHROPIC_API_KEY)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import matter from 'gray-matter';
import { z } from 'zod';

const BLOG_DIR = 'src/content/blog';
const SOURCE_LANG = 'fr';
const TARGET_LANGS = { en: 'English', es: 'Spanish (Spain)' };
// Sonnet is enough for translation and costs half as much as claude-opus-5-5.
const MODEL = 'claude-sonnet-5-5';

type Lang = keyof typeof TARGET_LANGS;
type Action = 'CREATE' | 'UPDATE' | 'SKIP' | 'KEEP';

export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

/** `2026-11-25`, whether YAML gave a Date (unquoted) or a string (quoted). */
const isoDate = (value: unknown) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value));

/** Hash of a translation as generated: its fields and body, without the two hash fields (otherwise it would depend on itself). */
export function outputHash(data: Record<string, unknown>, body: string) {
	const { sourceHash, outputHash, ...fields } = data;
	if ('date' in fields) fields.date = isoDate(fields.date);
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

const Translation = z.object({
	title: z.string(),
	description: z.string(),
	body: z.string(),
});
type Translation = z.infer<typeof Translation>;

const SYSTEM_PROMPT = `You translate posts from a French personal blog about web development, written by Swann.

You receive the post's title, description and Markdown body. Return the three translated into the target language.

- Write as the author would have written in the target language: adapt idioms and turns of phrase rather than translating word for word, and keep the author's tone, voice and level of formality.
- Keep the Markdown structure exactly: the same headings, lists, emphasis, blockquotes, tables and line breaks, in the same order.
- Copy unchanged: fenced code blocks and inline code, URLs, link targets, image paths, and HTML tags. Translate link texts and image alt texts.
- Keep technical terms, product names and proper nouns as a developer writing in the target language would.
- Return only the translation, with no note or comment of your own.`;

let client: Anthropic | undefined;

async function translate(source: { title: string; description: string; body: string }, lang: Lang): Promise<Translation> {
	client ??= new Anthropic();
	const response = await client.beta.messages.parse({
		model: MODEL,
		max_tokens: 16000,
		system: SYSTEM_PROMPT,
		messages: [
			{
				role: 'user',
				content: `Target language: ${TARGET_LANGS[lang]}

<title>${source.title}</title>
<description>${source.description}</description>
<body>
${source.body}
</body>`,
			},
		],
		output_config: { effort: 'medium', format: betaZodOutputFormat(Translation) },
		// If Claude declines, the API retries the request on the model Anthropic recommends for that case.
		betas: ['server-side-fallback-2026-07-01'],
		fallbacks: 'default',
	});
	if (response.stop_reason !== 'end_turn' || !response.parsed_output) {
		throw new Error(`réponse incomplète (stop_reason : ${response.stop_reason})`);
	}
	return response.parsed_output;
}

// A fenced block, from its opening ``` (or ~~~) line to the matching closing line.
const FENCED_CODE = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[ \t]*$/gm;
// The target of a link or an image: `[text](target)` or `![alt](target)`.
const LINK_TARGET = /\]\(([^)\s]+)/g;

const codeBlocks = (markdown: string) => markdown.match(FENCED_CODE) ?? [];
const linkTargets = (markdown: string) =>
	[...markdown.replace(FENCED_CODE, '').matchAll(LINK_TARGET)].map((match) => match[1]).sort();

/**
 * What a translation broke compared with its source, or an empty list.
 * Code blocks must come back identical and in the same order; links and images must point to the same targets
 * (in any order, since a translated sentence may swap them).
 */
export function checkTranslation(sourceBody: string, translation: Translation): string[] {
	const problems: string[] = [];
	if (!translation.title.trim() || !translation.description.trim() || !translation.body.trim()) {
		problems.push('titre, description ou corps vide');
	}

	const sourceCode = codeBlocks(sourceBody);
	const translatedCode = codeBlocks(translation.body);
	if (sourceCode.length !== translatedCode.length) {
		problems.push(`${translatedCode.length} bloc(s) de code au lieu de ${sourceCode.length}`);
	} else {
		sourceCode.forEach((block, i) => {
			if (block !== translatedCode[i]) problems.push(`bloc de code n°${i + 1} modifié`);
		});
	}

	const sourceLinks = linkTargets(sourceBody);
	const translatedLinks = linkTargets(translation.body);
	if (sourceLinks.join('\n') !== translatedLinks.join('\n')) {
		problems.push(`liens ou images différents : [${sourceLinks.join(', ')}] → [${translatedLinks.join(', ')}]`);
	}
	return problems;
}

/** Writes the translation under the French file name, with the French date and tags, and both hashes. */
export function writeTranslation(path: string, source: matter.GrayMatterFile<string>, sourceRaw: string, translation: Translation) {
	const data: Record<string, unknown> = {
		title: translation.title,
		description: translation.description,
		date: isoDate(source.data.date),
		tags: source.data.tags ?? [],
	};
	data.sourceHash = sha256(sourceRaw);
	data.outputHash = outputHash(data, translation.body);
	mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true });
	writeFileSync(path, matter.stringify(`\n${translation.body.trim()}\n`, data));
}

async function main() {
	const sourceFiles = readdirSync(`${BLOG_DIR}/${SOURCE_LANG}`).filter((file) => file.endsWith('.md'));
	let failures = 0;

	for (const file of sourceFiles) {
		const sourceRaw = readFileSync(`${BLOG_DIR}/${SOURCE_LANG}/${file}`, 'utf8');
		const source = matter(sourceRaw);

		for (const lang of Object.keys(TARGET_LANGS) as Lang[]) {
			const target = `${BLOG_DIR}/${lang}/${file}`;
			const action = decide(sourceRaw, target);
			if (action === 'SKIP') continue;
			if (action === 'KEEP') {
				console.warn(`KEEP   ${target}  ⚠ retouche manuelle : traduction conservée, le FR a changé depuis`);
				continue;
			}

			try {
				const sourceBody = source.content.trim();
				const translation = await translate(
					{ title: source.data.title, description: source.data.description, body: sourceBody },
					lang,
				);
				// A bad translation is never written: the previous one (if any) stays online until the next run.
				const problems = checkTranslation(sourceBody, translation);
				if (problems.length > 0) throw new Error(`traduction rejetée : ${problems.join(' ; ')}`);
				writeTranslation(target, source, sourceRaw, translation);
				console.log(`${action.padEnd(6)} ${target}`);
			} catch (error) {
				// One failed language must not block the others, nor the publication of the French post.
				failures++;
				console.error(`ÉCHEC  ${target} : ${error instanceof Error ? error.message : error}`);
			}
		}
	}

	if (failures > 0) console.error(`${failures} traduction(s) en échec, les autres sont écrites.`);
}

// Only when run directly, not when imported (e.g. by a test)
if (import.meta.main) await main();
