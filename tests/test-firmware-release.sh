#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
stamp_script="$repo_root/.github/scripts/stamp-firmware-release.sh"
uci_script="$repo_root/files/etc/uci-defaults/95-re-ss-01-release"
workflow="$repo_root/.github/workflows/build-re-ss-01.yml"

[[ -x "$stamp_script" ]] || {
  echo "missing executable stamp script: .github/scripts/stamp-firmware-release.sh" >&2
  exit 1
}

[[ -f "$uci_script" ]] || {
  echo "missing release uci-defaults script: files/etc/uci-defaults/95-re-ss-01-release" >&2
  exit 1
}

bash -n "$stamp_script"
sh -n "$uci_script"

ruby - "$workflow" <<'RUBY'
require "yaml"

workflow = YAML.safe_load(File.read(ARGV.fetch(0)), aliases: true)
steps = workflow.dig("jobs", "build", "steps")
defaults_index = steps.index { |step| step["name"] == "Install RE-SS-01 defaults" }
stamp_index = steps.index { |step| step["name"] == "Stamp RE-SS-01 firmware release" }
compile_index = steps.index { |step| step["name"] == "Compile firmware" }

abort "missing Stamp RE-SS-01 firmware release step" unless stamp_index
abort "firmware release stamp must run after defaults copy and before compile" unless defaults_index < stamp_index && stamp_index < compile_index

run_cmd = steps.fetch(stamp_index).fetch("run")
abort "stamp step must invoke stamp-firmware-release.sh with variant, version and sha" unless
  run_cmd.include?("bash .github/scripts/stamp-firmware-release.sh openwrt/files") &&
  run_cmd.include?("${{ steps.variant.outputs.variant }}") &&
  run_cmd.include?("${{ steps.variant.outputs.version }}") &&
  run_cmd.include?("${{ github.sha }}")
RUBY

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# Verify stamping for both variants and rejection of invalid inputs.
for variant_case in "argon:1.0.0" "istore:0.1.0-rc.5"; do
  variant="${variant_case%%:*}"
  version="${variant_case#*:}"
  root="$tmp/$variant"
  mkdir -p "$root/etc"
  cat > "$root/etc/openwrt_release" <<'EOF'
DISTRIB_ID='LibWrt'
DISTRIB_RELEASE='25.12-SNAPSHOT'
DISTRIB_REVISION='r0-3431211'
DISTRIB_TARGET='qualcommax/ipq60xx'
DISTRIB_ARCH='aarch64_cortex-a53'
DISTRIB_DESCRIPTION='LibWrt 25.12-SNAPSHOT r0-3431211'
DISTRIB_TAINTS='no-all'
EOF

  bash "$stamp_script" "$root" "$variant" "$version" "deadbeef1234"
  grep -Fqx "RE_SS_01_LABEL='RE-SS-01 $variant v$version'" "$root/etc/re-ss-01-release"
  grep -Fqx "RE_SS_01_BUILDER_COMMIT='deadbeef1234'" "$root/etc/re-ss-01-release"

  IPKG_INSTROOT="$root" sh "$uci_script"
  grep -Fqx "DISTRIB_DESCRIPTION='LibWrt 25.12-SNAPSHOT r0-3431211 (RE-SS-01 $variant v$version)'" "$root/etc/openwrt_release"
  grep -Fqx "DISTRIB_REVISION='r0-3431211'" "$root/etc/openwrt_release"

  # Idempotent on re-run.
  IPKG_INSTROOT="$root" sh "$uci_script"
  count="$(grep -Fc "RE-SS-01 $variant v$version" "$root/etc/openwrt_release")"
  [[ "$count" -eq 1 ]]
done

# Missing metadata file must be a safe no-op.
no_meta="$tmp/no-meta"
mkdir -p "$no_meta/etc"
printf "%s\n" "DISTRIB_DESCRIPTION='LibWrt 25.12-SNAPSHOT r0-3431211'" > "$no_meta/etc/openwrt_release"
IPKG_INSTROOT="$no_meta" sh "$uci_script"
grep -Fqx "DISTRIB_DESCRIPTION='LibWrt 25.12-SNAPSHOT r0-3431211'" "$no_meta/etc/openwrt_release"

if bash "$stamp_script" "$tmp/istore" "unknown" "1.0.0" "abc" 2>/dev/null; then
  echo "invalid variant must fail" >&2
  exit 1
fi

if bash "$stamp_script" "$tmp/istore" "istore" "bad version" "abc" 2>/dev/null; then
  echo "invalid version must fail" >&2
  exit 1
fi

echo "firmware release stamp contracts: ok"
