// Checks a nickname before it is saved. It catches the obvious ones. The owner can remove any that slip through, on the owner's page.
// The blocked words are written in ROT13, so this public file is not a page of swearing. They include disasters and deaths that rival fans use as taunts.
const rot = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)).split(' ');
const ANY = rot('shpx shx phag avttre avttn snttbg obyybpx fuvg onfgneq ovgpu juber encvfg cnrqb uvgyre qvpxurnq pbpxfhpx genaal ergneq fcnfgvp cvxrl uvyyfobebhtu vfgnaohy fnivyr fnivyyr zbgures wvmm oybjwbo qvyqb');
const START = rot('jnax gjng crqb abapr cbea encr fyhg');
const WORD = new Set(rot('pbpx pbpxf qvpx qvpxf nefr nefrubyr nff nffrf nffubyr gvg gvgf phz fchax fynt fyntf wnc pbba pbbaf fcvp puvax puvaxf lvq lvqf ubr abo xabo cevpx cevpxf nany nahf cravf intvan chffl snaal anmv anmvf xxx zhavpu tnyngnfnenl vfvf urvy snt sntf cnxv cnxvf tlcb tlccb zbat cbbs cbbsf qlxr zvatr pyvg'));
const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/æ/g, 'ae');
// Two nicknames count as the same if they differ only in capitals, accents, spaces or punctuation.
export const keyOf = s => plain(s).replace(/[^a-z0-9]/g, '');
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' };
export function rude(name) {
  const parts = plain(name).split(/[^a-z0-9]+/).filter(Boolean); if (parts.length > 1 && parts.every(p => p.length < 3)) parts.push(parts.join('')); // f u n
  const forms = parts.flatMap(p => { const l = p.replace(/[0134578]/g, c => LEET[c]), a = [p, p.replace(/\d+/g, ''), l]; return [...a, ...a.flatMap(w => [w.replace(/(.)\1{2,}/g, '$1'), w.replace(/(.)\1{2,}/g, '$1$1')])]; });
  return forms.some(w => WORD.has(w) || START.some(x => w.startsWith(x)) || ANY.some(x => w.replace(/scunthorpe/g, '').includes(x))) || /1488/.test(name);
}
// Says what is wrong with a nickname, or gives back a tidy one. people: names that belong to someone at the club.
export function checkName(raw, people = []) {
  const name = String(raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim(), key = keyOf(name);
  if (name.length < 3) return { error: 'Use at least 3 characters' };
  if (name.length > 18) return { error: 'Keep it to 18 characters' };
  if (!/^[\p{Script=Latin}\d ._'’-]+$/u.test(name) || !/[a-z]/.test(key) || key.length < 2) return { error: 'Use letters, numbers and spaces' };
  if (/\d{6}/.test(key) || /www|\.(?:com|co|uk|net|org)\b/i.test(name)) return { error: 'Leave out phone numbers and web addresses' };
  if (rude(name)) return { error: 'That nickname is not allowed. Try another' };
  const club = new Set(['leeds', 'leedsunited', 'leedsutd', 'lufc', 'leedsunitedfc', 'farke', 'danielfarke', 'admin', 'administrator', 'moderator', 'owner', 'theowner', 'anonymous', 'deleted']);
  for (const p of people) { const last = keyOf(p.split(' ').at(-1)); club.add(keyOf(p)); if (last.length > 3) club.add(last); }
  if (club.has(key) || /official|ourend/.test(key)) return { error: 'That name could be mistaken for someone at the club. Try another' };
  return { name, key };
}
