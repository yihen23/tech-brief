# TDD evidence: first version

**Source plan:** none. The journeys below were written during this run, from the request: follow AI, space, energy and electronics news without spending hours on social media.

## User journeys

1. As a reader, I want one page with the day's main technology stories, so that I don't need social media.
2. As a reader, I want the list to end, so that I know when I'm done.
3. As a reader, I want each event once, so that I don't read it five times.
4. As a reader, I want new AI models and features apart from other AI news, so that I spot launches at a glance.
5. As a reader, I want to choose topics, companies and length, so that the brief fits me.
6. As a reader, I want to save stories and search the week, so that skipping the brief costs nothing.
7. As a reader, I want the page to work when a source or my connection is down.

## Cycles

| Behaviour | RED | GREEN |
|---|---|---|
| Collect, sort and join news | `e1c7030`: 67 of 67 failed | `d1428ab`: 67 of 67 passed |
| Finite brief, saved state | `df11f69`: 27 of 94 failed | `a87abd9`: 94 of 94 passed |
| Reading page | `5354171`: 22 of 22 browser tests failed | `9840fa1`: 22 of 22 passed |
| Read button stays in place | 1 of 7 failed | `54f2681`: 7 of 7 passed |
| Opinion posts, notices, stalled sites | `6448221`: 9 of 105 failed | 105 of 105 passed |
| Launches against other posts | `b76ec90`: 3 of 135 failed | `8f6e5f4`: 135 of 135 passed |
| No links to social media | 1 of 136 failed | `d702662`: 136 of 136 passed |

The first RED of each new module ran against stubs that throw "not built yet", so every test ran and failed for its own reason. Where no commit is named, RED was run but not committed on its own.

One browser test was changed after the page was built: "opens the original article" used a pretend news site that a new tab couldn't reach. It now opens a file from the local server and still checks the address and the count.

## What is guaranteed

| # | Guarantee | Test | Type | Result |
|---|---|---|---|---|
| 1 | Reads RSS, Atom and RDF, and rejects a web page posing as a feed | `test/unit/parse-feed.test.js` | unit | PASS |
| 2 | Sorts headlines into eight topics; drops adverts, old reposts and opinion posts | `test/unit/classify.test.js` | unit | PASS |
| 3 | Shows an event once and lists the other outlets; ids survive updates | `test/unit/stories.test.js` | unit | PASS |
| 4 | Never shows more than the chosen length, and never refills as you read | `test/unit/brief.test.js` | unit | PASS |
| 5 | Remembers read, saved and settings; survives damaged or refused storage | `test/unit/store.test.js` | unit | PASS |
| 6 | The source list is valid and covers every topic | `test/unit/sources.test.js` | unit | PASS |
| 7 | Carries on when some sources fail; keeps the last good news when all fail; never links to social media | `test/integration/update.test.js` | integration | PASS |
| 8 | Reading, finishing, undoing, saving, searching and settings work on a phone screen | `test/e2e/today.test.js`, `views.test.js` | browser | PASS |
| 9 | Feed text can't run as page code; the last visit opens offline; stale news is flagged | `test/e2e/faults.test.js` | browser | PASS |
| 10 | No sideways scrolling at 360, 768 and 1280 pixels | `test/e2e/screens.test.js` | browser | PASS |

## Coverage and known gaps

`npm run test:coverage`: 100% of lines in `src/`, `site/brief.js` and `site/store.js`. The page code, `site/app.js`, is exercised by the browser tests and not measured.

Checked by hand on 30 December 2026 with real feeds: OpenAI, Hugging Face, NASA and three Hacker News searches were read, and `scripts/update.js` kept the last good file when every source was down.

Not checked:

- The other 18 active sources. The build environment blocked their sites.
- The arXiv feed's items. It was reachable but empty that day. It is off by default.
- The GitHub job in `.github/workflows/update.yml`. Its syntax was checked, but it has not run.
- Safari. The browser tests use Chromium with an iPhone's screen size.
