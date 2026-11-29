#!/usr/bin/env bash
set -euo pipefail

# Live-deploy luci-app-netaudit prototype directly onto the RE-SS-01 router over SSH.
# Usage:
#   bash luci-app-netaudit/dev/deploy-router.sh [root@192.168.100.1] [/tmp/router.sock]

TARGET="${1:-root@192.168.100.1}"
SOCK="${2:-/tmp/router.sock}"
PKG_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

SSH_OPTS=(-o ConnectTimeout=5)
if [[ -S "$SOCK" ]]; then
  SSH_OPTS+=(-S "$SOCK")
fi

echo "==> Packaging luci-app-netaudit files from $PKG_DIR"
COPYFILE_DISABLE=1 tar -C "$PKG_DIR/root" -cf - . | ssh "${SSH_OPTS[@]}" "$TARGET" 'tar -C / -xf -'
COPYFILE_DISABLE=1 tar -C "$PKG_DIR/htdocs" -cf - . | ssh "${SSH_OPTS[@]}" "$TARGET" 'tar -C /www -xf -'

echo "==> Configuring permissions, netifyd (br-lan only), sysctl, and services"
ssh "${SSH_OPTS[@]}" "$TARGET" '
chmod 0755 /usr/sbin/netauditd /etc/init.d/netauditd /usr/libexec/rpcd/netaudit
sysctl -w net.netfilter.nf_conntrack_acct=1 >/dev/null 2>&1 || true

uci -q set netifyd.@netifyd[0].enabled=1
uci -q set netifyd.@netifyd[0].autoconfig=0
uci -q delete netifyd.@netifyd[0].internal_if 2>/dev/null || true
uci -q add_list netifyd.@netifyd[0].internal_if="br-lan"
uci -q delete netifyd.@netifyd[0].external_if 2>/dev/null || true
uci -q commit netifyd

rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache
/etc/init.d/rpcd restart
/etc/init.d/netifyd restart
/etc/init.d/netauditd enable
/etc/init.d/netauditd restart
sleep 3

echo "=== Service check ==="
ps w | grep -E "netifyd|netauditd" | grep -v grep
echo "=== ubus check ==="
ubus list netaudit
ubus call netaudit status | head -c 400
echo ""
'
echo "==> Done! Open http://192.168.100.1/cgi-bin/luci/admin/status/netaudit"
