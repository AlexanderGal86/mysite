#!/usr/bin/env bash
set -euo pipefail
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(cd -- "$here/../.." && pwd)
out=$(mktemp -d "${TMPDIR:-/tmp}/mysite-browser.XXXXXXXX")
scratch=$(mktemp -d)
firefox=hero-ff-$$
chrome=hero-ch-$$
pid=
cleanup() {
  for session in "$firefox" "$chrome" "$firefox-nojs" "$chrome-nojs"; do
    playwright-cli -s="$session" close >/dev/null 2>&1 || true
  done
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT
mkdir -p "$out" "$scratch/www/css"
cp -- "$repo/index.html" "$scratch/www/"
cp -- "$repo/css/theme.css" "$repo/css/sections.css" "$scratch/www/css/"
for asset in css/hero.css css/infra-demo.css js/infra-demo.js js/infra-logic.js js/data/infra-data.js \
             css/ui-demo.css js/ui-demo.js js/ui-demo-logic.js js/data/tasks-data.js \
             js/hero-backdrop.js js/hero-backdrop-geometry.js js/hero-backdrop-field.js js/hero-backdrop-planet.js js/hero-backdrop-snow.js; do
  if [[ -f "$repo/$asset" ]]; then
    mkdir -p -- "$scratch/www/${asset%/*}"
    cp -- "$repo/$asset" "$scratch/www/$asset"
  fi
done
printf '%s\n' '{"browser":{"launchOptions":{"chromiumSandbox":false,"args":["--no-sandbox"]}}}' > "$scratch/chrome.json"
printf '%s\n' '{"browser":{"contextOptions":{"javaScriptEnabled":false}}}' > "$scratch/firefox-nojs.json"
printf '%s\n' '{"browser":{"contextOptions":{"javaScriptEnabled":false},"launchOptions":{"chromiumSandbox":false,"args":["--no-sandbox"]}}}' > "$scratch/chrome-nojs.json"
python3 - "$here/hero-browser.js" "$scratch/browser.js" "$out" <<'PY'
import json, sys
from pathlib import Path
source, target, out = sys.argv[1:]
code = Path(source).read_text(encoding='utf-8').removeprefix('export default ')
Path(target).write_text(code.replace("'__ARTIFACTS__'", json.dumps(out)), encoding='utf-8')
PY
printf 'Artifacts: %s\n' "$out"
cd "$scratch"
python3 -u -m http.server 0 --bind 127.0.0.1 --directory www > "$out/http.log" 2>&1 &
pid=$!
for ((i=0; i<30; i++)); do
  port=$(awk '/^Serving HTTP/ { print $6; exit }' "$out/http.log")
  [[ "$port" =~ ^[0-9]+$ ]] && break
  sleep 0.1
done
[[ "$port" =~ ^[0-9]+$ ]] || { printf 'HTTP server did not start\n' >&2; exit 1; }
url="http://127.0.0.1:$port/"
for browser in firefox chrome; do
  config=()
  session=$firefox
  if [[ "$browser" == chrome ]]; then config=(--config "$scratch/chrome.json"); session=$chrome; fi
  playwright-cli -s="$session" open --browser "$browser" "${config[@]}" "$url" > "$out/$browser-open.log" 2>&1
  playwright-cli --raw -s="$session" run-code --filename "$scratch/browser.js" > "$out/$browser-results.json" 2>&1
  playwright-cli -s="$session" console > "$out/$browser-console.log" 2>&1
  python3 - "$out/$browser-results.json" "$browser" <<'PY'
import json, sys
p, browser = sys.argv[1:]
with open(p) as result:
    record = json.load(result)
assert record['browser'] == browser
assert record['widths'] == [320, 360, 390, 768, 1024, 1440]
print(browser, record['checks'], f"min text contrast={record['minText']}", f"requests={record['requests']}")
PY
  timeout 25s playwright-cli -s="$session-nojs" open --browser "$browser" --config "$scratch/$browser-nojs.json" "$url" > "$out/$browser-nojs-open.log" 2>&1
  # Reuse the accessibility snapshot captured by open; page script execution is disabled.
  snapshot=$(awk -F '[()]' '/^- \[Snapshot\]\(/ { print $2; exit }' "$out/$browser-nojs-open.log")
  [[ "$snapshot" == .playwright-cli/page-*.yml && -f "$snapshot" ]]
  cp -- "$snapshot" "$out/$browser-nojs.yml"
  for heading in 'Современное ПО под задачи вашего бизнеса' 'Направления' 'Как работаем' 'Контакт'; do
    grep -Fq "heading \"$heading\"" "$out/$browser-nojs.yml"
  done
  grep -q 'Реализуем и передаём результат' "$out/$browser-nojs.yml"
  grep -q 'исходниками и инструкциями' "$out/$browser-nojs.yml"
  grep -q 'Контакты будут добавлены перед публикацией' "$out/$browser-nojs.yml"
  grep -q 'описания задачи, текущей системы и желаемого улучшения' "$out/$browser-nojs.yml"
  grep -q 'heading "Панель Linux-инфраструктуры"' "$out/$browser-nojs.yml"
  grep -q 'Для фильтров, счётчика и подробностей нужен JavaScript.' "$out/$browser-nojs.yml"
  grep -q 'heading .*UI до / после' "$out/$browser-nojs.yml"
  grep -q 'Для переключения представлений нужен JavaScript.' "$out/$browser-nojs.yml"
  if grep -Eq 'button "(Все|Работают|Требуют внимания|reverse-proxy|До"|После")' "$out/$browser-nojs.yml"; then exit 1; fi
  printf '%s: fallback without JavaScript PASS\n' "$browser"
done
if grep -nE 'HTTP/1\.[01]" (4|5)[0-9]{2}' "$out/http.log"; then exit 1; fi
printf 'PASS: screenshots and results at %s\n' "$out"
