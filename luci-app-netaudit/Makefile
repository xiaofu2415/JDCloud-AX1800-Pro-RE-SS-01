# SPDX-License-Identifier: GPL-2.0-only
include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-netaudit
PKG_VERSION:=0.1.0
PKG_RELEASE:=1

LUCI_TITLE:=LuCI Network Audit Dashboard (NetAudit)
LUCI_DESCRIPTION:=NightNight-inspired real-time DPI network audit dashboard \
  powered by netifyd, with SVG/Canvas flow topology, unencrypted traffic \
  alerts, and live connection detail inspection.
LUCI_DEPENDS:=+netifyd +luci-base +lua +luci-lib-jsonc +luci-lib-nixio
LUCI_PKGARCH:=all

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
