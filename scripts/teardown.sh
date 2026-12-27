#!/usr/bin/env bash
# Stand-in: prints what a real teardown would do. Usage: teardown.sh <environment>
set -euo pipefail
environment="${1:?usage: teardown.sh <environment>}"
echo "Would tear down ${environment} and everything deployed in it"
