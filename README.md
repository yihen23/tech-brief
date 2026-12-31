# Tech Brief

**[Open the site](https://yihen23.github.io/tech-brief/)**

A short daily brief of technology news that ends. It collects headlines from official blogs and trade press, joins reports of the same event, and shows at most 10, 20 or 30 stories a day across eight topics:

- New AI models and features
- AI news and research
- SpaceX, Starlink and space
- Tesla, EVs and robots
- Neuralink and brain tech
- Solar, batteries and energy
- Electrical industry and grid
- Electronics and chips

There are no accounts, adverts, images, notifications or endless scrolling, and no story links to social media. Read marks, saved stories and settings stay on your own device.

## Put it online for free

1. Put this folder in a **public** GitHub repository, on a branch called `main`. GitHub Pages is free for public repositories. Anyone with the address can see the page, but not what you read or save.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Open **Actions → Update the brief → Run workflow**. The address of your site appears when the run ends.

After that it updates every six hours by itself.

**On an iPhone:** open the address in Safari, tap Share, then **Add to Home Screen**. It needs iOS 17.5 or later to look right.

## Try it on a computer

You need Node.js 22.10 or later.

```bash
npm install
```

```bash
npm run update
```

```bash
npm start
```

Then open http://localhost:8080.

## Change the sources

Edit `config/sources.json`. Each source has:

| Field | Meaning |
|---|---|
| `url` | Address of its RSS or Atom feed |
| `topic` | Topic to use when the headline doesn't settle it. Leave it out for general news sites, and only stories that match a topic are kept |
| `fixed` | `true` keeps every story in that topic |
| `mixed` | `true` for a specialist source that also prints other things. A story is dropped when no word places it, instead of falling back to `topic` |
| `weight` | 0 to 3. Higher ranks higher |
| `launchWeight` | Weight for new models and features only. The AI labs have 3, so launches rank high and their customer stories don't |
| `via` | `true` for link collections such as Hacker News, to show the original site's name |
| `skip` | Headlines to leave out, as a pattern. NASA's leaves out daily photos and award notices |
| `summary` | `false` to leave summaries out. Google's AI blog sends descriptions of its pictures instead |
| `enabled` | `false` switches it off |

The arXiv feed is off to begin with: it lists hundreds of papers a day with no sign of which matter.

If a source fails, the rest carry on and Settings shows which one failed. If every source fails, the last good brief stays up.

## How stories are chosen

Reports from different outlets are joined into one story when they came out within three days of each other and share enough telling words in the headline, summary and address. Rare words count more than common ones, and at least two must say what happened, not just which company or product it is about. Near-identical headlines that name another place, company or number stay separate. When in doubt the reports stay apart, so a repeat can still slip through when two outlets describe an event in quite different words.

A story scores higher when more outlets carry it, when an AI lab announces a launch, and, by a little, when many Hacker News readers voted for it. It also rises when it names a company you follow. Every topic gets up to two places before the rest are filled by score, and no outlet gets more than a fifth of the brief. The topic rules are word lists in `src/classify.js`, so a headline sometimes lands in the wrong topic.

## Tests

```bash
npm test
```

```bash
npm run test:coverage
```

```bash
npx playwright install --only-shell chromium
npm run test:e2e
```

The last pair drives the page in a real browser; the first line downloads that browser and is only needed once. Every automatic update runs these tests too, and publishes nothing if one fails. What the tests prove is listed in `docs/tdd/first-version.tdd.md`.
