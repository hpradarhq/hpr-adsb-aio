set -e
python3 make.py
gcc -Wall -Wextra -Werror -O2 -Wno-trigraphs -fno-strict-aliasing -o out/harness harness.c out/assets.o -lm -pthread -lssl -lcrypto
