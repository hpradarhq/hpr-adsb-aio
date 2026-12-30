# Skyfeed Tray R9.2 · Windows x64

Portable C app with a loopback dashboard, HPRadar Live map, Beast and SBS input, TCP forwarding, AirNav Protobuf and an experimental native FlightAware ADEPT 2.2 output. This is an independent implementation. It does not register new stations, enable MLAT, execute server commands or impersonate PiAware. The [checklist](docs/Skyfeed-R8-Checklist.html) records the original test plan.

## Setup

Exit old tray instances. The public source uses documentation IPs. Copy Skyfeed.ini.example to Skyfeed.ini and set receiver addresses. The first launch reads a previous R8, R7 or R5 profile if present, including enabled destinations. Settings are saved separately with Windows DPAPI. The HMI binds to 127.0.0.1 starting at port 18089. Use only on a trusted machine. Tile downloads require Internet access. Do not commit keys, personal receiver settings, real IDs or telemetry.

Open the Skyfeed panel, edit I/O and select one Beast source per service. The AirNav native adapter uses an existing sharing key sent over cleartext TCP. FlightAware needs an existing Feeder ID, an authorized station and Windows 11 TLS 1.3. Stop other clients using that ID. Verify account eligibility and client policy before live use. Skyfeed does not send the PC MAC or claim to be an official PiAware version. FlightAware may decline this login. The Windows client uses an in-memory, exclusive FlightAware root store with the Windows SSL chain policy for piaware.flightaware.com and server authentication. The service must supply any required valid intermediates. No trust changes are made to the machine. Do not disable verification.

In /telemetry.json inspect flightaware.state, tls, authenticated, reports_queued, tx_bytes and last_event. Errors may include Windows SSPI status values. AUTH is not proof of data acceptance. Check the station timestamp on the provider account. Only selected DF17 fields are sent, at most once per aircraft per five seconds. Position integrity fields are unknown. Full faup1090 parity, rate negotiation and health reporting are outside this build.

## Build and verification

Run `bash build.sh` in this folder on Linux x86-64 with Python 3, GCC, GNU binutils supporting i386pep and OpenSSL development headers for the test harness. The output is out/Skyfeed-Tray.exe. The Windows app uses system libraries only. Run `bash verify.sh` with Node.js 24, PyYAML and openssl. Set READSB to an absolute readsb executable path for integration tests. For independent decoding and byte-for-byte re-encoding set ADEPT_TCL to the PiAware package/fa_adept_codec directory and install Tcl. The harness uses OpenSSL on loopback and does not validate the Windows Schannel implementation. Full Windows and live provider tests remain open.

## Sources

[PiAware](https://github.com/flightaware/piaware), especially package/fa_adept_client.tcl, package/fa_adept_codec and programs/piaware/login.tcl. [FlightAware dump1090](https://github.com/flightaware/dump1090) net_io.c. [AirNav](https://github.com/airnavsystems/rbfeeder). UI adapted from [HPRadar Live](https://github.com/ngtrthanh/hpradar-live). See [credits](live/CREDITS.md), LICENSE and component notices under live.

## FR24 managed client

Optional. Uses [docker-flightradar24](https://github.com/sdr-enthusiasts/docker-flightradar24) with the vendor feed client. Docker Desktop for Windows, Linux containers, a local Linux engine named pipe and Docker Compose v2 are required only for this adapter. The default Docker CLI installation path is used. The project skyfeed-fr24-r9 creates a dedicated TCP relay from 127.0.0.1:32159 to the FR24 client's Beast input. The FR24 status page is mapped to http://127.0.0.1:18754/. MLAT disabled. Images are pulled on first use. No host filesystem mounts. Docker users with inspect access can see the key. Do not publish container settings. Use an existing 16-character FR24 key from a stopped station and check the station account after startup. The local relay ACK indicates a successful write to the client socket only. A normal exit requests Compose shutdown. Check the Docker project after an abnormal exit. R9 does not implement a proprietary FR24 cloud protocol. Use only trusted images and networks.

## R9.2 diagnostics

Uses R9 profile and Compose project names. Exit R9 before switching. The [PiAware root](https://github.com/flightaware/piaware/blob/8480286b449e88d8446bc56068ef80eb2d8c8c82/package/ca/flightaware-root.cert.pem) is embedded at build time after verifying its DER fingerprint. The expired intermediate in that snapshot is excluded. FlightAware tls_detail distinguishes untrusted roots, incomplete chains, validity, and name errors. TLS must validate before sending the existing Feeder ID.

Schannel status 590624 (SEC_I_INCOMPLETE_CREDENTIALS) prompts a single retry with the supplied credential handle and no client certificate. No user certificate is selected. A repeated request, invalid server chain, or failed handshake stops the session. The fields client_cert_requested and server_cert_verified describe the most recent connection attempt. Use tls and authenticated for current session status. The Windows API shim test is a simulation, not a Windows integration test.

The Docker CLI prefers dockerDesktopLinuxEngine and falls back to docker_engine. If neither named pipe exists, Skyfeed checks again after five seconds without starting a CLI process. Open Docker Desktop explicitly via the tray menu. The adapter classifies CLI output using a bounded buffer. Only compose_exit and an allow-listed compose_reason are exposed. If the error is engine_offline, start Docker Desktop in Linux mode. If port_busy, check local ports 32159 and 18754. For registry errors check access to GHCR and Docker Hub. Never share Docker inspect output or configuration keys. No live Docker or Windows test was performed in the build environment.
