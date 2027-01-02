#!/bin/bash
# Sunucuya gelen kodu derler, yedek alır, migrasyonları uygular ve siteyi yeniler.
set -eu
cd "$(dirname "$0")"
compose() { docker --context rootless compose "$@"; }
compose --progress plain build site
if [ -n "$(compose ps -q db)" ]; then ./yedek.sh; fi
compose run --rm kurulum
compose up -d --wait --remove-orphans
compose ps
docker --context rootless image prune -f > /dev/null
