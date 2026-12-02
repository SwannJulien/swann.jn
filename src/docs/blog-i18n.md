# Blog multilingue : guide d'implémentation

Objectif : écrire un article en français, le pousser sur `main`, et le voir publié automatiquement en français, anglais et espagnol.

## Décisions

- **Langue source** : toujours le français.
- **Publication** : directe, sans relecture. Les garde-fous de l'étape 6 remplacent la relecture.
- **Hébergement** : Scaleway Object Storage (site statique) avec Edge Services devant pour le HTTPS et le domaine.
- **Slugs** : identiques dans toutes les langues. Une traduction porte le même nom de fichier que l'article FR : c'est ce nom qui relie les versions entre elles.
- **Retouches manuelles** : jamais écrasées. Elles sont détectées par hash, sans flag à poser.
- **Moment de la traduction** : à la publication, dans la CI. Les traductions sont de vrais fichiers commités dans le repo.

## Organisation des fichiers

```
src/content/blog/
  fr/mon-premier-article.md   ← écrit à la main
  en/mon-premier-article.md   ← généré
  es/mon-premier-article.md   ← généré
```

Frontmatter d'une traduction :

```yaml
---
title: "My first article"
description: "…"
date: 2026-11-25
sourceHash: a1b2c3…   # hash du .md FR au moment de la traduction
outputHash: d4e5f6…   # hash de la traduction telle que générée
---
```

## Flux de publication

```
push sur main
   │
   ▼
1. translate   → génère ou met à jour en/ et es/ pour les articles concernés
2. commit      → l'Action commit les traductions sur main
3. build       → astro build
4. deploy      → envoi de dist/ vers le bucket Scaleway
```

Le push fait par l'Action utilise le `GITHUB_TOKEN`, donc il ne relance pas le workflow : pas de boucle.

---

## Étape 1 : la collection de contenu

**Objectif** : Astro sait lire tes articles Markdown.

1. Crée `src/content/blog/fr/` et écris un vrai premier article à la main.
2. Crée `src/content.config.ts` avec une collection `blog` :
   - le loader `glob({ pattern: "**/*.md", base: "./src/content/blog" })` ;
   - un schéma Zod avec `title`, `description`, `date` (`z.coerce.date()`), `tags`, et en optionnels `sourceHash` et `outputHash`, qui ne servent qu'aux traductions.
3. L'`id` d'une entrée vaudra `fr/mon-article`. La langue et le slug se déduisent de cet `id` en le coupant sur le `/`.

⚠️ **Piège** : n'appelle pas un champ du frontmatter `slug`. Le loader `glob` l'utilise pour remplacer l'`id`, ce qui casserait ta déduction de la langue.

📖 https://docs.astro.build/en/guides/content-collections/

**Test** : `astro dev --background` démarre sans erreur de schéma. Si tu ajoutes une faute dans le frontmatter, Astro doit afficher une erreur claire.

---

## Étape 2 : les pages article et liste

**Objectif** : `/blog/mon-article` s'affiche, et `/en/blog/...` existera dès qu'un fichier EN existe.

1. Crée `src/pages/[...lang]/blog/[slug].astro`. Dans `getStaticPaths`, récupère `getCollection("blog")` et génère un chemin par entrée :
   - `lang` vaut `undefined` si la langue est `fr`, comme dans `getLangPaths` (`src/i18n/utils.ts`) ;
   - `slug` est la partie de l'`id` après le `/`.
2. Passe l'entrée en `props`, puis affiche-la avec `render(entry)` et le composant `<Content />`.
3. Dans `blog.astro`, liste les articles de la langue courante triés par date. Le helper `toLang` de `src/i18n/utils.ts` te sert ici.

📖 https://docs.astro.build/en/guides/routing/#dynamic-routes

**Test** : l'article FR s'affiche, et `/en/blog` affiche une liste vide sans planter.

---

## Étape 3 : relier les langues entre elles (sans IA)

**Objectif** : avoir le sélecteur de langue et les balises `hreflang` avant d'automatiser quoi que ce soit.

1. **Traduis un article à la main** dans `en/mon-article.md`, sous le même nom de fichier que le FR.
2. Écris une fonction `getTranslations(entry)` qui renvoie les versions disponibles dans chaque langue : ce sont les entrées qui ont le même slug.
3. Sur la page article :
   - ajoute un `<link rel="alternate" hreflang="xx" href="...">` dans le `<head>` pour chaque version, par exemple via un slot de `Layout.astro` ;
   - pour le sélecteur de langue, utilise le lien vers la version traduite si elle existe, sinon `/xx/blog`.

**Test** : depuis l'article FR, tu passes à la version EN et tu reviens. Le lien ES mène à l'index ES puisqu'il n'y a pas encore d'article ES.

À ce stade, le blog multilingue fonctionne. Tout ce qui suit sert seulement à automatiser la traduction.

---

## Étape 4 : le squelette du script de traduction (sans IA)

**Objectif** : un script qui **décide** quoi faire mais n'appelle encore aucune API.

1. Crée `scripts/translate.ts`. Node est en version 22.12 ou plus : lance-le avec `npx tsx`, ou écris-le directement en `.mjs`.
2. Ajoute `gray-matter` pour lire et écrire le frontmatter, et utilise `node:crypto` (`createHash("sha256")`) pour les hashes.
3. Pour chaque fichier FR et chaque langue cible, applique la table de décision :

   | La traduction existe ? | Hash du FR ≠ `sourceHash` ? | Hash de la traduction ≠ `outputHash` ? | Action |
   |---|---|---|---|
   | non | — | — | `CREATE` |
   | oui | non | — | `SKIP` |
   | oui | oui | non | `UPDATE` |
   | oui | oui | oui | `KEEP` + avertissement « retouche manuelle » |

4. Le hash de sortie se calcule sur **le contenu sans les champs `sourceHash` et `outputHash`** : les champs traduits plus le corps de l'article. Sinon le hash dépend de lui-même.
5. Retrouver une traduction existante : c'est le fichier du même nom dans `en/` ou `es/`.

**Test** : avec le fichier EN fait à la main (sans hashes), le script annonce `KEEP` pour EN et `CREATE` pour ES. Modifie le FR et l'annonce doit rester cohérente.

---

## Étape 5 : brancher Claude

**Objectif** : les actions `CREATE` et `UPDATE` produisent de vrais fichiers.

1. Installe `npm i @anthropic-ai/sdk zod`.
2. Utilise les **structured outputs** pour recevoir un objet validé plutôt que du texte à parser :

```ts
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

const Translation = z.object({
  title: z.string(),
  description: z.string(),
  body: z.string(),   // Markdown traduit
});

const client = new Anthropic(); // lit ANTHROPIC_API_KEY
const res = await client.messages.parse({
  model: "claude-opus-5-5",
  max_tokens: 16000,
  system: SYSTEM_PROMPT,
  messages: [{ role: "user", content: `Langue cible : ${lang}\n\n${sourceMarkdown}` }],
  output_config: { format: zodOutputFormat(Translation) },
});
if (res.stop_reason !== "end_turn" || !res.parsed_output) throw new Error(`Traduction ${lang} échouée`);
```

3. Le prompt système doit dire de ne jamais traduire les blocs de code, les URLs et les chemins d'images. Il doit aussi demander de conserver exactement la structure Markdown, d'adapter les expressions plutôt que traduire mot à mot, et de garder le ton de l'auteur.
4. Écris le fichier sous le même nom que le FR, avec `date` et `tags` (recopiés du FR), `sourceHash` et `outputHash`.

Pour le modèle, `claude-opus-5-5` est le plus capable de la gamme Opus. `claude-sonnet-5-5` coûte deux fois moins cher et suffit probablement pour de la traduction : à comparer sur un article.

📖 https://platform.claude.com/docs/en/build-with-claude/structured-outputs

**Test** : supprime le EN manuel, lance le script et vérifie que EN et ES sont générés et s'affichent sur le site. Relance-le : tout doit passer en `SKIP`. Retouche une phrase du EN, modifie le FR et relance : EN doit passer en `KEEP`, ES en `UPDATE`.

---

## Étape 6 : les garde-fous

**Objectif** : une mauvaise traduction ne part jamais en ligne.

Avant d'écrire chaque fichier, vérifie :
- que les blocs de code (le contenu entre les ```` ``` ````) sont identiques à la source, dans le même ordre ;
- que le nombre de liens et d'images est le même. Une regex sur `](` suffit pour commencer.

Si une vérification échoue, n'écris pas cette langue, affiche l'erreur et passe à la suivante. À la fin, le script sort en code 0 : un échec de traduction ne doit pas bloquer la publication du FR.

**Test** : truque volontairement la réponse (modifie le `body` dans le code) et vérifie que le fichier n'est pas écrit.

---

## Étape 7 : l'hébergement Scaleway (déploiement manuel)

**Objectif** : le site est en ligne, déployé depuis ta machine.

1. Dans la console Scaleway, crée un bucket Object Storage (région `fr-par`) et active le **Bucket website** avec `index.html` et `404.html`.
2. Crée une clé API (IAM) limitée à Object Storage.
3. Depuis ta machine : `astro build`, puis `aws s3 sync dist/ s3://<bucket> --delete --endpoint-url https://s3.fr-par.scw.cloud`. Configure d'abord `aws configure` avec la clé Scaleway et la région `fr-par`.
4. Ajoute **Edge Services** devant le bucket pour le domaine et le HTTPS.

**Test** : le site répond sur le domaine en HTTPS, dans les trois langues.

---

## Étape 8 : le workflow GitHub Actions

**Objectif** : un push sur `main` suffit pour publier.

Fichier `.github/workflows/publish.yml` :
1. `on: push: branches: [main]` et `concurrency: publish` pour que deux pushes rapprochés ne se marchent pas dessus.
2. `permissions: contents: write`, nécessaire pour que l'Action puisse commit.
3. Les étapes :
   - checkout, setup Node 22, `npm ci` ;
   - `npx tsx scripts/translate.ts` ;
   - s'il y a des changements (`git status --porcelain`), commit avec le bot `github-actions[bot]` et push ;
   - `npm run build` ;
   - `aws s3 sync` comme à l'étape 7.
4. Les secrets du repo : `ANTHROPIC_API_KEY`, `SCW_ACCESS_KEY`, `SCW_SECRET_KEY`.

📖 https://docs.github.com/en/actions/writing-workflows

**Test** : pousse un nouvel article FR. Quelques minutes plus tard, un commit de traduction apparaît sur `main` et les trois versions sont en ligne.

---

## Pour plus tard

- **Mise à jour incrémentale des traductions retouchées** (le cas `KEEP`) : on envoie au modèle l'ancien FR, le nouveau FR et la traduction retouchée. Il faudra alors garder l'ancien FR, par exemple via `git show HEAD~1:...` dans le script.
- **Un flux RSS par langue** avec `@astrojs/rss`.
- **Des slugs traduits** (`en/my-first-article.md`). Pour l'instant, les versions sont reliées par leur nom de fichier commun, et le sélecteur de langue du menu garde le même chemin. Traduire les slugs demandera : un champ `translationOf` (slug FR) dans le frontmatter des traductions, une fonction qui retrouve les versions par ce champ, un sélecteur de langue qui utilise ces liens au lieu du chemin courant, et un script qui fige le slug à la première traduction.
