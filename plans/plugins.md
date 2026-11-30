# The pages of a site as plugins, the banners in the visits, and SEO

> Replaced on 2026-11-24 by plans/insights.md: Visits simple again, everything else in the plugin Insights. Kept as the record of what was built.

Asked by Gera (2026-11-23): "dividir visits en plugins… añadir algún plugin de visits que haga el seguimiento de los banners… y un plugin seo". Inside WebMetrics, never a separate app.

## Decisions

| Decision | Chosen | Why |
| --- | --- | --- |
| What a plugin is | One category of a site: its page, its actions, its forms, its MCP tools, its permission | The code of each area apart; permissions by area |
| Navigation | The same as now: the list of sites in the menu, the site in the middle, a tab per category (/sites/{id}/…) | The site is the centre; nothing to learn again |
| The category plugins in the menu | Hidden (`exports.hidden`), with their routes: views/admin.html registers the routes of hidden plugins too | No new menu items; their pages still open |
| Permissions | `sites` gives everything (as before); `visits`, `audience`, `content`, `ai`, `powers`, `seo`, `banners` give one area. The read of the visits is shared by all of them | Old users keep their access; a marketing person sees Visits, Audience and SEO without touching Powers or the token |
| Tabs a person cannot open | Not shown: `Visits|read` says which pages the person may open | No tab that answers "no access" |
| Shared code | definitions/visits.js (counting), definitions/ai.js, definitions/airules.js, definitions/uptime.js; plugins/sites/import.html (styles, FUNC.wm, Ask) | One engine for every plugin |
| Banners and visits | A plugin `bannerstats`: views and clicks of each banner by site, page and hour (from the request of the script, which already sends the page), the CTR, and links of banners with their campaign (`utm_source=webmetrics&utm_medium=banner&utm_campaign=…`) | The banners knew only totals; now where they work and what the click brings |
| SEO | A plugin `seo`: a technical check of the pages of the site read from the website (title, description, canonical, headings, images without alt, structured data, robots meta, sitemap, robots.txt, broken internal links), joined with the speed and the 404 of the visits, in a list of priorities explained in sentences. Search Console later (it needs a Google project and OAuth) | The check is quick and useful alone |

## Phases

| Phase | What | Verified when |
| --- | --- | --- |
| A | Split plugins/sites into sites, visits, audience, content, ai, powers; routes of hidden plugins; permissions; tabs by permission | Every page opens as before, the tests pass, a person with only `audience` sees only that tab |
| B | bannerstats: counting by site, page and hour; the page Banners of a site; campaign links | A banner shown on the demo site counts on its page; a click arrives as a campaign |
| C | seo: the check, the priorities, the page SEO of a site, MCP tool | The demo site shows its problems in order |
| D | Demo data for B and C, README, deploy to the WebMetrics of Code | webmetrics.totaljs.es shows it |

## Always / Never

- Always: no cookies, nothing about a person, every text with `@(...)`, the components of Componentator, tests green between phases.
- Never: change /Volumes/Grey/GitHub/bannersystem; a new item in the left menu for each category.

## Progress

| Phase | Status |
| --- | --- |
| A | done: sites, visits, audience, content, ai and powers are plugins; routes of hidden plugins; permissions by area; tabs by permission; the token only for "sites" |
| B | done: bannerstats counts each banner by site, campaign, page and hour (the link carries its page, browsers send only the origin); the tab Banners; the click opens with its campaign; the header of a page of a site has two lines so more tabs fit |
| C | done: the plugin seo with the check of Total.js Code adapted to any website, joined with the visits (pages slow for visitors, 404 that people open, the visits of each problem, the order by how bad by how many visits); the demo website has real findings. Search Console: next |
| D | done: each section is an item of the menu (Visits, Audience, Content, SEO, AI, Powers, Banner results) at /section/ID/, the site chosen at the top next to the account with a button to add one, the breadcrumb Home › section › site; Visits 2 keeps the pages with tabs to compare |
