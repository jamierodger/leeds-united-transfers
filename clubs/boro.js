// Everything about Middlesbrough that the shared code needs. clubs/leeds.js explains each line.
// The club's own news can be read from its list of pages (config/boro/sources.json), but its squad and fixture pages are filled in with scripts, so they cannot. Without them, fixtures come from the league's list and config/boro/fixtures.json, and the squad from Wikipedia and the news.
import leeds from './leeds.js';
const s = String.raw;
export default {
  id: 'boro', folder: 'boro/',
  name: 'Middlesbrough', short: 'Boro', manager: 'Kim Hellberg', ground: 'Riverside Stadium',
  official: 'Middlesbrough (official)',
  wikiSeason: 'Middlesbrough F.C. season',
  us: ['Middlesbrough', 'Boro'], full: s`(?:Middlesbrough(?: FC)?|Boro)`, nick: 'the Teessiders', nickWord: 'Teessiders', groundWord: 'Riverside',
  about: ['Middlesbrough', 'Boro', 'Riverside Stadium'],
  strict: ['Middlesbrough FC', 'Boro', 'Riverside Stadium'], // Middlesbrough on its own may be the town
  notPeople: ['middlesbrough', 'boro', 'teesside', 'teessiders', 'riverside', 'yorkshire', 'kim-hellberg', 'steve-gibson'],
  titleEnd: s`Middlesbrough(?: F\.?C\.?)?`,
  topics: { youth: [s`\brockliffe\b`], fans: [s`\briverside live\b`], money: [s`\bsteve gibson\b`] },
  commonSurnames: ['jones', 'phillips', 'joseph', 'morris', 'barron', 'conway'],
  // Other clubs are called Boro too, and their stories must not be taken for ours.
  notUs: s`\b(?:Stevenage|Scarborough|Nuneaton|Radcliffe|Eastbourne|Harborough|Farnborough)\b`,
  site: 'https://www.mfc.co.uk', pages: {},
  sky: 'middlesbrough', tv: 'https://www.live-footballontv.com/middlesbrough-on-tv.html',
  league: { name: 'Championship', wiki: 'EFL Championship', csv: 'E1', json: 'en.2', clubs: 24, matches: 552, officials: { efl: ['https://www.efl.com/news/', 'https://www.efl.com/sitemap.xml'] } },
  // Opponents whose names on Wikipedia or the BBC cannot be worked out. The rest are in config/opponents.json.
  opponents: { Leeds: { news: 'https://www.leedsunited.com/en/news', bbc: 'leeds-united', wiki: 'Leeds United F.C.' }, Wrexham: { bbc: 'wrexham', wiki: 'Wrexham A.F.C.' }, Swansea: { bbc: 'swansea-city', wiki: 'Swansea City A.F.C.' }, Sunderland: { bbc: 'sunderland', wiki: 'Sunderland A.F.C.' } },
  // Headlines already sorted by hand for Leeds, with the names swapped, until Boro has enough of its own.
  lessonsFrom: leeds,
  injuries: 'injuries.json', // long-term absences, typed by hand in config/boro
  store: 'boro',
  reserved: ['boro', 'middlesbrough', 'middlesbroughfc', 'mfc', 'hellberg', 'kimhellberg', 'stevegibson']
};
