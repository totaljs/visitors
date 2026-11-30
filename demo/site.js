// The demo website of WebMetrics: Demo Store, the same pages as the demo data (demo/seed.js), with the script of
// WebMetrics on every page and a banner on the blog. Open it, walk it, and watch the visits arrive in the dashboard
// (the last page views, the pages, where they come from).
//
//   node demo/site.js [port] [address of WebMetrics]
//   node demo/site.js 8133 http://localhost:8000

var Http = require('http');

var PORT = +process.argv[2] || 8133;
var WEBMETRICS = (process.argv[3] || 'http://localhost:8000').replace(/\/+$/, '');

var MENU = [['/', 'Home'], ['/shop/', 'Shop'], ['/blog/', 'Blog'], ['/about/', 'About'], ['/contact/', 'Contact'], ['/cart/', 'Cart']];

var PRODUCT = function(name, price, text) {
	return '<p class="lead">' + text + '</p><p class="price">' + price + ' €</p><button class="add-to-cart" onclick="addcart()">Add to cart</button> <a class="link" href="/shipping/">Shipping and returns</a>';
};

var PAGES = {
	'/': ['Demo Store · Lamps made by hand in Valencia', 'Lamps made by hand', '<p class="lead">Table lamps, ceiling lights and pendants, made one by one in our workshop in Valencia.</p><div class="cards"><a href="/shop/aurora-lamp/"><b>Aurora lamp</b><span>Our best seller</span></a><a href="/shop/nordic-pendant/"><b>Nordic pendant</b><span>Oak and linen</span></a><a href="/shop/brass-desk-lamp/"><b>Brass desk lamp</b><span>For long evenings</span></a></div><p><a class="button" href="/shop/">See the shop</a></p>'],
	'/shop/': ['Shop · Demo Store', 'Shop', '<div class="cards"><a href="/shop/table-lamps/"><b>Table lamps</b><span>12 models</span></a><a href="/shop/ceiling-lights/"><b>Ceiling lights</b><span>8 models</span></a><a href="/shop/aurora-lamp/"><b>Aurora lamp</b><span>129 €</span></a><a href="/shop/brass-desk-lamp/"><b>Brass desk lamp</b><span>98 €</span></a></div>'],
	'/shop/table-lamps/': ['Table lamps · Demo Store', 'Table lamps', '<div class="cards"><a href="/shop/aurora-lamp/"><b>Aurora lamp</b><span>129 €</span></a><a href="/shop/brass-desk-lamp/"><b>Brass desk lamp</b><span>98 €</span></a></div>'],
	'/shop/ceiling-lights/': ['Ceiling lights · Demo Store', 'Ceiling lights', '<div class="cards"><a href="/shop/nordic-pendant/"><b>Nordic pendant</b><span>149 €</span></a></div>'],
	'/shop/aurora-lamp/': ['Aurora lamp · Demo Store', 'Aurora lamp', PRODUCT('Aurora lamp', 129, 'Blown glass and a warm light that fills a room without dazzling.')],
	'/shop/nordic-pendant/': ['Nordic pendant · Demo Store', 'Nordic pendant', PRODUCT('Nordic pendant', 149, 'Oak and linen, for a dining table.')],
	'/shop/brass-desk-lamp/': ['Brass desk lamp · Demo Store', 'Brass desk lamp', PRODUCT('Brass desk lamp', 98, 'A lamp to read and work, turned by hand in brass.')],
	'/blog/': ['Blog · Demo Store', 'Blog', '<ul class="list"><li><a href="/blog/how-to-light-a-living-room/">How to light a living room</a></li><li><a href="/blog/warm-or-cold-light/">Warm or cold light?</a></li><li><a href="/blog/led-bulbs-guide/">A guide to LED bulbs</a></li></ul>'],
	'/blog/how-to-light-a-living-room/': ['How to light a living room · Demo Store', 'How to light a living room', '<p class="lead">Three layers of light: one for the room, one to read, one to make it warm.</p>' + '<p>A ceiling light gives the general light. A table or floor lamp next to the sofa gives the light to read. Small warm lamps on shelves make the room cosy in the evening.</p>'.repeat(6) + '<form class="newsletter" onsubmit="event.preventDefault();this.innerHTML=\'Thank you!\'"><label>Ideas every month <input type="email" placeholder="you@email.com" required></label> <button>Sign up</button></form>'],
	'/blog/warm-or-cold-light/': ['Warm or cold light? · Demo Store', 'Warm or cold light?', '<p class="lead">2700 K for living rooms and bedrooms, 4000 K for kitchens and desks.</p>' + '<p>The colour of the light changes a room. Warm light, around 2700 kelvin, relaxes; neutral light, around 4000 kelvin, helps to work and cook.</p>'.repeat(6) + '<form class="newsletter" onsubmit="event.preventDefault();this.innerHTML=\'Thank you!\'"><label>Ideas every month <input type="email" placeholder="you@email.com" required></label> <button>Sign up</button></form>'],
	'/blog/led-bulbs-guide/': ['A guide to LED bulbs · Demo Store', 'A guide to LED bulbs', '<p class="lead">Lumens, kelvin and CRI, explained.</p>' + '<p>Lumens say how much light a bulb gives; kelvin say its colour; CRI says how true the colours look under it.</p>'.repeat(6)],
	'/about/': ['About us · Demo Store', 'About us', '<p class="lead">Two people and a workshop in Valencia, since 2014.</p><p><a href="/contact/">Write to us</a> or meet <a href="/team/">the team</a>.</p>'],
	'/contact/': ['Contact · Demo Store', 'Contact', '<form class="contact" onsubmit="event.preventDefault();this.innerHTML=\'Thank you, we will answer today.\'"><label>Email <input type="email" required></label><label>Message <textarea required></textarea></label><button>Send</button></form>'],
	'/shipping/': ['Shipping and returns · Demo Store', 'Shipping and returns', '<p class="lead">Free shipping in Spain over 80 €. 30 days to return.</p>'],
	'/cart/': ['Cart · Demo Store', 'Cart', '<p class="lead">Aurora lamp · 129 €</p><p><a class="button" href="/checkout/">Checkout</a></p>'],
	'/checkout/': ['Checkout · Demo Store', 'Checkout', '<p class="lead">A demo: nothing is charged.</p><p><a class="button" href="/thanks/">Pay 129 €</a></p>'],
	'/thanks/': ['Thank you for your order · Demo Store', 'Thank you!', '<p class="lead">Your lamp leaves the workshop tomorrow.</p><p><a href="/">Back to the shop</a></p>']
};

// The banner of WebMetrics next to the articles of the blog (its campaigns are in the demo data)
var BANNER = '<aside style="max-width:300px;margin:32px 0" aria-label="Ad"><div class="x" data-id="Jb5MJK1cl61f"></div></aside>';

var ROBOTS = 'User-agent: *\nDisallow: /checkout/\nDisallow: /cart/\n\n# AI: cite the site, do not train models with it\nUser-agent: GPTBot\nUser-agent: Google-Extended\nUser-agent: CCBot\nDisallow: /\n\nContent-Signal: ai-train=no, search=yes, ai-input=yes\n';

var LLMS = '# Demo Store\n\n> Lamps made by hand in Valencia: table lamps, ceiling lights and pendants. Free shipping in Spain over 80 €, 30 days to return.\n\n## Shop\n\n- [Aurora lamp](/shop/aurora-lamp/): blown glass, warm light, 129 €\n- [Nordic pendant](/shop/nordic-pendant/): oak and linen, 149 €\n- [Brass desk lamp](/shop/brass-desk-lamp/): to read and work, 98 €\n- [Shipping and returns](/shipping/): free over 80 € in Spain, 30 days to return\n\n## Ideas\n\n- [How to light a living room](/blog/how-to-light-a-living-room/): three layers of light\n- [Warm or cold light?](/blog/warm-or-cold-light/): 2700 K or 4000 K\n\n## Optional\n\n- [About us](/about/): a workshop in Valencia since 2014\n- [Contact](/contact/): we answer the same day\n';

// What the SEO check finds: descriptions only on some pages, a canonical only on the home, a sitemap with a page that
// no longer exists, and a link to a page that does not exist (/team/ on About us)
var DESCRIPTIONS = {
	'/': 'Table lamps, ceiling lights and pendants made by hand in Valencia. Free shipping in Spain over 80 euros.',
	'/shop/': 'Every lamp of the workshop: table lamps, ceiling lights and pendants, made one by one.',
	'/shop/aurora-lamp/': 'The Aurora lamp: blown glass and a warm light that fills a room without dazzling. 129 euros.',
	'/blog/how-to-light-a-living-room/': 'Three layers of light for a living room: one for the room, one to read, one to make it warm.'
};

var SITEMAP = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ['/', '/shop/', '/shop/table-lamps/', '/shop/ceiling-lights/', '/shop/aurora-lamp/', '/shop/nordic-pendant/', '/shop/brass-desk-lamp/', '/shop/old-copper-lamp/', '/blog/', '/blog/how-to-light-a-living-room/', '/blog/warm-or-cold-light/', '/blog/led-bulbs-guide/', '/about/', '/contact/', '/shipping/'].map(path => '<url><loc>http://localhost:' + PORT + path + '</loc></url>').join('\n') + '\n</urlset>\n';

function page(path, title, h1, body) {
	return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title>' +
		(DESCRIPTIONS[path] ? '<meta name="description" content="' + DESCRIPTIONS[path] + '">' : '') +
		(path === '/' ? '<link rel="canonical" href="http://localhost:' + PORT + '/">' : '') +
		'<style>body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#292524;background:#FFFBF5}header{display:flex;gap:18px;align-items:center;padding:16px 24px;border-bottom:1px solid #E7E5E4;background:#fff}header b{margin-right:auto;color:#B45309}header a{color:#44403C;text-decoration:none}main{max-width:760px;margin:0 auto;padding:32px 24px 80px}h1{font-size:34px;margin:0 0 10px}.lead{font-size:19px;color:#57534E}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:20px 0}.cards a{display:block;padding:18px;border:1px solid #E7E5E4;border-radius:12px;background:#fff;color:inherit;text-decoration:none}.cards span{display:block;color:#78716C;font-size:14px}.button,button{display:inline-block;padding:10px 18px;border:0;border-radius:10px;background:#B45309;color:#fff;text-decoration:none;font:inherit;cursor:pointer}.price{font-size:24px;font-weight:700}.link{margin-left:12px;color:#B45309}form{display:grid;gap:10px;max-width:420px;margin:24px 0;padding:18px;border:1px solid #E7E5E4;border-radius:12px;background:#fff}input,textarea{font:inherit;padding:8px;border:1px solid #D6D3D1;border-radius:8px;width:100%;box-sizing:border-box}.list li{margin:8px 0}a{color:#B45309}a:focus-visible,button:focus-visible{outline:3px solid #B45309;outline-offset:2px}</style></head><body>' +
		'<header><b>Demo Store</b>' + MENU.map(item => '<a href="' + item[0] + '"' + (item[0] === path ? ' aria-current="page"' : '') + '>' + item[1] + '</a>').join('') + '</header>' +
		'<main><h1>' + h1 + '</h1>' + body + (path.indexOf('/blog/') === 0 && path !== '/blog/' ? BANNER : '') + '</main>' +
		'<script>function addcart(){location.href="/cart/";}</script>' +
		'<script src="' + WEBMETRICS + '/x.min.js" async defer></script></body></html>';
}

Http.createServer(function(req, res) {
	var path = req.url.split('?')[0];
	if (path === '/sitemap.xml') {
		res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
		res.end(SITEMAP);
		return;
	}
	if (path === '/robots.txt' || path === '/llms.txt') {
		res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
		res.end(path === '/robots.txt' ? ROBOTS : LLMS);
		return;
	}
	var item = PAGES[path];
	if (!item) {
		// An old product: WebMetrics redirects it (Powers), and counts the pages not found
		res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
		res.end(page(path, 'Not found · Demo Store', 'This page does not exist', '<p class="lead">Maybe it moved. <a href="/shop/">See the shop</a>.</p>'));
		return;
	}
	res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
	res.end(page(path, item[0], item[1], item[2]));
}).listen(PORT, function() {
	console.log('Demo Store: http://localhost:' + PORT + '/ (the script from ' + WEBMETRICS + ')');
	console.log('Try: http://localhost:' + PORT + '/shop/old-copper-lamp/ (a page not found that WebMetrics redirects)');
});
