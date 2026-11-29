'use strict';
'require view';
'require rpc';
'require poll';
'require ui';

var callStatus = rpc.declare({
	object: 'netaudit',
	method: 'status',
	expect: {}
});

var callControl = rpc.declare({
	object: 'netaudit',
	method: 'control',
	params: ['action'],
	expect: {}
});

var MAX_VISIBLE_DESTS = 7;

function fmtBytes(b) {
	b = Number(b) || 0;
	if (b < 1024) return Math.round(b) + ' B';
	if (b < 1048576) return (b / 1024).toFixed(b < 10240 ? 1 : 0) + ' KB';
	if (b < 1073741824) return (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' MB';
	return (b / 1073741824).toFixed(2) + ' GB';
}

function fmtRate(bps) {
	bps = Number(bps) || 0;
	if (bps <= 0) return '0 B/s';
	if (bps < 1024) return Math.round(bps) + ' B/s';
	if (bps < 1048576) return (bps / 1024).toFixed(bps < 102400 ? 1 : 0) + ' KB/s';
	return (bps / 1048576).toFixed(2) + ' MB/s';
}

function escHtml(s) {
	return String(s == null ? '' : s)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function deviceIconSvg(name) {
	var n = String(name || '').toLowerCase();
	if (/iphone|huawei|oppo|moto|redmi|samsung|pixel|nth-|nova|mi-?\d|oneplus|vivo|android/.test(n)) {
		return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>';
	}
	if (/mac|imac|macbook|laptop|thinkpad|dell|surface/.test(n)) {
		return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><line x1="2" y1="20" x2="22" y2="20"/></svg>';
	}
	if (/cooker|miap|iot|plug|lamp|camera|sensor|homepod|echo|esp/.test(n)) {
		return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a6 6 0 0 1-12 0V8z"/></svg>';
	}
	return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>';
}

function routerIconSvg() {
	return '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="14" width="20" height="7" rx="2"/><path d="M6 17.5h.01"/><path d="M10 17.5h.01"/><path d="M12 14V8"/><path d="M8.5 9.5a5 5 0 0 1 7 0"/><path d="M5.5 6.5a9.2 9.2 0 0 1 13 0"/></svg>';
}

function destGlyph(dest) {
	var k = String(dest.key || '').toLowerCase();
	var map = {
		wechat: '微',
		unknown: '?',
		tencent: 'T',
		lark: 'L',
		feishu: 'F',
		apple: 'A',
		cloudflare: 'C',
		google: 'G',
		google_ai: 'G',
		youtube: 'Y',
		openai: 'AI',
		anthropic: 'AI',
		deepseek: 'DS',
		github: 'GH',
		amazon: 'Am',
		microsoft: 'M',
		xiaomi: '米',
		honor: '荣',
		huawei: '华',
		doubao: '豆',
		kuaishou: '快',
		meituan: '美',
		eleme: '饿',
		amap: '高',
		sogou: '搜',
		oppo: 'O',
		alibaba: '阿',
		alipay: '支',
		jd: '京',
		bilibili: 'B',
		douyin: '抖',
		tiktok: 'TT',
		bytedance: '字',
		baidu: '百',
		netease: '网',
		steam: 'S',
		telegram: 'TG',
		tailscale: 'TS',
		netflix: 'N',
		x: 'X'
	};
	if (map[k]) return map[k];
	var name = String(dest.name || '?').trim();
	return name.charAt(0).toUpperCase() || '?';
}

function detectDarkMode() {
	var html = document.documentElement;
	var body = document.body;
	if (!html || !body) return false;
	if (html.getAttribute('data-darkmode') === 'true' ||
		body.classList.contains('dark-mode') ||
		body.classList.contains('dark')) {
		return true;
	}
	try {
		var bg = window.getComputedStyle(body).backgroundColor || '';
		var m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
		if (m) {
			var lum = 0.2126 * (+m[1]) + 0.7152 * (+m[2]) + 0.0722 * (+m[3]);
			return lum < 96;
		}
	} catch (e) {}
	return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function strokeWidthForRate(rate) {
	if (!rate || rate <= 0) return 1.4;
	var w = 2.2 + Math.log10(1 + rate / 256) * 2.1;
	return Math.max(2.2, Math.min(8.0, w));
}

function evalCubicBezier(p0, p1, p2, p3, t) {
	var u = 1 - t;
	var tt = t * t, uu = u * u;
	var uuu = uu * u, ttt = tt * t;
	return {
		x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
		y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y
	};
}

function routeBadgeHtml(route, label, title) {
	var r = route || 'direct';
	var cls = 'is-direct';
	var text = label || '直连';
	if (r === 'proxy') { cls = 'is-proxy'; text = label || '代理'; }
	else if (r === 'mixed') { cls = 'is-mixed'; text = label || '混合'; }
	else if (r === 'block') { cls = 'is-block'; text = label || '拦截'; }
	return '<span class="na-route-pill ' + cls + '"' + (title ? ' title="' + escHtml(title) + '"' : '') + '>' + escHtml(text) + '</span>';
}

return view.extend({
	state: {
		data: null,
		selectedDevice: null,
		selectedDest: null,
		routeFilter: 'all',
		ipFilter: 'all',
		showAllDests: false,
		detailOpen: false,
		unencryptedOnly: false,
		searchQuery: '',
		paused: false,
		curves: [],
		particles: [],
		rafId: null,
		lastFrameTs: 0,
		reducedMotion: false
	},

	load: function() {
		if (!document.getElementById('netaudit-stylesheet')) {
			var link = document.createElement('link');
			link.id = 'netaudit-stylesheet';
			link.rel = 'stylesheet';
			link.href = L.resource('netaudit/netaudit.css') + '?v=0.3.1';
			document.head.appendChild(link);
		}
		return callStatus().catch(function() { return null; });
	},

	render: function(initialData) {
		var self = this;
		this.state.data = initialData;
		this.state.reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

		var svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svgEl.setAttribute('class', 'na-svg-layer');
		svgEl.setAttribute('id', 'na-svg');

		var root = E('div', { 'class': 'na-wrap' + (detectDarkMode() ? ' na-dark' : ''), 'id': 'na-wrap' }, [
			// Legend & quick controls
			E('div', { 'class': 'na-toolbar' }, [
				E('div', { 'class': 'na-legend' }, [
					E('span', { 'class': 'na-legend-item' }, [E('span', { 'class': 'na-dot na-dot-up' }), '上传（发出去）']),
					E('span', { 'class': 'na-legend-item' }, [E('span', { 'class': 'na-dot na-dot-down' }), '下载（收进来）']),
					E('span', { 'class': 'na-legend-item' }, '线越粗，速度越快')
				]),
				E('div', { 'class': 'na-controls', 'id': 'na-controls' }, [
					E('div', { 'class': 'na-route-tabs', 'id': 'na-route-tabs' }),
					E('button', {
						'class': 'na-chip-btn',
						'id': 'na-clear-filter',
						'type': 'button',
						'style': 'display:none',
						'click': function() { self.clearSelection(); }
					}, '清除筛选 ×'),
					E('button', {
						'class': 'na-chip-btn',
						'id': 'na-pause-btn',
						'type': 'button',
						'click': function() { self.togglePause(); }
					}, '暂停刷新')
				])
			]),

			// Three-column Topology Stage
			E('div', { 'class': 'na-stage', 'id': 'na-stage' }, [
				svgEl,
				E('canvas', { 'class': 'na-canvas-layer', 'id': 'na-canvas' }),

				// Left: Devices
				E('div', { 'class': 'na-col na-col-devices', 'id': 'na-devices-col' }),

				// Center: Router
				E('div', { 'class': 'na-col na-col-router', 'id': 'na-router-col' }),

				// Right: Destinations
				E('div', { 'class': 'na-col na-col-dests', 'id': 'na-dests-col' })
			]),

			// Bottom Connection Detail Accordion
			E('div', { 'class': 'na-detail-card', 'id': 'na-detail-card' }, [
				E('div', {
					'class': 'na-detail-head',
					'click': function() { self.toggleDetail(); }
				}, [
					E('div', {}, [
						E('span', { 'class': 'na-detail-title' }, '连接明细'),
						E('span', { 'class': 'na-detail-count', 'id': 'na-detail-count' }, '· 0 条连接')
					]),
					E('span', { 'class': 'na-chevron' }, '▾')
				]),
				E('div', { 'class': 'na-detail-body' }, [
					E('div', { 'class': 'na-filter-bar' }, [
						E('div', { 'class': 'na-filter-chips', 'id': 'na-filter-chips' }),
						E('input', {
							'class': 'na-search',
							'id': 'na-search',
							'type': 'search',
							'placeholder': '搜索设备、域名、SNI、协议…',
							'input': function(ev) {
								self.state.searchQuery = (ev.target.value || '').trim().toLowerCase();
								self.renderDetailTable();
							}
						})
					]),
					E('div', { 'class': 'na-table-wrap' }, [
						E('table', { 'class': 'na-table' }, [
							E('thead', {}, [
								E('tr', {}, [
									E('th', {}, '设备'),
									E('th', {}, '域名 / SNI（点击复制）'),
									E('th', {}, '去向'),
									E('th', {}, '分流 / 出站'),
									E('th', {}, '协议'),
									E('th', {}, '安全'),
									E('th', {}, '实时速率'),
									E('th', {}, '累计流量')
								])
							]),
							E('tbody', { 'id': 'na-conn-tbody' })
						])
					])
				])
			]),

			// Footer
			E('div', { 'class': 'na-footer', 'id': 'na-footer' }),
			E('div', { 'class': 'na-copy-toast', 'id': 'na-copy-toast' })
		]);

		this.rootEl = root;

		// Defer initial paint until mounted in DOM
		requestAnimationFrame(function() {
			self.applyData(initialData);
			self.setupObservers();
			self.startAnimationLoop();
		});

		poll.add(function() {
			if (self.state.paused || document.hidden) return;
			return callStatus().then(function(d) {
				if (d) self.applyData(d);
			}).catch(function() {});
		}, 3);

		return root;
	},

	setupObservers: function() {
		var self = this;
		var stage = document.getElementById('na-stage');
		if (stage && window.ResizeObserver) {
			this._ro = new ResizeObserver(function() {
				self.redrawTopology();
			});
			this._ro.observe(stage);
		}
		window.addEventListener('resize', function() {
			self.redrawTopology();
		});
		document.addEventListener('visibilitychange', function() {
			if (document.hidden) {
				self.stopAnimationLoop();
			} else {
				self.startAnimationLoop();
			}
		});
	},

	openUnencryptedDetail: function() {
		this.state.unencryptedOnly = true;
		this.state.detailOpen = true;
		var card = document.getElementById('na-detail-card');
		if (card) card.classList.add('is-open');
		this.renderFilterChips();
		this.renderDetailTable();
		if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
	},

	toggleDetail: function() {
		this.state.detailOpen = !this.state.detailOpen;
		var card = document.getElementById('na-detail-card');
		if (card) card.classList.toggle('is-open', this.state.detailOpen);
		if (this.state.detailOpen) {
			this.renderFilterChips();
			this.renderDetailTable();
		}
	},

	togglePause: function() {
		this.state.paused = !this.state.paused;
		var btn = document.getElementById('na-pause-btn');
		if (btn) {
			btn.textContent = this.state.paused ? '恢复刷新' : '暂停刷新';
			btn.classList.toggle('is-active', this.state.paused);
		}
	},

	clearSelection: function() {
		this.state.selectedDevice = null;
		this.state.selectedDest = null;
		this.state.routeFilter = 'all';
		this.state.ipFilter = 'all';
		this.state.unencryptedOnly = false;
		if (this.state.data) this.applyData(this.state.data);
	},

	setRouteFilter: function(mode) {
		this.state.routeFilter = mode || 'all';
		if (this.state.data) this.applyData(this.state.data);
	},

	copyText: function(text) {
		if (!text) return;
		var toast = document.getElementById('na-copy-toast');
		var show = function(msg) {
			if (!toast) return;
			toast.textContent = msg;
			toast.classList.add('is-show');
			clearTimeout(toast._t);
			toast._t = setTimeout(function() { toast.classList.remove('is-show'); }, 1800);
		};
		if (navigator.clipboard && navigator.clipboard.writeText) {
			navigator.clipboard.writeText(text).then(function() {
				show('已复制域名：' + text);
			}).catch(function() {
				show('已选择：' + text);
			});
		} else {
			var ta = document.createElement('textarea');
			ta.value = text;
			ta.style.position = 'fixed';
			ta.style.opacity = '0';
			document.body.appendChild(ta);
			ta.select();
			try { document.execCommand('copy'); show('已复制域名：' + text); } catch (e) {}
			document.body.removeChild(ta);
		}
	},

	selectDevice: function(mac) {
		var nextDev = (this.state.selectedDevice === mac) ? null : mac;
		this.state.selectedDevice = nextDev;
		this.state.showAllDests = false;
		// Keep selectedDest if the newly selected device also talks to it; otherwise clear it
		if (nextDev && this.state.selectedDest) {
			var conns = (this.state.data && this.state.data.connections) || [];
			var hasMatch = conns.some(function(c) {
				return c.device_mac === nextDev && c.app_key === this.state.selectedDest;
			}.bind(this));
			if (!hasMatch) this.state.selectedDest = null;
		}
		if (this.state.data) this.applyData(this.state.data);
	},

	selectDest: function(key) {
		var nextDest = (this.state.selectedDest === key) ? null : key;
		this.state.selectedDest = nextDest;
		// Keep selectedDevice intact for compound (device ∩ destination) filtering!
		if (nextDest && !this.state.detailOpen) {
			this.state.detailOpen = true;
			var card = document.getElementById('na-detail-card');
			if (card) card.classList.add('is-open');
		}
		if (this.state.data) this.applyData(this.state.data);
	},

	toggleService: function(running) {
		var self = this;
		var action = running ? 'stop' : 'start';
		var msg = running ? '确定暂停 NetAudit 后台统计服务？' : '立即启动 NetAudit 后台统计服务？';
		if (!window.confirm(msg)) return;
		callControl(action).then(function() {
			setTimeout(function() {
				callStatus().then(function(d) {
					if (d) self.applyData(d);
				});
			}, 1200);
		}).catch(function(err) {
			ui.addNotification(null, E('p', '操作失败: ' + err.message), 'error');
		});
	},

	applyData: function(data) {
		this.state.data = data || {};
		var clearBtn = document.getElementById('na-clear-filter');
		if (clearBtn) {
			clearBtn.style.display = (this.state.selectedDevice || this.state.selectedDest || this.state.unencryptedOnly || this.state.routeFilter !== 'all' || this.state.ipFilter !== 'all') ? '' : 'none';
		}

		this.renderRouteTabs();
		this.renderDevices();
		this.renderRouter();
		this.renderDestinations();
		this.renderDetailHeader();
		if (this.state.detailOpen) {
			this.renderFilterChips();
			this.renderDetailTable();
		}
		this.renderFooter();

		var self = this;
		requestAnimationFrame(function() {
			self.redrawTopology();
		});
	},

	getScopedDestinations: function() {
		var d = this.state.data || {};
		var selDev = this.state.selectedDevice;
		if (!selDev) {
			return d.destinations || [];
		}

		// When a device is selected, derive destinations strictly for that device
		// from live connections so unrelated cards disappear and rates/routes match the device.
		var conns = d.connections || [];
		var map = {};
		for (var i = 0; i < conns.length; i++) {
			var c = conns[i];
			if (c.device_mac !== selDev) continue;
			var key = c.app_key || 'unknown';
			var item = map[key];
			if (!item) {
				item = {
					key: key,
					name: c.app_name || '未识别',
					tx_rate: 0,
					rx_rate: 0,
					tx_bytes: 0,
					rx_bytes: 0,
					flow_count: 0,
					proxy_flows: 0,
					direct_flows: 0,
					block_flows: 0,
					ipv4_proxy_flows: 0,
					ipv6_flows: 0,
					ipv6_proxy_flows: 0,
					ipv6_direct_flows: 0,
					device_count: 1,
					device_macs: [selDev],
					hosts: [],
					route_rules: [],
					unencrypted: false,
					risk_reason: null
				};
				map[key] = item;
			}
			item.tx_rate += (c.tx_rate || 0);
			item.rx_rate += (c.rx_rate || 0);
			item.tx_bytes += (c.tx_bytes || 0);
			item.rx_bytes += (c.rx_bytes || 0);
			item.flow_count += 1;
			if (c.route === 'proxy') item.proxy_flows += 1;
			else if (c.route === 'direct') item.direct_flows += 1;
			else if (c.route === 'block') item.block_flows += 1;
			if (c.ip_version === 6) {
				item.ipv6_flows += 1;
				if (c.route === 'proxy') item.ipv6_proxy_flows += 1;
				else if (c.route === 'direct') item.ipv6_direct_flows += 1;
			} else if (c.route === 'proxy') {
				item.ipv4_proxy_flows += 1;
			}
			if (c.host && item.hosts.indexOf(c.host) === -1 && item.hosts.length < 8) {
				item.hosts.push(c.host);
			}
			if (c.route_label && item.route_rules.indexOf(c.route_label) === -1) {
				item.route_rules.push(c.route_label);
			}
			if (!c.encrypted) {
				item.unencrypted = true;
				item.risk_reason = c.risk_reason || '未加密';
			}
		}

		var list = Object.keys(map).map(function(k) {
			var it = map[k];
			if (it.proxy_flows > 0 && it.direct_flows > 0) it.route = 'mixed';
			else if (it.proxy_flows > 0) it.route = 'proxy';
			else if (it.block_flows > 0 && it.direct_flows === 0) it.route = 'block';
			else it.route = 'direct';
			it.ipv6_bypass = (it.ipv4_proxy_flows > 0 && it.ipv6_direct_flows > 0);
			it.active = (it.tx_rate + it.rx_rate) > 0;
			return it;
		});

		list.sort(function(a, b) {
			if (a.ipv6_bypass !== b.ipv6_bypass) return a.ipv6_bypass ? -1 : 1;
			if (a.unencrypted !== b.unencrypted) return a.unencrypted ? -1 : 1;
			var ra = a.tx_rate + a.rx_rate, rb = b.tx_rate + b.rx_rate;
			if (ra !== rb) return rb - ra;
			if (a.flow_count !== b.flow_count) return b.flow_count - a.flow_count;
			return String(a.name || '').localeCompare(String(b.name || ''));
		});
		return list;
	},

	renderRouteTabs: function() {
		var self = this;
		var el = document.getElementById('na-route-tabs');
		if (!el) return;
		var cur = this.state.routeFilter || 'all';
		var scoped = this.getScopedDestinations();
		var pCnt = 0, dCnt = 0, mCnt = 0;
		for (var i = 0; i < scoped.length; i++) {
			if (scoped[i].route === 'proxy') pCnt++;
			else if (scoped[i].route === 'direct') dCnt++;
			else if (scoped[i].route === 'mixed') mCnt++;
		}
		var tabs = [
			{ id: 'all',    label: '全部' },
			{ id: 'proxy',  label: '代理 (' + pCnt + ')' },
			{ id: 'direct', label: '直连 (' + dCnt + ')' },
			{ id: 'mixed',  label: '混合 (' + mCnt + ')' }
		];
		el.innerHTML = tabs.map(function(t) {
			return '<button type="button" class="na-route-tab' + (cur === t.id ? ' is-active' : '') + '" data-rtab="' + t.id + '">' + t.label + '</button>';
		}).join('');
		el.querySelectorAll('[data-rtab]').forEach(function(btn) {
			btn.addEventListener('click', function() {
				self.setRouteFilter(btn.getAttribute('data-rtab'));
			});
		});
	},

	renderAlert: function() {
		var el = document.getElementById('na-alert');
		var textEl = document.getElementById('na-alert-text');
		if (!el || !textEl) return;

		var alerts = (this.state.data && this.state.data.alerts) || [];
		if (alerts.length === 0) {
			el.classList.remove('is-visible');
			return;
		}
		var names = [];
		for (var i = 0; i < alerts.length; i++) {
			var n = alerts[i].name || alerts[i].host;
			if (n && names.indexOf(n) === -1) names.push(n);
		}
		var preview = names.slice(0, 3).join('、') + (names.length > 3 ? ' 等' : '');
		textEl.textContent = '有 ' + names.length + ' 个去向值得看一眼：' + preview;
		el.classList.add('is-visible');
	},

	renderDevices: function() {
		var self = this;
		var col = document.getElementById('na-devices-col');
		if (!col) return;
		var devices = (this.state.data && this.state.data.devices) || [];
		var selDev = this.state.selectedDevice;
		var selDest = this.state.selectedDest;

		var html = '<div class="na-col-title">设备 · 谁在用</div>';
		if (devices.length === 0) {
			html += '<div class="na-dev-card"><div class="na-dev-main"><div class="na-dev-name">暂无活跃设备</div><div class="na-dev-ip">等待流量数据…</div></div></div>';
		} else {
			devices.forEach(function(dev) {
				var isSel = selDev === dev.mac;
				var isDim = false;
				if (selDev && !isSel) isDim = true;
				if (selDest && (!dev.dest_keys || dev.dest_keys.indexOf(selDest) === -1)) isDim = true;
				var active = (dev.tx_rate || 0) + (dev.rx_rate || 0) > 0;
				var rateHtml = active
					? '<span class="na-rate-up">↑ ' + fmtRate(dev.tx_rate) + '</span><span class="na-rate-down">↓ ' + fmtRate(dev.rx_rate) + '</span>'
					: '<span class="na-rate-idle">空闲</span>';

				html += '<div class="na-dev-card' + (isSel ? ' is-selected' : '') + (isDim ? ' is-dimmed' : '') + '" data-mac="' + escHtml(dev.mac) + '">'
					+ '<div class="na-dev-icon">' + deviceIconSvg(dev.name) + '</div>'
					+ '<div class="na-dev-main">'
					+ '<div class="na-dev-name" title="' + escHtml(dev.name + ' (' + dev.ip + ')') + '">' + escHtml(dev.name || dev.ip) + '</div>'
					+ (dev.name && dev.name !== dev.ip ? '<div class="na-dev-ip">' + escHtml(dev.ip) + '</div>' : '')
					+ '</div>'
					+ '<div class="na-rates">' + rateHtml + '</div>'
					+ '</div>';
			});
		}
		col.innerHTML = html;

		col.querySelectorAll('.na-dev-card[data-mac]').forEach(function(card) {
			card.addEventListener('click', function() {
				self.selectDevice(card.getAttribute('data-mac'));
			});
		});
	},

	renderRouter: function() {
		var col = document.getElementById('na-router-col');
		if (!col) return;
		var d = this.state.data || {};
		var s = d.summary || {};

		var statusText = '实时数据正常';
		var statusClass = 'na-status-ok';
		if (d.status === 'stopped') {
			statusText = '后台服务已停止';
			statusClass = 'na-status-err';
		} else if (d.status === 'netifyd_stopped') {
			statusText = 'netifyd 未运行';
			statusClass = 'na-status-err';
		} else if (d.status === 'connecting' || !d.netifyd_connected) {
			statusText = '正在连接 netifyd…';
			statusClass = 'na-status-warn';
		} else if (d.status === 'stale') {
			statusText = '数据已延迟';
			statusClass = 'na-status-warn';
		}

		var todayProxy = (s.today_proxy_tx || 0) + (s.today_proxy_rx || 0);
		var todayDirect = (s.today_direct_tx || 0) + (s.today_direct_rx || 0);

		col.innerHTML = '<div class="na-router-card" id="na-router-box">'
			+ '<div class="na-router-head">'
			+ '<div class="na-router-icon">' + routerIconSvg() + '</div>'
			+ '<div class="na-router-title">路由器</div>'
			+ '</div>'
			+ '<div class="na-router-tiles">'
			+ '<div class="na-tile"><div class="na-tile-label">↑ 上传</div><div class="na-tile-value is-up">' + fmtRate(s.tx_rate) + '</div></div>'
			+ '<div class="na-tile"><div class="na-tile-label">↓ 下载</div><div class="na-tile-value is-down">' + fmtRate(s.rx_rate) + '</div></div>'
			+ '</div>'
			+ '<div class="na-route-split">'
			+ '<div class="na-route-split-row">' + routeBadgeHtml('proxy', '代理') + '<span>↑ ' + fmtRate(s.proxy_tx_rate) + ' · ↓ ' + fmtRate(s.proxy_rx_rate) + '</span></div>'
			+ '<div class="na-route-split-row">' + routeBadgeHtml('direct', '直连') + '<span>↑ ' + fmtRate(s.direct_tx_rate) + ' · ↓ ' + fmtRate(s.direct_rx_rate) + '</span></div>'
			+ '</div>'
			+ '<div class="na-router-meta">'
			+ '<div>' + (s.active_device_count || 0) + ' 台设备正在传输 · 共 ' + (s.device_count || 0) + ' 台</div>'
			+ '<div>' + (s.active_dest_count || 0) + ' 个去向正在传输 · 共 ' + (s.dest_count || 0) + ' 个</div>'
			+ '<div>今天累计 ↑ ' + fmtBytes(s.today_tx) + ' ↓ ' + fmtBytes(s.today_rx) + '</div>'
			+ '<div>分流累计 代理 ' + fmtBytes(todayProxy) + ' · 直连 ' + fmtBytes(todayDirect) + '</div>'
			+ '<div>IPv6 连接：代理 ' + (s.ipv6_proxy_count || 0) + ' · 直连 ' + (s.ipv6_direct_count || 0)
			+ ((s.ipv6_bypass_count || 0) > 0 ? ' · <span class="na-status-err">绕过 ' + s.ipv6_bypass_count + '</span>' : '') + '</div>'
			+ '<div class="' + statusClass + '">' + statusText + (d.xray_log_active ? ' · Xray 规则已关联' : '') + '</div>'
			+ '</div>'
			+ '</div>';
	},

	renderDestinations: function() {
		var self = this;
		var col = document.getElementById('na-dests-col');
		if (!col) return;
		var allDests = this.getScopedDestinations();
		var rf = this.state.routeFilter || 'all';
		var dests = (rf === 'all') ? allDests : allDests.filter(function(d) {
			if (rf === 'proxy') return d.route === 'proxy' || d.route === 'mixed';
			if (rf === 'direct') return d.route === 'direct' || d.route === 'mixed';
			return d.route === rf;
		});
		var selDev = this.state.selectedDevice;
		var selDest = this.state.selectedDest;

		var limit = selDev ? 12 : MAX_VISIBLE_DESTS;
		var visible = this.state.showAllDests ? dests : dests.slice(0, limit);
		var hiddenCount = Math.max(0, dests.length - visible.length);

		var headerTitle = '去向 · 连到哪里';
		if (selDev) {
			var devName = selDev;
			var devs = (this.state.data && this.state.data.devices) || [];
			for (var i = 0; i < devs.length; i++) {
				if (devs[i].mac === selDev) { devName = devs[i].name || devs[i].ip || selDev; break; }
			}
			headerTitle = '去向 · ' + escHtml(devName) + ' (' + dests.length + ')';
		}

		var html = '<div class="na-col-title">' + headerTitle + '</div>';
		if (visible.length === 0) {
			html += '<div class="na-dest-card"><div class="na-dest-badge">?</div><div class="na-dest-main"><div class="na-dest-name">' + (selDev ? '该设备暂无匹配去向' : '暂无匹配去向') + '</div><div class="na-dest-sub">切换分流筛选或等待流量</div></div></div>';
		} else {
			visible.forEach(function(dst) {
				var isSel = selDest === dst.key;
				var isDim = !!(selDest && !isSel);

				var active = (dst.tx_rate || 0) + (dst.rx_rate || 0) > 0;
				var rateHtml = active
					? '<span class="na-rate-up">↑ ' + fmtRate(dst.tx_rate) + '</span><span class="na-rate-down">↓ ' + fmtRate(dst.rx_rate) + '</span>'
					: '<span class="na-rate-idle">空闲</span>';

				var subParts = [];
				var routeTip = '代理 ' + (dst.proxy_flows || 0) + ' 条 · 直连 ' + (dst.direct_flows || 0) + ' 条';
				if (dst.route_rules && dst.route_rules.length) {
					routeTip += ' (' + dst.route_rules.join(', ') + ')';
				}
				subParts.push(routeBadgeHtml(dst.route, null, routeTip));
				if (dst.ipv6_bypass) {
					subParts.push('<span class="na-bypass-pill" title="IPv4 走代理但 IPv6 走直连，建议检查 IPv6 分流规则">IPv6 绕过</span>');
				} else if ((dst.ipv6_flows || 0) > 0) {
					subParts.push('<span class="na-ip-pill is-v6" title="IPv6 代理 ' + (dst.ipv6_proxy_flows || 0) + ' 条 · IPv6 直连 ' + (dst.ipv6_direct_flows || 0) + ' 条">v6</span>');
				}
				if (dst.unencrypted) {
					subParts.push('<span class="na-unenc-pill">未加密</span>');
				}
				if (selDev) {
					subParts.push('<span>' + (dst.flow_count || 0) + ' 个连接</span>');
				} else if (active) {
					subParts.push('<span>' + (dst.device_count || 1) + ' 台设备</span>');
				} else {
					subParts.push('<span>' + (dst.flow_count || 0) + ' 个连接</span>');
				}

				html += '<div class="na-dest-card' + (isSel ? ' is-selected' : '') + (isDim ? ' is-dimmed' : '') + '" data-dest="' + escHtml(dst.key) + '">'
					+ '<div class="na-dest-badge">' + escHtml(destGlyph(dst)) + '</div>'
					+ '<div class="na-dest-main">'
					+ '<div class="na-dest-name" title="' + escHtml((dst.hosts || []).join(', ')) + '">' + escHtml(dst.name) + '</div>'
					+ '<div class="na-dest-sub">' + subParts.join('') + '</div>'
					+ '</div>'
					+ '<div class="na-rates">' + rateHtml + '</div>'
					+ '</div>';
			});

			if (hiddenCount > 0) {
				html += '<div class="na-dest-card" id="na-more-dests">'
					+ '<div class="na-dest-badge">+' + hiddenCount + '</div>'
					+ '<div class="na-dest-main"><div class="na-dest-name">其他 ' + hiddenCount + ' 个去向</div><div class="na-dest-sub"><span>显示全部</span></div></div>'
					+ '<div class="na-rates"><span class="na-rate-idle">空闲</span></div>'
					+ '</div>';
			} else if (this.state.showAllDests && dests.length > limit) {
				html += '<div class="na-dest-card" id="na-more-dests">'
					+ '<div class="na-dest-badge">▴</div>'
					+ '<div class="na-dest-main"><div class="na-dest-name">收起部分去向</div><div class="na-dest-sub"><span>仅显示前 ' + limit + ' 项</span></div></div>'
					+ '</div>';
			}
		}

		col.innerHTML = html;

		col.querySelectorAll('.na-dest-card[data-dest]').forEach(function(card) {
			card.addEventListener('click', function() {
				self.selectDest(card.getAttribute('data-dest'));
			});
		});

		var moreBtn = document.getElementById('na-more-dests');
		if (moreBtn) {
			moreBtn.addEventListener('click', function() {
				self.state.showAllDests = !self.state.showAllDests;
				self.renderDestinations();
				requestAnimationFrame(function() { self.redrawTopology(); });
			});
		}
	},

	getFilteredConnections: function() {
		var conns = (this.state.data && this.state.data.connections) || [];
		var selDev = this.state.selectedDevice;
		var selDest = this.state.selectedDest;
		var rf = this.state.routeFilter || 'all';
		var ipf = this.state.ipFilter || 'all';
		var ueOnly = this.state.unencryptedOnly;
		var q = this.state.searchQuery;

		return conns.filter(function(c) {
			if (selDev && c.device_mac !== selDev) return false;
			if (selDest && c.app_key !== selDest) return false;
			if (rf === 'proxy' && c.route !== 'proxy') return false;
			if (rf === 'direct' && c.route !== 'direct') return false;
			if (ipf === 'v6' && c.ip_version !== 6) return false;
			if (ipf === 'v4' && c.ip_version === 6) return false;
			if (ueOnly && c.encrypted) return false;
			if (q) {
				var hay = [c.device_name, c.device_ip, c.host, c.sni, c.other_ip, c.app_name, c.proto, c.route_label, c.ip_version === 6 ? 'ipv6 v6' : 'ipv4 v4'].join(' ').toLowerCase();
				if (hay.indexOf(q) === -1) return false;
			}
			return true;
		});
	},

	renderDetailHeader: function() {
		var el = document.getElementById('na-detail-count');
		if (!el) return;
		var d = this.state.data || {};
		var total = (d.summary && d.summary.conntrack_total) || (d.connections ? d.connections.length : 0);
		var tracked = d.connections ? d.connections.length : 0;
		var filtered = this.getFilteredConnections().length;
		var hasFilter = !!(this.state.selectedDevice || this.state.selectedDest || this.state.unencryptedOnly || this.state.routeFilter !== 'all' || this.state.ipFilter !== 'all' || this.state.searchQuery);
		if (hasFilter) {
			el.textContent = '· 筛选后 ' + filtered + ' / 共 ' + tracked + ' 条连接' + (total > tracked ? '（内核共 ' + total + ' 条）' : '');
		} else {
			el.textContent = '· ' + tracked + ' 条已识别连接' + (total > tracked ? '（内核共 ' + total + ' 条）' : '');
		}
	},

	renderFilterChips: function() {
		var self = this;
		var bar = document.getElementById('na-filter-chips');
		if (!bar) return;
		var allConns = (this.state.data && this.state.data.connections) || [];
		var selDev = this.state.selectedDevice;
		var selDest = this.state.selectedDest;
		var scopedConns = allConns.filter(function(c) {
			if (selDev && c.device_mac !== selDev) return false;
			if (selDest && c.app_key !== selDest) return false;
			return true;
		});
		var proxyCount = scopedConns.filter(function(c) { return c.route === 'proxy'; }).length;
		var directCount = scopedConns.filter(function(c) { return c.route === 'direct'; }).length;
		var v6Count = scopedConns.filter(function(c) { return c.ip_version === 6; }).length;
		var ueCount = scopedConns.filter(function(c) { return !c.encrypted; }).length;
		var rf = this.state.routeFilter || 'all';
		var ipf = this.state.ipFilter || 'all';

		var html = '<button type="button" class="na-chip-btn' + (rf === 'all' && ipf === 'all' && !this.state.unencryptedOnly ? ' is-active' : '') + '" data-dfilter="all">全部 (' + scopedConns.length + ')</button>'
			+ '<button type="button" class="na-chip-btn' + (rf === 'proxy' ? ' is-active' : '') + '" data-dfilter="proxy">代理 (' + proxyCount + ')</button>'
			+ '<button type="button" class="na-chip-btn' + (rf === 'direct' ? ' is-active' : '') + '" data-dfilter="direct">直连 (' + directCount + ')</button>'
			+ '<button type="button" class="na-chip-btn' + (ipf === 'v6' ? ' is-active' : '') + '" data-dfilter="v6">IPv6 (' + v6Count + ')</button>'
			+ '<button type="button" class="na-chip-btn' + (this.state.unencryptedOnly ? ' is-active' : '') + '" data-dfilter="unenc">未加密 (' + ueCount + ')</button>';

		if (selDev) {
			var devLabel = selDev;
			var devs = (this.state.data && this.state.data.devices) || [];
			for (var i = 0; i < devs.length; i++) {
				if (devs[i].mac === selDev) { devLabel = devs[i].name || devs[i].ip || selDev; break; }
			}
			html += '<button type="button" class="na-chip-btn is-active" data-clear="dev">设备: ' + escHtml(devLabel) + ' ×</button>';
		}
		if (selDest) {
			var destLabel = selDest;
			var dests = this.getScopedDestinations();
			for (var j = 0; j < dests.length; j++) {
				if (dests[j].key === selDest) { destLabel = dests[j].name || selDest; break; }
			}
			html += '<button type="button" class="na-chip-btn is-active" data-clear="dest">去向: ' + escHtml(destLabel) + ' ×</button>';
		}
		bar.innerHTML = html;

		bar.querySelectorAll('[data-dfilter]').forEach(function(btn) {
			btn.addEventListener('click', function() {
				var mode = btn.getAttribute('data-dfilter');
				if (mode === 'all') {
					self.state.routeFilter = 'all';
					self.state.ipFilter = 'all';
					self.state.unencryptedOnly = false;
				} else if (mode === 'proxy' || mode === 'direct') {
					self.state.routeFilter = (self.state.routeFilter === mode) ? 'all' : mode;
				} else if (mode === 'v6') {
					self.state.ipFilter = (self.state.ipFilter === 'v6') ? 'all' : 'v6';
				} else if (mode === 'unenc') {
					self.state.unencryptedOnly = !self.state.unencryptedOnly;
				}
				self.applyData(self.state.data);
			});
		});
		bar.querySelectorAll('[data-clear]').forEach(function(btn) {
			btn.addEventListener('click', function() {
				var target = btn.getAttribute('data-clear');
				if (target === 'dev') self.state.selectedDevice = null;
				else if (target === 'dest') self.state.selectedDest = null;
				self.applyData(self.state.data);
			});
		});
	},

	renderDetailTable: function() {
		var self = this;
		var tbody = document.getElementById('na-conn-tbody');
		if (!tbody) return;
		var rows = this.getFilteredConnections();
		if (rows.length === 0) {
			tbody.innerHTML = '<tr><td colspan="8" class="na-empty">没有符合当前筛选条件的连接</td></tr>';
			return;
		}
		var html = '';
		rows.slice(0, 150).forEach(function(c) {
			var hostLabel = c.sni || c.host || c.other_ip || '-';
			var portSuffix = c.other_port ? (':' + c.other_port) : '';
			var active = (c.tx_rate || 0) + (c.rx_rate || 0) > 0;
			var rateCell = active
				? '<span class="na-rate-up" style="display:inline">↑' + fmtRate(c.tx_rate) + '</span> <span class="na-rate-down" style="display:inline">↓' + fmtRate(c.rx_rate) + '</span>'
				: '<span class="na-rate-idle">空闲</span>';
			var secCell = c.encrypted
				? '<span class="na-sec-ok">加密</span>'
				: '<span class="na-sec-warn">' + escHtml(c.risk_reason || '未加密') + '</span>';

			var ipBadge = c.ip_version === 6
				? '<span class="na-ip-pill is-v6">v6</span> '
				: '<span class="na-ip-pill">v4</span> ';

			html += '<tr>'
				+ '<td><strong>' + escHtml(c.device_name || c.device_ip) + '</strong></td>'
				+ '<td class="na-host-cell" title="点击复制：' + escHtml(hostLabel) + '"><span class="na-copy-host" data-copy="' + escHtml(hostLabel) + '">' + escHtml(hostLabel) + (hostLabel === c.other_ip ? portSuffix : '') + '</span></td>'
				+ '<td>' + escHtml(c.app_name || '未识别') + '</td>'
				+ '<td>' + routeBadgeHtml(c.route, c.route_label) + '</td>'
				+ '<td>' + ipBadge + escHtml(c.proto || '-') + '</td>'
				+ '<td>' + secCell + '</td>'
				+ '<td>' + rateCell + '</td>'
				+ '<td>↑' + fmtBytes(c.tx_bytes) + ' / ↓' + fmtBytes(c.rx_bytes) + '</td>'
				+ '</tr>';
		});
		tbody.innerHTML = html;

		tbody.querySelectorAll('.na-copy-host[data-copy]').forEach(function(el) {
			el.addEventListener('click', function() {
				self.copyText(el.getAttribute('data-copy'));
			});
		});
	},

	renderFooter: function() {
		var self = this;
		var el = document.getElementById('na-footer');
		if (!el) return;
		var d = this.state.data || {};
		var svc = d.service || {};
		var geo = d.geosite || {};
		var uiVer = svc.ui_version || '0.3.0';
		var daemonVer = svc.daemon_version || '0.3.0';
		var netifyVer = svc.netifyd_version ? (' · netifyd ' + svc.netifyd_version) : '';
		var geoText = geo.loaded ? (' · Geosite ' + (geo.tags || 0) + ' 品牌库 (' + (geo.domains || 0) + ' 域名)') : '';
		var running = svc.netauditd_running !== false;

		el.innerHTML = '<span>NetAudit · 界面 ' + escHtml(uiVer) + ' · 后台服务 ' + escHtml(daemonVer) + escHtml(netifyVer) + escHtml(geoText) + ' · </span>'
			+ '<a href="#" id="na-toggle-svc">' + (running ? '关闭 NetAudit' : '启动 NetAudit') + '</a>';

		var toggle = document.getElementById('na-toggle-svc');
		if (toggle) {
			toggle.addEventListener('click', function(ev) {
				ev.preventDefault();
				self.toggleService(running);
			});
		}
	},

	// ===== SVG Bezier Topology + Canvas Particle Overlay =====
	redrawTopology: function() {
		var stage = document.getElementById('na-stage');
		var svg = document.getElementById('na-svg');
		var canvas = document.getElementById('na-canvas');
		var routerBox = document.getElementById('na-router-box');
		if (!stage || !svg || !canvas || !routerBox) return;

		var rect = stage.getBoundingClientRect();
		if (rect.width < 100 || rect.height < 50) return;

		var dpr = window.devicePixelRatio || 1;
		svg.setAttribute('viewBox', '0 0 ' + rect.width + ' ' + rect.height);
		canvas.width = Math.round(rect.width * dpr);
		canvas.height = Math.round(rect.height * dpr);

		var rRect = routerBox.getBoundingClientRect();
		var routerLeft = { x: rRect.left - rect.left, y: rRect.top - rect.top + rRect.height / 2 };
		var routerRight = { x: rRect.right - rect.left, y: rRect.top - rect.top + rRect.height / 2 };

		var cs = window.getComputedStyle(this.rootEl);
		var idleColor = cs.getPropertyValue('--na-line-idle').trim() || '#e2e5ec';
		var activeColor = cs.getPropertyValue('--na-line-active').trim() || '#c8ceda';

		var devices = (this.state.data && this.state.data.devices) || [];
		var dests = this.getScopedDestinations();
		var devByMac = {};
		devices.forEach(function(d) { devByMac[d.mac] = d; });
		var destByKey = {};
		dests.forEach(function(d) { destByKey[d.key] = d; });

		var curves = [];
		var SVG_NS = 'http://www.w3.org/2000/svg';
		while (svg.firstChild) svg.removeChild(svg.firstChild);
		var frag = document.createDocumentFragment();

		function appendCurve(p0, p1, p2, p3, total, dimmed, width) {
			var path = document.createElementNS(SVG_NS, 'path');
			path.setAttribute('d', 'M' + p0.x.toFixed(1) + ',' + p0.y.toFixed(1)
				+ ' C' + p1.x.toFixed(1) + ',' + p1.y.toFixed(1)
				+ ' ' + p2.x.toFixed(1) + ',' + p2.y.toFixed(1)
				+ ' ' + p3.x.toFixed(1) + ',' + p3.y.toFixed(1));
			path.setAttribute('fill', 'none');
			path.setAttribute('stroke', total > 0 ? activeColor : idleColor);
			path.setAttribute('stroke-width', width.toFixed(1));
			path.setAttribute('stroke-linecap', 'round');
			path.setAttribute('opacity', dimmed ? '0.24' : '0.92');
			frag.appendChild(path);
		}

		// Device -> Router curves
		stage.querySelectorAll('.na-dev-card[data-mac]').forEach(function(card) {
			var mac = card.getAttribute('data-mac');
			var dev = devByMac[mac] || {};
			var cr = card.getBoundingClientRect();
			var p0 = { x: cr.right - rect.left, y: cr.top - rect.top + cr.height / 2 };
			var p3 = routerLeft;
			var dx = (p3.x - p0.x) * 0.48;
			var p1 = { x: p0.x + dx, y: p0.y };
			var p2 = { x: p3.x - dx, y: p3.y };
			var tx = dev.tx_rate || 0;
			var rx = dev.rx_rate || 0;
			var total = tx + rx;
			var dimmed = card.classList.contains('is-dimmed');
			var width = strokeWidthForRate(total);

			appendCurve(p0, p1, p2, p3, total, dimmed, width);

			if (total > 0 && !dimmed) {
				curves.push({ p0: p0, p1: p1, p2: p2, p3: p3, tx: tx, rx: rx, width: width });
			}
		});

		// Router -> Destination curves
		stage.querySelectorAll('.na-dest-card').forEach(function(card) {
			var key = card.getAttribute('data-dest');
			var dst = key ? (destByKey[key] || {}) : {};
			var cr = card.getBoundingClientRect();
			var p0 = routerRight;
			var p3 = { x: cr.left - rect.left, y: cr.top - rect.top + cr.height / 2 };
			var dx = (p3.x - p0.x) * 0.48;
			var p1 = { x: p0.x + dx, y: p0.y };
			var p2 = { x: p3.x - dx, y: p3.y };
			var tx = dst.tx_rate || 0;
			var rx = dst.rx_rate || 0;
			var total = tx + rx;
			var dimmed = card.classList.contains('is-dimmed');
			var width = strokeWidthForRate(total);

			appendCurve(p0, p1, p2, p3, total, dimmed, width);

			if (total > 0 && !dimmed) {
				curves.push({ p0: p0, p1: p1, p2: p2, p3: p3, tx: tx, rx: rx, width: width });
			}
		});

		svg.appendChild(frag);
		this.state.curves = curves;
	},

	startAnimationLoop: function() {
		var self = this;
		if (this.state.reducedMotion || this.state.rafId) return;

		this.state.lastFrameTs = performance.now();
		var tick = function(ts) {
			self.state.rafId = requestAnimationFrame(tick);
			if (document.hidden) return;
			var dt = Math.min(0.1, (ts - self.state.lastFrameTs) / 1000);
			self.state.lastFrameTs = ts;
			self.drawParticles(ts / 1000, dt);
		};
		this.state.rafId = requestAnimationFrame(tick);
	},

	stopAnimationLoop: function() {
		if (this.state.rafId) {
			cancelAnimationFrame(this.state.rafId);
			this.state.rafId = null;
		}
	},

	drawParticles: function(nowSec) {
		var canvas = document.getElementById('na-canvas');
		if (!canvas || !this.rootEl) return;
		var ctx = canvas.getContext('2d');
		if (!ctx) return;

		var dpr = window.devicePixelRatio || 1;
		ctx.clearRect(0, 0, canvas.width, canvas.height);

		var curves = this.state.curves;
		if (!curves || curves.length === 0) return;

		var cs = window.getComputedStyle(this.rootEl);
		var upColor = cs.getPropertyValue('--na-up').trim() || '#d97328';
		var downColor = cs.getPropertyValue('--na-down').trim() || '#3182bd';

		ctx.save();
		ctx.scale(dpr, dpr);

		for (var i = 0; i < curves.length; i++) {
			var c = curves[i];
			var rBase = Math.max(1.8, Math.min(3.4, c.width * 0.45));

			// Upload particles (left -> right, orange)
			if (c.tx > 0) {
				var upCount = Math.min(6, Math.max(2, Math.floor(1 + Math.log10(1 + c.tx / 1024))));
				var upSpeed = 0.22 + Math.min(0.55, Math.log10(1 + c.tx / 512) * 0.16);
				ctx.fillStyle = upColor;
				for (var u = 0; u < upCount; u++) {
					var tu = ((nowSec * upSpeed) + (u / upCount) + (i * 0.17)) % 1;
					var pu = evalCubicBezier(c.p0, c.p1, c.p2, c.p3, tu);
					ctx.beginPath();
					ctx.arc(pu.x, pu.y, rBase, 0, Math.PI * 2);
					ctx.fill();
				}
			}

			// Download particles (right -> left, blue)
			if (c.rx > 0) {
				var dnCount = Math.min(6, Math.max(2, Math.floor(1 + Math.log10(1 + c.rx / 1024))));
				var dnSpeed = 0.22 + Math.min(0.55, Math.log10(1 + c.rx / 512) * 0.16);
				ctx.fillStyle = downColor;
				for (var d = 0; d < dnCount; d++) {
					var td = 1 - (((nowSec * dnSpeed) + (d / dnCount) + (i * 0.29)) % 1);
					var pd = evalCubicBezier(c.p0, c.p1, c.p2, c.p3, td);
					ctx.beginPath();
					ctx.arc(pd.x, pd.y, rBase, 0, Math.PI * 2);
					ctx.fill();
				}
			}
		}
		ctx.restore();
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
