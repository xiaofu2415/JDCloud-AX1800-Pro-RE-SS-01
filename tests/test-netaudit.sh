#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
pkg="$repo_root/luci-app-netaudit"

require_file() {
  local path="$1"
  [[ -f "$path" ]] || {
    echo "missing file: ${path#"$repo_root/"}" >&2
    exit 1
  }
}

require_exec() {
  local path="$1"
  [[ -x "$path" ]] || {
    echo "missing executable: ${path#"$repo_root/"}" >&2
    exit 1
  }
}

# 1. Package layout and permissions
require_file "$pkg/Makefile"
require_exec "$pkg/root/usr/sbin/netauditd"
require_exec "$pkg/root/etc/init.d/netauditd"
require_exec "$pkg/root/usr/libexec/rpcd/netaudit"
require_file "$pkg/root/etc/config/netaudit"
require_file "$pkg/root/etc/netaudit/custom-domains.conf"
require_file "$pkg/root/usr/share/rpcd/acl.d/luci-app-netaudit.json"
require_file "$pkg/root/usr/share/luci/menu.d/luci-app-netaudit.json"
require_file "$pkg/htdocs/luci-static/resources/view/netaudit/dashboard.js"
require_file "$pkg/htdocs/luci-static/resources/netaudit/netaudit.css"
require_exec "$pkg/dev/deploy-router.sh"
require_file "$pkg/dev/preview-server.py"
require_exec "$repo_root/files/etc/uci-defaults/94-re-ss-01-netaudit"
require_file "$repo_root/files/etc/sysctl.d/95-re-ss-01-netaudit.conf"

# 2. Validate JSON files (ACL + Menu)
python3 - "$pkg/root/usr/share/rpcd/acl.d/luci-app-netaudit.json" "$pkg/root/usr/share/luci/menu.d/luci-app-netaudit.json" <<'PY'
import json, sys

acl = json.load(open(sys.argv[1]))
assert "luci-app-netaudit" in acl, "missing ACL root key"
assert "netaudit" in acl["luci-app-netaudit"]["read"]["ubus"], "missing read ubus ACL"
assert "status" in acl["luci-app-netaudit"]["read"]["ubus"]["netaudit"]
assert "flows" in acl["luci-app-netaudit"]["read"]["ubus"]["netaudit"]
assert "control" in acl["luci-app-netaudit"]["write"]["ubus"]["netaudit"]

menu = json.load(open(sys.argv[2]))
entry = menu["admin/status/netaudit"]
assert entry["action"]["type"] == "view", "must use modern LuCI JS view"
assert entry["action"]["path"] == "netaudit/dashboard", "unexpected view path"
assert "luci-app-netaudit" in entry["depends"]["acl"]
PY

# 3. Validate JS syntax & preview server Python syntax
if command -v node >/dev/null 2>&1; then
  # Wrap LuCI directives as valid JS statements for syntax validation
  node -e '
    const fs = require("fs");
    const src = fs.readFileSync(process.argv[1], "utf8");
    new Function("view", "rpc", "poll", "ui", "L", "E", src);
  ' "$pkg/htdocs/luci-static/resources/view/netaudit/dashboard.js"
fi
python3 -m py_compile "$pkg/dev/preview-server.py"
bash -n "$pkg/dev/deploy-router.sh"
sh -n "$pkg/root/etc/init.d/netauditd"
sh -n "$repo_root/files/etc/uci-defaults/94-re-ss-01-netaudit"

# 4. Verify Samba4 & wsdd2 are excluded from istore config and required packages
config="$repo_root/configs/re-ss-01-istore.config"
for forbidden in luci-app-samba4 samba4-server wsdd2; do
  if grep -Fqx "CONFIG_PACKAGE_${forbidden}=y" "$config"; then
    echo "forbidden package enabled in istore config: $forbidden" >&2
    exit 1
  fi
done
grep -Fqx 'CONFIG_PACKAGE_netifyd=y' "$config"
grep -Fqx 'CONFIG_PACKAGE_luci-app-netaudit=y' "$config"

# 5. Verify workflow wires luci-app-netaudit and forbids samba4/wsdd2
workflow="$repo_root/.github/workflows/build-re-ss-01.yml"
grep -Fq 'cp -a luci-app-netaudit openwrt/package/luci-app-netaudit' "$workflow"
grep -Fq 'luci-app-samba4 samba4-server wsdd2' "$workflow"

# 6. Verify netaudit uci-defaults enforces br-lan only (never external_if)
defaults="$repo_root/files/etc/uci-defaults/94-re-ss-01-netaudit"
grep -Fq "uci -q set netifyd.@netifyd[0].autoconfig='0'" "$defaults"
grep -Fq "uci -q add_list netifyd.@netifyd[0].internal_if='br-lan'" "$defaults"
grep -Fq "uci -q delete netifyd.@netifyd[0].external_if" "$defaults"

echo "netaudit and samba4-removal contracts: ok"
