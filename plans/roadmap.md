# WebMetrics: the roadmap

More than a counter of visits: WebMetrics understands what happens on a website, tells it in words, and gives the website powers from the same script. Everything without cookies and without personal data, as in `plans/visits.md` (phases 1 and 2, done).

## The pages of a site

Four pages, one per category, each with everything that can be known about it. Not only numbers that add up visits: every block says in a sentence what it means for the site and what to do with it ("Most visitors of /pricing leave without going on: the next step is not visible"), from the data of the site, with the components of Componentator.

### 1. Visits (the main page)

The global picture, at a glance.

- What happened, in words: spikes, drops, a new 404, a worse LCP, compared with the normal of the site (statistics; an AI only turns the alerts into sentences).
- Visitors, page views, pages per visitor, time on the site, with the change against the period before (StatBox).
- Visits over time (TimeChart), by day and hour (Heatmap), right now (LiveFeed).
- The top of each other page, one line each, with a link to go deeper.

### 2. Audience: who and from where

- Countries on the WorldMap (see Countries).
- Sources: search engines, social networks, AI apps (ChatGPT, Claude, Perplexity), other websites, direct; campaigns (`utm_source`, `utm_medium`, `utm_campaign`); and what each source brings (pages per visitor, goals).
- Where people enter the site (the first page of each source).
- Devices, browsers, languages, the screen sizes that matter for the design.

### 3. Content: what is read and what works

- The most viewed pages and the most successful ones: time on the page, how much of it is read (scroll), how many go on to another page, goals reached, 👍 👎.
- Journeys: where people go after each page (FlowChart, a Sankey), where they leave, funnels (FunnelChart).
- Goals (sign-ups, purchases, clicks) and what brings them; the banners and the goals of each campaign.
- Performance by page (Web Vitals, the slowest pages) and the pages with problems (404, 5xx, JavaScript errors), because a slow or broken page is content that does not work.

### 4. AI: how artificial intelligence sees the site

- The agents that read the site (search, answers, training), which pages and how often.
- The visits that AI apps send, and whether reading becomes visits.
- Whether AIs may learn from the content: the rules of `robots.txt` for each AI crawler (training, search, the user asking), `llms.txt`, the meta tags `noai`, and what each choice means.
- What the site lacks for AI to understand it (the agent checks of Total.js Code), and a suggested `llms.txt`.

### Always at hand

- **Ask**: a chat about the data on every page ("why did the visits drop on Tuesday?"), answered with words and a chart (the MCP tools; the AI of the browser or the API of Total.js).
- **The powers** (below) are switched on in the settings of the site.

## The powers of the script

The website receives, not only sends. Each power is switched on in WebMetrics, without touching the website; the script loads only what that site has on, so it stays small.

1. **Redirects of 404**: a broken page in Errors gets a destination; the script sends the visitors there.
2. **Notices**: a bar or a notice ("New plan", "Maintenance on Saturday") by pages and dates.
3. **WebAgent**: the chat answered by the AI of the browser, with the `llms.txt` of the site.
4. **WebMCP**: the MCP tools of the site for the agents of the browser.
5. **A/B tests**: two versions of a text or a button, and which one reaches the goal more (the version chosen per page view, no cookies).
6. **Feedback**: "Was this page useful? 👍 👎", shown in Content.
7. **JavaScript errors**: caught by the script and shown in Errors.
8. **A suggested llms.txt**: from the pages that are read, written for the site to publish.

## Countries

The country is taken when the page view arrives and never kept with anything else; the address is never kept.

1. **Cloudflare**: when WebMetrics itself is behind Cloudflare, the requests of the script bring `CF-IPCountry`. Then the address of the visitor is `CF-Connecting-IP` (for the hash of the day and the limit), not the address of Cloudflare.
2. **Without Cloudflare**: the script sends the time zone of the browser (`Intl.DateTimeFormat().resolvedOptions().timeZone`, for example `Europe/Madrid`), and WebMetrics turns it into a country with a table of time zones. It is approximate for countries that share a zone, and it needs no database of addresses.
3. Shown on the WorldMap component of Componentator (`{ ES: 9650, MX: 6120 }`).

## Order

| Phase | What |
| --- | --- |
| 3 | The four pages with what can be measured now plus scroll, time on the page, entries and exits, `utm`, AI apps as sources, JavaScript errors and the countries; the sentences of each block |
| 4 | Powers: redirects of 404 and notices |
| 5 | Journeys, goals and banners with goals; the rules of AI crawlers in the AI page |
| 6 | Ask (the chat about the data); the words of "What happened" by an AI |
| 7 | Powers: WebAgent, WebMCP, A/B tests, feedback, the suggested llms.txt; availability |

Each phase keeps the rules of `plans/visits.md`: no cookies, no address kept, the domain checked, every text with `@(...)`, the components of Componentator.

## Progress

| Phase | Status |
| --- | --- |
| 3 | done: the four pages (Visits, Audience, Content, AI) with a sentence in every block; countries (Cloudflare or the time zone), sources with AI apps, `utm` campaigns, entries, exits, journeys, time and scroll per page, JavaScript errors; the counts of the last minute kept across a restart |
| 4 | done: the page Powers; redirects of 404 (suggested from the pages not found, kept visitors counted, loops refused) and notices (by pages and dates, seen and clicked, preview in the form); `GET /v/powers/` with ETag; MCP tools for both; the public routes of the websites no longer count as failed sign-ins |
| 5 | done: goals (a page, also for the past; a click or a form by CSS selector; data-goal and webmetrics.goal with a value), suggested from what the site sends; the AI rules of the site (robots.txt per crawler, Content-Signal, llms.txt, noai) with a robots.txt for each choice. The journeys were done in phase 3. Banners with goals: not done, a banner click cannot be tied to a later goal without storing something in the browser |
| 6 | done: Ask on every page (a chat with words and charts) and Explain with AI in What happened; the AI of the browser (switch in Settings) or any API compatible with OpenAI, with read-only tools for another period and the AI rules |
| 7 | done: A/B tests (with goals and 95 % confidence), "Was this page useful?", the suggested llms.txt, the availability, and a light WebAgent and WebMCP in /x-agent.min.js (no jComponent), loaded only by the sites that have them on |
