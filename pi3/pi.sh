#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ "$(id -u)" = 0 ]; then echo "Run as normal user, without sudo." >&2; exit 1; fi
case "${1:-test}" in
 build)
  sha256sum --quiet -c SHA256SUMS
  mkdir -p build
  JOBS=2 sh build.sh >build/compile.log 2>&1 || { tail -25 build/compile.log; exit 1; }
  cc -Os -Ivendor/rtl/include devices.c build/librtlsdr.a -l:libusb-1.0.so.0 -lm -o build/devices
  build/skyfeed --version
  ;;
 selftest)
  python3 tests/smoke.py
  python3 tests/listen.py
  python3 probe.py replay 3
  ;;
 test|run)
  test -x build/devices || { echo "First run: sh pi.sh build"; exit 1; }
  build/devices
  if [ "${1:-test}" = run ]; then exec env -i SKY_MODE=aio SKY_INPUTS= SKY_OUTPUTS= SKY_LISTEN=beast_out:30005 SKY_LISTEN_BIND=127.0.0.1 SKY_BIND=127.0.0.1 ./build/skyfeed; fi
  exec python3 probe.py "${1:-test}" "${2:-60}"
  ;;
 *) echo 'sh pi.sh build | selftest | test [seconds] | run'; exit 2;;
esac
