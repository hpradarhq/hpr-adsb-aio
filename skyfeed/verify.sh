set -eu
bash build.sh
node --test tests-*.mjs
node test-map.mjs
python3 testui.py
python3 checkmcp.py
python3 testassets.py
python3 tests3.py
python3 test.py
if [ -n "${READSB:-}" ];then python3 readsb_test.py; python3 rbout_test.py;fi
python3 testair.py
python3 testmigration.py
python3 testfa.py
python3 testupgrade.py
python3 testfr.py
gcc -O2 -Wall -Werror testdiag.c -o out/testdiag
out/testdiag
openssl verify -check_ss_sig -CAfile ca/flightaware-root.cert.pem ca/flightaware-root.cert.pem
gcc -O2 -ffreestanding -Wall -Werror -Wno-unused-function testschannel.c -o out/testschannel
out/testschannel
echo 'PASS simulated Schannel 590624, single retry, repeated request, hostname-policy rejection'
python3 testpia.py
gcc -O2 -ffreestanding -Wall -Werror -Wno-unused-function -Wno-trigraphs testmanaged.c -o out/testmanaged
out/testmanaged
echo 'PASS simulated Windows Compose launch, separate projects, failed stop, retry, parallel shutdown'
