#!/usr/bin/env bash
# Preflight: тип пакета, хотя бы один пройденный тест, синтаксис каждого .js.
set -euo pipefail

cd "$(dirname "$0")/.."

# Без "type": "module" node --check не ловит ошибки ES-модулей.
node -e 'require("node:assert/strict").equal(require("./package.json").type, "module")'

# Ноль или только пропущенные тесты — не зелёный прогон: нужна строка "# pass N", N >= 1.
node --test --test-reporter=tap 'tests/*.test.js' \
  | awk '{print} /^# pass [1-9][0-9]*$/ {ok=1} END {exit !ok}'

find . -name '*.js' -not -path './.git/*' -not -path './node_modules/*' -not -path './.pi/*' -print0 \
  | xargs -0 -r -n1 node --check
