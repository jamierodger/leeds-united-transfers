// Everything about Leeds that the shared code needs: names, words that mean the club, addresses and league.
// Used by the news collector (src) and the Worker (worker). The page has its own short copy, and a test keeps the two the same.
// Hand-typed facts and news sources are files, not code: see config/ and public/. Another club gets a file like this one, and its own folder in each.
const s = String.raw; // the words below are patterns, so \b and the like must stay as typed
export default {
  id: 'leeds',               // also the name of our side in the saved data, such as matchday.leeds
  folder: '',                // where its files sit inside config/, data/ and public/. Leeds came first, so it uses the top level
  name: 'Leeds United', short: 'Leeds', manager: 'Daniel Farke', ground: 'Elland Road',
  official: 'Leeds United (official)', // the club's own site, as named in config/sources.json
  wikiSeason: 'Leeds United F.C. season',
  // How writers refer to the club. More than one spelling is fine: ['Leeds', 'United'].
  us: ['Leeds'], full: s`Leeds(?: United)?`, nick: 'the Whites', nickWord: 'Whites', groundWord: 'Elland',
  about: ['Leeds', 'LUFC', 'Elland Road'],         // names the club, in a football feed
  strict: ['Leeds United', 'LUFC', 'Elland Road'], // names the club, in a feed of general news, where the first word may be the city
  notPeople: ['leeds', 'whites', 'elland', 'yorkshire', 'daniel-farke'], // capitalised words that are never part of a player's name
  titleEnd: s`Leeds United(?: F\.?C\.?)?`,         // what the official site adds to the end of its headlines
  // Words that settle a topic for this club only. The rest are in src/topics.mjs.
  topics: { youth: [s`\bthorp arch exit\b`], fans: [s`\blutv\b`, s`\bphil hay years\b`, s`\bcarabao cup final 1968\b`], money: [s`\b49ers\b`, s`\bparaag\b`, s`\bmarathe\b`] },
  commonSurnames: ['james', 'wilson', 'joseph', 'justin', 'mills', 'chambers', 'gray'], // our players whose surname alone could be someone else
  site: 'https://www.leedsunited.com', pages: { fixtures: '/en/matches/mens/fixtures', results: '/en/matches/mens/results' },
  sky: 'leeds-united', tv: 'https://www.live-footballontv.com/leeds-united-on-tv.html',
  // wiki: its season page. csv: its code at Football-Data.co.uk. json: its file at openfootball. officials: where the league lists referees.
  league: { name: 'Premier League', wiki: 'Premier League', csv: 'E0', json: 'en.1', clubs: 20, matches: 380, officials: 'https://www.premierleague.com/en/sitemap/news-1.xml' },
  store: 'all',              // the name of its box of alerts and of league players in Cloudflare. Never change it: the saved ones would be left behind
  reserved: ['leeds', 'leedsunited', 'leedsutd', 'lufc', 'leedsunitedfc', 'farke', 'danielfarke'] // nicknames that could pass for the club
};
