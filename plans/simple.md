# One simple page of visits

Peter (2026-11-24, through Gera): a page of visits like the first one, without a module on the server, only the script, everything in one simple page, no powers: just the dashboard.

## Decisions

| Decision | Chosen | Why |
| --- | --- | --- |
| Where Visits + Insights go | The branch `enterprise` of this repository, as it was at bfa14de | Kept whole to grow apart; main stays simple |
| What main has | plugins/visits: the list of sites and one page per site (statbox, timechart, statstable, rankchart, livefeed, vitals, heatmap, sharechart); the script x.js (page view, Web Vitals, banners); definitions/visits.js | What Peter asked for |
| What main does not have | Insights (server module, /v/bots/, token, AI, SEO, availability, Ask), tabs, powers (redirects, notices, A/B, feedback, goals, WebAgent, WebMCP), countries, journeys | "Sin powers, solo poder ver el panel" |
| Extension points | Kept (FUNC.visitsfield, visits_message, visits_read, MAIN.xscripts, visits_detail) | Small, and they keep it easy to extend |
| webmetrics.totaljs.es | Runs main; the module leaves totaljs.es | Gera's choice |

## Progress

| Step | Status |
| --- | --- |
| Branch enterprise pushed | done |
| main simplified, demo data regenerated, README | done |

## Peter's view (2026-11-24, later)

Peter: his old view is better because it shows more (visitors from social networks...); the header: no title in the page (it is in the breadcrumb), the buttons in the top bar with the class `pin`; rename the plugin to Visitors. Gera: our data stays, only the design like Peter's; one new count, the source of each visit.

| Decision | Chosen | Why |
| --- | --- | --- |
| Name | plugins/visitors, "Visitors", /visitors/ID/ (the permission id stays `sites`) | Peter |
| Header | `toolbar pin` in Visitors, Banners and MCP access; no pageheader | Peter |
| Design | Now + donut of sources + devices; Sources and Statistics; the live table; a year by month with its years; then our blocks | Like his view, with our data |
| New data | sources per visit (ads, search, social, ai, web, direct); the rest comes from what was counted | Gera: only that |
| Not copied | The address of each visitor (a code of the day instead), robots and crawlers (they need the server: enterprise) | No personal data, only the script |
