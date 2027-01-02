# Our End

Reads Leeds United news feeds, works out who is linked with whom, and scores each link. No packages to install and no database.

## The five tabs

The app was rebranded from Leeds Tracker to Our End on 27 December 2026, with five tabs: News, Transfers, Match, Fans and Club.

- `public/team.json` holds the facts that are typed in by hand: the ground, travel, fan clubs, chants (best known first, stories only, never the full words), podcasts, famous fans and the closing date for the final-position vote. Update it when something changes, and move `season` and `finishCloses` on each summer.
- `public/history.json` holds Leeds league results since 1993, for On this day. Add each finished season to it.
- After changing the icon or name, run `python3 tools/opening.py public/fonts/gabarito.woff2`. The icon drawings are in `tools/icons`.
- To try changes safely, push them to the `rebrand` branch. It has its own address and votes (`wrangler.preview.jsonc`, `worker/preview.js`), uses the live news, and has alerts, feedback and the owner page switched off.

## One club's facts, one set of code

Only Leeds is set up. Everything about the club is kept apart from the code that any club could use.

- `clubs/leeds.js`: names, the words that mean the club, web addresses, league. The collector (`src/`) and the Worker (`worker/`) both read it.
- `public/index.html`: a short copy of the same facts, in the block starting `const US=`. A test keeps the two the same.
- `config/` and `public/`: news sources, squad, hand-typed facts and the finished data. Leeds uses the top level. Another club would use its own folder in each, named by `folder` in its file.
- `CLUB=leeds node src/collect.mjs` runs one club. With nothing set, it is Leeds.
- `store: 'all'` and names starting `leeds-` must stay as they are. They are where votes, alerts and settings are already saved.
- Before publishing a change that should alter nothing: `git worktree add ../before main && node tools/compare.mjs ../before .` runs both copies on the same stored stories and compares what comes out.

## Run it on your computer
1. Install Node.js 20 or later.
2. In this folder run `npm start`, then open http://localhost:4919

It checks the news at start-up and every 3 hours while it is running.

## Put it online (GitHub and Cloudflare, no Supabase)
1. Put this folder in a GitHub repository.
2. Under **Actions**, run "Update Leeds news" once. After that it runs about every hour and saves `public/data.json`.
3. In Cloudflare, open Workers & Pages, create an application and import this repository. Leave the build command empty and the deploy command as `npx wrangler deploy`. `wrangler.jsonc` does the rest.

Each saved update makes Cloudflare publish the new version. Settings are kept in each visitor's own browser.

## Put it on a phone
Open the online address on the phone.
- iPhone: in Safari, tap Share, then Add to Home Screen.
- Android: in Chrome, open the menu, then Add to Home screen or Install app.

It opens full screen with its own icon, and shows the last news it loaded when there is no signal.

## Change it
- `config/sources.json`: feeds and reliability ratings
- `config/squad.json`: the squad on 24 December 2026, used once as a starting point. After that the tracker keeps its own record in `data/state.json`
- `src/score.mjs`: credibility and heat

## How a story is read
Headlines are often clickbait, so each story goes through these steps (`src/read.mjs`):
1. **Topic** (`src/topics.mjs`): clear signs first, then a small word model trained on `config/lessons.json`, a list of real headlines sorted by hand. If it gets one wrong, add the headline there, or fix it on the owner page.
2. **Who it is about** (`subjects` in `src/extract.mjs`): uses the address, opening lines and labels, so a headline that only says "attacker" still gets a name. Players used for comparison are ignored.
3. **Who said it** (`credit` in `src/claims.mjs`): an outlet is only credited if a sentence says it reported the claim. A pundit appearing on Sky is not a Sky report.
4. **What it really says** (`src/claims.mjs`): report, opinion, pundit chat or "what if"; whether the text shuts the move down; and whether one of our players may really leave, or the story is about cover for him or a new contract.
5. **Second reader** (`src/reader.mjs`): Cloudflare's AI checks new transfer stories and unclear topics. It must copy the words that prove its answer, and it can only tone a claim down. Sites that ask AI tools to stay away only have their headline sent.

It learns in four ways: ratings move as links come true or not (up to 15 points), a site whose transfer headlines do not match its stories loses up to 10, headlines the word model and AI agree on become new lessons, hand-sorted headlines settle the topic of those exact stories (saved ones too), and the owner's corrections always win.

## How the squad updates itself
Every run compares the official squad page, finished deals in the news, and Wikipedia's squad section.
- A club announcement counts straight away. Otherwise two trusted outlets (rated 80 or more) must each report the move as done.
- That change stands even if the official page is slow. If the page still disagrees after about a month, it is undone.
- Shirt numbers, positions and loan clubs come from Wikipedia. One edit there can never add a player.

## The timer
GitHub delays or skips many timed runs, so Cloudflare starts the update instead, at 10 and 40 minutes past each hour (`tick` in `worker/index.js`, times in `wrangler.jsonc`). It needs a GitHub fine-grained key, limited to this repository with **Actions: read and write**, saved in Cloudflare as a secret called `GITHUB_KEY`. Renew it before it expires. GitHub's own timer stays on as a backup.

## Match day
- **Fixtures** come from the official Leeds site.
- **Team news** for both sides comes from every trusted source, read with fixed rules in `src/matchday.mjs`, never by AI. The clubs' own sites (above all the manager's press conference) count most, then outlets by their rating. Newer reports count more, a served ban ends, and anyone in the last matchday squad is taken off the list. One weak outlet on its own is not enough. Opponents' news pages are in `config/opponents.json`.
- **Team sheets** (`src/teams.mjs`): who started, came on or stayed on the bench, from the match page on the club's site, checked against Sky Sports' line-ups page. They replace the guesses in team news before kick-off, and decide who can be voted man of the match. The timer looks about every 15 minutes from 75 minutes before kick-off until the teams are in, and again after the whistle until the substitutions are final.

- **TV**: channels from Live Football On TV's Leeds page, read every six hours.
- **Referee**: the Premier League's weekly list, then the club's own article. His Leeds record comes from Football-Data.co.uk's results files.
- **Fan votes**: `worker/votes.js` keeps one small counter per match in a Cloudflare Durable Object (free plan). It stores a random device number and the vote, nothing else. Predictions shut at kick-off; man of the match opens 1 hour 45 minutes after it.

## Screen sizes
One page, three layouts, chosen by the width of the window. Under 700px: phone, tabs along the bottom. 700px and up: tabs along the top and two columns. 1100px and up: a menu down the side and up to three columns. The rules are in the last style block of `public/index.html`.

## Settings and alerts
- **Settings** (text size, colours, opening tab, lowest score to show, topics, sources, hide scores, what has been read) are kept in the visitor's own browser with `localStorage`. They do not move between devices, and start again if the app's web address changes.
- **Phone alerts** are off until someone turns them on. `worker/alerts.js` keeps each phone's push address and chosen types in a Cloudflare Durable Object (free plan), makes its own signing key the first time, and looks for news every 5 minutes. Turning alerts off deletes the address. Nothing but kick-off reminders is sent between 10pm and 8am. On iPhone the app must be on the Home Screen.

## Feedback
The form in Settings needs no account. `worker/feedback.js` saves the message and the time in a Cloudflare D1 database called `leeds-tracker-feedback`. Read it on the owner page, or in the Cloudflare dashboard under D1. Messages are deleted after a year.

## Owner page
Settings has an "Owner sign in" link at the bottom. It opens with the passphrase saved in Cloudflare as a secret called `OWNER_KEY`, and shows feedback, how many phones have alerts on, and any news sources that are failing. It can also turn on an alert for new feedback. The passphrase is checked in `worker/owner.js`, so nothing private is in the page itself. To sign out every device, change `OWNER_KEY`.

Under "How stories are sorted", every story is orange until the owner taps Confirm. The list changes the topic but saves nothing by itself. A confirmed story turns green, and leaves the list once a news check has run since. Agreeing and changing are both kept as lessons, which count eight times as much as one the AI agreed with.

## Transfer window and track record

Window dates are in `config/windows.json`: add the next window there when the Premier League confirms it. Outlets are marked right when a linked move happens, and wrong if it has not happened when the window shuts or after 60 quiet days.

## League table and odds
- **Table**: worked out in `src/league.mjs` from every result on Wikipedia's season page (CC BY-SA), then checked against Football-Data.co.uk. European and relegation places come from the same Wikipedia page.
- **Form, season chart and comparison**: worked out from the same results. Past meetings come from Football-Data.co.uk league files back to 2020, read once.
- **Loans, confirmed deals and cup results**: `src/season.mjs` reads Leeds' season page on Wikipedia. Deals the tracker confirms itself are added until that page catches up.
- **Game week**: openfootball (public domain). Leeds' own kick-off times come from the club.
- **Odds**: Football-Data.co.uk's published odds file. No betting site is read. The percentages are the average price with the bookmakers' margin taken out.

## AI summary
- Written by Cloudflare Workers AI (free allowance) through `worker/index.js`. Only this repository's main workflow can use that route, using a short-lived signed token from GitHub, so there is no key to look after.
- Opinion pieces are left out, and a team Leeds are playing is never treated as a buying club unless a story says it wants the player.
- A second model checks every point against its own stories. Anything it does not agree with is removed.
- Points that contain a name or number missing from the stories they cite are thrown away. If the AI fails, the app simply shows no summary.
- Sites that tell AI tools to stay out only have their headline passed on, never the article.

## What it learns
- **Ratings:** when a link ends in a move, or goes quiet for 60 days, each outlet that reported it is marked right or wrong. Ratings move slowly, by 15 points at most.
- **New outlets:** names that other sites credit are noted, and used (at a low rating) after three stories on two or more days.
- **Moved feeds:** if a feed address stops working, it looks for the new one on the same site.
- It does not start reading brand new websites by itself. Add those to `config/sources.json`.

## Players already at Leeds

- A headline that lists what someone said ("Everything Farke said: transfers, Smith and Jones") does not link every name in it with a move. A sentence about the player himself has to.
- A player on loan at Leeds whose story is about a permanent deal is shown as "On loan, could stay" under Transfers In, not as arriving or leaving. These do not count towards an outlet's track record.
- The AI summary is told who is already at Leeds, and any line saying one of them may join is thrown away.

## How credibility works
Each original outlet counts once, however many sites repeat it. More independent outlets raise the score. Reports spread over a week or more, or an advanced stage, add a little; a denial cuts it. Only the club's own announcement counts as confirmed. It rates sourcing, not the odds of a deal.

## Good to know
- Player matching is rule-based, so it will sometimes miss or misread a story.
- The app obeys each site's robots.txt and stores headlines and links, not articles.
- The official club site has no feed, so its sitemap is used to find new articles. A signing or exit announced there is marked "Confirmed".
- FotMob's terms ban automated use, so ages, positions and league records come from Wikipedia.
- Transfermarkt has said its data is copyrighted and that it blocks bots, so the app links to it and does not copy values.

## The strip behind the clock

Do not add `apple-mobile-web-app-status-bar-style: black-translucent` back. Since iOS 26.1 it makes iPhones blur and darken the top of the app. Instead, the fixed `#clock` strip (at least 11px tall, solid colour) tells the iPhone which colour to use. iPhones read the setting when the icon is added, so older icons keep the shading.

## Opening screen

The icon, name and slogan shown while the app starts from a home screen. `tools/opening.py` draws both the copy inside `public/index.html` and the pictures in `public/start/`, which iPhones and iPads show before the page has loaded. Apple needs one picture per screen size, so add new sizes to the list in that file. The page adds its background and artwork in one step, and centres them on the whole screen, so nothing blinks or shifts when it takes over from the picture. iOS reads the pictures when the icon is added to the home screen, so an icon added earlier keeps its old start until it is added again.

The app itself opens from its saved copy and fetches any newer version in the background, so a change to the app shows the second time it is opened. News is always fetched fresh.

## Instagram

Club > Instagram shows the club's and players' latest posts in Instagram's own embed window, so there is no key and nothing is copied. Nothing loads from Instagram until a visitor turns it on. `config/instagram.json` holds the accounts checked by eye for the blue tick. Anyone else in the squad is looked up on Wikidata once a day (`src/socials.mjs`), and a name is only used once it has stayed the same for a week. To add or correct one, edit that file. X is left out because reading posts there is charged for.

## Highlights and club videos
- Match > Highlights and Club > Videos. YouTube plays everything itself, and only after someone taps Show the videos.
- `src/videos.mjs` looks on official channels only, by fixed channel number (`config/videos.json`). Short: Sky Sports, then Leeds United. Extended: NBC Sports, then the opponent, then Leeds United, and never anything under five minutes. If one is blocked in someone's country, the app tries the next. If no extended one can play, it links to the match on BBC Sport (found in the BBC's Leeds feed) and to LUTV. `youtube` in `config/opponents.json` is only for clubs whose channel Wikidata does not list.
- It reads Sky's season playlist of Leeds games (`playlist` in `config/videos.json`, to change each summer) and each channel's newest uploads. YouTube's search leaves out some new videos, so it is only used for matches over four days old. Finding new videos needs a free YouTube Data API key, saved in GitHub as the Actions secret `YOUTUBE_KEY`. Never put it in the code. Without it, only the list under `found` in `config/videos.json` is shown, and Club > Videos plays the channel's own latest list.

## One code for every device
- Settings > Your devices gives a code that matches nickname, votes and news settings on every device. The Look section (text size, colours, lists, opening tab) is kept per device and never sent. The last change wins, and each device catches up when it is opened. Alerts stay separate. Only a scrambled copy of the code is stored (`worker/league.js`, `sync`).

## Rival names
- Settings > News and transfers > Rival names. Off by default. Only club names on screen change (`RV` and `dress` in `public/index.html`). Headlines, the AI summary, alerts and saved data keep the real names.

## Prediction league and nicknames

`worker/league.js` keeps one list of nicknames and predictions in a Durable Object. Every vote that `votes.js` accepts is copied there, but only people with a nickname are listed.

- Points: 3 for the exact score, 1 for the right result, worked out from the results in `data.json`. If a result is corrected, everyone's points are worked out again. Man of the match and final position score nothing.
- A nickname belongs to the phone's random number. There is no email or password. A recovery code moves it to another phone, and only a scrambled copy of the code is kept.
- Other people's scores are held back by the server until kick-off.
- `worker/names.js` turns away rude names and names of people at the club. The owner page lists new nicknames, can remove them, and can give someone who lost their code a new one (the old code stops working, points stay). A removed name cannot be used again, and three removals stop that phone setting another.
- Each summer: moving `season` on in `public/team.json` starts a fresh table and keeps the nicknames. Delete `leaguePractice` there when the real season starts.

## Address

The app lives at https://ourend.violetbirch.co.uk (also with www. in front). The older workers.dev address stays on, because it forwards people here and the hourly news update uses it. `worker/moved.js` does the forwarding and carries over what a browser had saved. To stop forwarding, set `MOVED` to `false` there and publish.

## Last match

Match > Last match, the same for both clubs. `src/report.mjs` collects it after each game and keeps the last two in `data/state.json`.

- Score, scorers, attendance and stats: Sky Sports' match page, from two hours after kick-off, checked again until four hours after. Scorers only show if they add up to the score.
- Facts: worked out from league results (`public/history.json` and this season). Boro's files have gaps before 1998, so nothing is claimed about the years before.
- Quotes and records: copied word for word from Sky's report and the stories already in the news list, at most 30 words each, with the outlet named and linked. A quote is only used when the story makes clear who is speaking. No AI.
- Some papers turn automatic readers away. Their stories are only used if their feed carries the text.

## Boro: alerts, referees and news (1 January 2027)

- **Alerts:** a browser has one push address for the whole app, so both clubs share one Alerts object and its key. Leeds phones are in `devices`, other clubs' in `fans`. Each club remembers what it has sent. A tapped alert opens `?alert=<club>`, which switches to that team.
- **Referees:** league games come from the EFL's "Referee appointments" pages (`officials.efl` in `clubs/boro.js`). Cup ties rely on the club or a trusted outlet naming one. FotMob is not read: its terms forbid automatic use without written permission.
- **Sources:** in `config/boro/sources.json`, `type: sitemap` reads the club's own stories, `type: list` reads a news page with no feed, `also` adds the same outlet's other feeds, and `titled` needs the club's name in the headline. Pages already opened and not kept are remembered in `state.passed`.
- **Denials:** a "not for sale" stands for a month, until someone at least as reliable says otherwise.
- **Instagram:** `players` were seen with a blue tick. `named` have other evidence, given beside each.
