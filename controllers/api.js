// Public HTTP routes: the upload of campaign pictures and their download. The admin interface is served by the admin
// template (modules/openplatform.js) on every other address.

exports.install = function() {

	// Websites load the banners (/x/) from other domains
	CORS();

	// A picture of a campaign, 1 MB at most
	ROUTE('+POST /upload/ @upload <1MB', upload);

	ROUTE('FILE /download/*.*', download);
};

// The pictures of campaigns: the same types as Pictures|upload (plugins/banners). The type comes from the extension of
// the file name, as FILESTORAGE serves it.
var PICTURES = { png: 1, jpg: 1, jpeg: 1, gif: 1, webp: 1, svg: 1 };

function upload($) {

	// The same permission as saving a campaign (answers 401 itself)
	if (UNAUTHORIZED($, 'campaigns'))
		return;

	var file = $.files[0];

	if (!file) {
		$.json(null);
		return;
	}

	if (PICTURES[U.getExtension(file.filename || '')] !== 1) {
		$.invalid('@(The picture must be PNG, JPEG, GIF, WebP or SVG)');
		return;
	}

	file.fs('files', UID(), $.successful(function(response) {
		response.url = $.hostname('/download/{id}.{ext}'.args(response));
		$.json(response);
	}));
}

function download($) {
	var filename = $.split[1];
	var index = filename.lastIndexOf('.');
	var headers = $.response.headers;
	// The files are on the address of the admin interface: a file opened on its own (an SVG with a script) must not
	// run anything there. A picture in <img> is not affected.
	headers['content-security-policy'] = 'default-src \'none\'; style-src \'unsafe-inline\'; sandbox';
	headers['x-content-type-options'] = 'nosniff';
	$.filefs('files', filename.substring(0, index), !!$.query.download);
}
