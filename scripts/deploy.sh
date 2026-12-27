#!/usr/bin/env bash
# Stand-in: prints what a real deploy would do. Usage: deploy.sh <environment> <image>
set -euo pipefail
environment="${1:?usage: deploy.sh <environment> <image>}"
image="${2:?usage: deploy.sh <environment> <image>}"
echo "Would deploy ${image} to ${environment}"
