// Crée un article français prêt à écrire : npm run new-post -- "Mon titre d'article"
// Le nom du fichier (le slug) est tiré du titre ; c'est lui qui reliera les traductions.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const title = process.argv.slice(2).join(' ').trim();
if (!title) {
	console.error('Usage : npm run new-post -- "Titre de l\'article"');
	process.exit(1);
}

// "L'été à Montréal !" → "l-ete-a-montreal"
const slug = title
	.normalize('NFD')
	.replace(/\p{Diacritic}/gu, '')
	.toLowerCase()
	.replace(/[^a-z0-9]+/g, '-')
	.replace(/^-|-$/g, '');

const dir = 'src/content/blog/fr';
const file = `${dir}/${slug}.md`;
if (existsSync(file)) {
	console.error(`${file} existe déjà.`);
	process.exit(1);
}

const today = new Date().toISOString().slice(0, 10);
const content = `---
title: ${JSON.stringify(title)}
description: "Une ou deux phrases : elles apparaissent sous le titre et dans la liste des articles."
date: ${today}
tags: []
---

Premier paragraphe (sa première lettre sera mise en lettrine).

## Un intertitre

Le corps de l'article, en Markdown. Les blocs de code, les URLs et les chemins d'images ne seront pas traduits.
`;

mkdirSync(dir, { recursive: true });
writeFileSync(file, content);
console.log(`Créé : ${file}`);
