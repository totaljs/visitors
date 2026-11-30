// Visits: the websites (MAIN.db.sites) whose visits WebMetrics counts, the script for websites (x.js, served as
// /x.min.js), the public endpoint /v/ that it calls from their pages, and one page with the visits of each site.
// The counting is in definitions/visits.js of this plugin. Only the script: nothing to install on the server of a website.

exports.icon = 'ti ti-chart-line';
exports.name = '@(Visitors)';
exports.position = 1;
// The id "sites" stays: the users of the OpenPlatform keep it
exports.permissions = [{ id: 'sites', name: 'Visits' }];
exports.visible = user => user.sa || user.permissions.includes('sites');
exports.import = 'import.html';
exports.routes = [
	{ url: '/visitors/{id}/', html: 'detail' }
];

// The websites whose visits are counted
if (!MAIN.db.sites)
	MAIN.db.sites = {};

var REG_DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$|^localhost$/;

exports.install = function() {
	// From the pages of the websites: navigator.sendBeacon sends text/plain (no preflight), the answer is not read
	ROUTE('POST /v/ <8KB', collect);
	// The script for websites: the visits and the banners (x.js), one line on any website
	ROUTE('FILE /x.min.js', filescript);
};

// The script for websites (plugins/visitors/x.js) is minified once and kept in memory together with the address of this app.
// Other plugins add their own script after it (MAIN.xscripts: paths of files), so a website keeps one line.
var script = null;

MAIN.xscripts = MAIN.xscripts || [];

async function filescript($) {

	if (script) {
		$.binary(script, 'text/javascript');
		return;
	}

	var files = [PATH.plugins('visitors/x.js')].concat(MAIN.xscripts);
	var output = [];

	try {
		for (var file of files)
			output.push(await Total.Fs.promises.readFile(file, 'utf8'));
	} catch (e) {
		$.invalid(404);
		return;
	}

	script = Buffer.from(U.minify_js(output.join('\n').split('{0}').join(CONF.url || $.hostname())), 'utf8');
	$.binary(script, 'text/javascript');
}

// The address of the app can change in the settings
ON('configure', () => script = null);

function collect($) {
	var data = null;
	try {
		data = JSON.parse(($.payload || '').toString('utf8'));
	} catch (e) {}
	FUNC.visit(data, { ip: $.ip, ua: $.headers['user-agent'] || '', origin: $.headers.origin || '' });
	$.success();
}

// "www.Example.com, shop.example.com" → ['example.com', 'shop.example.com']
function domains(value) {
	var list = (value instanceof Array ? value : String(value || '').split(/[\s,;]+/)).map(item => String(item).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '')).filter(Boolean);
	return list.filter((item, index) => list.indexOf(item) === index);
}

// The visitors on a site now: the different visitors of the page views of the last 5 minutes. It reads the live list
// (the last 50 page views), so a site with more than 50 page views in 5 minutes shows fewer visitors than it has.
function online(site) {
	var from = Date.now() - 5 * 60000;
	var codes = new Set();
	for (var item of FUNC.visitslive(site)) {
		// The newest is first
		if (item.time <= from)
			break;
		codes.add(item.visitor);
	}
	return codes.size;
}

NEWACTION('Sites|browse', {
	name: 'List of sites',
	summary: 'Lists every website whose visits WebMetrics counts, with its id, name, domains, the page views and visitors of today, the same of yesterday until the same hour (yviews, yvisitors), "online" (the visitors of the last 5 minutes), the last 7 days by day (days: [day ms, views, visitors]), the source with the most visits in 7 days (source: { name, pct }) and the time of the last page view (last, ms).',
	route: true,
	mcp: true,
	permissions: 'sites',
	action: async function($) {
		var arr = [];
		for (var id in MAIN.db.sites) {
			var site = MAIN.db.sites[id];
			var sum = await FUNC.visitssummary(id);
			arr.push({ id: site.id, name: site.name, domains: site.domains, isdisabled: !!site.isdisabled, dtcreated: site.dtcreated, views: sum.views, visitors: sum.visitors, yviews: sum.yviews, yvisitors: sum.yvisitors, days: sum.days, source: sum.source, last: sum.last, lasthour: !!sum.lasthour, online: online(id) });
		}
		arr.quicksort('name');
		$.callback(arr);
	}
});

NEWACTION('Sites|read', {
	name: 'Read site',
	summary: 'Reads one website: its name and its domains.',
	route: true,
	mcp: true,
	permissions: 'sites',
	input: '*id:UID // The id of the site',
	action: function($, model) {
		var site = MAIN.db.sites[model.id];
		// The token of a site (of the server module of the enterprise version) is not shown
		if (site)
			$.callback(Object.assign({}, site, { token: undefined }));
		else
			$.invalid(404);
	}
});

NEWACTION('Sites|save', {
	name: 'Save site',
	summary: 'Adds a website (without "id") or updates the one with the "id". Its pages count their visits once they load the script /x.min.js of WebMetrics, only on the domains of the site (and their subdomains).',
	route: true,
	mcp: true,
	permissions: 'sites',
	input: 'id:UID // The id of the site to update (empty adds a new site)\n' +
		'name:String(80) // The name of the site\n' +
		'domains:String(1000) // The domains separated with ; or spaces: example.com; shop.example.com\n' +
		'isdisabled:Boolean // true stops counting its visits',
	action: function($, model) {
		// No domains in the request (an update of the name or the address only) keeps the domains of the site
		var list = model.domains ? domains(model.domains) : null;
		if (list) {
			var wrong = list.find(item => !REG_DOMAIN.test(item));
			if (wrong) {
				$.invalid('@(This is not a domain:) ' + wrong, 'domains');
				return;
			}
			// A domain belongs to one site only: the visits must have one owner
			for (var id in MAIN.db.sites) {
				var other = MAIN.db.sites[id];
				if (id !== model.id && (other.domains || []).some(item => list.includes(item))) {
					$.invalid('@(Another site has this domain:) ' + other.name, 'domains');
					return;
				}
			}
		}

		var site;
		if (model.id) {
			site = MAIN.db.sites[model.id];
			if (!site) {
				$.invalid(404);
				return;
			}
			model.name && (site.name = model.name);
			list && (site.domains = list);
			model.isdisabled != null && (site.isdisabled = model.isdisabled);
			site.dtupdated = NOW;
		} else {
			if (!model.name || !list || !list.length) {
				$.invalid(model.name ? '@(A new site needs a domain)' : '@(A new site needs a name)', model.name ? 'domains' : 'name');
				return;
			}
			site = { id: UID(), name: model.name, domains: list, isdisabled: !!model.isdisabled, dtcreated: NOW };
			MAIN.db.sites[site.id] = site;
		}

		MAIN.db.save();
		$.success(site.id);
	}
});

NEWACTION('Sites|remove', {
	name: 'Remove site',
	summary: 'Removes a website and the visits counted for it.',
	route: true,
	mcp: true,
	permissions: 'sites',
	input: '*id:UID // The id of the site',
	action: async function($, model) {
		if (!MAIN.db.sites[model.id]) {
			$.invalid(404);
			return;
		}
		delete MAIN.db.sites[model.id];
		MAIN.db.save();
		await NOSQL('visits').remove().where('site', model.id).promise($);
		$.success();
	}
});

NEWACTION('Visits|read', {
	name: 'Visits of a site',
	summary: 'The visits of a website in a period: page views, visitors (people, once a day), the average load time in ms, the change against the period before, a series for a chart, the pages, where the visits come from, the devices, the browsers, the languages, the visitors by country and where the visits come from.',
	route: true,
	mcp: true,
	permissions: 'sites',
	input: '*id:UID // The id of the site\n' +
		'range:{24h|7d|30d|12m} // The period (default: 7d)',
	action: async function($, model) {
		var site = MAIN.db.sites[model.id];
		if (!site) {
			$.invalid(404);
			return;
		}
		var output = await FUNC.visitsread(site.id, model.range || '7d');
		output.site = { id: site.id, name: site.name, domains: site.domains };
		output.range = model.range || '7d';
		// Today (UTC): page views, visits and visitors
		output.today = FUNC.visitstoday(site.id);
		$.callback(output);
	}
});

NEWACTION('Visits|year', {
	name: 'Visits of a year',
	summary: 'A year of a website by month: visits, visitors (once a day), page views, page views on desktop and on phones or tablets, where the visits came from in the year, and the years that have visits.',
	route: true,
	mcp: true,
	permissions: 'sites',
	input: '*id:UID // The id of the site\n' +
		'year:Number // The year (default: this year)',
	action: async function($, model) {
		if (!MAIN.db.sites[model.id]) {
			$.invalid(404);
			return;
		}
		$.callback(await FUNC.visitsyear(model.id, model.year));
	}
});

NEWACTION('Visits|live', {
	name: 'Visits now',
	summary: 'The last 50 page views of a website, the newest first (path, title, where it came from, device, browser, system, a code of the visitor that changes every day, whether it is a new visitor and where the visit came from). Kept in memory only.',
	route: true,
	mcp: true,
	permissions: 'sites',
	input: '*id:UID // The id of the site',
	action: function($, model) {
		if (!MAIN.db.sites[model.id]) {
			$.invalid(404);
			return;
		}
		$.callback(FUNC.visitslive(model.id));
	}
});
