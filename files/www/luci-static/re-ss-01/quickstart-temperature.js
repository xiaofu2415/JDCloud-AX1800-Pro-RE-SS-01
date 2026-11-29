(function () {
  "use strict";

  // QuickStart's closed backend returns an empty temperature result on the
  // Qualcomm RE-SS-01 thermal-zone layout. Fill only a missing value and keep
  // the upstream response untouched when it already contains a temperature.
  var fallbackPath = "/cgi-bin/luci/admin/status/re_ss_01_cpu_temperature";
  var homeSummaryPath = "/cgi-bin/luci/admin/status/re_ss_01_home_summary";
  var quickstartPaths = /\/cgi-bin\/luci\/istore\/system\/(?:status|cpu\/temperature)\/?$/;
  var moduleSettingsPath = /\/cgi-bin\/luci\/istore\/system\/module-settings\/?$/;
  var customModulesKey = "re_ss_01_quickstart_modules_customized";
  var defaultHiddenModules = ["storage", "downloadService", "remoteDomain"];
  var originalFetch = window.fetch;

  if (typeof originalFetch !== "function" || window.__reSs01TemperatureAdapter) {
    return;
  }
  window.__reSs01TemperatureAdapter = true;

  function readFallbackTemperature() {
    return originalFetch.call(window, fallbackPath, {
      credentials: "same-origin",
      cache: "no-store"
    }).then(function (response) {
      if (!response.ok) {
        return null;
      }
      return response.json();
    }).then(function (body) {
      var value = body && body.result && Number(body.result.cpuTemperature);
      return value > 0 ? value : null;
    });
  }

  function hasCustomizedModules() {
    try {
      return window.localStorage && window.localStorage.getItem(customModulesKey) === "1";
    } catch (e) {
      return false;
    }
  }

  function markCustomizedModules() {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(customModulesKey, "1");
      }
    } catch (e) {
      // ignore storage errors
    }
  }

  window.fetch = function (input, init) {
    var requestUrl = typeof input === "string" ? input : input && input.url;
    var method = (init && init.method) || (typeof input === "object" && input && input.method) || "GET";
    var pathname;

    try {
      pathname = new URL(requestUrl, window.location.href).pathname;
    } catch (error) {
      return originalFetch.call(this, input, init);
    }

    // Track explicit user module customization so we only apply RE-SS-01's
    // decluttered default hidden modules when no user preference exists yet.
    if (moduleSettingsPath.test(pathname) && String(method).toUpperCase() === "POST") {
      markCustomizedModules();
    }

    return originalFetch.call(this, input, init).then(function (response) {
      if (moduleSettingsPath.test(pathname) && String(method).toUpperCase() === "GET" && !hasCustomizedModules()) {
        return response.clone().json().then(function (body) {
          var current = body && body.result && body.result.diableDisplay;
          var empty = !Array.isArray(current) || current.length === 0 || (current.length === 1 && !current[0]);
          if (!empty) {
            return response;
          }
          var merged = body || {};
          merged.result = merged.result || {};
          merged.result.diableDisplay = defaultHiddenModules.slice();
          return new Response(JSON.stringify(merged), {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers
          });
        }).catch(function () {
          return response;
        });
      }

      if (!quickstartPaths.test(pathname)) {
        return response;
      }

      return response.clone().json().then(function (body) {
        var current = body && body.result && Number(body.result.cpuTemperature);
        if (current > 0) {
          return response;
        }

        return readFallbackTemperature().then(function (fallback) {
          if (!fallback) {
            return response;
          }
          var merged = body || {};
          merged.result = merged.result || {};
          merged.result.cpuTemperature = fallback;
          return new Response(JSON.stringify(merged), {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers
          });
        }).catch(function () {
          return response;
        });
      }).catch(function () {
        return response;
      });
    });
  };

  // --- RE-SS-01 QuickStart Home Dashboard Enhancements ---
  // 1. Hide the disabled NetworkGuide quick-action card on the home page.
  // 2. Mount a native-styled 2-card strip for NetAudit & Core Services
  //    (PassWall2 / Tailscale) directly on /admin/quickstart.

  function isQuickStartHome() {
    var path = (window.location.pathname || "").replace(/\/+$/, "");
    return path === "/cgi-bin/luci/admin/quickstart";
  }

  function formatRate(bps) {
    var n = Number(bps) || 0;
    if (n < 1024) return Math.round(n) + " B/s";
    if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB/s";
    if (n < 1073741824) return (n / 1048576).toFixed(1) + " MB/s";
    return (n / 1073741824).toFixed(2) + " GB/s";
  }

  function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return Math.round(n) + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    if (n < 1073741824) return (n / 1048576).toFixed(n < 104857600 ? 1 : 0) + " MB";
    return (n / 1073741824).toFixed(2) + " GB";
  }

  function injectStyles() {
    if (document.getElementById("re-ss-01-qs-style")) return;
    var style = document.createElement("style");
    style.id = "re-ss-01-qs-style";
    style.textContent = [
      ".re-qs-strip{display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin:12px 0 10px 0;}",
      "@media(max-width:960px){.re-qs-strip{grid-template-columns:1fr;}}",
      ".re-qs-card{background:var(--card-bg-color,#fff);box-shadow:var(--card-box-shadow,0 0 10px 1px #bfbfbf24);border:1px solid var(--border-color,rgba(0,0,0,.06));border-radius:14px;padding:16px 18px;display:flex;flex-direction:column;gap:12px;color:var(--tit-color,#1e1e1e);transition:box-shadow .18s ease,transform .18s ease;}",
      ".re-qs-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}",
      ".re-qs-title-wrap{display:flex;align-items:center;gap:9px;min-width:0;}",
      ".re-qs-ico{width:30px;height:30px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}",
      ".re-qs-ico-audit{background:rgba(99,102,241,.14);color:#6366f1;}",
      ".re-qs-ico-svc{background:rgba(16,185,129,.14);color:#10b981;}",
      ".re-qs-title{font-size:15px;font-weight:700;color:var(--app-container_title-color,var(--tit-color,#1e1e1e));letter-spacing:.01em;}",
      ".re-qs-link{font-size:12px;font-weight:600;color:#6366f1;text-decoration:none;white-space:nowrap;padding:4px 10px;border-radius:999px;background:rgba(99,102,241,.1);transition:background .15s ease;}",
      ".re-qs-link:hover{background:rgba(99,102,241,.2);text-decoration:none;}",
      ".re-qs-badge{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;background:var(--tag-bg-color,rgba(0,0,0,.06));color:var(--item-label_key-span-color,#666);}",
      ".re-qs-badge.ok{background:rgba(16,185,129,.14);color:#10b981;}",
      ".re-qs-badge.warn{background:rgba(239,68,68,.16);color:#ef4444;}",
      ".re-qs-dot{width:7px;height:7px;border-radius:50%;background:#9ca3af;flex-shrink:0;}",
      ".re-qs-badge.ok .re-qs-dot{background:#10b981;box-shadow:0 0 0 3px rgba(16,185,129,.22);}",
      ".re-qs-badge.warn .re-qs-dot{background:#ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.22);}",
      ".re-qs-metrics{display:grid;grid-template-columns:1fr 1fr;gap:10px;}",
      ".re-qs-mbox{background:var(--tag-bg-color,rgba(0,0,0,.03));border:1px solid var(--border-color,rgba(0,0,0,.05));border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:4px;}",
      ".re-qs-mlabel{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;color:var(--item-label_key-span-color,#666);}",
      ".re-qs-pill{font-size:11px;font-weight:700;padding:1px 7px;border-radius:999px;}",
      ".re-qs-pill-proxy{background:rgba(139,92,246,.15);color:#8b5cf6;}",
      ".re-qs-pill-direct{background:rgba(16,185,129,.15);color:#10b981;}",
      ".re-qs-rates{font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;display:flex;gap:10px;flex-wrap:wrap;}",
      ".re-qs-up{color:#ea580c;}",
      ".re-qs-dn{color:#2563eb;}",
      ".re-qs-sub{font-size:11px;color:var(--item-label_key-span-color,#777);opacity:.85;font-variant-numeric:tabular-nums;}",
      ".re-qs-foot{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:11.5px;color:var(--item-label_key-span-color,#666);}",
      ".re-qs-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;background:var(--tag-bg-color,rgba(0,0,0,.04));border:1px solid var(--border-color,rgba(0,0,0,.05));}",
      ".re-qs-chip.alert{background:rgba(239,68,68,.15);border-color:rgba(239,68,68,.35);color:#ef4444;font-weight:700;}",
      ".re-qs-svc-list{display:flex;flex-direction:column;gap:8px;}",
      ".re-qs-svc-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:10px;background:var(--tag-bg-color,rgba(0,0,0,.03));border:1px solid var(--border-color,rgba(0,0,0,.05));text-decoration:none;color:inherit;transition:border-color .15s ease,background .15s ease;}",
      ".re-qs-svc-row:hover{border-color:rgba(99,102,241,.45);text-decoration:none;}",
      ".re-qs-svc-left{display:flex;flex-direction:column;gap:2px;min-width:0;}",
      ".re-qs-svc-name{font-size:13.5px;font-weight:700;color:var(--app-container_title-color,var(--tit-color,#1e1e1e));}",
      ".re-qs-svc-meta{font-size:11.5px;color:var(--item-label_key-span-color,#777);opacity:.88;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".re-qs-svc-right{display:flex;align-items:center;gap:8px;flex-shrink:0;}",
      ".re-qs-quicklinks{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:auto;}",
      ".re-qs-qbtn{font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:8px;background:var(--tag-bg-color,rgba(0,0,0,.05));border:1px solid var(--border-color,rgba(0,0,0,.08));color:var(--tit-color,#333);text-decoration:none;transition:border-color .15s ease;}",
      ".re-qs-qbtn:hover{border-color:#6366f1;color:#6366f1;text-decoration:none;}",
      "@media(prefers-color-scheme:dark){.re-qs-up{color:#fb923c;}.re-qs-dn{color:#60a5fa;}.re-qs-link{color:#a5b4fc;background:rgba(99,102,241,.2);}.re-qs-pill-proxy{color:#c4b5fd;}}"
    ].join("");
    document.head.appendChild(style);
  }

  function hideDisabledQuickActionCards(pageContainer) {
    if (!pageContainer) return;
    var cards = pageContainer.querySelectorAll(".card-container .feature-card");
    for (var i = 0; i < cards.length; i++) {
      var text = (cards[i].textContent || "").trim();
      if (text.indexOf("网络向导") !== -1 || text.indexOf("NetworkGuide") !== -1) {
        cards[i].style.display = "none";
      }
    }
  }

  function createStripElement() {
    var wrap = document.createElement("div");
    wrap.id = "re-ss-01-qs-strip";
    wrap.className = "re-qs-strip";
    wrap.innerHTML = [
      '<section class="re-qs-card" aria-label="网络审计摘要">',
        '<div class="re-qs-head">',
          '<div class="re-qs-title-wrap">',
            '<span class="re-qs-ico re-qs-ico-audit" aria-hidden="true">',
              '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v9l6 3"/><circle cx="12" cy="12" r="2.5"/></svg>',
            '</span>',
            '<span class="re-qs-title">网络审计</span>',
            '<span class="re-qs-badge" data-re="na-status"><span class="re-qs-dot"></span><span>加载中</span></span>',
          '</div>',
          '<a class="re-qs-link" href="/cgi-bin/luci/admin/status/netaudit">查看流向拓扑 →</a>',
        '</div>',
        '<div class="re-qs-metrics">',
          '<div class="re-qs-mbox">',
            '<div class="re-qs-mlabel"><span class="re-qs-pill re-qs-pill-proxy">代理分流</span><span class="re-qs-sub" data-re="na-proxy-today">今日 --</span></div>',
            '<div class="re-qs-rates"><span class="re-qs-up" data-re="na-proxy-up">↑ --</span><span class="re-qs-dn" data-re="na-proxy-dn">↓ --</span></div>',
          '</div>',
          '<div class="re-qs-mbox">',
            '<div class="re-qs-mlabel"><span class="re-qs-pill re-qs-pill-direct">直连分流</span><span class="re-qs-sub" data-re="na-direct-today">今日 --</span></div>',
            '<div class="re-qs-rates"><span class="re-qs-up" data-re="na-direct-up">↑ --</span><span class="re-qs-dn" data-re="na-direct-dn">↓ --</span></div>',
          '</div>',
        '</div>',
        '<div class="re-qs-foot">',
          '<span class="re-qs-chip" data-re="na-devices">设备 --</span>',
          '<span class="re-qs-chip" data-re="na-dests">去向 --</span>',
          '<span class="re-qs-chip" data-re="na-ipv6">IPv6 检测中</span>',
        '</div>',
      '</section>',
      '<section class="re-qs-card" aria-label="核心服务状态">',
        '<div class="re-qs-head">',
          '<div class="re-qs-title-wrap">',
            '<span class="re-qs-ico re-qs-ico-svc" aria-hidden="true">',
              '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><circle cx="7" cy="7" r="1" fill="currentColor"/><circle cx="7" cy="17" r="1" fill="currentColor"/></svg>',
            '</span>',
            '<span class="re-qs-title">核心服务</span>',
          '</div>',
          '<span class="re-qs-sub">RE-SS-01</span>',
        '</div>',
        '<div class="re-qs-svc-list">',
          '<a class="re-qs-svc-row" href="/cgi-bin/luci/admin/services/passwall2">',
            '<div class="re-qs-svc-left">',
              '<span class="re-qs-svc-name">PassWall2 · Xray</span>',
              '<span class="re-qs-svc-meta" data-re="pw-meta">智能分流与透明代理</span>',
            '</div>',
            '<div class="re-qs-svc-right">',
              '<span class="re-qs-badge" data-re="pw-status"><span class="re-qs-dot"></span><span>检测中</span></span>',
            '</div>',
          '</a>',
          '<a class="re-qs-svc-row" href="/cgi-bin/luci/admin/services/tailscale">',
            '<div class="re-qs-svc-left">',
              '<span class="re-qs-svc-name">Tailscale 异地组网</span>',
              '<span class="re-qs-svc-meta" data-re="ts-meta">虚拟专网互联</span>',
            '</div>',
            '<div class="re-qs-svc-right">',
              '<span class="re-qs-badge" data-re="ts-status"><span class="re-qs-dot"></span><span>检测中</span></span>',
            '</div>',
          '</a>',
        '</div>',
        '<div class="re-qs-quicklinks">',
          '<a class="re-qs-qbtn" href="/cgi-bin/luci/admin/status/netaudit">网络审计</a>',
          '<a class="re-qs-qbtn" href="/cgi-bin/luci/admin/network/interfaceconfig">网口配置</a>',
          '<a class="re-qs-qbtn" href="/cgi-bin/luci/admin/system/ttyd">终端 ttyd</a>',
        '</div>',
      '</section>'
    ].join("");
    return wrap;
  }

  function setBadge(el, stateClass, label) {
    if (!el) return;
    el.className = "re-qs-badge" + (stateClass ? " " + stateClass : "");
    var spans = el.getElementsByTagName("span");
    if (spans.length >= 2) {
      spans[1].textContent = label;
    }
  }

  function updateStrip(wrap, data) {
    if (!wrap || !data) return;
    var q = function (key) { return wrap.querySelector('[data-re="' + key + '"]'); };
    var na = data.netaudit || {};
    var pw = data.passwall2 || {};
    var ts = data.tailscale || {};

    setBadge(q("na-status"), na.running ? "ok" : "", na.running ? "运行中" : "已停用");
    var proxyToday = (na.today_proxy_tx || 0) + (na.today_proxy_rx || 0);
    var directToday = (na.today_direct_tx || 0) + (na.today_direct_rx || 0);
    q("na-proxy-today").textContent = "今日 " + formatBytes(proxyToday);
    q("na-direct-today").textContent = "今日 " + formatBytes(directToday);
    q("na-proxy-up").textContent = "↑ " + formatRate(na.proxy_tx_rate);
    q("na-proxy-dn").textContent = "↓ " + formatRate(na.proxy_rx_rate);
    q("na-direct-up").textContent = "↑ " + formatRate(na.direct_tx_rate);
    q("na-direct-dn").textContent = "↓ " + formatRate(na.direct_rx_rate);

    q("na-devices").textContent = "活跃设备 " + (na.active_device_count || 0) + " / " + (na.device_count || 0);
    q("na-dests").textContent = "活跃去向 " + (na.active_dest_count || 0) + " (代理 " + (na.proxy_dest_count || 0) + " · 直连 " + (na.direct_dest_count || 0) + ")";

    var ipv6El = q("na-ipv6");
    if ((na.ipv6_bypass_count || 0) > 0) {
      ipv6El.className = "re-qs-chip alert";
      ipv6El.textContent = "⚠ IPv6 绕过 " + na.ipv6_bypass_count;
    } else if ((na.ipv6_flow_count || 0) > 0) {
      ipv6El.className = "re-qs-chip";
      ipv6El.textContent = "IPv6 正常 · 代理 " + (na.ipv6_proxy_count || 0) + " / 直连 " + (na.ipv6_direct_count || 0);
    } else {
      ipv6El.className = "re-qs-chip";
      ipv6El.textContent = "IPv6 暂无活跃流";
    }

    setBadge(q("pw-status"), pw.running ? "ok" : "", pw.running ? "运行中" : "未运行");
    q("pw-meta").textContent = pw.running
      ? "Xray 内核在线 · 透明代理与分流生效"
      : (pw.enabled ? "已启用但进程未运行" : "当前处于休眠状态，点击配置");

    setBadge(q("ts-status"), ts.running ? "ok" : "", ts.running ? "运行中" : "未运行");
    q("ts-meta").textContent = ts.running
      ? (ts.ip ? "虚拟 IP " + ts.ip : "tailscaled 在线")
      : (ts.enabled ? "已启用，等待连接" : "未启动，点击配置异地组网");
  }

  var pollTimer = null;
  var inflight = false;

  function fetchHomeSummary() {
    if (inflight || document.hidden || !isQuickStartHome()) return;
    var strip = document.getElementById("re-ss-01-qs-strip");
    if (!strip) return;
    inflight = true;
    originalFetch.call(window, homeSummaryPath, {
      credentials: "same-origin",
      cache: "no-store"
    }).then(function (response) {
      if (!response.ok) return null;
      return response.json();
    }).then(function (body) {
      if (body && body.success === 0 && body.result) {
        updateStrip(strip, body.result);
      }
    }).catch(function () {
      // ignore transient network errors
    }).finally(function () {
      inflight = false;
    });
  }

  function ensureMounted() {
    var existing = document.getElementById("re-ss-01-qs-strip");
    if (!isQuickStartHome()) {
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
      return;
    }

    var pageContainer = document.querySelector("#app .page-container");
    if (!pageContainer) return;

    hideDisabledQuickActionCards(pageContainer);

    if (!existing) {
      injectStyles();
      var strip = createStripElement();
      var cardContainer = pageContainer.querySelector(".card-container");
      if (cardContainer && cardContainer.parentNode === pageContainer) {
        pageContainer.insertBefore(strip, cardContainer.nextSibling);
      } else if (pageContainer.children.length > 1) {
        pageContainer.insertBefore(strip, pageContainer.children[1]);
      } else {
        pageContainer.appendChild(strip);
      }
      fetchHomeSummary();
    }
  }

  function startDashboardEnhancements() {
    var appRoot = document.getElementById("app");
    if (!appRoot) return;

    ensureMounted();
    if (typeof MutationObserver === "function") {
      var observer = new MutationObserver(function () {
        ensureMounted();
      });
      observer.observe(appRoot, { childList: true, subtree: true });
    }

    window.addEventListener("popstate", ensureMounted);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        fetchHomeSummary();
      }
    });

    if (!pollTimer) {
      pollTimer = window.setInterval(function () {
        ensureMounted();
        fetchHomeSummary();
      }, 3000);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startDashboardEnhancements);
  } else {
    startDashboardEnhancements();
  }
}());
