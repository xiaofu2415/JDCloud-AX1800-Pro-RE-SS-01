#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

require_file() {
  local path="$1"
  [[ -f "$path" ]] || {
    echo "missing remediation file: ${path#"$repo_root/"}" >&2
    exit 1
  }
}

require_executable() {
  local path="$1"
  require_file "$path"
  [[ -x "$path" ]] || {
    echo "remediation helper is not executable: ${path#"$repo_root/"}" >&2
    exit 1
  }
}

require_text() {
  local path="$1"
  local expected="$2"
  grep -Fqx "$expected" "$path" || {
    echo "${path#"$repo_root/"} is missing required contract: $expected" >&2
    exit 1
  }
}

require_match() {
  local path="$1"
  local pattern="$2"
  grep -Eq "$pattern" "$path" || {
    echo "${path#"$repo_root/"} is missing required pattern: $pattern" >&2
    exit 1
  }
}

normalize="$repo_root/files/usr/libexec/re-ss-01-normalize-apk-feeds"
passwall_hardener="$repo_root/.github/scripts/harden-passwall2-xray.sh"
passwall_shunt_hardener="$repo_root/.github/scripts/harden-passwall2-shunt-defaults.sh"
xray_verifier="$repo_root/.github/scripts/verify-xray-core.sh"
quickstart_ui_hardener="$repo_root/.github/scripts/harden-quickstart-status-ui.sh"
quickstart_menu_hardener="$repo_root/.github/scripts/harden-quickstart-menus.sh"
quickstart_docker_hardener="$repo_root/.github/scripts/harden-quickstart-no-docker.sh"
dnsmasq_ttl_defaults="$repo_root/files/etc/uci-defaults/92-re-ss-01-dnsmasq-ttl"
quickstart_defaults="$repo_root/files/etc/uci-defaults/93-re-ss-01-quickstart"
channel_hardener="$repo_root/.github/scripts/harden-channel-analysis.sh"
samba_acl_verifier="$repo_root/.github/scripts/verify-samba4-acl.sh"
temperature_helper="$repo_root/files/usr/libexec/re-ss-01-cpu-temperature"
temperature_controller="$repo_root/files/usr/lib/lua/luci/controller/re_ss_01_quickstart.lua"
temperature_adapter="$repo_root/files/www/luci-static/re-ss-01/quickstart-temperature.js"
feed_defaults="$repo_root/files/etc/uci-defaults/98-re-ss-01-apk-feeds"
service_defaults="$repo_root/files/etc/uci-defaults/99-re-ss-01-services"
ttyd_rebind="$repo_root/files/etc/hotplug.d/iface/95-ttyd-lan-rebind"
workflow="$repo_root/.github/workflows/build-re-ss-01.yml"
config="$repo_root/configs/re-ss-01-istore.config"
required_packages="$repo_root/.github/scripts/required-packages.sh"

require_executable "$normalize"
require_executable "$passwall_hardener"
require_executable "$passwall_shunt_hardener"
require_executable "$xray_verifier"
require_executable "$quickstart_ui_hardener"
require_executable "$quickstart_menu_hardener"
require_executable "$quickstart_docker_hardener"
require_executable "$dnsmasq_ttl_defaults"
require_executable "$quickstart_defaults"
require_executable "$channel_hardener"
require_executable "$samba_acl_verifier"
require_executable "$temperature_helper"
require_file "$temperature_controller"
require_file "$temperature_adapter"
require_file "$feed_defaults"
require_file "$ttyd_rebind"

require_match "$feed_defaults" '/usr/libexec/re-ss-01-normalize-apk-feeds'
require_text "$service_defaults" "uci -q set sqm.@queue[0].interface='wan'"
require_text "$service_defaults" "uci -q set sqm.@queue[0].enabled='0'"
require_match "$service_defaults" 'for service .*wsdd2|/etc/init\.d/wsdd2 disable'
require_match "$ttyd_rebind" 'INTERFACE.*lan|\[.*lan.*\]'
require_match "$ttyd_rebind" 'ttyd_init.*restart|/etc/init\.d/ttyd.*restart'
require_text "$config" '# CONFIG_PACKAGE_luci-app-samba4 is not set'
require_text "$config" '# CONFIG_PACKAGE_samba4-server is not set'
require_text "$config" '# CONFIG_PACKAGE_wsdd2 is not set'
require_text "$config" 'CONFIG_PACKAGE_block-mount=y'
require_text "$config" 'CONFIG_PACKAGE_netifyd=y'
require_text "$config" 'CONFIG_PACKAGE_luci-app-netaudit=y'
for variant_config in "$repo_root/configs/re-ss-01-argon.config" "$repo_root/configs/re-ss-01-istore.config"; do
  if grep -Fqx 'CONFIG_PACKAGE_luci-app-dockerman=y' "$variant_config"; then
    echo "Docker/Dockerman must not be included in the next firmware configs: ${variant_config#"$repo_root/"}" >&2
    exit 1
  fi
done
require_match "$workflow" 'bash \.github/scripts/harden-passwall2-xray\.sh openwrt/feeds/passwall2/luci-app-passwall2'
require_match "$workflow" 'bash \.github/scripts/harden-passwall2-shunt-defaults\.sh openwrt/feeds/passwall2/luci-app-passwall2/root/usr/share/passwall2/0_default_config'
require_match "$workflow" 'bash \.github/scripts/verify-xray-core\.sh openwrt/feeds/packages'
require_match "$workflow" 'bash \.github/scripts/harden-quickstart-status-ui\.sh openwrt/feeds/nas_luci/luci/luci-app-quickstart'
require_match "$workflow" 'bash \.github/scripts/harden-quickstart-menus\.sh openwrt/feeds/nas_luci/luci/luci-app-quickstart/luasrc/controller/quickstart\.lua'
require_match "$workflow" 'bash \.github/scripts/harden-quickstart-no-docker\.sh openwrt/feeds/nas_luci/luci/luci-app-quickstart/luasrc/view/quickstart/main\.htm'
require_match "$workflow" 'bash \.github/scripts/harden-channel-analysis\.sh openwrt/feeds/luci/modules/luci-mod-status/htdocs/luci-static/resources/view/status/channel_analysis\.js'
require_match "$workflow" 'CONFIG_PACKAGE_\$\{package\}=y'
require_match "$workflow" 'cp -a luci-app-netaudit openwrt/package/luci-app-netaudit'
require_text "$repo_root/versions/istore.version" '0.1.0-rc.6'

require_match "$temperature_controller" 're_ss_01_cpu_temperature'
require_match "$temperature_controller" 're_ss_01_home_summary'
require_match "$temperature_controller" 're-ss-01-cpu-temperature'
require_match "$temperature_controller" 'cpuTemperature'
require_match "$temperature_adapter" '__reSs01TemperatureAdapter'
require_match "$temperature_adapter" '/cgi-bin/luci/admin/status/re_ss_01_cpu_temperature'
require_match "$temperature_adapter" '/cgi-bin/luci/admin/status/re_ss_01_home_summary'
require_match "$temperature_adapter" 'cpuTemperature'
require_text "$quickstart_defaults" "uci -q set quickstart.main.disable_update_check='1'"
require_match "$dnsmasq_ttl_defaults" 'uci -q delete dhcp\.@dnsmasq\[0\]\.min_cache_ttl'
require_match "$dnsmasq_ttl_defaults" 'uci -q delete dhcp\.@dnsmasq\[0\]\.use_stale_cache'
require_match "$dnsmasq_ttl_defaults" 'uci -q commit dhcp'

packages="$($required_packages istore)"
if grep -Fxq 'luci-app-dockerman' <<< "$packages"; then
  echo "Docker/Dockerman must not be a required package" >&2
  exit 1
fi
for package in block-mount netifyd luci-app-netaudit; do
  grep -Fxq "$package" <<< "$packages" || {
    echo "iStore package policy is missing: $package" >&2
    exit 1
  }
done
for forbidden_pkg in luci-app-samba4 samba4-server wsdd2; do
  if grep -Fxq "$forbidden_pkg" <<< "$packages"; then
    echo "Removed Samba/WSDD2 package must not be required: $forbidden_pkg" >&2
    exit 1
  fi
done

temporary="$(mktemp -d)"
trap 'rm -rf "$temporary"' EXIT

thermal_fixture="$temporary/thermal"
mkdir -p "$thermal_fixture/thermal_zone0" "$thermal_fixture/thermal_zone4"
printf '%s\n' 'wcss-phy0-thermal' > "$thermal_fixture/thermal_zone0/type"
printf '%s\n' '56000' > "$thermal_fixture/thermal_zone0/temp"
printf '%s\n' 'cpu-thermal' > "$thermal_fixture/thermal_zone4/type"
printf '%s\n' '65700' > "$thermal_fixture/thermal_zone4/temp"
temperature_value="$(RE_SS_01_THERMAL_ROOT="$thermal_fixture" "$temperature_helper")"
[[ "$temperature_value" == '65.7' ]] || {
  echo "RE-SS-01 temperature helper returned unexpected value: $temperature_value" >&2
  exit 1
}

mkdir -p "$temporary/etc/apk/repositories.d"
feed_file="$temporary/etc/apk/repositories.d/custom.list"
printf '%s\n' \
  '# keep comments and order' \
  'https://mirrors.vsean.net/openwrt/releases/25.12.2/packages/aarch64_cortex-a53/istore/packages.adb' \
  'https://downloads.immortalwrt.org/releases/25.12-SNAPSHOT/packages/aarch64_cortex-a53/base/packages.adb' \
  'https://downloads.immortalwrt.org/releases/25.12-SNAPSHOT/packages/aarch64_cortex-a53/passwall2/packages.adb' \
  'https://downloads.openwrt.org/releases/25.12.2/targets/qualcommax/ipq60xx/packages.adb' \
  'https://mirrors.vsean.net/openwrt/releases/25.12.2/packages/aarch64_cortex-a53/passwall2/packages.adb' \
  'https://istore.istoreos.com/repo-apk/all/compat/packages.adb' \
  'https://mirrors.vsean.net/openwrt/releases/25.12.2/packages/aarch64_cortex-a53/video/packages.adb' \
  > "$feed_file"
cp "$feed_file" "$temporary/before.list"
"$normalize" "$temporary"
grep -Fqx '# keep comments and order' "$feed_file"
grep -Fqx 'https://downloads.immortalwrt.org/releases/25.12-SNAPSHOT/packages/aarch64_cortex-a53/base/packages.adb' "$feed_file"
grep -Fqx 'https://downloads.openwrt.org/releases/25.12.2/targets/qualcommax/ipq60xx/packages.adb' "$feed_file"
grep -Fqx 'https://istore.istoreos.com/repo-apk/all/compat/packages.adb' "$feed_file"
if grep -Eq '/(istore|passwall2|video)/packages\.adb' "$feed_file"; then
  echo "invalid runtime APK feed was not removed" >&2
  exit 1
fi
cp "$feed_file" "$temporary/after-once.list"
"$normalize" "$temporary"
diff -u "$temporary/after-once.list" "$feed_file"

grep -Fq 'command -v stat' "$normalize"
no_stat_bin="$temporary/no-stat-bin"
mkdir -p "$no_stat_bin"
for cmd in sh awk mktemp chmod cmp mv rm; do
  ln -s "$(command -v "$cmd")" "$no_stat_bin/$cmd"
done
no_stat_root="$temporary/no-stat-root"
mkdir -p "$no_stat_root/etc/apk/repositories.d"
cp "$temporary/before.list" "$no_stat_root/etc/apk/repositories.d/distfeeds.list"
PATH="$no_stat_bin" "$normalize" "$no_stat_root"
diff -u "$temporary/after-once.list" "$no_stat_root/etc/apk/repositories.d/distfeeds.list"

passwall_feed="$temporary/passwall"
mkdir -p "$passwall_feed/root/usr/share/passwall2"
passwall_utils="$passwall_feed/root/usr/share/passwall2/utils.sh"
printf '%s\n' \
  'TMP_BIN_PATH=/tmp/etc/passwall2/bin' \
  'ln_run() {' \
  '  file_func="$1"' \
  '  ln -s "${file_func}" "${TMP_BIN_PATH}/${ln_name}" >/dev/null 2>&1' \
  '}' \
  > "$passwall_utils"
cp "$passwall_utils" "$temporary/passwall-before.list"
"$passwall_hardener" "$passwall_feed"
grep -Fqx '  mkdir -p "${TMP_BIN_PATH}"' "$passwall_utils"
grep -Fqx '  ln -sfn "${file_func}" "${TMP_BIN_PATH}/${ln_name}" >/dev/null 2>&1' "$passwall_utils"
cp "$passwall_utils" "$temporary/passwall-after-once.list"
"$passwall_hardener" "$passwall_feed"
diff -u "$temporary/passwall-after-once.list" "$passwall_utils"

unknown_passwall="$temporary/unknown-passwall"
mkdir -p "$unknown_passwall/root/usr/share/passwall2"
printf '%s\n' \
  'TMP_BIN_PATH=/tmp/etc/passwall2/bin' \
  'ln_run() {' \
  '  file_func="$1"' \
  '  ln -s "${file_func}" "${TMP_BIN_PATH}/${ln_name}"' \
  '}' \
  > "$unknown_passwall/root/usr/share/passwall2/utils.sh"
cp "$unknown_passwall/root/usr/share/passwall2/utils.sh" "$temporary/unknown-passwall-before.list"
if "$passwall_hardener" "$unknown_passwall" >/dev/null 2>&1; then
  echo "PassWall2 hardener must reject an unknown upstream utils.sh" >&2
  exit 1
fi
diff -u "$temporary/unknown-passwall-before.list" "$unknown_passwall/root/usr/share/passwall2/utils.sh"

xray_feed="$temporary/packages"
mkdir -p "$xray_feed/net/xray-core" "$xray_feed/lang/golang/golang1.27"
xray_makefile="$xray_feed/net/xray-core/Makefile"
cat > "$xray_makefile" <<'EOF'
PKG_NAME:=xray-core
PKG_VERSION:=26.10.21
PKG_RELEASE:=1
PKG_SOURCE_URL:=https://codeload.github.com/XTLS/Xray-core/tar.gz/v$(PKG_VERSION)?
PKG_HASH:=44ef4874529a03848c90f1fdcfb763350fbc5f1de741ec90e0024d651df25650
PKG_BUILD_DEPENDS:=golang1.27/host
EOF
go_makefile="$xray_feed/lang/golang/golang1.27/Makefile"
printf '%s\n' 'PKG_NAME:=golang1.27' 'GO_VERSION_MAJOR_MINOR:=1.27' > "$go_makefile"
cp "$xray_makefile" "$temporary/xray-before.mk"
"$xray_verifier" "$xray_feed"
diff -u "$temporary/xray-before.mk" "$xray_makefile"
test ! -e "$xray_feed/net/xray-core/patches/100-go-1.26-compat.patch"

sed 's|PKG_BUILD_DEPENDS:=golang1.27/host|PKG_BUILD_DEPENDS:=golang/host|' "$temporary/xray-before.mk" > "$xray_makefile"
if "$xray_verifier" "$xray_feed" >/dev/null 2>&1; then
  echo "Xray 26.10.21 must reject the old Go dependency" >&2
  exit 1
fi
cp "$temporary/xray-before.mk" "$xray_makefile"
mv "$go_makefile" "$temporary/go-missing.mk"
if "$xray_verifier" "$xray_feed" >/dev/null 2>&1; then
  echo "Xray 26.10.21 must reject a missing Go 1.27 toolchain" >&2
  exit 1
fi

ttyd_root="$temporary/ttyd-root"
mkdir -p "$ttyd_root/etc/init.d" "$ttyd_root/tmp"
ttyd_calls="$ttyd_root/tmp/ttyd-calls"
cat > "$ttyd_root/etc/init.d/ttyd" <<EOF
#!/bin/sh
case "\$1" in
  enabled|running) exit 0 ;;
  restart) printf '%s\\n' restart >> "$ttyd_calls" ;;
  *) exit 1 ;;
esac
EOF
chmod +x "$ttyd_root/etc/init.d/ttyd"
TTYD_REBIND_ROOT="$ttyd_root" ACTION=ifup INTERFACE=lan "$ttyd_rebind"
[[ "$(wc -l < "$ttyd_calls")" -eq 1 ]]
TTYD_REBIND_ROOT="$ttyd_root" ACTION=ifupdate INTERFACE=lan "$ttyd_rebind"
[[ "$(wc -l < "$ttyd_calls")" -eq 1 ]]
TTYD_REBIND_ROOT="$ttyd_root" ACTION=ifup INTERFACE=wan "$ttyd_rebind"
TTYD_REBIND_ROOT="$ttyd_root" ACTION=ifdown INTERFACE=lan "$ttyd_rebind"
[[ "$(wc -l < "$ttyd_calls")" -eq 1 ]]
if grep -Eq '0\.0\.0\.0|firewall|INTERFACE=wan|[[:space:]]wan[[:space:]]' "$ttyd_rebind"; then
  echo "ttyd LAN rebind helper must not add WAN exposure" >&2
  exit 1
fi

quickstart_feed="$temporary/quickstart-ui"
mkdir -p "$quickstart_feed/luasrc/view/quickstart"
quickstart_template="$quickstart_feed/luasrc/view/quickstart/main.htm"
cp "$repo_root/tests/fixtures/quickstart/main.htm" "$quickstart_template"
cp "$quickstart_template" "$temporary/quickstart-before.htm"
"$quickstart_ui_hardener" "$quickstart_feed"
grep -Fq '/luci-static/re-ss-01/quickstart-temperature.js' "$quickstart_template"
# The only template addition is the temperature adapter; there is no banner
# or empty notice wrapper above the dashboard.
diff -u "$temporary/quickstart-before.htm" <(grep -Fv '/luci-static/re-ss-01/quickstart-temperature.js' "$quickstart_template")
cp "$quickstart_template" "$temporary/quickstart-after-once.htm"
"$quickstart_ui_hardener" "$quickstart_feed"
diff -u "$temporary/quickstart-after-once.htm" "$quickstart_template"

quickstart_no_docker="$temporary/quickstart-no-docker"
mkdir -p "$quickstart_no_docker/luasrc/view/quickstart"
cp "$repo_root/tests/fixtures/quickstart/main.htm" "$quickstart_no_docker/luasrc/view/quickstart/main.htm"
quickstart_no_docker_template="$quickstart_no_docker/luasrc/view/quickstart/main.htm"
"$quickstart_docker_hardener" "$quickstart_no_docker_template"
if grep -Fq 'dockerd' "$quickstart_no_docker_template"; then
  echo "QuickStart must not advertise Docker when Docker is removed" >&2
  exit 1
fi
cp "$quickstart_no_docker_template" "$temporary/quickstart-no-docker-after-once.htm"
"$quickstart_docker_hardener" "$quickstart_no_docker_template"
diff -u "$temporary/quickstart-no-docker-after-once.htm" "$quickstart_no_docker_template"

quickstart_combined="$temporary/quickstart-combined"
mkdir -p "$quickstart_combined/luasrc/view/quickstart"
cp "$repo_root/tests/fixtures/quickstart/main.htm" "$quickstart_combined/luasrc/view/quickstart/main.htm"
combined_template="$quickstart_combined/luasrc/view/quickstart/main.htm"
"$quickstart_docker_hardener" "$combined_template"
"$quickstart_ui_hardener" "$quickstart_combined"
if grep -Eq 'dockerd|RE-SS-01 兼容提示|CPU/Wi-Fi 温度以' "$combined_template" ||
  ! grep -Fq '/luci-static/re-ss-01/quickstart-temperature.js' "$combined_template"; then
  echo "QuickStart must hide both notices and Docker, while keeping temperature support" >&2
  exit 1
fi
cp "$combined_template" "$temporary/quickstart-combined-after-once.htm"
"$quickstart_docker_hardener" "$combined_template"
"$quickstart_ui_hardener" "$quickstart_combined"
diff -u "$temporary/quickstart-combined-after-once.htm" "$combined_template"
diff -u "$temporary/quickstart-no-docker-after-once.htm" <(grep -Fv '/luci-static/re-ss-01/quickstart-temperature.js' "$combined_template")
"$quickstart_docker_hardener" "$quickstart_template"
diff -u "$combined_template" "$quickstart_template"

unknown_quickstart_no_docker="$temporary/unknown-quickstart-no-docker.htm"
cp "$repo_root/tests/fixtures/quickstart/main.htm" "$unknown_quickstart_no_docker"
printf '%s\n' '<!-- upstream changed -->' >> "$unknown_quickstart_no_docker"
cp "$unknown_quickstart_no_docker" "$temporary/unknown-quickstart-no-docker-before.htm"
if "$quickstart_docker_hardener" "$unknown_quickstart_no_docker" >/dev/null 2>&1; then
  echo "QuickStart Docker hardener must reject an unknown upstream template" >&2
  exit 1
fi
diff -u "$temporary/unknown-quickstart-no-docker-before.htm" "$unknown_quickstart_no_docker"

channel_file="$temporary/channel_analysis.js"
cp "$repo_root/tests/fixtures/channel_analysis.js" "$channel_file"
"$channel_hardener" "$channel_file"
grep -Fq 'offsetWidth<1' "$channel_file"
grep -Fq 'initialized' "$channel_file"
grep -Fq 'freq_tbl' "$channel_file"
grep -Fq 'cbi-tab-active' "$channel_file"
cp "$channel_file" "$temporary/channel-after-once.js"
"$channel_hardener" "$channel_file"
diff -u "$temporary/channel-after-once.js" "$channel_file"

formatted_channel="$temporary/channel_analysis-formatted.js"
cp "$repo_root/tests/fixtures/channel_analysis-formatted.js" "$formatted_channel"
"$channel_hardener" "$formatted_channel"
grep -Eq 'offsetWidth[[:space:]]*<[[:space:]]*1' "$formatted_channel"
grep -Eq 'initialized[[:space:]]*=[[:space:]]*true' "$formatted_channel"
grep -Eq 'freq_tbl[[:space:]]*:[[:space:]]*bands\[band\]\.channels' "$formatted_channel"
grep -Fq 'cbi-tab-active' "$formatted_channel"
cp "$formatted_channel" "$temporary/formatted-channel-after-once.js"
"$channel_hardener" "$formatted_channel"
diff -u "$temporary/formatted-channel-after-once.js" "$formatted_channel"

unknown_channel="$temporary/unknown-channel_analysis.js"
cp "$repo_root/tests/fixtures/channel_analysis-unknown.js" "$unknown_channel"
cp "$unknown_channel" "$temporary/unknown-channel-before.js"
if "$channel_hardener" "$unknown_channel" >/dev/null 2>&1; then
  echo "Channel analysis hardener must reject an unknown upstream module" >&2
  exit 1
fi
diff -u "$temporary/unknown-channel-before.js" "$unknown_channel"

unknown_quickstart="$temporary/unknown-quickstart"
mkdir -p "$unknown_quickstart/luasrc/view/quickstart"
cp "$repo_root/tests/fixtures/quickstart/main.htm" "$unknown_quickstart/luasrc/view/quickstart/main.htm"
printf '%s\n' '<!-- upstream changed -->' >> "$unknown_quickstart/luasrc/view/quickstart/main.htm"
cp "$unknown_quickstart/luasrc/view/quickstart/main.htm" "$temporary/unknown-quickstart-before.htm"
if "$quickstart_ui_hardener" "$unknown_quickstart" >/dev/null 2>&1; then
  echo "QuickStart UI hardener must reject an unknown upstream template" >&2
  exit 1
fi
diff -u "$temporary/unknown-quickstart-before.htm" "$unknown_quickstart/luasrc/view/quickstart/main.htm"

quickstart_controller="$temporary/quickstart.lua"
cp "$repo_root/tests/fixtures/quickstart/quickstart.lua" "$quickstart_controller"
"$quickstart_menu_hardener" "$quickstart_controller"
if grep -Eq 'entry\(\{"admin", ("network_guide"|"nas", "(raid|smart)")' "$quickstart_controller"; then
  echo "QuickStart menu hardener must remove NetworkGuide, RAID, and S.M.A.R.T. entries" >&2
  exit 1
fi
grep -Fq 'entry({"admin", "quickstart"}' "$quickstart_controller"
grep -Fq 'entry({"admin", "network", "interfaceconfig"}' "$quickstart_controller"
cp "$quickstart_controller" "$temporary/quickstart-lua-after-once.lua"
"$quickstart_menu_hardener" "$quickstart_controller"
diff -u "$temporary/quickstart-lua-after-once.lua" "$quickstart_controller"

unknown_qs_controller="$temporary/unknown-quickstart.lua"
cp "$repo_root/tests/fixtures/quickstart/quickstart.lua" "$unknown_qs_controller"
printf '\n-- upstream changed\n' >> "$unknown_qs_controller"
cp "$unknown_qs_controller" "$temporary/unknown-qs-controller-before.lua"
if "$quickstart_menu_hardener" "$unknown_qs_controller" >/dev/null 2>&1; then
  echo "QuickStart menu hardener must reject an unknown upstream controller" >&2
  exit 1
fi
diff -u "$temporary/unknown-qs-controller-before.lua" "$unknown_qs_controller"

samba_feed="$temporary/samba4"
mkdir -p "$samba_feed/root/usr/share/rpcd/acl.d"
samba_acl="$samba_feed/root/usr/share/rpcd/acl.d/luci-app-samba4.json"
cp "$repo_root/tests/fixtures/samba4/luci-app-samba4.json" "$samba_acl"
"$samba_acl_verifier" "$samba_feed"

vulnerable_samba="$temporary/vulnerable-samba4"
mkdir -p "$vulnerable_samba/root/usr/share/rpcd/acl.d"
sed 's#smbd -V#smbd#' "$repo_root/tests/fixtures/samba4/luci-app-samba4.json" > "$vulnerable_samba/root/usr/share/rpcd/acl.d/luci-app-samba4.json"
cp "$vulnerable_samba/root/usr/share/rpcd/acl.d/luci-app-samba4.json" "$temporary/vulnerable-samba4-before.json"
if "$samba_acl_verifier" "$vulnerable_samba" >/dev/null 2>&1; then
  echo "Samba4 ACL verifier must reject the vulnerable smbd exec ACL" >&2
  exit 1
fi
diff -u "$temporary/vulnerable-samba4-before.json" "$vulnerable_samba/root/usr/share/rpcd/acl.d/luci-app-samba4.json"

echo "iStore RC remediation contracts: ok"
