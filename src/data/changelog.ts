/**
 * Parcours affiché sur la page changelog, sous forme de graphe git.
 * `main` est le fil du temps : il ne porte aucune étape, il reçoit seulement les merges des branches.
 * Les textes (titre, organisation, paragraphe) sont dans src/i18n/ui.ts sous `changelog.<id>.*`.
 */

export const branches = {
    europe:   { name: 'aventure/europe',        family: 'trip', lane: 1,  type: 'explore(life)' },
    etudes:   { name: 'etudes/universite',      family: 'edu',  lane: -1, type: 'learn(edu)' },
    commerce: { name: 'pro/commerce',           family: 'pro',  lane: -1, type: 'feat(pro)' },
    amerique: { name: 'aventure/amerique',      family: 'trip', lane: 1,  type: 'explore(life)' },
    tm:       { name: 'pro/tropical-millenium', family: 'pro',  lane: -1, type: 'feat(pro)' },
    dev:      { name: 'feature/dev',            family: 'dev',  lane: 1,  type: 'build(dev)' },
    tech:     { name: 'pro/tech',               family: 'pro',  lane: -1, type: 'feat(pro)' },
} as const;

export type BranchId = keyof typeof branches;
export type Family = (typeof branches)[BranchId]['family'];

export const families = ['pro', 'edu', 'trip', 'dev'] as const satisfies readonly Family[];

export const commitIds = [
    'aes', 'erasmus', 'bcn', 'london', 'lea', 'master', 'actia', 'deca',
    'bike', 'whv', 'tm', 'site', 'daw', 'booksnap', 'acc', 'ntt', 'senior',
] as const;

export type CommitId = (typeof commitIds)[number];

export type Entry =
    | { kind: 'commit'; id: CommitId; year: number; branch: BranchId }
    | { kind: 'merge'; id: string; year: number; branch: BranchId; tag: string };

/** Ordre chronologique : du plus ancien au plus récent. La dernière branche sans merge porte HEAD. */
export const entries: Entry[] = [
    { kind: 'commit', id: 'aes',      year: 2005, branch: 'etudes' },
    { kind: 'commit', id: 'erasmus',  year: 2008, branch: 'etudes' },
    { kind: 'commit', id: 'bcn',      year: 2010, branch: 'europe' },
    { kind: 'commit', id: 'london',   year: 2011, branch: 'europe' },
    { kind: 'merge',  id: 'm-europe', year: 2011, branch: 'europe', tag: 'v0.1.0' },
    { kind: 'commit', id: 'lea',      year: 2011, branch: 'etudes' },
    { kind: 'commit', id: 'master',   year: 2013, branch: 'etudes' },
    { kind: 'merge',  id: 'm-etudes', year: 2014, branch: 'etudes', tag: 'v1.0.0' },
    { kind: 'commit', id: 'actia',    year: 2014, branch: 'commerce' },
    { kind: 'commit', id: 'deca',     year: 2015, branch: 'commerce' },
    { kind: 'merge',  id: 'm-commerce', year: 2017, branch: 'commerce', tag: 'v1.1.0' },
    { kind: 'commit', id: 'bike',     year: 2017, branch: 'amerique' },
    { kind: 'commit', id: 'whv',      year: 2018, branch: 'amerique' },
    { kind: 'merge',  id: 'm-amerique', year: 2019, branch: 'amerique', tag: 'v2.0.0' },
    { kind: 'commit', id: 'tm',       year: 2019, branch: 'tm' },
    { kind: 'commit', id: 'site',     year: 2019, branch: 'dev' },
    { kind: 'commit', id: 'daw',      year: 2021, branch: 'dev' },
    { kind: 'merge',  id: 'm-tm',     year: 2023, branch: 'tm', tag: 'v2.1.0' },
    { kind: 'commit', id: 'booksnap', year: 2023, branch: 'dev' },
    { kind: 'merge',  id: 'm-dev',    year: 2023, branch: 'dev', tag: 'v3.0.0' },
    { kind: 'commit', id: 'acc',      year: 2023, branch: 'tech' },
    { kind: 'commit', id: 'ntt',      year: 2025, branch: 'tech' },
    { kind: 'commit', id: 'senior',   year: 2026, branch: 'tech' },
];

/** Faux hash git, stable d'un build à l'autre */
export function shortHash(id: string): string {
    let h = 7;
    for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 2654435761) >>> 0;
    return h.toString(16).padStart(7, '0').slice(0, 7);
}
