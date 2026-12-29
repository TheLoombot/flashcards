// Answer checking for quiz mode: forgiving of case, accents, punctuation, "St."/"Saint", and small typos.

const ABBREV = [[/\bst\b/g, "saint"], [/\bmt\b/g, "mount"], [/\bft\b/g, "fort"]];

export function normalize(s) {
  let t = String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  for (const [re, to] of ABBREV) t = t.replace(re, to);
  return t.replace(/\s+/g, " ");
}

// Optimal string alignment distance: insert / delete / substitute / swap-adjacent each cost 1.
export function distance(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}

// How many typos we forgive for an answer of this length.
const allowance = (len) => (len <= 3 ? 0 : len <= 6 ? 1 : len <= 10 ? 2 : Math.ceil(len * 0.2));

// "Sucre (constitutional); La Paz (seat of government)" -> the whole thing, and each of "Sucre" / "La Paz".
export function acceptable(answer) {
  const noParens = (s) => s.replace(/\([^)]*\)/g, " ");
  const out = new Set([answer, noParens(answer)]);
  for (const part of answer.split(/;| \/ /)) out.add(noParens(part));
  return [...out].map(normalize).filter(Boolean);
}

// `accept`: optional extra answers that count too (alternate names, spellings).
export function isCorrect(guess, answer, accept = []) {
  const g = normalize(guess);
  if (!g) return false;
  const squash = (s) => s.replace(/ /g, "");
  return [answer, ...accept].flatMap(acceptable).some((a) => {
    const tol = allowance(squash(a).length);
    return Math.min(distance(g, a), distance(squash(g), squash(a))) <= tol;
  });
}
