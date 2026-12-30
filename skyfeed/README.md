# Skyfeed Tray R7 · Windows x64

Standalone C tray app with a local HPRadar Live map, Beast / SBS inputs, TCP forwarding and an experimental native AirNav adapter. The [R8 checklist](docs/Skyfeed-R8-Checklist.html) tracks FlightAware work. Download and open it offline. No native FlightAware or FR24 upload is implemented in R7.

## Build and test

Run `bash build.sh` here on Linux x86-64 with Python 3, GCC and GNU binutils with i386pep support. The Windows executable is `out/Skyfeed-Tray.exe`. Run `bash verify.sh` with Node.js 24 for the loopback tests. Set READSB to an absolute readsb executable path for additional interoperability tests. The Linux harness substitutes a loopback test server for AirNav.

## Configuration

Public source uses documentation IPs instead of the original station LAN settings. Copy Skyfeed.ini.example to Skyfeed.ini beside the executable and set receiver addresses. Use port 0 to disable an input. Saved settings take precedence. Existing R5 settings can be loaded when R7 has no config. Check previously enabled destinations before launch. The dashboard listens on loopback starting at port 18089. Map tiles require Internet access.

Select one Beast source for AirNav. Enter an existing sharing key only on a trusted system and network. DPAPI protects the stored config, but the AirNav protocol transmits the key over unencrypted TCP. AUTH_OK confirms authentication only. Verify station updates separately. No key registration, remote commands, UAT or MLAT. Keep real settings, IDs, dashboard exports and keys out of Git.

## Sources

AirNav framing and message schema reference [rbfeeder](https://github.com/airnavsystems/rbfeeder). The UI adapts [HPRadar Live](https://github.com/ngtrthanh/hpradar-live). See [credits](live/CREDITS.md), LICENSE and component notices under live.
