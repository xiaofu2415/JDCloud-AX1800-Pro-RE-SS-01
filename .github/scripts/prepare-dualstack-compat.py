#!/usr/bin/env python3
"""Patch the locked generators, rejecting unexpected upstream source changes."""
from pathlib import Path
import hashlib
import shutil
import sys

tree = Path(sys.argv[1])
builder = Path(__file__).resolve().parents[2]
recipe = tree / 'feeds/packages/net/tailscale/Makefile'
source = recipe.read_text()
assert 'PKG_VERSION:=1.104.1\n' in source, 'unreviewed Tailscale version'
assert 'PKG_RELEASE:=1\n' in source, 'unreviewed Tailscale release'
recipe.write_text(source.replace('PKG_RELEASE:=1\n', 'PKG_RELEASE:=2\n', 1))
patches = recipe.parent / 'patches'
patches.mkdir(exist_ok=True)
shutil.copy2(builder / 'patches/tailscale/950-connmark-preserve-foreign-bits.patch', patches)

script = tree / 'feeds/passwall2/luci-app-passwall2/root/usr/share/passwall2/nftables.sh'
source = script.read_text()
assert hashlib.sha256(source.encode()).hexdigest() == 'fb901ea06b8f71acfd4f4581388876187affc4cedd163018cd2d2d9c4f238c2e', 'unreviewed PassWall2 nftables generator'
start = source.index('set_tproxy_sysctl() {')
end = source.index('\nadd_firewall_rule() {', start)
source = source[:start] + source[end:]
source = source.replace('\n\tset_tproxy_sysctl\n', '\n', 1)
needle = '\tip route add local 0.0.0.0/0 dev lo table 999\n'
assert source.count(needle) == 1
source = source.replace(needle, needle + '\t/usr/libexec/re-ss-01-tproxy-return start "$FWMARK" || return 1\n')
needle = 'del_firewall_rule() {\n'
source = source.replace(needle, needle + '\t/usr/libexec/re-ss-01-tproxy-return stop || return 1\n', 1)
needle = '\t\t${MY_PATH} update_wan_sets\n'
assert source.count(needle) == 1
source = source.replace(needle, needle + '\t\t/usr/libexec/re-ss-01-tproxy-return sync "${FWMARK}"\n')
# Upstream wildcard deletion can remove a user's higher-priority LAN rule.
for family in ('ip', 'ip -6'):
    old = family + ' rule del fwmark ${FWMARK} 2>/dev/null'
    assert source.count(old) == 1
    source = source.replace(old, family + ' rule del fwmark ${FWMARK} table 999 priority 999 2>/dev/null')
script.write_text(source)
print('Tailscale masked merge + PassWall2 LAN return integration installed')
