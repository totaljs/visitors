(function() {

	var W = window;
	var D = document;
	var N = navigator;
	var BASE = '{0}';

	// Banners: the containers <div class="x" data-id="BANNER_ID"></div> get a picture of a running campaign
	W.webmetricsrefresh = function() {
		var ls = null;

		// A browser can refuse the storage (private mode, blocked cookies)
		try {
			ls = W.localStorage;
		} catch (e) {}

		// One request for all containers of a banner: the answer is a list of campaigns, one for each container. The
		// campaigns differ while the banner has enough of them. The request has no header of its own, so a browser
		// sends it to another domain without a preflight (OPTIONS).
		var load = function(id, items) {

			var aid = '';

			try {
				aid = (ls && ls.getItem('a_' + id)) || '';
			} catch (e) {}

			var req = new XMLHttpRequest();

			req.addEventListener('load', function() {

				var data = null;

				try {
					data = req.responseText ? JSON.parse(req.responseText) : null;
				} catch (e) {}

				if (!(data instanceof Array))
					return;

				for (var i = 0; i < items.length && i < data.length; i++)
					items[i].innerHTML = data[i].html;

				// The next page continues after the last campaign of this one
				try {
					data.length && ls && ls.setItem('a_' + id, data[data.length - 1].id);
				} catch (e) {}
			});

			req.open('GET', BASE + '/x/?id=' + encodeURIComponent(id + '-' + aid) + '&count=' + items.length + '&u=' + encodeURIComponent(location.href.substring(0, 500)) + '&t=' + encodeURIComponent(D.title.substring(0, 200)));
			req.send();
		};

		var arr = D.querySelectorAll('.x');
		var groups = {};

		for (var i = 0; i < arr.length; i++) {
			var id = arr[i].getAttribute('data-id');
			if (id) {
				if (groups[id])
					groups[id].push(arr[i]);
				else
					groups[id] = [arr[i]];
			}
		}

		for (var key in groups)
			load(key, groups[key]);
	};
	setTimeout(W.webmetricsrefresh, 50);

	// Visits: a page view of each page, without cookies and without anything stored in the browser.
	// WebMetrics counts only the domains of its sites. Robots that drive a browser (navigator.webdriver) are not counted.
	if (!W.JSON)
		return;

	var robot = !!N.webdriver;

	var send = function(data) {
		if (robot)
			return;
		data.u = location.href;
		var body = JSON.stringify(data);
		try {
			if (N.sendBeacon && N.sendBeacon(BASE + '/v/', body))
				return;
		} catch (e) {}
		try {
			var req = new XMLHttpRequest();
			req.open('POST', BASE + '/v/');
			req.setRequestHeader('Content-Type', 'text/plain');
			req.send(body);
		} catch (e) {}
	};

	// The scripts of plugins (MAIN.xscripts) come after this one, in the same file:
	//   webmetrics.send(data)          a message to WebMetrics (counted by the plugin on the server)
	//   webmetrics.on('view', fn)      fn(data, { first, previous }) before a page view goes: it can add to data
	//   webmetrics.on('leave', fn)     fn(data) before the page is left: it adds what it measured
	//   webmetrics.hold()              the page view waits until the returned function is called (2 seconds at most)
	//   webmetrics.stop()              nothing more is counted on this page (it goes to another address)
	var hooks = { view: [], leave: [] };
	var holds = 0;
	var waiting = false;
	var leaving = false;
	var wm = W.webmetrics = W.webmetrics || {};
	wm.send = send;
	wm.on = function(name, fn) {
		hooks[name] && hooks[name].push(fn);
	};
	wm.hold = function() {
		holds++;
		var done = false;
		var release = function() {
			if (done)
				return;
			done = true;
			holds--;
			if (!holds && waiting) {
				waiting = false;
				view();
			}
		};
		setTimeout(release, 2000);
		return release;
	};
	wm.stop = function() {
		leaving = true;
	};

	var last = '';
	var lastpath = '';
	var sent = false;

	var view = function() {
		if (holds) {
			waiting = true;
			return;
		}
		var path = location.pathname + location.search;
		if (leaving || path === last)
			return;
		var first = !last;
		// The page before is left, then a new page (single page apps change the address without loading)
		first || flush();
		var previous = lastpath;
		last = path;
		lastpath = location.pathname;
		sent = false;
		var data = { t: 'v', ti: D.title, l: N.language || '', w: W.screen ? W.screen.width : 0 };
		if (first) {
			data.r = D.referrer || '';
			// A link of an advert: the click ids of the ad networks, or a paid medium of the campaign
			var query = location.search;
			(/[?&](gclid|gbraid|wbraid|msclkid|ttclid|twclid|li_fat_id)=/.test(query) || /[?&]utm_medium=(cpc|ppc|paid[^&]*|ads?|display|banner|cpm)(&|$)/i.test(query)) && (data.ad = 1);
			// Where the link says it comes from: the apps of social networks and messages send no website before.
			// Facebook and Instagram mark every link of theirs with a click id.
			var source = /[?&]utm_source=([^&#]*)/i.exec(query);
			if (source) {
				try {
					data.us = decodeURIComponent(source[1].replace(/\+/g, ' ')).substring(0, 40);
				} catch (e) {}
			} else if (/[?&]fbclid=/.test(query))
				data.us = 'facebook';
			else if (/[?&]igshid=/.test(query))
				data.us = 'instagram';
			// The time zone gives the country of the visitor (WebMetrics keeps only the country)
			try {
				data.tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
			} catch (e) {}
			var nav = W.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
			// The time the page took to load
			nav && (data.ms = Math.round(nav.loadEventEnd || nav.duration || 0));
		}
		hooks.view.forEach(function(fn) {
			fn(data, { first: first, previous: previous });
		});
		send(data);
	};

	// A page is left (another page, another website, another tab, or closed): the scripts of plugins can send what
	// they measured on it (webmetrics.on('leave')). The visits themselves send nothing here.
	var flush = function() {
		if (sent || !lastpath)
			return;
		var data = { t: 'w', path: lastpath };
		hooks.leave.forEach(function(fn) {
			fn(data);
		});
		sent = true;
		Object.keys(data).length > 2 && send(data);
	};

	W.addEventListener('pagehide', flush);
	D.addEventListener('visibilitychange', function() {
		D.visibilityState === 'hidden' && flush();
	});

	// Single page apps: a new address without a new page is a new page view
	['pushState', 'replaceState'].forEach(function(name) {
		var fn = history[name];
		history[name] = function() {
			var output = fn.apply(this, arguments);
			setTimeout(view, 0);
			return output;
		};
	});
	W.addEventListener('popstate', view);

	if (D.readyState === 'complete')
		setTimeout(view, 0);
	else
		W.addEventListener('load', function() {
			setTimeout(view, 0);
		});

})();
