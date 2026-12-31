#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p build
rm -rf build/src
cp -r vendor/readsb build/src
sed -i '2cREADSB_VERSION := "3.16.23 Skyfeed Pi3 R10"' build/src/Makefile
sed -i 's/$(shell git describe --abbrev --dirty --always || echo nogit)/vendored/' build/src/Makefile
python3 hooks.py
cd build
cc -Os -I../vendor/rtl/include -DDETACH_KERNEL_DRIVER -c ../vendor/rtl/src/*.c
ar rcs librtlsdr.a librtlsdr.o tuner_*.o
cd ..; sh link.sh
