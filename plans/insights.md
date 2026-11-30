# Visits simple, Insights apart

> 2026-11-24: Visits + Insights as described here is kept in the branch `enterprise`. Peter asked for main to be one simple page of visits, only the script: see plans/simple.md.

Asked by Gera (2026-11-24), after Peter: "you overcombinated it ... this is very complicated solution ... I needed something simple, easy to extend". Gera: leave the plugin Visits as it was and move the complicated part to an advanced plugin, so everything is organized and clear in two plugins.

This replaces the menu of plans/plugins.md (one item per section, the site at the top, Visits 2).

## Decisions

| Decision | Chosen | Why |
| --- | --- | --- |
| Visits | The plugin `sites` as it was in e9320e8: the list of sites, one page per site (the bots of the server went to Insights afterwards, see below). Kept from later: the address of the site, the countries behind Cloudflare, the save of what is not written at a restart, the period with the component `tabmenu` | What Peter asked for: simple; the later fixes are not features |
| How Insights joins Visits | Extension points of Visits, nothing else: `FUNC.visitsfield`, `ON('visits_message')`, `ON('visits_read')`, `FUNC.visitshour`, `FUNC.visitsinc`; in the browser `ON('visits_detail')`; for websites `MAIN.xscripts` and `webmetrics.send/on/hold/stop` | "Easy to extend": Visits knows no plugin; removing plugins/insights leaves Visits working (tested) |
| Insights | One item of the menu with tabs (Summary, Audience, Content, SEO, AI, Banners, Powers) and Ask, at /insights/ID/; everything of it in plugins/insights (definitions, actions, public, x.js, xagent.js) | One place for the advanced part, the tabs Peter saw in Visits 2 |
| Permissions | `sites` opens Visits, `insights` opens Insights | Two plugins, two permissions; the eight permissions by area were part of the complication |
| The script for websites | `/x.min.js` is plugins/visits/x.js, with its route in plugins/visits (it was in plugins/banners), and then the scripts in `MAIN.xscripts`, in one file | A website keeps one line; the script is where Visits is |
| Browser or server (Gera, 2026-11-24) | Visits is what the script sees in the browser; what the server of a site sends (POST /v/bots/, the token, the module webmetrics.js, search engines, AI agents, 404 and errors of the server) is Insights (definitions/bots.js, actions/server.js, client/webmetrics.js); the card to connect the server is in Insights › AI | One simple rule for what goes where |
| Browser in Visits, the rest in Insights (Gera, 2026-11-24, later the same day) | Visits is everything the script of the browser does: countries, sources, campaigns, journeys, time and scroll, JavaScript errors, goals, A/B tests, "Was this page useful?", notices, redirects, WebAgent and WebMCP, the banners on its pages, in tabs (Visits, Audience, Content, Banners, Powers). Insights is what WebMetrics learns beyond the browser: the server of the site (bots, AI agents, its 404 and errors), AI rules, SEO, availability, and Ask, in tabs (AI, SEO, Availability) | "Everything was in Insights": the rule browser/server put most of it back in Visits |
| Visits read and Insights read | `Visits|read` returns only the visits; `Insights|read` the visits with everything of Insights | Each plugin answers with its own data |

## Always / Never

- Always: Visits works without Insights; the components of jComponent; every text with `@(...)`.
- Never: Visits calling something of Insights; a field of Insights in definitions/visits.js.

## Progress

| Step | Status |
| --- | --- |
| Core with extension points, Insights counting on them, the script in two parts | done: 19 tests, one runs Visits without Insights |
| Visits restored, Insights with tabs, section plugins and Visits 2 removed | done: every tab opens, no errors; a visit of the demo website counts its campaign, its redirect and its goal |
| Visits without the folder plugins/insights | done: menu without Insights, the script of the visits alone, visits counted |
| README, demo | done |
| The server of a site moved to Insights | done: 19 tests, Visits without bots, the token made by Insights the first time |
| Everything of the browser back in Visits, with tabs | done: 20 tests; every tab of both opens without errors; the demo website counts its campaign and redirect in Visits; without the folder plugins/insights Visits keeps its five tabs |
