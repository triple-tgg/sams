#!/usr/bin/env bash
# Renders one artboard of the ref-2 prototype to a PNG so a person or agent can see the design.
# Usage: documents/roster-platform/tools/render-screen.sh <ArtboardId> <out.png>
#   e.g. documents/roster-platform/tools/render-screen.sh FlightTable /tmp/flight-table.png
# Artboard ids: the data-p values in the prototype's left menu (see 02-roster-changes.md).
set -euo pipefail

id="${1:?artboard id, e.g. FlightTable}"
out="${2:?output png path}"
here="$(cd "$(dirname "$0")" && pwd)"
proto="$here/../../ref-2/Roster-Platform-Prototype.html"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

# Artboard size comes from its data-w / data-h attributes
size="$(python3 - "$proto" "$id" <<'EOF'
import re, sys
html = open(sys.argv[1], encoding="utf-8").read()
m = re.search(r'<div class="pg" id="%s" data-w="(\d+)" data-h="(\d+)"' % re.escape(sys.argv[2]), html)
print(f"{m.group(1)},{m.group(2)}" if m else "")
EOF
)"
[ -n "$size" ] || { echo "Artboard '$id' not found" >&2; exit 1; }
w="${size%,*}"; h="${size#*,}"

# Open the prototype on that artboard with the side menu and header hidden, at 1:1 scale
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
python3 - "$proto" "$tmp/page.html" <<'EOF'
import sys
html = open(sys.argv[1], encoding="utf-8").read()
css = "<style>header.top,nav.side{display:none!important}main.stage{margin:0!important;padding:0!important;overflow:visible!important}.frame{transform:none!important}</style>"
open(sys.argv[2], "w", encoding="utf-8").write(html.replace("</head>", css + "</head>", 1))
EOF

"$chrome" --headless=new --disable-gpu --hide-scrollbars --window-size="$w,$h" \
  --virtual-time-budget=3000 --screenshot="$out" "file://$tmp/page.html#$id" >/dev/null 2>&1
echo "$out (${w}x${h})"
