# The visits of any website

WebMetrics counts the visits of the websites that load its script, the same one that shows the banners. One line on any website, made with Total.js or not:

```html
<script src="https://metrics.yourdomain.com/x.min.js" async defer></script>
```

## Decisions

| Decision | Chosen | Why |
| --- | --- | --- |
| How a website connects | The script of the banners (`/x.min.js`) counts the visits too | One line; the websites with banners get the visits without doing anything |
| Which website | By its domain: the address of the page and the `Origin` of the request must be a domain of a site added in WebMetrics | No id in the snippet, and nobody can send visits of a site that is not theirs |
| Cookies and personal data | None. A visitor is counted once a day by a hash of a secret of the day, the address, the browser and the site; the secret changes every day and is never written, the address is never kept | No cookie banner; the same rule as the edge of Total.js Code |
| Storage | One document per site and hour in the NoSQL database `visits` (views, visitors, pages, referrers, devices, browsers, languages, load time, Web Vitals as buckets) | Small, fast to sum for any period, nothing per person |
| Visitors of the day | In memory (a set of hashes per site, emptied at midnight); a restart counts them again that day | Writing them would keep a trace of people |
| Web Vitals | LCP, INP, CLS, FCP and TTFB from the browser, kept as counts of good, needs improvement and poor plus buckets for the 75th percentile | The component `vitals` reads exactly that |
| Live | The last 50 visits per site in memory, read by the dashboard every 5 seconds | No storage, no person |
| Single page apps | `history.pushState`, `replaceState` and `popstate` count a new page view | jComponent apps (NAV) and any SPA |
| Search engines and AI agents | Phase 2 | They do not run JavaScript: a Total.js module or the edge of Code will send them |

## Phases

### Phase 1: visits of people

1. **Sites** (`plugins/sites`): add, edit and remove a site (name, domains). The permission `sites`.
2. **The script** (`public/x.js`): the page view (address, title, referrer, language, screen), single page apps, the Web Vitals sent with `navigator.sendBeacon` when the page is hidden. Skips `navigator.webdriver` and `localhost` unless the site has it.
3. **The endpoint** `POST /v/`: checks the domain, the size and a limit per address; counts the view in memory and writes the hour every minute.
4. **The dashboard** of a site: period (24 hours, 7 days, 30 days, 12 months), `statbox` (visitors, page views, pages per visitor, load time), `timechart`, `statstable` of pages, `rankchart` of referrers, `sharechart` of devices and browsers, `vitals`, `heatmap` by day and hour, `livefeed`.
5. **MCP**: `Sites_browse` and `Visits_read`, so an AI app reads the visits like the banners.
6. **Tests** and the README.

Verified when: a page with the script, served on a test domain, shows its visit, its page, its referrer and its Web Vitals in the dashboard; a request from another domain is ignored.

### Phase 2: search engines and AI agents

A Total.js module (one line in an app) and the edge of Code send the requests of bots to `POST /v/bots/` with a token of the site.

## Always / Never

- Always: no cookies, no address kept, the domain checked, every text with `@(...)`.
- Never: change `/Volumes/Grey/GitHub/bannersystem`; a unique id per person; anything sent to another server.

## Progress

| Phase | Status |
| --- | --- |
| 1 | done: sites, script (views, SPA, Web Vitals), counting without personal data, dashboard with 8 components, MCP tools, tests |
| 2 | done: POST /v/bots/ with a token per site, the module clients/webmetrics.js for Total.js apps (tested inside Flow), who reads the site and the pages with problems in the dashboard |
