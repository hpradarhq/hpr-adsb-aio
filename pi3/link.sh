#!/bin/sh
set -eu
cd "$(dirname "$0")"
python3 - <<'PY'
from pathlib import Path
from json import dumps
p=Path("index.html").read_text()
Path("build/ui.h").write_text('static const char page[]='+dumps(p,ensure_ascii=False)+';\n')
PY
cc -Wall -Wextra -Wno-trigraphs -Werror -Os -Ibuild -c sky.c -o build/sky.o
cd build
rm -f src/readsb
make -C src -j"${JOBS:-3}" DISABLE_INTERACTIVE=yes RTLSDR=yes RTLSDR_PREFIX=../../vendor/rtl \
 OPTIMIZE="-Os -Wno-format-truncation -ffunction-sections -fdata-sections" \
 LIBS_SDR="../librtlsdr.a -l:libusb-1.0.so.0 -lm -latomic" LDFLAGS="../sky.o -Wl,--wrap=main,--gc-sections -s" readsb
cp src/readsb skyfeed
