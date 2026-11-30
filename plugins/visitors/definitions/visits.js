// The visits of the websites (MAIN.db.sites): the script /x.min.js (plugins/visitors/x.js) sends a page view of each page
// to POST /v/ (index.js of this plugin). Nothing about a person is kept: no cookie, no address. A visitor is counted once a day
// by a hash of a secret of the day, the address, the browser and the site; the secret lives only in memory and changes
// every day, so yesterday's hashes cannot be made again.
//
// The counts are kept by site and hour in the NoSQL database "visits", one document per hour:
// { id: 'SITE_HOUR', site, hour (ms), views, visitors, ms, msn, pages: { path: views }, titles: { path: title },
//   referrers: { host: views }, devices, browsers, languages, countries: { code: visitors }, sources: { kind: visits } }
// What came since the last write waits in memory (pending) and is added to the document every minute.
//
// Only what the script sees in the browser: no module and nothing to install on the server of the website.
//
// Extending the visits: a plugin listens to two events. Nothing here knows the plugin.
//
//   ON('visits_message', function(ctx))   every message of the script: ctx = { site, data, meta, url, host, path,
//                                         referrer, internal, now, acc (the document of the hour), count, ok }.
//                                         A page view (data.t 'v') with ctx.count = false is not counted as a view.
//                                         Another kind of message (not 'v') is the plugin's: ctx.ok = true.
//   ON('visits_read', function(ctx))      the visits read: ctx = { site, range, options, sum, before, docs, from, to,
//                                         output }; a plugin adds its part to ctx.output
//
// Shared with the rest of the plugin (index.js): FUNC.visit, FUNC.visitsread, FUNC.visitsyear, FUNC.visitstoday,
// FUNC.visitslive and FUNC.visitssummary. Everything else is local to this file.

var Crypto = Total.Crypto;

var HOUR = 3600000;
var DAY = 86400000;
var MAXKEYS = 300;

// What is kept in memory: the hours that are not written yet (pending), the secret and the visitors of the day,
// the counts of today, the live lists and the limits of the addresses
var state = { pending: {}, day: 0, salt: '', seen: {}, today: {}, live: {}, limits: {} };

function newday(now) {
	var day = Math.floor(now / DAY);
	if (state.day !== day) {
		state.day = day;
		state.salt = Crypto.randomBytes(32).toString('hex');
		state.seen = {};
		state.today = {};
	}
}

function empty(site, hour) {
	return { id: site + '_' + hour, site: site, hour: hour, views: 0, visitors: 0, ms: 0, msn: 0, pages: {}, titles: {}, referrers: {}, devices: {}, browsers: {}, languages: {}, countries: {}, sources: {} };
}

function inc(obj, key, count) {
	// "__proto__" cannot be a key of a plain object
	if (key == null || key === '' || key === '__proto__')
		return;
	// Only its own keys: a visitor can send "constructor" (utm_source), which every object inherits
	if (!Object.hasOwn(obj, key) && Object.keys(obj).length >= MAXKEYS)
		key = '(other)';
	obj[key] = (Object.hasOwn(obj, key) ? obj[key] : 0) + (count || 1);
}

// The titles of the pages that are counted by their path: the pages over the limit are counted together as "(other)"
// and keep no title, so the titles have the same limit as the pages
function titles(target, src) {
	for (var path in src) {
		if (Object.hasOwn(target.pages, path))
			target.titles[path] = src[path];
	}
}

// Adds the counts of src into target (both documents of one hour)
function add(target, src) {
	target.views += src.views || 0;
	target.visitors += src.visitors || 0;
	target.ms += src.ms || 0;
	target.msn += src.msn || 0;
	['pages', 'referrers', 'devices', 'browsers', 'languages', 'countries', 'sources'].forEach(function(key) {
		var from = src[key] || {};
		target[key] = target[key] || {};
		for (var name in from)
			inc(target[key], name, from[name]);
	});
	target.titles = target.titles || {};
	titles(target, src.titles || {});
	return target;
}

function pending(site, now) {
	var hour = Math.floor(now / HOUR) * HOUR;
	var key = site + '_' + hour;
	var doc = state.pending[key];
	return doc || (state.pending[key] = empty(site, hour));
}

// The device from the width of the screen, the browser from its name: nothing else of the browser is kept
function device(width) {
	width = +width || 0;
	return !width ? '' : width < 768 ? 'mobile' : width < 1100 ? 'tablet' : 'desktop';
}

function browser(ua) {
	ua = ua || '';
	return /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /SamsungBrowser\//.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
}

// Where a visit comes from: an advert (a link of a campaign that pays), a search engine, a social network, an AI app,
// another website, or nowhere (direct)
var SOURCES = [
	['ai', /(^|\.)(chatgpt\.com|chat\.openai\.com|openai\.com|claude\.ai|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|poe\.com|you\.com|phind\.com|chat\.mistral\.ai|chat\.deepseek\.com|meta\.ai|grok\.com)$/],
	['search', /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com|yahoo\.com|yandex\.[a-z]+|baidu\.com|ecosia\.org|qwant\.com|startpage\.com|search\.brave\.com|seznam\.cz|naver\.com)$/],
	['social', /(^|\.)(facebook\.com|fb\.com|instagram\.com|t\.co|twitter\.com|x\.com|linkedin\.com|lnkd\.in|reddit\.com|youtube\.com|youtu\.be|tiktok\.com|pinterest\.[a-z]+|telegram\.org|t\.me|whatsapp\.com|wa\.me|mastodon\.social|bsky\.app|threads\.net|news\.ycombinator\.com|discord\.com)$/]
];

// The apps of social networks, mail and messages open a link without saying where it comes from: the link says it
// itself with utm_source (and Facebook and Instagram mark theirs with a click id, sent as the name "facebook")
var NAMES = [
	['social', /^(facebook|fb|instagram|ig|twitter|x|linkedin|telegram|whatsapp|tiktok|youtube|pinterest|reddit|threads|mastodon|bluesky|discord|social)$/],
	['search', /^(google|bing|duckduckgo|yahoo|yandex|baidu|ecosia|qwant|brave)$/],
	['ai', /^(chatgpt|openai|claude|perplexity|gemini|copilot|mistral|deepseek)$/]
];

// host: the website before (empty: none); name: the utm_source of the link; ad: a link of an advert
function sourceof(host, ad, name) {
	if (ad)
		return 'ads';
	var i;
	for (i = 0; i < SOURCES.length; i++) {
		if (host && SOURCES[i][1].test(host))
			return SOURCES[i][0];
	}
	for (i = 0; i < NAMES.length; i++) {
		if (name && NAMES[i][1].test(name))
			return NAMES[i][0];
	}
	return host || name ? 'web' : 'direct';
}

// The system of the device, from the browser: only its name
function osof(ua) {
	ua = ua || '';
	return /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
}

function hostof(url) {
	try {
		return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
	} catch (e) {
		return '';
	}
}

// The site of an address: its host is one of the domains of a site, or a subdomain of one
function siteof(host) {
	host = (host || '').toLowerCase().replace(/^www\./, '');
	if (!host)
		return null;
	for (var id in MAIN.db.sites) {
		var site = MAIN.db.sites[id];
		if (site.isdisabled)
			continue;
		for (var domain of site.domains || []) {
			if (host === domain || host.endsWith('.' + domain))
				return site;
		}
	}
	return null;
}

// A limit per address and site: 120 messages a minute 
function limited(ip, site, now) {
	var key = ip + '_' + site;
	var item = state.limits[key];
	if (!item || item.expire < now)
		item = state.limits[key] = { count: 0, expire: now + 60000 };
	return ++item.count > 120;
}

// A message of the script: { t: 'v', u: address of the page, r, ti, l, w, ms, tz, ad, us }
FUNC.visit = function(data, meta) {

	if (!data || typeof data !== 'object' || typeof data.u !== 'string')
		return false;

	var url;
	try {
		url = new URL(data.u);
	} catch (e) {
		return false;
	}

	if (!/^https?:$/.test(url.protocol))
		return false;

	var host = url.hostname.toLowerCase();
	var site = siteof(host);
	if (!site)
		return false;

	// The request comes from a page of that site (a browser always sends Origin with sendBeacon and POST)
	if (meta.origin && hostof(meta.origin) !== host.replace(/^www\./, ''))
		return false;

	var now = Date.now();
	if (limited(meta.ip, site.id, now))
		return false;

	newday(now);

	var acc = pending(site.id, now);
	var host0 = host.replace(/^www\./, '');
	var path = (url.pathname || '/').substring(0, 200);
	var referrer = typeof data.r === 'string' ? hostof(data.r) : '';
	var ctx = { site: site, data: data, meta: meta, url: url, host: host0, path: path, referrer: referrer, internal: !!referrer && referrer === host0, now: now, acc: acc, count: true, ok: false };

	// Another kind of message: of a plugin
	if (data.t !== 'v') {
		EMIT('visits_message', ctx);
		return ctx.ok;
	}

	EMIT('visits_message', ctx);

	// Where the link says it comes from (utm_source), for the apps that send no website before
	var name = typeof data.us === 'string' ? data.us.toLowerCase().replace(/[^a-z0-9._-]/g, '').substring(0, 40) : '';

	// The website before: another host, also another website of the same site or of WebMetrics (only the same host
	// is the visit going on)
	if (!ctx.internal && (referrer || name))
		inc(acc.referrers, referrer || name);

	// A visit: the first page of the visitor, coming from outside the site (the script sends the referrer then)
	var source = data.r != null && !ctx.internal ? sourceof(referrer, !!data.ad, name) : '';
	source && inc(acc.sources, source);

	// A plugin said that this page view is not one (the redirect of a page that answered 404)
	if (!ctx.count)
		return true;

	acc.views++;
	inc(acc.pages, path);
	if (typeof data.ti === 'string' && data.ti && Object.hasOwn(acc.pages, path))
		acc.titles[path] = data.ti.substring(0, 120);

	var dev = device(data.w);
	var name = browser(meta.ua);
	inc(acc.devices, dev);
	inc(acc.browsers, name);
	inc(acc.languages, typeof data.l === 'string' ? data.l.substring(0, 2).toLowerCase().replace(/[^a-z]/g, '') : '');

	var ms = +data.ms;
	if (ms > 0 && ms < 120000) {
		acc.ms += Math.round(ms);
		acc.msn++;
	}

	// Once a day per visitor, without keeping anything that points to the person
	var hash = Crypto.createHash('sha256').update(state.salt + '|' + meta.ip + '|' + meta.ua + '|' + site.id).digest('hex');
	var seen = state.seen[site.id] || (state.seen[site.id] = new Set());
	var today = state.today[site.id] || (state.today[site.id] = { views: 0, visitors: 0, visits: 0 });
	today.views++;
	source && today.visits++;
	var isnew = !seen.has(hash);
	if (isnew) {
		seen.add(hash);
		acc.visitors++;
		today.visitors++;
		// The country of the visitor, once a day, from the time zone of the browser (timezones.js): no
		// address and no service, and nothing kept but the country
		var country = MAIN.timezones && typeof data.tz === 'string' && Object.hasOwn(MAIN.timezones, data.tz) ? MAIN.timezones[data.tz] : '';
		inc(acc.countries, country || '');
	}

	// The live list of the dashboard: the last 50 page views, in memory only. The visitor is a code of 5 letters of the
	// hash of the day (the same visitor today, another one tomorrow), never its address.
	var live = state.live[site.id] || (state.live[site.id] = []);
	live.unshift({ id: now + '_' + Math.random().toString(36).substring(2, 6), time: now, path: path, title: acc.titles[path] || '', referrer: referrer, device: dev, browser: name, os: osof(meta.ua), visitor: hash.substring(0, 5), isnew: isnew, source: source });
	live.length > 50 && live.pop();
	return true;
};

// Writes what came since the last time: added to the document of its hour, or a new document
var flushing = false;

async function flush() {
	if (flushing)
		return;
	flushing = true;
	var items = state.pending;
	state.pending = {};
	try {
		for (var key in items) {
			var item = items[key];
			var doc = await NOSQL('visits').read().where('id', item.id).promise();
			if (doc)
				await NOSQL('visits').modify(add(doc, item)).where('id', item.id).promise();
			else
				await NOSQL('visits').insert(item).promise();
			// Written: an error of a later document must not bring this one back (it would be counted twice)
			delete items[key];
		}
	} catch (e) {
		// Not written: back to the memory, for the next time
		for (var name in items)
			state.pending[name] = state.pending[name] ? add(items[name], state.pending[name]) : items[name];
	}
	flushing = false;
}

// A stop or a restart does not lose what is not written yet: kept in a file at once (the exit does not wait for the
// database), and added back when the app starts again
ON('exit', function() {
	if (Object.keys(state.pending).length) {
		try {
			Total.Fs.writeFileSync(PATH.databases('visits-pending.json'), JSON.stringify(state.pending));
		} catch (e) {}
	}
});

ON('ready', function() {
	var file = PATH.databases('visits-pending.json');
	try {
		var items = JSON.parse(Total.Fs.readFileSync(file, 'utf8'));
		Total.Fs.unlinkSync(file);
		for (var key in items)
			state.pending[key] = state.pending[key] ? add(items[key], state.pending[key]) : items[key];
	} catch (e) {}
});

ON('service', function(counter) {
	flush();
	// The limits of the last minutes are not needed any more
	if (counter % 10 === 0) {
		var now = Date.now();
		for (var key in state.limits) {
			if (state.limits[key].expire < now)
				delete state.limits[key];
		}
	}
});

// The ranges of the dashboard: the period, the size of a point of the chart, and the period before
var RANGES = { '24h': { length: DAY, step: HOUR }, '7d': { length: 7 * DAY, step: DAY }, '30d': { length: 30 * DAY, step: DAY }, '12m': { length: 365 * DAY, step: 30 * DAY } };

async function documents(site, from, to) {
	var docs = await NOSQL('visits').find().where('site', site).where('hour', '>=', from).where('hour', '<', to).promise();
	var map = {};
	for (var doc of docs)
		map[doc.id] = doc;
	// What is not written yet
	for (var key in state.pending) {
		var item = state.pending[key];
		if (item.site === site && item.hour >= from && item.hour < to)
			map[key] = map[key] ? add(JSON.parse(JSON.stringify(map[key])), item) : JSON.parse(JSON.stringify(item));
	}
	return Object.values(map);
}

function top(obj, count) {
	return Object.keys(obj).map(name => ({ name: name, value: obj[name] })).sort((a, b) => b.value - a.value).slice(0, count);
}

// The visits of a site in a range: totals, the chart, the hours (for the heatmap) and the lists.
// options go to the plugins (ON('visits_read')), which add their fields to the output.
FUNC.visitsread = async function(site, range, options) {
	var conf = RANGES[range] || RANGES['7d'];
	var now = Date.now();
	// Hours end with this hour; days with today (UTC), so each point of the chart is a whole day
	var to = conf.step === HOUR ? Math.floor(now / HOUR) * HOUR + HOUR : Math.floor(now / DAY) * DAY + DAY;
	var from = to - conf.length;
	var docs = await documents(site, from - conf.length, to);
	var sum = empty(site, from);
	var before = empty(site, from - conf.length);
	var points = {};
	var hours = [];

	for (var doc of docs) {
		if (doc.hour < from) {
			add(before, doc);
			continue;
		}
		add(sum, doc);
		hours.push([doc.hour, doc.views]);
		var point = from + Math.floor((doc.hour - from) / conf.step) * conf.step;
		var p = points[point] || (points[point] = [point, 0, 0]);
		p[1] += doc.views;
		p[2] += doc.visitors;
	}

	var series = [];
	for (var t = from; t < to; t += conf.step)
		series.push(points[t] || [t, 0, 0]);

	var output = {
		views: sum.views,
		visitors: sum.visitors,
		ms: sum.msn ? Math.round(sum.ms / sum.msn) : 0,
		series: series,
		hours: hours.sort((a, b) => a[0] - b[0]),
		pages: top(sum.pages, 200).map(item => ({ path: item.name, title: sum.titles[item.name] || '', views: item.value })),
		referrers: top(sum.referrers, 50),
		devices: top(sum.devices, 10),
		browsers: top(sum.browsers, 10),
		languages: top(sum.languages, 20),
		// The visits (a visitor arriving at the site) by where they come from
		sources: top(sum.sources, 10),
		visits: Object.values(sum.sources).reduce((n, value) => n + value, 0),
		countries: sum.countries,
		before: before.views || before.visitors ? { views: before.views, visitors: before.visitors, ms: before.msn ? Math.round(before.ms / before.msn) : 0 } : null
	};

	EMIT('visits_read', { site: site, range: range, options: options || {}, sum: sum, before: before, docs: docs, from: from, to: to, output: output });
	return output;
};

// A year of a site by month (UTC): visits, visitors, page views, page views on desktop and on phones and tablets, and
// where the visits came from in the year. years: the years that have visits, to choose one.
FUNC.visitsyear = async function(site, year) {
	var now = new Date();
	year = +year || now.getUTCFullYear();
	var from = Date.UTC(year, 0, 1);
	var to = Date.UTC(year + 1, 0, 1);
	var docs = await documents(site, from, to);
	var months = [];
	for (var m = 0; m < 12; m++)
		months.push({ month: m, visits: 0, visitors: 0, views: 0, desktop: 0, mobile: 0 });
	var sources = {};
	for (var doc of docs) {
		var item = months[new Date(doc.hour).getUTCMonth()];
		var devices = doc.devices || {};
		item.views += doc.views || 0;
		item.visitors += doc.visitors || 0;
		item.desktop += devices.desktop || 0;
		item.mobile += (devices.mobile || 0) + (devices.tablet || 0);
		for (var key in doc.sources || {}) {
			item.visits += doc.sources[key];
			sources[key] = (sources[key] || 0) + doc.sources[key];
		}
	}
	var first = await NOSQL('visits').read().where('site', site).sort('hour').promise();
	var since = first ? new Date(first.hour).getUTCFullYear() : now.getUTCFullYear();
	var years = [];
	for (var y = since; y <= now.getUTCFullYear(); y++)
		years.push(y);
	return { year: year, years: years, months: months, sources: top(sources, 10) };
};

FUNC.visitstoday = function(site) {
	newday(Date.now());
	return state.today[site] || { views: 0, visitors: 0, visits: 0 };
};

FUNC.visitslive = function(site) {
	return state.live[site] || [];
};


// The card of a site in the list: the last 7 days (UTC, today included) by day, today against yesterday at the same
// time, the source that brought the most visits in the 7 days and the time of the last page view. Read from the
// documents (with what is not written yet), so today survives a restart, unlike state.today.
FUNC.visitssummary = async function(site) {
	var now = Date.now();
	var today = Math.floor(now / DAY) * DAY;
	var from = today - 6 * DAY;
	var docs = await documents(site, from, today + DAY);
	// Yesterday until the same hour as now (whole hours, the documents are by hour)
	var until = today - DAY + (Math.floor(now / HOUR) * HOUR - today) + HOUR;
	var days = [];
	for (var i = 0; i < 7; i++)
		days.push([from + i * DAY, 0, 0]);
	var output = { days: days, views: 0, visitors: 0, yviews: 0, yvisitors: 0, source: null, last: 0 };
	var sources = {};
	var total = 0;
	for (var doc of docs) {
		var day = days[Math.floor((doc.hour - from) / DAY)];
		if (!day)
			continue;
		day[1] += doc.views || 0;
		day[2] += doc.visitors || 0;
		if (doc.hour >= today) {
			output.views += doc.views || 0;
			output.visitors += doc.visitors || 0;
		} else if (doc.hour >= today - DAY && doc.hour < until) {
			output.yviews += doc.views || 0;
			output.yvisitors += doc.visitors || 0;
		}
		for (var key in doc.sources || {}) {
			sources[key] = (sources[key] || 0) + doc.sources[key];
			total += doc.sources[key];
		}
		if (doc.views && doc.hour > output.last)
			output.last = doc.hour;
	}
	var best = top(sources, 1)[0];
	if (best)
		output.source = { name: best.name, pct: Math.round(100 * best.value / total) };
	// The live list knows the exact time; otherwise the hour of the last page view (approximate)
	var live = state.live[site];
	if (live && live.length)
		output.last = live[0].time;
	else if (output.last)
		output.lasthour = true;
	return output;
};
