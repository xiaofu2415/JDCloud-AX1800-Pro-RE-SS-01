#!/usr/bin/env python3
"""
Offline LuCI preview & replay server for luci-app-netaudit (inspired by luci-theme-vantage/dev).
Serves the exact LuCI dashboard.js + netaudit.css inside a lightweight LuCI shim
with live-updating mock traffic based on real RE-SS-01 devices & netifyd flows.

Usage:
  python3 luci-app-netaudit/dev/preview-server.py [port]
"""

import http.server
import json
import os
import random
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTDOCS = ROOT / "htdocs"
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8787

START_TIME = time.time()
TODAY_TX = 572 * 1024 * 1024
TODAY_RX = 4 * 1024 * 1024 * 1024
SERVICE_RUNNING = True


def build_mock_status():
    global TODAY_TX, TODAY_RX
    now = int(time.time())
    jitter = lambda base: int(max(0, base * random.uniform(0.55, 1.45)))

    if not SERVICE_RUNNING:
        return {
            "version": "0.1.0",
            "timestamp": now,
            "status": "stopped",
            "netifyd_connected": False,
            "service": {
                "ui_version": "0.1.0",
                "daemon_version": "0.1.0",
                "netauditd_running": False,
                "netifyd_running": True,
                "netifyd_version": "4.4.7",
            },
            "summary": {
                "tx_rate": 0, "rx_rate": 0,
                "today_tx": TODAY_TX, "today_rx": TODAY_RX,
                "device_count": 0, "active_device_count": 0,
                "dest_count": 0, "active_dest_count": 0,
                "flow_count": 0, "conntrack_total": 0,
            },
            "alerts": [], "devices": [], "destinations": [], "connections": [],
        }

    flows = [
        ("12:dd:70:68:51:d8", "iMac", "192.168.100.140", "chatgpt.com", "openai", "ChatGPT", "HTTP/S", True, None, jitter(18400), jitter(46200), 18400000, 92400000),
        ("12:dd:70:68:51:d8", "iMac", "192.168.100.140", "signaler-pa.googleapis.com", "google", "Google", "HTTP/S", True, None, jitter(12800), jitter(31500), 12100000, 58000000),
        ("12:dd:70:68:51:d8", "iMac", "192.168.100.140", "api.github.com", "github", "GitHub", "HTTP/S", True, None, jitter(2400), jitter(9600), 3400000, 14500000),
        ("f6:60:3a:8d:45:48", "iPhone", "192.168.100.148", "szshort.weixin.qq.com", "wechat", "微信", "HTTP", False, "明文 HTTP", jitter(6200), jitter(1400), 4200000, 12800000),
        ("f6:60:3a:8d:45:48", "iPhone", "192.168.100.148", "gateway.icloud.com", "apple", "Apple 服务", "HTTP/S", True, None, 0, 0, 1500000, 29000000),
        ("66:77:9b:f8:e7:23", "NTH-AN00", "192.168.100.168", "long.weixin.qq.com", "wechat", "微信", "HTTP/S", True, None, jitter(4100), jitter(900), 2100000, 6400000),
        ("66:77:9b:f8:e7:23", "NTH-AN00", "192.168.100.168", "198.18.60.129", "unknown", "未识别", "HTTP/S", True, None, jitter(8500), jitter(68000), 9100000, 142000000),
        ("78:62:56:94:44:17", "HUAWEI_nova_2s", "192.168.100.109", "open.feishu.cn", "feishu", "Feishu", "HTTP/S", True, None, jitter(900), jitter(3900), 820000, 3100000),
        ("5c:e5:0c:36:82:70", "chunmi-cooker-eh402", "192.168.100.207", "ot.io.mi.com", "xiaomi", "小米 IoT", "HTTP/S", True, None, 0, 0, 128000, 240000),
        ("12:dd:70:68:51:d8", "iMac", "192.168.100.140", "1.1.1.1", "cloudflare", "Cloudflare", "QUIC", True, None, 0, 0, 420000, 960000),
        ("f6:60:3a:8d:45:48", "iPhone", "192.168.100.148", "api.bilibili.com", "bilibili", "哔哩哔哩", "HTTP/S", True, None, 0, 0, 510000, 48000000),
        ("66:77:9b:f8:e7:23", "NTH-AN00", "192.168.100.168", "metrics.hicloud.com", "huawei", "华为", "HTTP/S", True, None, 0, 0, 210000, 680000),
    ]

    dev_map, dest_map, conns, alerts = {}, {}, [], {}
    total_tx = total_rx = 0

    for idx, (mac, dname, dip, host, akey, aname, proto, enc, reason, txr, rxr, txb, rxb) in enumerate(flows):
        total_tx += txr
        total_rx += rxr
        dm = dev_map.setdefault(mac, {
            "mac": mac, "ip": dip, "name": dname,
            "tx_rate": 0, "rx_rate": 0, "tx_bytes": 0, "rx_bytes": 0,
            "flow_count": 0, "dest_keys": set(),
        })
        dm["tx_rate"] += txr
        dm["rx_rate"] += rxr
        dm["tx_bytes"] += txb
        dm["rx_bytes"] += rxb
        dm["flow_count"] += 1
        dm["dest_keys"].add(akey)

        dst = dest_map.setdefault(akey, {
            "key": akey, "name": aname,
            "tx_rate": 0, "rx_rate": 0, "tx_bytes": 0, "rx_bytes": 0,
            "flow_count": 0, "device_macs": set(), "hosts": set(),
            "unencrypted": False, "risk_reason": None,
        })
        dst["tx_rate"] += txr
        dst["rx_rate"] += rxr
        dst["tx_bytes"] += txb
        dst["rx_bytes"] += rxb
        dst["flow_count"] += 1
        dst["device_macs"].add(mac)
        dst["hosts"].add(host)
        if not enc:
            dst["unencrypted"] = True
            dst["risk_reason"] = reason
            alerts[akey] = {"key": akey, "name": aname, "host": host, "reason": reason, "device": dname}

        conns.append({
            "digest": f"mock-{idx}",
            "device_mac": mac, "device_name": dname, "device_ip": dip,
            "host": host, "sni": "" if host[0].isdigit() else host,
            "other_ip": host if host[0].isdigit() else "198.18.0." + str(10 + idx),
            "other_port": 80 if not enc else 443,
            "app_key": akey, "app_name": aname, "proto": proto,
            "encrypted": enc, "risk_reason": reason,
            "tx_rate": txr, "rx_rate": rxr, "tx_bytes": txb, "rx_bytes": rxb,
            "last_seen": now,
        })

    TODAY_TX += total_tx * 3
    TODAY_RX += total_rx * 3

    devices = []
    for dm in dev_map.values():
        dm["dest_keys"] = sorted(dm["dest_keys"])
        dm["active"] = (dm["tx_rate"] + dm["rx_rate"]) > 0
        devices.append(dm)
    devices.sort(key=lambda x: -(x["tx_rate"] + x["rx_rate"]))

    destinations = []
    for dst in dest_map.values():
        dst["device_count"] = len(dst["device_macs"])
        dst["device_macs"] = sorted(dst["device_macs"])
        dst["hosts"] = sorted(dst["hosts"])
        dst["active"] = (dst["tx_rate"] + dst["rx_rate"]) > 0
        destinations.append(dst)
    destinations.sort(key=lambda x: (not x["unencrypted"], -(x["tx_rate"] + x["rx_rate"]), -x["flow_count"]))

    return {
        "version": "0.1.0",
        "timestamp": now,
        "status": "ok",
        "netifyd_connected": True,
        "service": {
            "ui_version": "0.1.0",
            "daemon_version": "0.1.0",
            "netauditd_running": True,
            "netifyd_running": True,
            "netifyd_version": "4.4.7",
        },
        "summary": {
            "tx_rate": total_tx, "rx_rate": total_rx,
            "today_tx": TODAY_TX, "today_rx": TODAY_RX,
            "device_count": len(devices),
            "active_device_count": sum(1 for d in devices if d["active"]),
            "dest_count": len(destinations),
            "active_dest_count": sum(1 for d in destinations if d["active"]),
            "flow_count": len(conns),
            "conntrack_total": 284,
        },
        "alerts": list(alerts.values()),
        "devices": devices,
        "destinations": destinations,
        "connections": conns,
    }


PREVIEW_HTML = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>NetAudit Preview (LuCI Shim)</title>
<style>
  body { margin: 0; padding: 20px 28px; background: #f6f7fa; transition: background 0.2s; }
  body.dark-mode { background: #161922; }
  .preview-bar { max-width: 1180px; margin: 0 auto 14px; display: flex; justify-content: flex-end; gap: 8px; font-family: -apple-system, sans-serif; font-size: 12px; color: #666; }
  .preview-bar button { padding: 4px 10px; border-radius: 6px; border: 1px solid #d0d5dd; background: #fff; cursor: pointer; }
</style>
</head>
<body>
<div class="preview-bar">
  <span>离线预览模式（模拟 RE-SS-01 实机数据）</span>
  <button onclick="document.body.classList.toggle('dark-mode'); document.getElementById('na-wrap')?.classList.toggle('na-dark')">切换浅色/深色主题</button>
</div>
<div id="maincontent"></div>
<script>
// Minimal LuCI 25.12 runtime shim so dashboard.js runs unmodified
window.L = {
  resource: function(p) { return '/luci-static/resources/' + p; }
};
window.E = function(tag, attrs, children) {
  var isSvg = (tag === 'svg');
  var el = isSvg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  if (attrs && typeof attrs === 'object') {
    Object.keys(attrs).forEach(function(k) {
      var v = attrs[k];
      if (typeof v === 'function') el.addEventListener(k, v);
      else if (v != null) el.setAttribute(k, v);
    });
  }
  function append(c) {
    if (c == null) return;
    if (Array.isArray(c)) c.forEach(append);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
  append(children);
  return el;
};

var modules = {
  view: { extend: function(proto) { return proto; } },
  rpc: {
    declare: function(spec) {
      return function() {
        var args = Array.prototype.slice.call(arguments);
        var body = {};
        if (spec.params) spec.params.forEach(function(p, i) { body[p] = args[i]; });
        return fetch('/api/' + spec.method, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        }).then(function(r) { return r.json(); });
      };
    }
  },
  poll: {
    add: function(fn, sec) { setInterval(fn, (sec || 3) * 1000); }
  },
  ui: {
    addNotification: function(t, c) { console.warn('UI notice:', t, c); }
  }
};

fetch('/luci-static/resources/view/netaudit/dashboard.js')
  .then(function(r) { return r.text(); })
  .then(function(src) {
    var fn = new Function('view', 'rpc', 'poll', 'ui', src);
    var inst = fn(modules.view, modules.rpc, modules.poll, modules.ui);
    return Promise.resolve(inst.load()).then(function(data) {
      var node = inst.render(data);
      document.getElementById('maincontent').appendChild(node);
    });
  });
</script>
</body>
</html>
"""


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _send(self, code, ctype, body):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            return self._send(200, "text/html; charset=utf-8", PREVIEW_HTML)
        if self.path.startswith("/luci-static/"):
            rel = self.path.lstrip("/")
            fp = HTDOCS / rel
            if fp.is_file():
                ctype = "application/javascript; charset=utf-8" if fp.suffix == ".js" else "text/css; charset=utf-8"
                return self._send(200, ctype, fp.read_bytes())
        return self._send(404, "text/plain", "Not Found")

    def do_POST(self):
        global SERVICE_RUNNING
        length = int(self.headers.get("Content-Length") or 0)
        payload = json.loads(self.rfile.read(length) or b"{}") if length else {}
        if self.path == "/api/status":
            return self._send(200, "application/json", json.dumps(build_mock_status()))
        if self.path == "/api/control":
            act = payload.get("action")
            if act == "stop":
                SERVICE_RUNNING = False
            elif act in ("start", "restart"):
                SERVICE_RUNNING = True
            return self._send(200, "application/json", json.dumps({"ok": True, "action": act}))
        return self._send(404, "application/json", "{}")


if __name__ == "__main__":
    print(f"NetAudit preview running at http://127.0.0.1:{PORT}/")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
