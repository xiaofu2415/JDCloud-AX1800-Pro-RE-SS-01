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

// Offline vector brand icons (~45 popular services, zero external requests, zero privacy leak)
var BRAND_ICONS = {
	// AI
	openai: {
		bg: 'rgba(16,163,127,0.16)', fg: '#10a37f',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.07zM13.26 22.43a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5zM3.6 18.3a4.47 4.47 0 0 1-.54-3.01l.14.09 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06l-4.84 2.79a4.5 4.5 0 0 1-6.13-1.65zM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0L4 14a4.5 4.5 0 0 1-1.66-6.1zm16.6 3.86L13.1 8.36l2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.67a.79.79 0 0 0-.4-.66zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.69zM8.31 12.86 6.29 11.7a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08-4.78 2.76a.8.8 0 0 0-.4.68zm1.1-2.37 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5z"/></svg>'
	},
	anthropic: {
		bg: 'rgba(217,119,87,0.16)', fg: '#d97757',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M13.8 4h3.1L22 20h-3.1l-1.1-3.6h-4.7L12 20H8.9L13.8 4zm-.1 9.8h3.1L15.3 8.5l-1.6 5.3zM2 20 7.2 4h3.1L5.1 20H2z"/></svg>'
	},
	deepseek: {
		bg: 'rgba(77,107,254,0.16)', fg: '#4d6bfe',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13c0-4.5 3.5-8 8-8 3.6 0 6.5 2.2 7.5 5.4.6 1.9-.4 4.1-2.2 5-1.9.9-4.1.6-5.8-.5-1.5-1-3.3-1-4.8-.1C5.1 15.8 4 14.5 4 13z"/><circle cx="14.5" cy="10.5" r="1.2" fill="currentColor" stroke="none"/></svg>'
	},
	// Global Tech & Cloud
	google: {
		bg: 'rgba(66,133,244,0.14)', fg: '#4285f4',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.97 10.97 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>'
	},
	youtube: {
		bg: 'rgba(255,0,0,0.14)', fg: '#ff0000',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>'
	},
	apple: {
		bg: 'rgba(148,163,184,0.18)', fg: 'currentColor',
		svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.08-.52 2.72-1.3z"/></svg>'
	},
	github: {
		bg: 'rgba(148,163,184,0.18)', fg: 'currentColor',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5A12 12 0 0 0 8.2 23.9c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.8-1.3-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5z"/></svg>'
	},
	microsoft: {
		bg: 'rgba(0,164,239,0.14)', fg: '#00a4ef',
		svg: '<svg width="16" height="16" viewBox="0 0 24 24"><rect x="2" y="2" width="9.3" height="9.3" fill="#F25022"/><rect x="12.7" y="2" width="9.3" height="9.3" fill="#7FBA00"/><rect x="2" y="12.7" width="9.3" height="9.3" fill="#00A4EF"/><rect x="12.7" y="12.7" width="9.3" height="9.3" fill="#FFB900"/></svg>'
	},
	cloudflare: {
		bg: 'rgba(243,128,32,0.16)', fg: '#f38020',
		svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 17.5H6.2a3.7 3.7 0 0 1-.5-7.4A5.2 5.2 0 0 1 15.8 9a3.5 3.5 0 0 1 .7 6.9v1.6zm2.6 0h-1.6v-3.1h1.3a1.9 1.9 0 0 1 .3 3.1z"/></svg>'
	},
	amazon: {
		bg: 'rgba(255,153,0,0.16)', fg: '#ff9900',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 14V9.5a2.5 2.5 0 0 1 5 0V14m-5-2.2h5"/><path d="M4 17.5c4.5 2.6 11.5 2.6 16-.2"/><path d="M18.5 16l2 1.2-1 2.1"/></svg>'
	},
	aws: {
		bg: 'rgba(255,153,0,0.16)', fg: '#ff9900',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 16.5c4.5 2.8 11.5 2.8 16 0"/><path d="M7 12l2-6 2 6m-3.4-1.8h2.8M13.5 6l1.5 6 1.5-4.5L18 12l1.5-6"/></svg>'
	},
	adobe: {
		bg: 'rgba(250,15,0,0.15)', fg: '#fa0f00',
		svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M14.5 3H22v18l-7.5-18zM9.5 3H2v18L9.5 3zM12 9.6 16.8 21h-3.2l-1.4-3.6H9.3L12 9.6z"/></svg>'
	},
	x: {
		bg: 'rgba(148,163,184,0.18)', fg: 'currentColor',
		svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M18.24 2.25h3.31l-7.23 8.26L22.82 21.75h-6.66l-5.21-6.82-5.97 6.82H1.67l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64z"/></svg>'
	},
	telegram: {
		bg: 'rgba(38,165,228,0.16)', fg: '#26a5e4',
		svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M21.9 4.3c.3-1.2-.5-1.7-1.5-1.3L2.8 9.8c-1.2.5-1.2 1.2-.2 1.5l4.5 1.4 10.5-6.6c.5-.3.9-.1.6.2l-8.5 7.7-.3 4.7c.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l2.7-14.4z"/></svg>'
	},
	discord: {
		bg: 'rgba(88,101,242,0.16)', fg: '#5865f2',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M20.3 4.4A19.7 19.7 0 0 0 15.4 3l-.6 1.2a18 18 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.4C.6 9.1-.2 13.7.2 18.2a20 20 0 0 0 6 3l1.3-2.1a13 13 0 0 1-2-.9l.5-.4a14 14 0 0 0 12 0l.5.4a13 13 0 0 1-2 .9l1.3 2.1a20 20 0 0 0 6-3c.5-5.2-.8-9.8-3.5-13.8zM8.5 15.4c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3zm7 0c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3z"/></svg>'
	},
	whatsapp: {
		bg: 'rgba(37,211,102,0.16)', fg: '#25d366',
		svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.3 1.1-1.8 1.2-.5.1-1.1.1-1.8-.1a14 14 0 0 1-6.5-5.6c-.5-.7-1-1.9-1-2.8s.5-1.5.7-1.7c.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .6l-.4.6c-.1.2-.3.3-.1.6.2.3.9 1.5 2 2.4 1.3 1.1 2.4 1.5 2.7 1.6.3.1.5.1.7-.1l.8-1c.2-.2.4-.2.6-.1l1.9.9c.3.1.5.2.5.4 0 .2 0 .9-.2 1.5z"/></svg>'
	},
	netflix: {
		bg: 'rgba(229,9,20,0.16)', fg: '#e50914',
		svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M5 2h4.2l5.6 13.6V2H19v20h-4.2L9.2 8.4V22H5V2z"/></svg>'
	},
	spotify: {
		bg: 'rgba(29,185,84,0.16)', fg: '#1db954',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.6 14.4a.7.7 0 0 1-1 .2c-2.6-1.6-6-2-9.9-1.1a.7.7 0 0 1-.3-1.4c4.3-1 8-.5 11 1.3.3.2.4.7.2 1zm1.2-2.7a.9.9 0 0 1-1.2.3c-3-1.8-7.5-2.4-11-1.3a.9.9 0 1 1-.5-1.7c4-1.2 9-.6 12.4 1.5.4.2.5.8.3 1.2zm.1-2.8C14.3 8.8 8.4 8.6 5 9.6a1.1 1.1 0 1 1-.6-2.1c4-1.2 10.5-1 14.6 1.5a1.1 1.1 0 0 1-1.1 1.9z"/></svg>'
	},
	steam: {
		bg: 'rgba(102,192,244,0.16)', fg: '#66c0f4',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-9.9 8.7l5.3 2.2a2.8 2.8 0 0 1 1.6-.5l2.4-3.5v-.1a3.8 3.8 0 1 1 3.8 3.8h-.1l-3.4 2.5a2.8 2.8 0 0 1-5.5.6L2.4 14A10 10 0 1 0 12 2zm3.2 4.3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg>'
	},
	meta: {
		bg: 'rgba(8,102,255,0.16)', fg: '#0866ff',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M4.5 16c-1.5 0-2.5-1.5-2.5-3.8C2 8.7 4 6 6.2 6c1.9 0 3.3 1.8 5.8 5.8 2.5 4 3.9 4.2 5.5 4.2 1.6 0 2.5-1.5 2.5-3.8C20 8.7 18 6 15.8 6c-1.9 0-3.2 1.8-5.8 5.8C7.5 15.8 6.1 16 4.5 16z"/></svg>'
	},
	instagram: {
		bg: 'rgba(225,48,108,0.16)', fg: '#e1306c',
		svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>'
	},
	tiktok: {
		bg: 'rgba(254,44,85,0.15)', fg: '#fe2c55',
		svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 5.8A4.8 4.8 0 0 1 15.2 2h-3.1v13.2a2.6 2.6 0 1 1-1.8-2.5V9.5a5.8 5.8 0 1 0 4.9 5.7V8.6a7.8 7.8 0 0 0 4.6 1.5V7a4.8 4.8 0 0 1-3.2-1.2z"/></svg>'
	},
	tailscale: {
		bg: 'rgba(148,163,184,0.18)', fg: 'currentColor',
		svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="5" r="2.2" opacity=".35"/><circle cx="12" cy="5" r="2.2" opacity=".35"/><circle cx="19" cy="5" r="2.2" opacity=".35"/><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/><circle cx="5" cy="19" r="2.2" opacity=".35"/><circle cx="12" cy="19" r="2.2"/><circle cx="19" cy="19" r="2.2" opacity=".35"/></svg>'
	},
	digicert: {
		bg: 'rgba(1,116,195,0.16)', fg: '#0174c3',
		svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2 4 5v6c0 5.5 3.4 9.6 8 11 4.6-1.4 8-5.5 8-11V5l-8-3z"/><path d="m9 12 2 2 4-4"/></svg>'
	},
	// China Ecosystem
	wechat: {
		bg: 'rgba(7,193,96,0.16)', fg: '#07c160',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M9.2 3.5C5 3.5 1.5 6.4 1.5 10c0 2 1.1 3.8 2.8 5l-.7 2.2 2.5-1.3c1 .3 2 .5 3.1.5h.5A6.6 6.6 0 0 1 9 13.8c0-3.3 3.1-6 7-6h.6C15.9 5.3 12.8 3.5 9.2 3.5zM6.6 8.6a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm5 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm10.9 5.6c0-2.9-2.8-5.2-6.3-5.2s-6.3 2.3-6.3 5.2 2.8 5.2 6.3 5.2c.8 0 1.6-.1 2.3-.4l2.1 1.1-.6-1.8c1.5-1 2.5-2.5 2.5-4.1zm-8.4-.7a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7zm4.2 0a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7z"/></svg>'
	},
	tencent: {
		bg: 'rgba(18,183,245,0.16)', fg: '#12b7f5',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C7.8 2 6.4 5.3 6.4 8.2c0 .6-.8 1.8-1.5 3.2-.6 1.2-.5 2.5.1 2.7.5.2 1-.6 1.3-1.2.4 1.6 1.4 3 2.7 3.8-.7.4-1.7 1.1-1.5 1.7.2.6 2 .8 3.4.5.4-.1.8-.3 1.1-.5.3.2.7.4 1.1.5 1.4.3 3.2.1 3.4-.5.2-.6-.8-1.3-1.5-1.7 1.3-.8 2.3-2.2 2.7-3.8.3.6.8 1.4 1.3 1.2.6-.2.7-1.5.1-2.7-.7-1.4-1.5-2.6-1.5-3.2C17.6 5.3 16.2 2 12 2z"/></svg>'
	},
	feishu: {
		bg: 'rgba(0,214,185,0.16)', fg: '#00d6b9',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M4.2 5.6 12.8 10 9.6 13.2 3.5 9.8a1 1 0 0 1-.4-1.2l.4-2.4c.1-.5.4-.8.7-.6z" opacity=".75"/><path d="M20.4 7.4 11.2 18.8c-.5.6-1.4.7-2 .2l-4-3.3 8.4-4.5 6.3-4.3c.5-.3.9.1.5.5z"/></svg>'
	},
	lark: {
		bg: 'rgba(0,214,185,0.16)', fg: '#00d6b9',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M4.2 5.6 12.8 10 9.6 13.2 3.5 9.8a1 1 0 0 1-.4-1.2l.4-2.4c.1-.5.4-.8.7-.6z" opacity=".75"/><path d="M20.4 7.4 11.2 18.8c-.5.6-1.4.7-2 .2l-4-3.3 8.4-4.5 6.3-4.3c.5-.3.9.1.5.5z"/></svg>'
	},
	bytedance: {
		bg: 'rgba(60,140,255,0.16)', fg: '#3c8cff',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="6" width="3" height="12" rx="1.2"/><rect x="8.3" y="10" width="3" height="8" rx="1.2" opacity=".75"/><rect x="13.6" y="7.5" width="3" height="9" rx="1.2" opacity=".88"/><rect x="18.8" y="4" width="3" height="14" rx="1.2"/></svg>'
	},
	douyin: {
		bg: 'rgba(254,44,85,0.15)', fg: '#fe2c55',
		svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 5.8A4.8 4.8 0 0 1 15.2 2h-3.1v13.2a2.6 2.6 0 1 1-1.8-2.5V9.5a5.8 5.8 0 1 0 4.9 5.7V8.6a7.8 7.8 0 0 0 4.6 1.5V7a4.8 4.8 0 0 1-3.2-1.2z"/></svg>'
	},
	doubao: {
		bg: 'rgba(78,110,242,0.16)', fg: '#4e6ef2',
		svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><circle cx="9.3" cy="11" r="1.2" fill="currentColor" stroke="none"/><circle cx="14.7" cy="11" r="1.2" fill="currentColor" stroke="none"/><path d="M9.5 15c1.5 1.2 3.5 1.2 5 0" stroke-linecap="round"/></svg>'
	},
	bilibili: {
		bg: 'rgba(251,114,153,0.16)', fg: '#fb7299',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 4 3 3m7-3-3 3"/><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 12.5v1.8m6-1.8v1.8"/></svg>'
	},
	alibaba: { bg: 'rgba(255,106,0,0.16)', fg: '#ff6a00', glyph: '阿' },
	taobao:  { bg: 'rgba(255,80,0,0.16)',  fg: '#ff5000', glyph: '淘' },
	alipay:  { bg: 'rgba(22,119,255,0.16)', fg: '#1677ff', glyph: '支' },
	dingtalk:{ bg: 'rgba(0,137,255,0.16)', fg: '#0089ff', glyph: '钉' },
	jd:      { bg: 'rgba(228,57,60,0.16)', fg: '#e4393c', glyph: '京' },
	xiaomi: {
		bg: 'rgba(255,105,0,0.16)', fg: '#ff6900',
		svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M3 7h8.2a3.8 3.8 0 0 1 3.8 3.8V17h-2.8v-6.2a1 1 0 0 0-1-1H5.8V17H3V7zm4.5 4.8h2.6V17H7.5v-5.2zM18.2 7H21v10h-2.8V7z"/></svg>'
	},
	huawei: {
		bg: 'rgba(207,10,44,0.16)', fg: '#cf0a2c',
		svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 15.5c-.6-3.8-2.6-8.4-1.5-10.5.7-1.3 2.3-1.3 3 0 1.1 2.1-.9 6.7-1.5 10.5zm-1.4.4C7.8 13 4.3 9.7 4.7 7.7c.3-1.4 1.8-2 2.9-1 1.6 1.5 2.4 5.9 3 9.2zm2.8 0c.6-3.3 1.4-7.7 3-9.2 1.1-1 2.6-.4 2.9 1 .4 2-3.1 5.3-5.9 8.2zm-3.7 1.3c-3-.9-6.6-2.5-7-4.2-.3-1.2.8-2.1 2-1.7 1.8.6 3.7 3.5 5 5.9zm4.6 0c1.3-2.4 3.2-5.3 5-5.9 1.2-.4 2.3.5 2 1.7-.4 1.7-4 3.3-7 4.2z"/></svg>'
	},
	honor:       { bg: 'rgba(0,181,226,0.16)', fg: '#00b5e2', glyph: '荣' },
	oppo:        { bg: 'rgba(27,167,132,0.16)', fg: '#1ba784', glyph: 'O' },
	vivo:        { bg: 'rgba(65,95,255,0.16)', fg: '#415fff', glyph: 'V' },
	netease:     { bg: 'rgba(212,60,51,0.16)', fg: '#d43c33', glyph: '网' },
	baidu: {
		bg: 'rgba(41,50,225,0.16)', fg: '#4e6ef2',
		svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><ellipse cx="7" cy="9" rx="1.8" ry="2.5"/><ellipse cx="10.8" cy="6.6" rx="1.7" ry="2.4"/><ellipse cx="14.9" cy="6.8" rx="1.7" ry="2.4"/><ellipse cx="18.2" cy="9.7" rx="1.8" ry="2.5"/><path d="M12 11.2c-3 0-5.4 2.3-5.4 4.7 0 2 1.7 3.1 3.5 3.1.9 0 1.5-.3 1.9-.3s1 .3 1.9.3c1.8 0 3.5-1.1 3.5-3.1 0-2.4-2.4-4.7-5.4-4.7z"/></svg>'
	},
	amap:        { bg: 'rgba(30,136,229,0.16)', fg: '#1e88e5', glyph: '高' },
	meituan:     { bg: 'rgba(245,180,0,0.18)',  fg: '#d49b00', glyph: '美' },
	eleme:       { bg: 'rgba(0,149,255,0.16)',  fg: '#0095ff', glyph: '饿' },
	pinduoduo:   { bg: 'rgba(224,46,36,0.16)',  fg: '#e02e24', glyph: '拼' },
	xiaohongshu: { bg: 'rgba(255,36,66,0.16)',  fg: '#ff2442', glyph: '红' },
	kuaishou:    { bg: 'rgba(255,73,6,0.16)',   fg: '#ff4906', glyph: '快' },
	iqiyi:       { bg: 'rgba(0,190,6,0.16)',    fg: '#00be06', glyph: '奇' },
	zhihu:       { bg: 'rgba(0,102,255,0.16)',  fg: '#0066ff', glyph: '知' },
	weibo:       { bg: 'rgba(230,22,45,0.16)',  fg: '#e6162d', glyph: '微' },
	sogou:       { bg: 'rgba(255,102,0,0.16)',  fg: '#ff6600', glyph: '搜' },
	unknown:     { bg: 'rgba(148,163,184,0.15)', fg: '#94a3b8', glyph: '?' }
};

var HASH_PALETTE = [
	{ bg: 'rgba(59,130,246,0.16)',  fg: '#3b82f6' },
	{ bg: 'rgba(16,185,129,0.16)',  fg: '#10b981' },
	{ bg: 'rgba(139,92,246,0.16)',  fg: '#8b5cf6' },
	{ bg: 'rgba(245,158,11,0.16)',  fg: '#d97706' },
	{ bg: 'rgba(236,72,153,0.16)',  fg: '#ec4899' },
	{ bg: 'rgba(20,184,166,0.16)',  fg: '#14b8a6' },
	{ bg: 'rgba(99,102,241,0.16)',  fg: '#6366f1' },
	{ bg: 'rgba(249,115,22,0.16)',  fg: '#ea580c' }
];

function hashColor(str) {
	var h = 0;
	for (var i = 0; i < str.length; i++) {
		h = ((h << 5) - h) + str.charCodeAt(i);
		h |= 0;
	}
	return HASH_PALETTE[Math.abs(h) % HASH_PALETTE.length];
}

function lookupBrandIcon(dest) {
	var k = String(dest.key || '').toLowerCase();
	var n = String(dest.name || '').toLowerCase();
	if (BRAND_ICONS[k]) return BRAND_ICONS[k];

	// Prefix / sub-brand match (e.g. "google-deepmind" -> google, "apple-intelligence" -> apple, "tencent-dev" -> tencent)
	var aliases = [
		['openai', 'openai'], ['chatgpt', 'openai'],
		['anthropic', 'anthropic'], ['claude', 'anthropic'],
		['deepseek', 'deepseek'],
		['youtube', 'youtube'], ['google', 'google'], ['deepmind', 'google'], ['gemini', 'google'],
		['apple', 'apple'], ['icloud', 'apple'],
		['github', 'github'],
		['microsoft', 'microsoft'], ['azure', 'microsoft'], ['bing', 'microsoft'], ['office', 'microsoft'],
		['cloudflare', 'cloudflare'],
		['aws', 'aws'], ['amazon', 'amazon'],
		['adobe', 'adobe'],
		['twitter', 'x'],
		['telegram', 'telegram'], ['discord', 'discord'], ['whatsapp', 'whatsapp'],
		['netflix', 'netflix'], ['spotify', 'spotify'], ['steam', 'steam'],
		['facebook', 'meta'], ['meta', 'meta'], ['instagram', 'instagram'],
		['tiktok', 'tiktok'], ['tailscale', 'tailscale'], ['digicert', 'digicert'],
		['wechat', 'wechat'], ['weixin', 'wechat'], ['tencent', 'tencent'],
		['feishu', 'feishu'], ['lark', 'lark'],
		['douyin', 'douyin'], ['doubao', 'doubao'], ['bytedance', 'bytedance'],
		['bilibili', 'bilibili'], ['alipay', 'alipay'], ['taobao', 'taobao'], ['alibaba', 'alibaba'], ['aliyun', 'alibaba'],
		['dingtalk', 'dingtalk'], ['jd', 'jd'], ['xiaomi', 'xiaomi'], ['huawei', 'huawei'],
		['honor', 'honor'], ['oppo', 'oppo'], ['vivo', 'vivo'], ['netease', 'netease'],
		['baidu', 'baidu'], ['amap', 'amap'], ['meituan', 'meituan'], ['eleme', 'eleme'],
		['pinduoduo', 'pinduoduo'], ['pdd', 'pinduoduo'], ['xiaohongshu', 'xiaohongshu'], ['xhs', 'xiaohongshu'],
		['kuaishou', 'kuaishou'], ['iqiyi', 'iqiyi'], ['zhihu', 'zhihu'], ['weibo', 'weibo'], ['sogou', 'sogou']
	];
	for (var i = 0; i < aliases.length; i++) {
		var pat = aliases[i][0];
		if (k.indexOf(pat) !== -1 || n.indexOf(pat) !== -1) {
			return BRAND_ICONS[aliases[i][1]];
		}
	}
	return null;
}

function destBadgeHtml(dest) {
	var brand = lookupBrandIcon(dest);
	if (brand) {
		var style = 'background:' + brand.bg + ';color:' + brand.fg + ';';
		var inner = brand.svg ? brand.svg : escHtml(brand.glyph || '?');
		return '<div class="na-dest-badge" style="' + style + '">' + inner + '</div>';
	}
	var label = String(dest.name || '?').trim();
	var ch = label.charAt(0).toUpperCase() || '?';
	var col = hashColor(String(dest.key || label));
	return '<div class="na-dest-badge" style="background:' + col.bg + ';color:' + col.fg + ';">' + escHtml(ch) + '</div>';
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
			link.href = L.resource('netaudit/netaudit.css') + '?v=0.3.2';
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
					+ destBadgeHtml(dst)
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
		var idleColor = cs.getPropertyValue('--na-line-idle').trim() || '#d6dbe5';
		var activeColor = cs.getPropertyValue('--na-line-active').trim() || '#b6bfcf';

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
