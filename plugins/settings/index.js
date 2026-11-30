exports.icon = 'ti ti-cog';
exports.name = '@(Settings)';
exports.position = 100;
exports.permissions = [{ id: 'settings', name: 'Settings' }];
exports.visible = user => user.sa || user.permissions.includes('settings');
exports.divider = true;

// The settings of the app: MAIN.db.config (MEMORIZE('data'), created in modules/openplatform.js)
var config = MAIN.db.config;

if (!config.name)
	config.name = 'WebMetrics';

// Version 1 kept the tokens of the OpenPlatform without the switch "op" of the admin template
if (config.op == null && config.op_reqtoken && config.op_restoken)
	config.op = true;

// What older versions kept and nothing reads any more: the access token of version 1 (?token=...) and the tokens of
// the removed plugin "MCP access"
delete config.token;
delete MAIN.db.tokens;
delete MAIN.db.mcp;
delete MAIN.db.mcpsalt;

NEWACTION('Settings|read', {
	name: 'Read settings',
	route: '+API ?',
	user: true,
	permissions: 'settings',
	action: function($) {

		var model = {};
		var language = $.user.language;

		for (let key in MAIN.db.config) {
			var val = MAIN.db.config[key];
			if (key !== 'user' && typeof(val) !== 'function')
				model[key] = val;
		}

		model.items = [];

		for (let key in F.plugins) {

			let plugin = F.plugins[key];
			let cfg = plugin.config;

			if (cfg) {
				var name = TRANSLATE(language, plugin.name);
				model.items.push({ type: 'group', name: name });
				for (let m of cfg) {
					var type = m.type;
					if (!type) {
						if (m.value instanceof Date)
							type = 'date';
						else
							type = typeof(m.value);
					}
					var item = CLONE(m);
					item.name = TRANSLATE(language, m.name);
					item.value = CONF[m.id];
					item.type = type;
					model.items.push(item);
				}
			}
		}

		$.callback(model);
	}
});

NEWACTION('Settings|save', {
	name: 'Save settings',
	route: '+API ?',
	user: true,
	input: 'name:String, url:URL, op:Boolean, op_reqtoken:String, op_restoken:String, totalapi:String, items:[*id:String, value:Object]',
	permissions: 'settings',
	action: function($, model) {

		// Only the settings that the plugins declare (exports.config) can be saved. Any other key would go to CONF
		// through LOADCONFIG: "sso" would hand the sign-in to another server and "smtp" is evaluated as code.
		var allowed = {};

		for (let key in F.plugins) {
			let cfg = F.plugins[key].config;
			if (cfg) {
				for (let m of cfg)
					allowed[m.id] = 1;
			}
		}

		for (let m of model.items) {
			if (allowed[m.id] !== 1) {
				$.invalid('@(Unknown setting:) ' + m.id);
				return;
			}
		}

		for (var key in model) {
			if (key !== 'items')
				MAIN.db.config[key] = model[key];
		}

		for (let m of model.items) {

			if (m.value instanceof Date) {
				m.value = m.value.toISOString();
				m.type = 'date';
			} else {
				if (m.value == null) {
					m.value = '';
					m.type = 'string';
				} else {
					var type = typeof(m.value);
					if (type === 'object') {
						type = 'json';
						m.value = JSON.stringify(m.value);
					} else
						m.value = m.value == null ? '' : m.value.toString();
					m.type = type;
				}
			}

			m.dtupdated = NOW;
			MAIN.db.config[m.id] = m.value;
		}

		FUNC.reconfigure();
		MAIN.db.save();

		$.success();
	}
});
