#!/usr/bin/env bash
set -euo pipefail

controller="${1:?usage: harden-quickstart-menus.sh QUICKSTART_CONTROLLER_LUA}"
[[ -f "$controller" ]] || {
  echo "QuickStart controller not found: $controller" >&2
  exit 1
}

expected_original_sha='52bdbd3282d73905ef6ad3d663b9dd66893ebef0586aca649d3e78d277c81075'
expected_patched_sha='dd938dd18d24e43d9cb2cd2d614376c8cafddea48e9c96d06ab4d7dcc09b42df'

sha256_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

current_sha="$(sha256_file "$controller")"
if [[ "$current_sha" == "$expected_patched_sha" ]]; then
  ! grep -Eq 'entry\(\{"admin", ("network_guide"|"nas", "(raid|smart)")' "$controller"
  exit 0
fi
[[ "$current_sha" == "$expected_original_sha" ]] || {
  echo "unsupported QuickStart controller; refusing an unverified menu cleanup ($current_sha)" >&2
  exit 1
}

python3 - "$controller" <<'PY'
from pathlib import Path
import os
import sys

path = Path(sys.argv[1])
raw = path.read_bytes()
nl = b"\r\n" if b"\r\n" in raw else b"\n"

targets = [
    b'        entry({"admin", "network_guide"}, call("networkguide_index"), _("NetworkGuide"), 2)' + nl,
    b'        entry({"admin", "network_guide", "pages"}, call("quickstart_index", {index={"admin", "network_guide", "pages"}})).leaf = true' + nl,
    b'        entry({"admin", "nas", "raid"}, call("quickstart_index", {index={"admin", "nas"}}), _("RAID"), 10).leaf = true' + nl,
    b'        entry({"admin", "nas", "smart"}, call("quickstart_index", {index={"admin", "nas"}}), _("S.M.A.R.T."), 11).leaf = true' + nl,
]

patched = raw
for target in targets:
    if patched.count(target) != 1:
        raise SystemExit(f"QuickStart menu entry not uniquely found: {target!r}")
    patched = patched.replace(target, b"", 1)

temporary = path.with_name(path.name + ".tmp")
temporary.write_bytes(patched)
temporary.chmod(path.stat().st_mode & 0o7777)
os.replace(temporary, path)
PY

patched_sha="$(sha256_file "$controller")"
[[ "$patched_sha" == "$expected_patched_sha" ]] || {
  echo "QuickStart menu cleanup output did not match the reviewed controller ($patched_sha)" >&2
  exit 1
}
