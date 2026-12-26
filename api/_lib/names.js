// A basic filter for names that every player can see. It catches the obvious words and their usual disguises.
// Some words are only refused on their own, because they sit inside real names such as Shittu, Nwankwo, Kikelomo or Nazir.
const INSIDE = ['fuck', 'motherf', 'nigger', 'nigga', 'faggot', 'cunt', 'bitch', 'whore', 'pussy', 'asshole', 'arsehole', 'bullshit', 'shithead', 'dickhead', 'blowjob', 'dildo', 'penis', 'vagina', 'hitler', 'pornhub'];
const ALONE = ['shit', 'shits', 'shitty', 'wank', 'wanker', 'slut', 'sluts', 'twat', 'kike', 'spic', 'coon', 'gook', 'paki', 'fag', 'fags', 'nazi', 'nazis', 'kkk', 'rape', 'rapist', 'retard', 'porn', 'cum', 'ass', 'arse', 'tits', 'boobs', 'cock', 'bastard', 'ashawo', 'olosho'];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' };
// "fuck" also matches "fuuuck": every letter may repeat, but a double letter has to be at least double.
const stretch = w => w.replace(/(.)\1*/g, '$&+'), inside = new RegExp(INSIDE.map(stretch).join('|')), alone = new RegExp(`^(${ALONE.map(stretch).join('|')})$`);
export function rude(name) {
  const s = String(name).toLowerCase(), l = s.replace(/[0134578]/g, c => LEET[c]);
  return [s, l].some(x => { const flat = x.replace(/[ _-]/g, ''); return inside.test(flat.replace('scunthorpe', '')) || alone.test(flat) || x.split(/[ _-]+/).some(w => alone.test(w)); });
}
