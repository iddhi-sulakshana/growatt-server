#!/usr/bin/env bash
# Builds the phone image and installs it over adb. Usage: deploy/phone/deploy.sh <adb serial>
# The phone keeps its settings and broker sessions; see README.md for the first-time setup.
set -euo pipefail
serial=${1:?usage: deploy/phone/deploy.sh <adb serial, e.g. 192.168.1.5:5555>}
cd "$(dirname "$0")/../.."
container=
trap '[ -z "$container" ] || docker rm "$container" >/dev/null' EXIT
phone() { adb -s "$serial" shell "$@"; }

docker build --platform linux/arm64 -f deploy/phone/Dockerfile -t growatt-phone .
container=$(docker create --platform linux/arm64 growatt-phone)

adb -s "$serial" push deploy/phone/growatt.sh /data/local/tmp/growatt.sh
phone 'su -c "mkdir -p /data/growatt/state/log && chmod 700 /data/growatt \
  && cp /data/local/tmp/growatt.sh /data/growatt/growatt.sh && chmod 700 /data/growatt/growatt.sh \
  && printf \"#!/system/bin/sh\n/data/growatt/growatt.sh boot >> /data/growatt/state/log/phone-boot.log 2>&1 &\n\" > /data/adb/service.d/growatt.sh \
  && chmod 755 /data/adb/service.d/growatt.sh"'
# Compress, send and unpack at the same time. A broken transfer leaves the running version alone.
docker export "$container" | xz -T0 -3 | phone 'su -c "/data/growatt/growatt.sh install"'
