#!/usr/bin/env bash
# Обёртка: сама проверка в verify-apk.mjs, чтобы она совпадала на Linux и Windows.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
exec node "$ROOT/scripts/verify-apk.mjs" "$@"
