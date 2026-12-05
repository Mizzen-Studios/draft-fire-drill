import { roles } from './fixture.mjs';

export const MAX_FILE = 16 * 1024;
export function normalizer() {
  const seen = new Map();
  return name => {
    if (typeof name !== 'string' || !name.trim() || name !== name.trim() ||
        name.length > 48 || /[,\p{Cc}]/u.test(name)) {
      throw Error('Use one trimmed name per pick, without commas or control characters (48 characters max).');
    }
    const key = name.normalize('NFKC').toLocaleLowerCase('en-GB').replace(/[’‘]/g, "'");
    if (!seen.has(key)) seen.set(key, name);
    return seen.get(key);
  };
}
export function validateThreats(items, spelling = normalizer()) {
  if (!Array.isArray(items) || items.length > 6) throw Error('Enter at most six priority threats.');
  const labels = new Set();
  const sets = new Set();
  return items.map(item => {
    const label = item?.label;
    if (typeof label !== 'string' || !label.trim() || label !== label.trim() || label.length > 48 || /[|\p{Cc}]/u.test(label)) throw Error('Use a short threat label (48 characters max, no |).');
    if (!Array.isArray(item.names) || item.names.length < 1 || item.names.length > 3) throw Error('Enter one to three exclusions per threat.');
    const names = item.names.map(spelling);
    const key = JSON.stringify([...names].sort());
    const labelKey = label.normalize('NFKC').toLocaleLowerCase('en-GB');
    if (new Set(names).size !== names.length || sets.has(key) || labels.has(labelKey)) throw Error('Priority threats cannot repeat labels or exclusion sets.');
    labels.add(labelKey);
    sets.add(key);
    return {label, names};
  });
}
const kind = 'draft-fire-drill';
export function encodeDrill({ pools, burned, opponentBan, bench, threats, practice }) {
  return JSON.stringify({ kind, version: 1, pools, burned, opponentBan, bench, ...(threats?.length ? { threats } : {}), ...(practice ? {practice} : {}) }, null, 2);
}

export function decodeDrill(raw) {
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > MAX_FILE) {
    throw Error('Drill files must be 16 KB or smaller.');
  }
  let file;
  try { file = JSON.parse(raw); } catch { throw Error('This is not a readable JSON drill file.'); }
  if (file?.kind !== kind || file.version !== 1) throw Error('Choose a Draft Fire Drill version 1 file.');
  const spelling = normalizer();
  const names = (items, min, max, label) => {
    if (!Array.isArray(items) || items.length < min || items.length > max) {
      throw Error(`${label}: expected ${min}–${max} pick names.`);
    }
    const out = items.map(spelling);
    if (new Set(out).size !== out.length) throw Error(label + ' contains a duplicate pick.');
    return out;
  };
  const pools = Object.fromEntries(roles.map(r => [r, names(file.pools?.[r], 1, 8, r + ' pool')]));
  const bench = Object.fromEntries(roles.map(r => [r, names(file.bench?.[r] ?? [], 0, 2, r + ' backups')]));
  const burned = names(file.burned, 0, 80, 'Prior-game picks');
  if (burned.join(', ').length > 2048) throw Error('The prior-game picks text is too long.');
  const opponentBan = file.opponentBan === null ? null : spelling(file.opponentBan);
  const threats = validateThreats(file.threats === undefined ? [] : file.threats, spelling);
  const practice = file.practice;
  if (practice !== undefined && (![1,2,3].includes(practice?.slots) || typeof practice.paired !== 'boolean')) throw Error('Invalid practice budget settings.');
  return { pools, bench, burned, opponentBan, ...(threats.length ? { threats } : {}), ...(practice ? {practice:{slots:practice.slots, paired:practice.paired}} : {}), preferred: Object.fromEntries(roles.map(r => [r, pools[r][0]])) };
}
