// The counting of the visits (plugins/visitors/definitions/visits.js) in a sandbox: a NoSQL database in memory, no server.
// Run: node --test tests/

const Test = require('node:test');
const Assert = require('node:assert/strict');
const Fs = require('node:fs');
const Path = require('node:path');
const Vm = require('node:vm');
const Crypto = require('node:crypto');

// A tiny NOSQL('visits') with the calls of visits.js: find/read with where, modify, insert, remove
function nosql(rows) {
	return function() {
		const q = { filters: [], one: false, data: null, op: 'find' };
		const match = row => q.filters.every(([key, op, value]) => op === '=' ? row[key] === value : op === '>=' ? row[key] >= value : row[key] < value);
		const builder = {
			sort(key) {
				q.sort = key;
				return builder;
			},
			where(key, op, value) {
				value === undefined ? q.filters.push([key, '=', op]) : q.filters.push([key, op, value]);
				return builder;
			},
			promise() {
				if (q.op === 'insert') {
					rows.push(JSON.parse(JSON.stringify(q.data)));
					return Promise.resolve();
				}
				if (q.op === 'modify') {
					rows.forEach((row, i) => match(row) && (rows[i] = JSON.parse(JSON.stringify(q.data))));
					return Promise.resolve();
				}
				const list = rows.filter(match).map(row => JSON.parse(JSON.stringify(row)));
				q.sort && list.sort((a, b) => a[q.sort] - b[q.sort]);
				return Promise.resolve(q.one ? list[0] || null : list);
			}
		};
		return {
			find() { return builder; },
			read() { q.one = true; return builder; },
			modify(data) { q.op = 'modify'; q.data = data; return builder; },
			insert(data) { q.op = 'insert'; q.data = data; return builder; }
		};
	};
}

// The visits of visits.js, and the files of a plugin that extends them (files)
function sandbox(files, more) {
	const rows = [];
	const events = {};
	const ON = (name, fn) => (events[name] = events[name] || []).push(fn);
	const EMIT = (name, ...args) => (events[name] || []).forEach(fn => fn(...args));
	const context = Object.assign({ MAIN: { db: { sites: {} } }, FUNC: {}, Total: { Crypto: Crypto }, ON, EMIT, NOSQL: nosql(rows), URL, Set, Date, Math, JSON, Object, Promise, console, String, Error }, more);
	const run = file => Vm.runInNewContext(Fs.readFileSync(Path.join(__dirname, '..', file), 'utf8'), context);
	run('plugins/visitors/definitions/timezones.js');
	run('plugins/visitors/definitions/visits.js');
	(files || []).forEach(run);
	context.MAIN.db.sites.s1 = { id: 's1', name: 'Shop', domains: ['shop.test'] };
	context.MAIN.db.sites.s2 = { id: 's2', name: 'Blog', domains: ['blog.test'] };
	return { FUNC: context.FUNC, MAIN: context.MAIN, rows, context };
}

const meta = (ip, extra) => Object.assign({ ip: ip || '1.1.1.1', ua: 'Mozilla/5.0 Chrome/140.0', origin: 'https://shop.test' }, extra);

Test('only the domains of a site, from its own pages', function() {
	const { FUNC } = sandbox();
	Assert.equal(FUNC.visit({ t: 'v', u: 'https://shop.test/' }, meta()), true);
	Assert.equal(FUNC.visit({ t: 'v', u: 'https://www.shop.test/a' }, meta(null, { origin: 'https://www.shop.test' })), true, 'www is the same domain');
	Assert.equal(FUNC.visit({ t: 'v', u: 'https://eu.shop.test/' }, meta(null, { origin: 'https://eu.shop.test' })), true, 'a subdomain');
	Assert.equal(FUNC.visit({ t: 'v', u: 'https://other.test/' }, meta(null, { origin: 'https://other.test' })), false, 'not a site');
	Assert.equal(FUNC.visit({ t: 'v', u: 'https://shop.test/' }, meta(null, { origin: 'https://evil.test' })), false, 'sent from another website');
	Assert.equal(FUNC.visit({ t: 'v', u: 'javascript:alert(1)' }, meta()), false);
	Assert.equal(FUNC.visit(null, meta()), false);
	Assert.equal(FUNC.visitstoday('s1').views, 3);
});

Test('a visitor once a day, the pages without their query, referrers from other hosts only', async function() {
	const { FUNC } = sandbox();
	FUNC.visit({ t: 'v', u: 'https://shop.test/?email=ana@x.test', r: 'https://www.google.com/search?q=lamps', l: 'es-ES', w: 390, ti: 'Home' }, meta('1.1.1.1'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/pricing', r: 'https://shop.test/', l: 'es-ES', w: 390 }, meta('1.1.1.1'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/pricing', r: 'https://blog.test/post', w: 1400 }, meta('2.2.2.2', { ua: 'Mozilla/5.0 Firefox/130.0' }));
	const out = await FUNC.visitsread('s1', '24h');
	Assert.equal(out.views, 3);
	Assert.equal(out.visitors, 2);
	Assert.deepEqual(out.pages.map(p => [p.path, p.views]), [['/pricing', 2], ['/', 1]]);
	Assert.equal(JSON.stringify(out).indexOf('ana@x.test'), -1, 'nothing of the query is kept');
	Assert.deepEqual(JSON.parse(JSON.stringify(out.referrers)), [{ name: 'google.com', value: 1 }, { name: 'blog.test', value: 1 }], 'the same host is not a referrer; another website is, also one of WebMetrics');
	Assert.deepEqual(out.devices.map(d => d.name).sort(), ['desktop', 'mobile']);
	Assert.deepEqual(out.browsers.map(b => b.name).sort(), ['Chrome', 'Firefox']);
	Assert.deepEqual(JSON.parse(JSON.stringify(out.languages)), [{ name: 'es', value: 2 }]);
	Assert.equal(out.series.length, 24);
	Assert.equal(out.series.reduce((sum, p) => sum + p[1], 0), 3);
	Assert.equal(JSON.stringify(FUNC.visitslive('s1')).indexOf('1.1.1.1'), -1, 'no address in the live list');
});

Test('a limit of 120 messages a minute per address and site', function() {
	const { FUNC } = sandbox();
	let accepted = 0;
	for (let i = 0; i < 150; i++)
		FUNC.visit({ t: 'v', u: 'https://shop.test/' }, meta('9.9.9.9')) && accepted++;
	Assert.equal(accepted, 120);
	Assert.equal(FUNC.visit({ t: 'v', u: 'https://shop.test/' }, meta('8.8.8.8')), true, 'another address is not limited');
});

Test('written by hour: added to the document of its hour, and read together with what is not written yet', async function() {
	const { FUNC, rows, context } = sandbox();
	FUNC.visit({ t: 'v', u: 'https://shop.test/' }, meta('1.1.1.1'));
	await context.flush();
	Assert.equal(rows.length, 1);
	FUNC.visit({ t: 'v', u: 'https://shop.test/a' }, meta('2.2.2.2'));
	await context.flush();
	Assert.equal(rows.length, 1, 'the same hour, the same document');
	Assert.deepEqual([rows[0].views, rows[0].visitors], [2, 2]);
	FUNC.visit({ t: 'v', u: 'https://shop.test/a' }, meta('3.3.3.3'));
	const out = await FUNC.visitsread('s1', '24h');
	Assert.deepEqual([out.views, out.visitors], [3, 3], 'the written hours and the pending ones');
	Assert.equal(Object.keys(rows[0]).includes('ip'), false);
});

Test('a plugin extends the visits: its message and what it adds to the read', async function() {
	const { FUNC, context } = sandbox();
	// What a plugin does: it counts a message of its own kind and adds its part to the read
	const clicks = {};
	context.ON('visits_message', function(ctx) {
		if (ctx.data.t === 'c') {
			clicks[ctx.path] = (clicks[ctx.path] || 0) + 1;
			ctx.ok = true;
		}
	});
	context.ON('visits_read', ctx => ctx.output.clicks = clicks);
	FUNC.visit({ t: 'v', u: 'https://shop.test/' }, meta());
	Assert.equal(FUNC.visit({ t: 'c', u: 'https://shop.test/pricing' }, meta()), true);
	Assert.equal(FUNC.visit({ t: 'zz', u: 'https://shop.test/' }, meta()), false, 'a message nobody knows');
	const out = JSON.parse(JSON.stringify(await FUNC.visitsread('s1', '24h')));
	Assert.equal(out.views, 1);
	Assert.deepEqual(out.clicks, { '/pricing': 1 });
});

Test('the country of a visitor, once a day, from the time zone of the browser', async function() {
	const { FUNC } = sandbox();
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: '', tz: 'Europe/Madrid' }, meta('1.1.1.1'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/b', tz: 'Europe/Madrid' }, meta('1.1.1.1'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: '', tz: 'America/Mexico_City' }, meta('2.2.2.2'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: '', tz: 'Europe/Berlin' }, meta('3.3.3.3'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: '' }, meta('4.4.4.4'));
	const out = JSON.parse(JSON.stringify(await FUNC.visitsread('s1', '24h')));
	Assert.equal(out.visitors, 4);
	Assert.deepEqual(out.countries, { ES: 1, MX: 1, DE: 1 }, 'once per visitor; nothing without a time zone');
});

Test('where each visit comes from, the visitor in the live list, and a year by month', async function() {
	const { FUNC } = sandbox();
	const m = (ip) => meta(ip);
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: '' }, m('1.1.1.1'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/b', r: 'https://shop.test/' }, m('1.1.1.1'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: 'https://www.google.es/' }, m('2.2.2.2'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/?gclid=1', r: 'https://www.google.es/', ad: 1 }, m('3.3.3.3'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: 'https://www.instagram.com/' }, m('4.4.4.4'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: 'https://chatgpt.com/' }, m('5.5.5.5'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: 'https://blog.other.test/' }, m('6.6.6.6'));
	const out = JSON.parse(JSON.stringify(await FUNC.visitsread('s1', '24h')));
	const sources = {};
	out.sources.forEach(item => sources[item.name] = item.value);
	Assert.deepEqual(sources, { direct: 1, search: 1, ads: 1, social: 1, ai: 1, web: 1 }, 'the next page of a visit is not a visit');
	Assert.equal(out.visits, 6);
	Assert.equal(FUNC.visitstoday('s1').visits, 6);
	const live = FUNC.visitslive('s1');
	Assert.equal(live[6].isnew, true);
	Assert.equal(live[5].isnew, false, 'the second page of the same visitor');
	Assert.equal(live[5].visitor, live[6].visitor);
	Assert.equal(live[5].source, '');
	Assert.equal(live[0].source, 'web');
	Assert.ok(/^[0-9a-f]{5}$/.test(live[0].visitor), 'a code, never the address');
	const year = JSON.parse(JSON.stringify(await FUNC.visitsyear('s1')));
	const month = year.months[new Date().getUTCMonth()];
	Assert.equal(month.visits, 6);
	Assert.equal(month.views, 7);
	Assert.equal(year.years[year.years.length - 1], new Date().getUTCFullYear());
});

Test('a link that says where it comes from, and the other hosts of the same site', async function() {
	const { FUNC } = sandbox();
	// The apps of social networks send no website before: utm_source says it
	FUNC.visit({ t: 'v', u: 'https://shop.test/?utm_source=telegram', r: '', us: 'Telegram' }, meta('1.1.1.1'));
	// Facebook marks every link (the script sends its name), it is not an advert
	FUNC.visit({ t: 'v', u: 'https://shop.test/?fbclid=abc', r: '', us: 'facebook' }, meta('2.2.2.2'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/?utm_source=newsletter', r: '', us: 'newsletter' }, meta('3.3.3.3'));
	// A paid link stays an advert, whatever its source
	FUNC.visit({ t: 'v', u: 'https://shop.test/?utm_source=facebook&utm_medium=cpc', r: '', us: 'facebook', ad: 1 }, meta('4.4.4.4'));
	// Another host of the same site (a subdomain) is an arrival, the same host is not
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: 'https://eu.shop.test/x' }, meta('5.5.5.5'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/b', r: 'https://shop.test/' }, meta('5.5.5.5'));
	const out = JSON.parse(JSON.stringify(await FUNC.visitsread('s1', '24h')));
	const sources = {};
	out.sources.forEach(item => sources[item.name] = item.value);
	Assert.deepEqual(sources, { social: 2, web: 2, ads: 1 });
	const referrers = {};
	out.referrers.forEach(item => referrers[item.name] = item.value);
	Assert.deepEqual(referrers, { telegram: 1, facebook: 2, newsletter: 1, 'eu.shop.test': 1 });
});

Test('what a visitor sends cannot break the counts: inherited keys, and titles over the limit of pages', async function() {
	const { FUNC, context } = sandbox();
	// The names that every object inherits are counted as any other name
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: '', us: 'constructor', tz: 'constructor' }, meta('1.1.1.1'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: '', us: 'constructor', tz: '__proto__' }, meta('2.2.2.2'));
	FUNC.visit({ t: 'v', u: 'https://shop.test/', r: '', us: '__proto__', tz: 'toString' }, meta('3.3.3.3'));
	const out = JSON.parse(JSON.stringify(await FUNC.visitsread('s1', '24h')));
	Assert.deepEqual(out.referrers, [{ name: 'constructor', value: 2 }]);
	Assert.deepEqual(out.countries, {});
	// 300 pages are counted by their path, the others together, and only the counted ones keep a title
	for (let i = 0; i < 400; i++)
		FUNC.visit({ t: 'v', u: 'https://blog.test/p' + i, ti: 'Title ' + i }, meta('5.5.' + (i >> 8) + '.' + (i & 255), { origin: 'https://blog.test' }));
	const doc = Object.values(context.state.pending).find(item => item.site === 's2');
	Assert.equal(Object.keys(doc.pages).length, 301);
	Assert.equal(doc.pages['(other)'], 100);
	Assert.equal(Object.keys(doc.titles).length, 300);
	await context.flush();
	const read = await FUNC.visitsread('s2', '24h');
	Assert.equal(read.views, 400);
	Assert.equal(read.pages.every(item => item.path === '(other)' ? item.title === '' : item.title !== ''), true, 'the pages of the read have their titles, "(other)" has none');
});

Test('a write that fails keeps only what was not written', async function() {
	const { FUNC, rows, context } = sandbox();
	const nosql = context.NOSQL;
	let inserts = 0;
	// The second document cannot be written
	context.NOSQL = function() {
		const db = nosql();
		const insert = db.insert;
		db.insert = data => ++inserts === 2 ? { promise: () => Promise.reject(new Error('disk')) } : insert(data);
		return db;
	};
	FUNC.visit({ t: 'v', u: 'https://shop.test/' }, meta('1.1.1.1'));
	FUNC.visit({ t: 'v', u: 'https://blog.test/' }, meta('1.1.1.1', { origin: 'https://blog.test' }));
	await context.flush();
	Assert.equal(rows.length, 1, 'the first document is written');
	await context.flush();
	Assert.equal(rows.length, 2, 'the second one the next time');
	Assert.deepEqual(rows.map(row => row.views), [1, 1], 'nothing is counted twice');
});
