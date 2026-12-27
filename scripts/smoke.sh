#!/usr/bin/env bash
# Stand-in: prints what a real smoke test would do. Usage: smoke.sh <environment>
set -euo pipefail
environment="${1:?usage: smoke.sh <environment>}"
echo "Would call GET /health on ${environment} and fail unless it answers 200 {\"status\":\"ok\"}"
