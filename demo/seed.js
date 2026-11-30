// The demo data of WebMetrics: a year of visits of a website, made up but coherent, so every page of the dashboard has
// something to show. Every visit is simulated (where it comes from, the pages it walks, the device, the speed) and
// summed by hour, exactly as the script of WebMetrics counts them.
//
//   node demo/seed.js           writes databases/memorize_data.json and databases/visits.nosql (only when they do not exist)
//   node demo/seed.js --force   writes them again, with the dates up to now (npm run demo)
//   node demo/seed.js --fill    keeps what is there (sites, banners, settings, visits) and adds the visits of the demo
//                               sites from their last hour up to now, with the views and clicks of the demo banner.
//                               A running app keeps its data in memory: restart it after the fill.
//
// The account (databases/memorize_account.json) is not touched: a new installation makes one and shows it on the
// sign-in page.

var Fs = require('fs');
var Path = require('path');

var DIR = Path.join(__dirname, '..', 'databases');
var FORCE = process.argv.includes('--force');
var FILL = process.argv.includes('--fill');
var HOUR = 3600000;
var DAY = 86400000;

if (!FORCE && !FILL && Fs.existsSync(Path.join(DIR, 'memorize_data.json'))) {
	console.log('databases/memorize_data.json exists. Run "node demo/seed.js --force" to replace the data with the demo, or "node demo/seed.js --fill" to add the visits up to now.');
	process.exit(0);
}

if (FILL && !Fs.existsSync(Path.join(DIR, 'memorize_data.json'))) {
	console.log('Nothing to fill: databases/memorize_data.json does not exist. Run "node demo/seed.js" first.');
	process.exit(0);
}

// The documents of a NoSQL database (a line that begins with "-" is a removed document)
function documents(name) {
	var file = Path.join(DIR, name);
	var output = [];
	if (Fs.existsSync(file)) {
		Fs.readFileSync(file, 'utf8').split('\n').forEach(function(line) {
			if (line[0] === '{') {
				try {
					output.push(JSON.parse(line));
				} catch (e) {}
			}
		});
	}
	return output;
}

// The same numbers every time: a small random generator with a seed
var seed = 20261123;
function random() {
	seed = (seed * 1664525 + 1013904223) % 4294967296;
	return seed / 4294967296;
}

function pick(list) {
	// [[value, weight], ...]
	var total = 0;
	for (var i = 0; i < list.length; i++)
		total += list[i][1];
	var r = random() * total;
	for (var j = 0; j < list.length; j++) {
		r -= list[j][1];
		if (r <= 0)
			return list[j][0];
	}
	return list[list.length - 1][0];
}

// A value around "avg" with a long tail (times, speeds)
function around(avg, spread) {
	var u = Math.max(1e-6, random());
	var v = random();
	var n = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
	return Math.max(0, avg * Math.exp(n * (spread || 0.45) - (spread || 0.45) * (spread || 0.45) / 2));
}

function inc(obj, key, count) {
	obj[key] = (obj[key] || 0) + (count == null ? 1 : count);
}

// ==================================
// The website: Demo Store, lamps made by hand
// ==================================

var STORE = 'Jb59a81cL61f';
var DOCS = 'Jb59a81dL60f';

// path, title, time on the page (s), scroll (%), LCP (ms)
var PAGES = {
	'/': ['Demo Store · Lamps made by hand in Valencia', 35, 55, 1800],
	'/shop/': ['Shop · Demo Store', 70, 62, 2100],
	'/shop/table-lamps/': ['Table lamps · Demo Store', 85, 66, 2300],
	'/shop/ceiling-lights/': ['Ceiling lights · Demo Store', 80, 61, 2600],
	'/shop/aurora-lamp/': ['Aurora lamp · Demo Store', 125, 78, 2900],
	'/shop/nordic-pendant/': ['Nordic pendant · Demo Store', 110, 74, 4300],
	'/shop/brass-desk-lamp/': ['Brass desk lamp · Demo Store', 95, 70, 2400],
	'/blog/': ['Blog · Demo Store', 40, 48, 1700],
	'/blog/how-to-light-a-living-room/': ['How to light a living room · Demo Store', 215, 83, 1900],
	'/blog/warm-or-cold-light/': ['Warm or cold light? · Demo Store', 175, 79, 1850],
	'/blog/led-bulbs-guide/': ['A guide to LED bulbs · Demo Store', 160, 72, 2000],
	'/about/': ['About us · Demo Store', 55, 71, 1500],
	'/contact/': ['Contact · Demo Store', 45, 76, 1400],
	'/shipping/': ['Shipping and returns · Demo Store', 70, 66, 1500],
	'/cart/': ['Cart · Demo Store', 60, 58, 2000],
	'/checkout/': ['Checkout · Demo Store', 95, 86, 2200],
	'/thanks/': ['Thank you for your order · Demo Store', 20, 90, 1300]
};

// Where people go from each page (the rest leave)
var NEXT = {
	'/': [['/shop/', 40], ['/shop/aurora-lamp/', 10], ['/blog/', 10], ['/about/', 6], ['/shop/table-lamps/', 8], ['/contact/', 4]],
	'/shop/': [['/shop/table-lamps/', 30], ['/shop/ceiling-lights/', 25], ['/shop/aurora-lamp/', 14], ['/shop/brass-desk-lamp/', 10], ['/shipping/', 5]],
	'/shop/table-lamps/': [['/shop/aurora-lamp/', 30], ['/shop/brass-desk-lamp/', 28], ['/cart/', 6]],
	'/shop/ceiling-lights/': [['/shop/nordic-pendant/', 45], ['/cart/', 5]],
	'/shop/aurora-lamp/': [['/cart/', 22], ['/shipping/', 8], ['/shop/', 12]],
	'/shop/nordic-pendant/': [['/cart/', 12], ['/shop/', 10]],
	'/shop/brass-desk-lamp/': [['/cart/', 18], ['/shop/', 10]],
	'/blog/': [['/blog/how-to-light-a-living-room/', 40], ['/blog/warm-or-cold-light/', 30], ['/blog/led-bulbs-guide/', 20]],
	'/blog/how-to-light-a-living-room/': [['/shop/ceiling-lights/', 22], ['/shop/', 14], ['/blog/warm-or-cold-light/', 12]],
	'/blog/warm-or-cold-light/': [['/shop/table-lamps/', 18], ['/blog/led-bulbs-guide/', 10]],
	'/blog/led-bulbs-guide/': [['/shop/', 15]],
	'/about/': [['/contact/', 25], ['/shop/', 30]],
	'/contact/': [],
	'/shipping/': [['/cart/', 15], ['/shop/', 20]],
	'/cart/': [['/checkout/', 62]],
	'/checkout/': [['/thanks/', 58]],
	'/thanks/': [['/', 8]]
};

var SOURCES = {
	search: { hosts: [['google.es', 45], ['google.com', 25], ['bing.com', 12], ['duckduckgo.com', 8], ['ecosia.org', 4], ['google.com.mx', 6]], land: [['/', 25], ['/shop/aurora-lamp/', 12], ['/shop/nordic-pendant/', 10], ['/blog/how-to-light-a-living-room/', 20], ['/blog/warm-or-cold-light/', 14], ['/blog/led-bulbs-guide/', 12], ['/shop/table-lamps/', 7]] },
	ai: { hosts: [['chatgpt.com', 55], ['perplexity.ai', 18], ['claude.ai', 12], ['gemini.google.com', 10], ['copilot.microsoft.com', 5]], land: [['/blog/how-to-light-a-living-room/', 30], ['/blog/warm-or-cold-light/', 25], ['/shop/aurora-lamp/', 20], ['/blog/led-bulbs-guide/', 15], ['/', 10]] },
	social: { hosts: [['instagram.com', 40], ['pinterest.com', 25], ['facebook.com', 12], ['x.com', 8], ['reddit.com', 8], ['linkedin.com', 7]], land: [['/shop/aurora-lamp/', 40], ['/', 25], ['/shop/nordic-pendant/', 20], ['/blog/how-to-light-a-living-room/', 15]] },
	web: { hosts: [['houzz.com', 30], ['apartmenttherapy.com', 25], ['dezeen.com', 15], ['designmilk.com', 15], ['etsy.com', 15]], land: [['/shop/aurora-lamp/', 35], ['/', 35], ['/about/', 10], ['/shop/brass-desk-lamp/', 20]] },
	direct: { hosts: [['', 1]], land: [['/', 70], ['/shop/', 15], ['/cart/', 5], ['/contact/', 10]] }
};

// Where the visitors are, and the language of their browser
var COUNTRIES = [['ES', 44], ['MX', 10], ['US', 9], ['AR', 6], ['DE', 6], ['FR', 5], ['GB', 5], ['CO', 4], ['IT', 3], ['CL', 3], ['PT', 2], ['NL', 2], ['SK', 1]];
var LANGUAGES = { ES: 'es', MX: 'es', AR: 'es', CO: 'es', CL: 'es', US: 'en', GB: 'en', DE: 'de', FR: 'fr', IT: 'it', PT: 'pt', NL: 'nl', SK: 'sk' };
var BROWSERS = { mobile: [['Chrome', 52], ['Safari', 38], ['Samsung Internet', 7], ['Firefox', 3]], desktop: [['Chrome', 58], ['Safari', 16], ['Edge', 14], ['Firefox', 10], ['Opera', 2]], tablet: [['Safari', 60], ['Chrome', 40]] };

function empty(site, hour) {
	return { id: site + '_' + hour, site: site, hour: hour, views: 0, visitors: 0, ms: 0, msn: 0, pages: {}, titles: {}, referrers: {}, devices: {}, browsers: {}, languages: {}, countries: {}, sources: {} };
}

// A banner of WebMetrics on the blog of Demo Store, with two campaigns
var BANNER = 'Jb5MJK1cl61f';
var CAMPAIGN_SPRING = 'Jb5MJK1dl60f';
var CAMPAIGN_AURORA = 'Jb5MJK1el61f';
// The views and clicks of each campaign, for their totals
var seen = {};
var clicked = {};

var now = Date.now();
var thisHour = Math.floor(now / HOUR) * HOUR;
var START = thisHour - 365 * DAY;

// --fill: what is stored, and the last hour of each site
var stored = FILL ? JSON.parse(Fs.readFileSync(Path.join(DIR, 'memorize_data.json'), 'utf8')) : null;
var storedvisits = FILL ? documents('visits.nosql') : [];
var last = {};

storedvisits.forEach(function(doc) {
	if (!last[doc.site] || last[doc.site] < doc.hour)
		last[doc.site] = doc.hour;
});

// The first hour to make for a site: the whole year, or (--fill) the hour after its last one. A site that is not stored
// gets nothing.
function from(site) {
	if (!FILL)
		return START;
	if (!stored.sites || !stored.sites[site])
		return thisHour + HOUR;
	return last[site] ? last[site] + HOUR : START;
}

// One visit: where it comes from and the pages it walks
function visit(acc, t, campaign, shift) {
	var age = (thisHour - t) / (365 * DAY);
	// AI apps send more and more visits during the year
	var source = campaign === 'newsletter' ? 'direct' : campaign === 'instagram' ? 'social' : campaign === 'ads' ? 'search' : campaign === 'banner' ? 'web' : pick([['search', 38], ['direct', 24], ['social', 13], ['web', 14], ['ai', 3 + 10 * (1 - age)]]);
	var conf = SOURCES[source];
	var host = campaign === 'banner' ? 'docs.example.com' : pick(conf.hosts);
	var country = pick(COUNTRIES);
	var dev = pick([['mobile', 58], ['desktop', 36], ['tablet', 6]]);
	var page = campaign === 'banner' ? '/shop/ceiling-lights/' : campaign === 'newsletter' ? pick([['/shop/ceiling-lights/', 60], ['/', 40]]) : campaign === 'instagram' ? '/shop/aurora-lamp/' : pick(conf.land);

	// A new visitor of the day (the others came back), with its country
	if (random() < 0.86) {
		acc.visitors++;
		inc(acc.countries, country);
	}
	host && inc(acc.referrers, host);
	// Where the visit comes from: the links of the adverts and of the banner are adverts
	inc(acc.sources, campaign === 'ads' || campaign === 'banner' ? 'ads' : source);
	var browser = pick(BROWSERS[dev]);
	var language = LANGUAGES[country];
	var steps = 0;

	while (page && steps < 12) {
		steps++;
		var info = PAGES[page];
		acc.views++;
		inc(acc.pages, page);
		acc.titles[page] = info[0];
		inc(acc.devices, dev);
		inc(acc.browsers, browser);
		inc(acc.languages, language);

		// Speed: phones are slower; the Nordic pendant has a heavy picture
		var slow = (dev === 'mobile' ? 1.25 : 1) * (shift || 1);
		acc.ms += Math.round(around(info[3] * 0.9 * slow, 0.3));
		acc.msn++;

		// The banner of the blog (the last 35 days): the spring sale gets more clicks than the Aurora lamp, and the
		// living room guide more than the others
		if (page.indexOf('/blog/') === 0 && acc.hour > thisHour - 35 * DAY) {
			var spring = random() < 0.5;
			var cid = spring ? CAMPAIGN_SPRING : CAMPAIGN_AURORA;
			inc(seen, cid);
			random() < (spring ? 0.031 : 0.017) * (page === '/blog/how-to-light-a-living-room/' ? 1.5 : 1) && inc(clicked, cid);
		}

		var next = NEXT[page];
		var go = next.length ? pick(next.concat([['', 100 - next.reduce((n, item) => n + item[1], 0)]])) : '';
		page = go;
	}
}

// ==================================
// The hours of a year
// ==================================

var docs = [];
var HOURLY = 35 * DAY;
// Before the last 35 days: one document a day, at an hour that changes (the visits of the whole day)
var dayhour = {};

for (var t = from(STORE); t <= thisHour; t += HOUR) {

	var date = new Date(t);
	var hourly = t > thisHour - HOURLY;
	var h = date.getHours();
	if (!hourly) {
		var dkey = Math.floor(t / DAY);
		dayhour[dkey] == null && (dayhour[dkey] = 9 + Math.floor(random() * 12));
		if (h !== dayhour[dkey])
			continue;
	}

	var age = (thisHour - t) / (365 * DAY);
	var weekday = date.getDay();
	// A day: quiet at night, a peak at midday and in the evening; fewer visits on Saturday
	var curve = [0.15, 0.08, 0.05, 0.04, 0.04, 0.08, 0.2, 0.45, 0.7, 0.85, 0.95, 1, 1, 0.9, 0.8, 0.8, 0.85, 0.9, 1, 1.05, 1, 0.8, 0.55, 0.3][h];
	var growth = 0.55 + 0.45 * (1 - age);
	var week = weekday === 6 ? 0.75 : weekday === 0 ? 0.9 : 1;
	var visits = 62 * (hourly ? curve : 13.5) * growth * week * around(1, 0.15);

	var acc = empty(STORE, t);
	var days = Math.floor((thisHour - t) / DAY);

	// The newsletter of the spring sale 5 days ago, in the morning
	var campaign = null;
	if (days === 5 && h >= 9 && h <= 13) {
		visits *= 2.6;
		campaign = 'newsletter';
	}

	// The website was slow and nearly down 12 days ago from 14:00 to 15:00
	var down = days === 12 && h === 14;
	down && (visits *= 0.15);

	for (var v = Math.round(visits); v > 0; v--) {
		var c = campaign && random() < 0.7 ? campaign : random() < 0.012 ? 'instagram' : random() < 0.02 ? 'ads' : t > thisHour - 35 * DAY && random() < 0.01 ? 'banner' : null;
		visit(acc, t, c, down ? 3 : 1);
	}

	docs.push(acc);
}

// A second, smaller website: one document a day
for (var d = FILL && last[DOCS] && from(DOCS) <= thisHour ? last[DOCS] + DAY : from(DOCS); d <= thisHour; d += DAY) {
	var small = empty(DOCS, Math.floor(d / DAY) * DAY + 11 * HOUR);
	// The document of today exists from 11:00 UTC
	if (small.hour > thisHour)
		break;
	var count = Math.round(around(40 + 30 * (1 - (thisHour - d) / (365 * DAY)), 0.2));
	small.views = count * 2;
	small.visitors = count;
	small.pages = { '/': count, '/docs/getting-started/': Math.round(count * 0.6), '/docs/api/': Math.round(count * 0.4) };
	small.titles = { '/': 'Demo Docs', '/docs/getting-started/': 'Getting started · Demo Docs', '/docs/api/': 'API · Demo Docs' };
	small.referrers = { 'google.com': Math.round(count * 0.6), 'chatgpt.com': Math.round(count * 0.1) };
	small.devices = { desktop: Math.round(count * 1.6), mobile: Math.round(count * 0.4) };
	small.browsers = { Chrome: Math.round(count * 1.4), Firefox: Math.round(count * 0.6) };
	small.languages = { en: count * 2 };
	small.sources = { search: Math.round(count * 0.6), direct: Math.round(count * 0.3), ai: Math.round(count * 0.1) };
	small.countries = { US: Math.round(count * 0.4), DE: Math.round(count * 0.2), ES: Math.round(count * 0.2), GB: Math.round(count * 0.2) };
	docs.push(small);
}

// ==================================
// --fill: adds to what is stored
// ==================================

if (FILL) {

	// The other stored sites (not of the demo) go on as they were: the pages, titles, devices, browsers, languages,
	// countries and sources of their stored visits, in the same shares, every hour from their last one up to now
	var CURVE = [0.15, 0.08, 0.05, 0.04, 0.04, 0.08, 0.2, 0.45, 0.7, 0.85, 0.95, 1, 1, 0.9, 0.8, 0.8, 0.85, 0.9, 1, 1.05, 1, 0.8, 0.55, 0.3];

	Object.keys(stored.sites || {}).forEach(function(id) {

		if (id === STORE || id === DOCS)
			return;

		var sum = { pages: {}, titles: {}, devices: {}, browsers: {}, languages: {}, countries: {}, sources: {} };

		storedvisits.forEach(function(doc) {
			if (doc.site !== id)
				return;
			for (var field in sum) {
				for (var key in doc[field] || {}) {
					if (field === 'titles')
						sum.titles[key] = doc.titles[key];
					else if (key)
						inc(sum[field], key, doc[field][key]);
				}
			}
		});

		// The shares of a field, or the ones of a site without any visit yet
		var shares = function(field, def) {
			var list = Object.keys(sum[field]).map(key => [key, sum[field][key]]);
			return list.length ? list : def;
		};

		var pages = shares('pages', [['/', 1]]);
		var devices = shares('devices', [['mobile', 55], ['desktop', 40], ['tablet', 5]]);
		var browsers = shares('browsers', BROWSERS.desktop);
		var languages = shares('languages', [['en', 1]]);
		var countries = shares('countries', COUNTRIES);
		var sources = shares('sources', [['search', 45], ['direct', 30], ['social', 10], ['web', 10], ['ai', 5]]);

		for (var t = from(id); t <= thisHour; t += HOUR) {

			var acc = empty(id, t);

			for (var v = Math.round(14 * CURVE[new Date(t).getHours()] * around(1, 0.25)); v > 0; v--) {

				var source = pick(sources);
				var dev = pick(devices);
				var browser = pick(browsers);
				var language = pick(languages);

				if (random() < 0.86) {
					acc.visitors++;
					inc(acc.countries, pick(countries));
				}

				inc(acc.sources, source);
				SOURCES[source] && source !== 'direct' && inc(acc.referrers, pick(SOURCES[source].hosts));

				// One to three pages
				for (var steps = 1 + Math.floor(random() * random() * 3); steps > 0; steps--) {
					var page = pick(pages);
					acc.views++;
					inc(acc.pages, page);
					sum.titles[page] && (acc.titles[page] = sum.titles[page]);
					inc(acc.devices, dev);
					inc(acc.browsers, browser);
					inc(acc.languages, language);
					acc.ms += Math.round(around(dev === 'mobile' ? 2300 : 1800, 0.3));
					acc.msn++;
				}
			}

			acc.views && docs.push(acc);
		}
	});

	// The banner shows on every page of the blog: its views of the last 7 days (by the day of the week, as the app
	// keeps them) and of today are the page views of the blog
	var midnight = new Date(now);
	midnight.setHours(0, 0, 0, 0);
	midnight = midnight.getTime();

	var stats = [0, 0, 0, 0, 0, 0, 0];
	var today = 0;

	storedvisits.concat(docs).forEach(function(doc) {
		if (doc.site !== STORE || doc.hour < midnight - 7 * DAY)
			return;
		var count = 0;
		for (var path in doc.pages) {
			if (path.indexOf('/blog/') === 0)
				count += doc.pages[path];
		}
		if (doc.hour >= midnight)
			today += count;
		else
			stats[new Date(doc.hour).getDay()] += count;
	});

	var banner = stored.banners ? stored.banners[BANNER] : null;
	if (banner) {
		banner.stats = stats;
		banner.visitors = today;
		Fs.writeFileSync(Path.join(DIR, 'memorize_data.json'), JSON.stringify(stored, null, '\t'));
	}

	// The campaigns keep everything and get the new views and clicks
	var file = Path.join(DIR, 'campaigns.nosql');
	if (Fs.existsSync(file)) {
		var lines = Fs.readFileSync(file, 'utf8').split('\n').map(function(line) {
			if (line[0] !== '{')
				return line;
			try {
				var item = JSON.parse(line);
				if (!seen[item.id])
					return line;
				item.views = (item.views || 0) + seen[item.id];
				item.clicks = (item.clicks || 0) + (clicked[item.id] || 0);
				return JSON.stringify(item);
			} catch (e) {
				return line;
			}
		});
		Fs.writeFileSync(file, lines.join('\n'));
	}

	docs.length && Fs.appendFileSync(Path.join(DIR, 'visits.nosql'), docs.map(doc => JSON.stringify(doc)).join('\n') + '\n');

	var added = docs.reduce((n, doc) => n + doc.views, 0);
	var bannerviews = Object.keys(seen).reduce((n, key) => n + seen[key], 0);
	var bannerclicks = Object.keys(clicked).reduce((n, key) => n + clicked[key], 0);
	console.log('Demo data added: ' + docs.length + ' documents, ' + added + ' page views, ' + bannerviews + ' views and ' + bannerclicks + ' clicks of the banner, up to ' + new Date(thisHour).toISOString().substring(0, 13) + ':00. Restart the app to see them.');
	process.exit(0);
}

// ==================================
// The sites
// ==================================

var created = new Date(START);
var sites = {};
sites[STORE] = { id: STORE, name: 'Demo Store', domains: ['shop.example.com', 'localhost'], isdisabled: false, dtcreated: created };
sites[DOCS] = { id: DOCS, name: 'Demo Docs', domains: ['docs.example.com'], isdisabled: false, dtcreated: created };

var banners = {};
banners[BANNER] = { id: BANNER, name: 'Blog sidebar', note: 'Next to the articles of the blog', size: '300x250', icon: 'ti ti-game-board-alt', color: '#B45309', device: 'all', isdisabled: false, roundedcorners: true, visitors: 0, campaigns: 2, userid: 'admin', dtcreated: new Date(now - 40 * DAY), stats: [0, 0, 0, 0, 0, 0, 0] };

// A picture for a campaign: an SVG with its text, so the demo needs no file
function picture(text, color) {
	return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="250"><rect width="300" height="250" rx="12" fill="' + color + '"/><text x="150" y="120" font-family="system-ui,sans-serif" font-size="24" font-weight="700" fill="#fff" text-anchor="middle">' + text + '</text><text x="150" y="160" font-family="system-ui,sans-serif" font-size="15" fill="#fff" text-anchor="middle">Demo Store</text></svg>');
}

var campaigns = [
	{ id: CAMPAIGN_SPRING, bannerid: BANNER, name: 'Spring sale', dtbeg: new Date(now - 35 * DAY), dtend: null, dtcreated: new Date(now - 35 * DAY), limit: 'views', count: 100000, views: 0, clicks: 0, iscompleted: false, isdisabled: false, url: 'http://localhost:8133/shop/ceiling-lights/', photo: picture('15 % off ceiling lights', '#B45309'), customer: 'Demo Store', note: '' },
	{ id: CAMPAIGN_AURORA, bannerid: BANNER, name: 'Aurora lamp', dtbeg: new Date(now - 35 * DAY), dtend: null, dtcreated: new Date(now - 35 * DAY), limit: 'views', count: 100000, views: 0, clicks: 0, iscompleted: false, isdisabled: false, url: 'http://localhost:8133/shop/aurora-lamp/', photo: picture('The Aurora lamp', '#1D4ED8'), customer: 'Demo Store', note: '' }
];

var data = {
	config: { name: 'WebMetrics', op: false },
	banners: banners,
	sites: sites
};

Fs.mkdirSync(DIR, { recursive: true });
Fs.writeFileSync(Path.join(DIR, 'memorize_data.json'), JSON.stringify(data, null, '\t'));
Fs.writeFileSync(Path.join(DIR, 'visits.nosql'), docs.map(doc => JSON.stringify(doc)).join('\n') + '\n');
// The totals of the campaigns: what the visits of the blog saw and clicked
campaigns.forEach(function(item) {
	item.views = seen[item.id] || 0;
	item.clicks = clicked[item.id] || 0;
});
// The words of the search of the campaigns, as Campaigns|save writes them (String.toSearch() of Total.js): without
// diacritics and other characters, lower case, "y" as "i" and no letter twice in a row
function tosearch(value) {
	var str = String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z\d\s:]/g, '').trim().toLowerCase();
	var buf = [];
	var prev = '';
	for (var c of str) {
		c === 'y' && (c = 'i');
		if (c !== prev)
			buf.push(c);
		prev = c;
	}
	return buf.join('');
}

campaigns.forEach(item => item.search = tosearch(item.name));
Fs.writeFileSync(Path.join(DIR, 'campaigns.nosql'), campaigns.map(item => JSON.stringify(item)).join('\n') + '\n');

var views = docs.filter(doc => doc.site === STORE).reduce((n, doc) => n + doc.views, 0);
console.log('Demo data: ' + docs.length + ' documents, ' + views + ' page views of Demo Store in a year, up to ' + new Date(thisHour).toISOString().substring(0, 13) + ':00.');
