#!/bin/sh
# Linux, read-only. No serials, MACs, IPs, network calls or SDR device opens.
set -eu
export LC_ALL=C
printf 'kernel_arch=%s\n' "$(uname -m)"
printf 'userspace_bits=%s\n' "$(getconf LONG_BIT 2>/dev/null || echo unknown)"
if command -v dpkg >/dev/null 2>&1; then
    printf 'debian_arch=%s\n' "$(dpkg --print-architecture)"
fi
for model in /sys/firmware/devicetree/base/model /proc/device-tree/model /sys/class/dmi/id/product_name; do
    if [ -r "$model" ]; then
        printf 'model=%s\n' "$(tr -d '\000\r\n' < "$model")"
        break
    fi
done
awk '/^MemTotal:/ {printf "ram_mib=%.0f\n",$2/1024}' /proc/meminfo
count=0
for entry in /sys/bus/usb/devices/*; do
    [ -r "$entry/idVendor" ] && [ -r "$entry/idProduct" ] || continue
    vid=$(cat "$entry/idVendor" 2>/dev/null) || continue
    pid=$(cat "$entry/idProduct" 2>/dev/null) || continue
    [ "$vid" != 1d6b ] || continue
    printf 'usb_vid_pid=%s:%s\n' "$vid" "$pid"
    count=$((count+1))
done
printf 'usb_visible_nonroot=%s\n' "$count"
for tool in readsb rtl_test rtl_adsb; do
    if command -v "$tool" >/dev/null 2>&1; then result=present; else result=absent; fi
    printf '%s_in_path=%s\n' "$tool" "$result"
done
