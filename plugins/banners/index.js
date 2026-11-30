// Banners: advertising areas (MAIN.db.banners), their campaigns (the NoSQL database "campaigns") and the public
// endpoint /x/ that websites call to show a banner and to count views and clicks.

exports.icon = 'ti ti-game-board-alt';
exports.name = '@(Banners)';
exports.position = 9;
exports.permissions = [{ id: 'banners', name: 'Banners' }, { id: 'campaigns', name: 'Campaigns' }];
exports.visible = user => user.sa || user.permissions.includes('banners');
exports.import = 'import.html';
exports.routes = [
	{ url: '/banners/{id}/', html: 'detail' }
];

if (!MAIN.db.banners)
	MAIN.db.banners = {};

// The state of the plugin, kept in memory and rebuilt by refresh() every minute and after each change:
// the running campaigns by the id of their banner (with the views and clicks that are not saved yet)
var running = {};
// The banners that have a campaign with words (ignore or only): their campaigns are filtered by the page
var filtered = {};

var REG_SIZE = /^\d{1,4}x\d{1,4}$/;
var PICTURES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' };

// The API of the banners and the campaigns has no ROUTE() here: every action below declares "route: true", which
// registers it on the API endpoint under its id (e.g. "Banners|browse") for signed-in users with its permissions.
// "mcp: true" would make the same action a tool of the MCP server of Total.js 5 (CONF.$mcp), which is off: the plugin
// that signed in its callers is removed, and without it the MCP server runs every tool as an admin.
exports.install = function() {

	// Banners on websites (the script /x.min.js that shows them is in plugins/visitors)
	ROUTE('GET /x/', banner);

};

// ==================================
// Banners
// ==================================

NEWACTION('Banners|browse', {
	name: 'List of banners',
	summary: 'Lists every banner (an advertising area of the websites) with its id, name, size in px, target device, the number of running campaigns and the views of today.',
	route: true,
	mcp: true,
	permissions: 'banners',
	action: function($) {
		var arr = [];
		var banners = MAIN.db.banners;

		for (var key in banners) {
			var item = banners[key];
			arr.push(item);
		}

		arr.quicksort('dtcreated_desc');
		$.callback(arr);
	}
});

NEWACTION('Banners|read', {
	name: 'Read banner',
	summary: 'Reads one banner: its settings, "visitors" (views of today) and "stats" (the views of the last 7 days, index 0 is Sunday).',
	route: true,
	mcp: true,
	permissions: 'banners',
	input: '*id:UID // The id of the banner',
	action: function($, model) {
		var item = MAIN.db.banners[model.id];
		if (item)
			$.callback(item);
		else
			$.invalid(404);
	}
});

NEWACTION('Banners|save', {
	name: 'Save banner',
	summary: 'Creates a banner (without "id") or updates the banner with the "id". A new banner needs "name" and "size". Returns the id of the banner. The HTML snippet for websites is <div class="x" data-id="ID"></div> with the script /x.min.js of this app.',
	route: true,
	mcp: true,
	permissions: 'banners',
	input: 'id:UID // The id of the banner to update (empty creates a new banner)\n' +
		'name:String(80) // The name of the banner\n' +
		'note:String(200) // An internal note\n' +
		'size:String(9) // The size in px as WIDTHxHEIGHT (for example 300x250)\n' +
		'icon:String(40) // A Total.js icon (for example ti ti-game-board-alt)\n' +
		'color:String(30) // A color in HEX\n' +
		'device:{all|desktop|mobile} // The devices that show the banner (default: all)\n' +
		'isdisabled:Boolean // true hides the banner on the websites\n' +
		'roundedcorners:Boolean // true rounds the corners of the picture',
	action: function($, model) {
		var id = model.id;
		var item;

		if (model.size && !REG_SIZE.test(model.size)) {
			$.invalid('@(The size must be WIDTHxHEIGHT, for example 300x250)', 'size');
			return;
		}

		if (model.id) {
			item = MAIN.db.banners[model.id];
			if (!item) {
				$.invalid(404);
				return;
			}
		} else if (!model.name || !model.size) {
			$.invalid(model.name ? '@(A new banner needs a size)' : '@(A new banner needs a name)', model.name ? 'size' : 'name');
			return;
		}

		if (item) {
			item.dtupdated = NOW;
			delete model.id;

			// Only the fields that the caller sent (the MCP tools often send only the changed ones)
			for (var key in model) {
				if (model[key] != null && (key !== 'name' || model.name))
					item[key] = model[key];
			}

		} else {
			if (!model.device)
				model.device = 'all';
			if (!model.icon)
				model.icon = 'ti ti-game-board-alt';
			model.id = id = UID();
			model.visitors = 0;
			model.campaigns = 0;
			model.userid = $.user.id;
			model.dtcreated = NOW;
			model.stats = [0, 0, 0, 0, 0, 0, 0];
			MAIN.db.banners[model.id] = model;
		}

		$.success(id);

		EMIT('banners_refresh');
		MAIN.db.save();
	}
});

NEWACTION('Banners|remove', {
	name: 'Remove banner',
	summary: 'Removes a banner together with all its campaigns. It cannot be undone.',
	route: true,
	mcp: true,
	permissions: 'banners',
	input: '*id:UID // The id of the banner',
	action: function($, model) {
		if (MAIN.db.banners[model.id]) {
			delete MAIN.db.banners[model.id];
			DATA.remove('nosql/campaigns').where('bannerid', model.id);
			MAIN.db.save();
			EMIT('banners_refresh');
			$.success();
		} else
			$.invalid(404);
	}
});

NEWACTION('Banners|disable', {
	name: 'Enable or disable banner',
	summary: 'Shows ("enabled") or hides ("disabled") a banner on the websites. Without "state" it switches the current state.',
	route: true,
	mcp: true,
	permissions: 'banners',
	input: '*id:UID // The id of the banner\n' +
		'state:{enabled|disabled} // The new state (empty switches it)',
	action: function($, model) {
		var item = MAIN.db.banners[model.id];
		if (item) {
			item.isdisabled = model.state ? model.state === 'disabled' : !item.isdisabled;
			MAIN.db.save();
			EMIT('banners_refresh');
			$.success(item.isdisabled ? 'disabled' : 'enabled');
		} else
			$.invalid(404);
	}
});

// ==================================
// Campaigns
// ==================================

var CAMPAIGN_FIELDS = 'id:uid,dtbeg:Date,dtend:Date,bannerid,dtcreated:date,clicks:number,views:number,iscompleted:boolean,isdisabled:boolean,dtupdated:date,name:String,limit,count:number,customer,photo,url,note';

NEWACTION('Campaigns|browse', {
	name: 'List of campaigns',
	summary: 'Lists the campaigns of a banner (or of all banners without "id"), newest first, 12 per page. Every campaign has its views, clicks, limit, dates and the flags iscompleted (the limit is reached) and isdisabled (paused).',
	route: true,
	mcp: true,
	permissions: 'campaigns',
	query: 'q:String // Words in the name of the campaign\n' +
		'page:Number // The page (from 1)\n' +
		'limit:Number // Campaigns per page (at most 100)\n' +
		'sort:String // For example dtcreated_desc or views_desc',
	input: 'id:UID // The id of the banner (empty lists the campaigns of all banners)',
	action: async function($, model) {
		var builder = DATA.list('nosql/campaigns');

		if (model.id)
			builder.where('bannerid', model.id);

		builder.autoquery($.query, CAMPAIGN_FIELDS, 'dtcreated_desc', 100);

		if ($.query.q)
			builder.search('search', $.query.q.toSearch());

		$.callback(await builder.promise($));
	}
});

NEWACTION('Campaigns|read', {
	name: 'Read campaign',
	summary: 'Reads one campaign with its views and clicks (the counters of the last minute are added on the next minute).',
	route: true,
	mcp: true,
	permissions: 'campaigns',
	input: '*id:UID // The id of the campaign',
	action: async function($, model) {
		$.callback(await DATA.read('nosql/campaigns').id(model.id).error(404).promise($));
	}
});

NEWACTION('Campaigns|save', {
	name: 'Save campaign',
	summary: 'Creates a campaign in a banner (without "id") or updates the campaign with the "id". The campaign runs from "dtbeg" until its limit: a number of views or clicks ("count") or a date ("dtend"). "photo" is the address of the picture (Pictures_upload returns one) and should have the size of the banner. Returns the id of the campaign.',
	route: true,
	mcp: true,
	permissions: 'campaigns',
	input: 'id:UID // The id of the campaign to update (empty creates a new campaign)\n' +
		'*bannerid:UID // The id of the banner that shows the campaign\n' +
		'customer:String(50) // The name of the customer\n' +
		'*name:String(80) // The name of the campaign\n' +
		'note:String(200) // An internal note\n' +
		'*url:URL // The address opened by a click on the banner\n' +
		'*limit:{views|clicks|date} // What ends the campaign\n' +
		'count:Number // The number of views or clicks for the limits views and clicks\n' +
		'*photo:String // The address of the picture (https://... or /download/...)\n' +
		'ignore:String // Words separated by ; that skip the campaign on pages whose address or title contains one of them\n' +
		'only:String // Words separated by ; that show the campaign only on pages whose address or title contains one of them. Empty shows it on every page\n' +
		'isdisabled:Boolean // true pauses the campaign\n' +
		'*dtbeg:Date // The start of the campaign\n' +
		'dtend:Date // The end of the campaign for the limit date',
	action: async function($, model) {

		if (!MAIN.db.banners[model.bannerid]) {
			$.invalid('@(The banner does not exist)', 'bannerid');
			return;
		}

		if (model.limit === 'date') {
			if (!model.dtend) {
				$.invalid('@(The limit date needs an end date)', 'dtend');
				return;
			}
		} else {
			model.dtend = null;
			if (!model.count || model.count < 1) {
				$.invalid('@(The limits views and clicks need a count of 1 or more)', 'count');
				return;
			}
		}

		model.search = model.name.toSearch();

		if (model.id) {

			var response = await DATA.read('nosql/campaigns').fields('views,clicks').id(model.id).error(404).promise($);

			model.dtupdated = NOW;
			model.iscompleted = model.limit === 'views' ? response.views >= model.count : model.limit === 'clicks' ? response.clicks >= model.count : model.dtend < NOW;
			await DATA.modify('nosql/campaigns', model).id(model.id).promise($);

		} else {

			model.id = UID();
			model.views = 0;
			model.clicks = 0;
			model.userid = $.user.id;
			model.dtcreated = NOW;
			model.iscompleted = model.limit === 'date' ? model.dtend < NOW : false;

			await DATA.insert('nosql/campaigns', model).promise($);
		}

		EMIT('banners_refresh');
		$.success(model.id);
	}
});

NEWACTION('Campaigns|remove', {
	name: 'Remove campaign',
	summary: 'Removes a campaign with its stats. It cannot be undone.',
	route: true,
	mcp: true,
	permissions: 'campaigns',
	input: '*id:UID // The id of the campaign',
	action: async function($, model) {
		await DATA.remove('nosql/campaigns').id(model.id).error(404).promise($);
		EMIT('banners_refresh');
		$.success(model.id);
	}
});

NEWACTION('Campaigns|reset', {
	name: 'Reset campaign',
	summary: 'Sets the views and the clicks of a campaign to 0 so it runs again until its limit.',
	route: true,
	mcp: true,
	permissions: 'campaigns',
	input: '*id:UID // The id of the campaign',
	action: async function($, model) {
		await DATA.modify('nosql/campaigns', { clicks: 0, views: 0, iscompleted: false }).id(model.id).error(404).promise($);
		EMIT('banners_refresh');
		$.success(model.id);
	}
});

NEWACTION('Campaigns|disable', {
	name: 'Pause or start campaign',
	summary: 'Pauses ("paused") or starts again ("running") a campaign. Without "state" it switches the current state.',
	route: true,
	mcp: true,
	permissions: 'campaigns',
	input: '*id:UID // The id of the campaign\n' +
		'state:{running|paused} // The new state (empty switches it)',
	action: async function($, model) {
		var mod = {};

		if (model.state)
			mod.isdisabled = model.state === 'paused';
		else
			mod['!isdisabled'] = 1;

		await DATA.modify('nosql/campaigns', mod).id(model.id).error(404).promise($);
		EMIT('banners_refresh');
		$.success(model.id);
	}
});

// ==================================
// Pictures
// ==================================

// The interface uploads pictures through POST /upload/ (controllers/api.js); an AI sends them as a data URI
NEWACTION('Pictures|upload', {
	name: 'Upload picture',
	summary: 'Uploads the picture of a campaign (PNG, JPEG, GIF, WebP or SVG, 1 MB at most) and returns its "url" for the "photo" of Campaigns_save.',
	mcp: true,
	permissions: 'campaigns',
	input: '*name:String(100) // The file name (for example spring-sale.png)\n' +
		'*data:DataURI // The picture as a data URI (data:image/png;base64,...)',
	action: function($, model) {

		var data = model.data;
		var ext = data ? PICTURES[data.type] : null;

		if (!ext) {
			$.invalid('@(The picture must be PNG, JPEG, GIF, WebP or SVG)', 'data');
			return;
		}

		if (data.buffer.length > 1024 * 1024) {
			$.invalid('@(The picture is larger than 1 MB)', 'data');
			return;
		}

		var id = UID();
		var name = model.name.replace(/\.[0-9a-z]+$/i, '').max(60) + '.' + ext;

		FILESTORAGE('files').save(id, name, data.buffer, function(err, response) {
			if (err)
				$.invalid(err);
			else
				$.callback({ id: id, url: (CONF.url || '') + '/download/' + id + '.' + ext, width: response.width, height: response.height, size: response.size });
		});
	}
});

// ==================================
// Banners on websites
// ==================================


// A value of a header encoded by the script of websites (encodeURIComponent)
function decode(value) {
	try {
		return value ? decodeURIComponent(value) : '';
	} catch (e) {
		return '';
	}
}

// An address (http, https) as the URL parser writes it, or nothing
function address(value) {
	try {
		var url = new URL(String(value || ''));
		return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
	} catch (e) {
		return '';
	}
}

function banner($) {

	var arr = ($.query.id || '').split('-');
	var id = arr[0];
	// Only a banner of its own: an id such as "constructor" would read an inherited property
	var banner = Object.hasOwn(MAIN.db.banners, id) ? MAIN.db.banners[id] : null;
	var device = $.mobile ? 'mobile' : 'desktop';

	if (!banner || banner.isdisabled || (banner.device && banner.device !== 'all' && banner.device !== device)) {
		$.empty();
		return;
	}

	var campaigns = running[id] || EMPTYARRAY;

	// A click: id--campaignid (older links have the previous campaign in the middle)
	if (arr[2]) {

		var ad = campaigns.findItem('id', arr[2]);
		if (!ad) {
			$.empty();
			return;
		}

		var referrer = $.headers.referer || '';

		ad.clicks2++;
		// A plugin can count it on the page where the banner was (EMIT banners_click). Browsers send only the origin of
		// the page to another website, so the link of the banner carries its path (p)
		var clicked = referrer;
		if ($.query.p && referrer) {
			try {
				clicked = new URL(String($.query.p).substring(0, 200), referrer).href;
			} catch (e) {}
		}
		EMIT('banners_click', id, ad.id, clicked);

		// Only a whole address: any other text of the visitor in a header would stop the answer
		var origin = address($.query.origin) || address(referrer);
		if (origin)
			$.response.headers.referer = origin;

		// The campaign of the click, as the script of WebMetrics reads it on the website it opens: the website of the
		// banner, banner, the name of the campaign
		var source = '';
		try {
			source = new URL(referrer).hostname.replace(/^www\./, '');
		} catch (e) {}
		$.redirect(ad.url + (ad.url.indexOf('?') === -1 ? '?' : '&') + 'utm_source=' + encodeURIComponent(source || 'webmetrics') + '&utm_medium=banner&utm_campaign=' + encodeURIComponent((ad.name || ad.id).substring(0, 60)));
		return;
	}

	// The script of websites asks once for all containers of the banner on the page: count is their number and the
	// answer is a list. A script from before (in the cache of a browser) asks for each container without the count,
	// sends the page in headers and gets one object.
	var multi = $.query.count != null;
	var count = multi ? Math.min(Math.max(parseInt($.query.count) || 1, 1), 20) : 1;
	var previd = arr[1];

	// The page of the banner: its address (u) and title (t). They are written by the visitor.
	var page = String($.query.u || decode($.headers['x-href'])).substring(0, 500);
	var href = page.toLowerCase();
	var title = String($.query.t || decode($.headers['x-title'])).substring(0, 200).toLowerCase();

	banner.visitors += count;

	var list = filtered[id] ? [] : campaigns;

	// Campaigns with words: "ignore" skips the pages whose address or title contains one of them, "only" shows the
	// campaign only on the pages that contain one of them
	if (filtered[id]) {
		var has = word => (title && title.indexOf(word) !== -1) || (href && href.indexOf(word) !== -1);
		for (var a of campaigns) {
			if (a.ignore && (href || title) && a.ignore.some(has))
				continue;
			if (a.only && !a.only.some(has))
				continue;
			list.push(a);
		}
	}

	if (!list.length) {
		$.empty();
		return;
	}

	// The campaigns go round: the first one is the campaign after the previous one of the visitor (a random one
	// without it) and each next container gets the next campaign. A campaign repeats on a page only when the banner
	// has fewer campaigns than the page has containers.
	var index = previd ? list.findIndex('id', previd) : -1;
	var start = index === -1 ? Math.floor(Math.random() * list.length) : index + 1;

	var pagepath = '';
	try {
		pagepath = page ? new URL(page).pathname : '';
	} catch (e) {}

	var link = $.hostname('/x/') + '?id=' + id + '--';
	var style = 'display:block;max-width:100%;height:auto' + (banner.roundedcorners ? ';border-radius:5px' : '');
	var output = [];

	for (var i = 0; i < count; i++) {
		var item = list[(start + i) % list.length];
		item.views2++;
		// A plugin can count it on the page where it shows (EMIT banners_view)
		page && EMIT('banners_view', id, item.id, page);
		// A click: id--campaignid
		var url = link + item.id + (pagepath ? '&p=' + encodeURIComponent(pagepath) : '');
		var photo = item.photo && item.photo[0] === '/' ? $.hostname(item.photo) : item.photo;
		output.push({ id: item.id, device: banner.device, html: '<a href="{0}" target="_blank" rel="nofollow"><img src="{1}" alt="{2}" border="0" style="{3}" /></a>'.format(url, (photo || '').encode(), (item.name || '').encode(), style) });
	}

	$.json(multi ? output : output[0]);
}

function refresh() {

	// Saves stats
	for (var key in running) {
		for (var ad of running[key]) {
			if (ad.clicks2 || ad.views2) {
				var mod = { '+clicks': ad.clicks2, '+views': ad.views2 };
				if (ad.limit === 'clicks')
					mod.iscompleted = (ad.clicks + ad.clicks2) >= ad.count;
				else if (ad.limit === 'views')
					mod.iscompleted = (ad.views + ad.views2) >= ad.count;
				else if (ad.limit === 'date')
					mod.iscompleted = ad.dtend < NOW;
				DATA.modify('nosql/campaigns', mod).id(ad.id);
				ad.clicks2 = ad.views2 = 0;
			}
		}
	}

	// Refreshes ads
	DATA.find('nosql/campaigns').fields('id,bannerid,name,ignore,only,condition,limit,count,url,photo,clicks,views,dtend').query('doc.dtbeg<=NOW && !doc.iscompleted && !doc.isdisabled').callback(function(err, response) {

		running = {};
		filtered = {};

		for (var item of (response || EMPTYARRAY)) {

			// A campaign until a date ends without any view
			if (item.limit === 'date' && item.dtend && item.dtend < NOW)
				continue;

			item.clicks2 = 0;
			item.views2 = 0;
			item.ignore = item.ignore ? item.ignore.toLowerCase().split(/,|;/).trim().filter(Boolean) : null;

			if (item.ignore && item.ignore.length)
				filtered[item.bannerid] = true;
			else
				item.ignore = null;

			item.only = item.only ? item.only.toLowerCase().split(/,|;/).trim().filter(Boolean) : null;

			if (item.only && item.only.length)
				filtered[item.bannerid] = true;
			else
				item.only = null;

			if (running[item.bannerid])
				running[item.bannerid].push(item);
			else
				running[item.bannerid] = [item];
		}

		for (var key in MAIN.db.banners) {
			var banner = MAIN.db.banners[key];
			var arr = running[key];
			banner.campaigns = arr ? arr.length : 0;
		}

	});
}

ON('service', function() {

	// New day
	// Reset stats
	if (NOW.format('HH:mm') === '00:00') {
		var prevday = NOW.add('-1 hour').getDay();
		for (var key in MAIN.db.banners) {
			var banner = MAIN.db.banners[key];
			banner.stats[prevday] = banner.visitors || 0;
			banner.visitors = 0;
		}
	}

	refresh();
	MAIN.db.save();
});

ON('banners_refresh', refresh);
ON('ready', refresh);
