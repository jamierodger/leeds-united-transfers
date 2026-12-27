import { UA, parseFeed, robotsAllows, aiWelcome } from './src/feeds.mjs';
const L = `TIAT https://throughitalltogether.sbnation.com/rss/index.xml
LeedsPress https://theleedspress.com/feed/
LUFCNews https://www.lufcnews.co.uk/feed/
SouthLeedsLife https://southleedslife.com/feed/
SLL-tag https://southleedslife.com/tag/leeds-united/feed/
SLL-tag2 https://southleedslife.com/tag/elland-road/feed/
Trust https://lufctrust.com/feed/
Trust2 https://lufctrust.com/rss
YorkshirePost https://www.yorkshirepost.co.uk/sport/football/leeds-united/rss
Examiner https://www.examinerlive.co.uk/all-about/leeds-united-fc/?service=rss
Mirror https://www.mirror.co.uk/all-about/leeds-united-fc/?service=rss
Mail https://www.dailymail.co.uk/sport/teampages/leeds-united.rss
Independent https://www.independent.co.uk/topic/leeds-united/rss
Telegraph https://www.telegraph.co.uk/leeds-united/rss.xml
Telegraph2 https://www.telegraph.co.uk/football/leeds-united/rss.xml
Athletic https://www.nytimes.com/athletic/rss/football/team/leeds-united/
Athletic2 https://www.nytimes.com/athletic/rss/premier-league/
Teamtalk https://www.teamtalk.com/leeds-united/feed
Teamtalk2 https://www.teamtalk.com/feed
Talksport https://talksport.com/tag/leeds-united/feed/
Talksport2 https://talksport.com/football/leeds-united/feed/
ESPN https://www.espn.com/espn/rss/soccer/news
BBC-Leeds https://feeds.bbci.co.uk/news/england/leeds/rss.xml
BBC-WY https://feeds.bbci.co.uk/news/england/leeds_and_west_yorkshire/rss.xml
BBC-Foot https://feeds.bbci.co.uk/sport/football/rss.xml
TandA https://www.thetelegraphandargus.co.uk/sport/football/leedsunited/rss/
Standard https://www.standard.co.uk/topic/leeds-united/rss
F365 https://www.football365.com/leeds-united/feed
TSB https://thesquareball.net/feed/
TSB-pod https://feeds.acast.com/public/shows/thesquareball
Bell https://worldafterthebell.com/feed/
AllLeeds https://www.allleeds.com/feed/
LeedsAllOver https://www.leedsallover.com/feed/
Council https://news.leeds.gov.uk/feed
Council2 https://news.leeds.gov.uk/rss
GroundGuide https://footballgroundguide.com/news/feed
StadiumBiz https://www.thestadiumbusiness.com/feed/
GroundGuru https://trainingground.guru/feed
SkyTransfer https://www.skysports.com/rss/12691
SkyFoot https://www.skysports.com/rss/12040
FFT https://www.fourfourtwo.com/feeds/tag/leeds-united
Swiss https://swissramble.substack.com/feed
Kicker https://newsfeed.kicker.de/news/fussball
GuardTransfers https://www.theguardian.com/football/transfer-window/rss
YEP-old https://www.yorkshireeveningpost.co.uk/sport/football/leeds-united/rss
LeedsLive2 https://www.leeds-live.co.uk/sport/leeds-united/?service=rss
GiveMeSport https://www.givemesport.com/feed/leeds-united/
FourLeeds https://www.leeds-live.co.uk/news/leeds-news/?service=rss
WLD https://westleedsdispatch.com/feed/
FSA https://thefsa.org.uk/feed/
PriceOfFootball https://priceoffootball.com/feed/`.split('\n').map(x => x.split(' '));
const get = (u, a) => fetch(u, { headers: { 'user-agent': UA, accept: a || 'application/rss+xml, application/xml, text/xml, text/html;q=.7' }, signal: AbortSignal.timeout(20000) });
const one = async ([n, u]) => { const x = new URL(u); let rob = '', ai = '?', out;
  try { const r = await get(x.origin + '/robots.txt', 'text/plain'); if (r.ok) { rob = await r.text(); ai = aiWelcome(rob) ? 'ai-ok' : 'ai-no'; } if (rob && !robotsAllows(rob, x.pathname + x.search)) return `P| ${n} ROBOTS-NO`; } catch {}
  try { const r = await get(u); if (!r.ok) return `P| ${n} http ${r.status} ${ai}`; const i = parseFeed(await r.text()).sort((a, b) => b.date - a.date), l = i.filter(z => /\bLeeds United\b|\bElland Road\b|\bLUFC\b|\bFarke\b/i.test(z.title + ' ' + z.desc + ' ' + z.tags.join(' '))), days = i.length > 1 ? (i[0].date - i.at(-1).date) / 864e5 : 0;
    out = `P| ${n} OK n=${i.length} leeds=${l.length} span=${days.toFixed(1)}d latest=${i[0]?.date.toISOString().slice(0, 16)} body=${Math.round(i.reduce((s, z) => s + z.body.length, 0) / (i.length || 1))} ${ai} ${r.url !== u ? '->' + r.url : ''}\n` + (l.length ? l : i).slice(0, 7).map(z => 'P|    ' + z.date.toISOString().slice(5, 10) + ' ' + z.title.slice(0, 140)).join('\n'); } catch (e) { out = `P| ${n} ERR ${e.message.slice(0, 80)} ${ai}`; } return out; };
for (let i = 0; i < L.length; i += 6) console.log((await Promise.all(L.slice(i, i + 6).map(one))).join('\n'));
