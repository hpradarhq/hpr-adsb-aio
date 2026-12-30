# Credits and licences
This page is meant to be published under the **GNU GPL v3** (owner, 28 Dec 2026), because it contains GPL work.

| What | By | Licence |
|---|---|---|
| Aircraft outlines, `shapes.json` | RexKramer1 | GPL v3.0 |
| Side views with airline logos, `sideviews/` | rikgale and contributors, github.com/rikgale/VRSOperatorFlags, in the format used by PlanePlotter and Virtual Radar Server | GPL v3.0 |
| Address table in `flags.json` | tar1090 | GPL v2 or later |
| Flags, `flags/` | country-flag-icons, @catamphetamine | MIT, `flags/LICENSE` |
| Map library, `maplibre-gl.js`, `maplibre-gl.css` | MapLibre contributors | BSD 3-Clause |
| Unpacking library, `fzstd.js` | fzstd, Arjun Barrett | MIT |
| Fonts, `head.woff2`, `text.woff2`, `bold.woff2` | Noto Sans Display, Google | SIL Open Font License 1.1 |
| Logos, `brands/` | Wikimedia Commons; author and licence of each in `brands-credits.json` | as listed there |

Helicopters, `helis.json`: top views taken from drawings on Wikimedia Commons. Changed here: only the top view kept, rotor split off, coloured, turned into pictures.

| Type | Drawing | By | Licence |
|---|---|---|---|
| A129 | Augusta A129 orthographical image | FOX 52 | CC BY-SA 4.0 |
| B222 | Bell 222 orthographical image | FOX 52 | CC BY-SA 3.0 |
| HUCO | Bell AH-1J SeaCobra orthographical image | FOX 52 | CC BY-SA 4.0 |
| H6 | Boeing MH-6 orthographical image | FOX 52 | CC BY-SA 4.0 |
| AH1Z | Bell AH-1Z Viper Line Drawing | Jetijones | CC BY 3.0 |
| H53 | Sikorsky CH-53D Sea Stallion Drawing | Jetijones | CC BY 3.0 |
| EH10 | [AugustaWestland AW101 3-view drawing](https://commons.wikimedia.org/wiki/File:AugustaWestland_AW101_3-view_drawing.svg) | Marek Cel | CC0 |
| V22 | most likely [Bell Boeing MV-22 Osprey line drawing](https://commons.wikimedia.org/wiki/File:Bell_Boeing_MV-22_Osprey_line_drawing.svg): our file has the same object names, its lines were simplified | Jetijones | CC BY 3.0 |

Airline and shipping line names and logos are trademarks of their owners and only tell the reader whose aircraft or ship it is.

## More helicopters from Wikimedia Commons
Only the top view kept, blades redrawn at the drawing's own length, coloured, turned into pictures.
- B407: [Bell 407 orthographical image.svg](https://commons.wikimedia.org/wiki/File:Bell_407_orthographical_image.svg), FOX 52, CC BY-SA 4.0
- B06: [Bell 206A orthographical image.svg](https://commons.wikimedia.org/wiki/File:Bell_206A_orthographical_image.svg), FOX 52, CC BY-SA 4.0
- EC35: [Eurcopter EC135 orthographical image.svg](https://commons.wikimedia.org/wiki/File:Eurcopter_EC135_orthographical_image.svg), FOX 52, CC BY-SA 3.0
- EC20: [Eurocopter EC120 orthographical image.svg](https://commons.wikimedia.org/wiki/File:Eurocopter_EC120_orthographical_image.svg), FOX 52, CC BY-SA 4.0
- EC55: [Eurocopter EC155 orthographical image.svg](https://commons.wikimedia.org/wiki/File:Eurocopter_EC155_orthographical_image.svg), FOX 52, CC BY 3.0
- AS65: [Eurocopter AS365 Dauphin orthographical image.svg](https://commons.wikimedia.org/wiki/File:Eurocopter_AS365_Dauphin_orthographical_image.svg), FOX 52, CC BY-SA 4.0
- B412: [Bell 412 Line Drawing.svg](https://commons.wikimedia.org/wiki/File:Bell_412_Line_Drawing.svg), Jetijones, CC BY 3.0
- UH1: [Bell UH-1 Iroquois Drawing.svg](https://commons.wikimedia.org/wiki/File:Bell_UH-1_Iroquois_Drawing.svg), Jetijones, CC BY 3.0
- H60: [Sikorsky UH-60 Black Hawk orthographical image.svg](https://commons.wikimedia.org/wiki/File:Sikorsky_UH-60_Black_Hawk_orthographical_image.svg), FOX 52, CC BY-SA 4.0
- B430: [Bell 430 orthographical image.svg](https://commons.wikimedia.org/wiki/File:Bell_430_orthographical_image.svg), FOX 52, CC BY-SA 3.0
- H500: [McDonnell Douglas MD 500C orthographical image.svg](https://commons.wikimedia.org/wiki/File:McDonnell_Douglas_MD_500C_orthographical_image.svg), FOX 52, CC BY-SA 4.0
- H47: our own drawing, measured in [Boeing CH-47 Chinook 3-view line drawing.svg](https://commons.wikimedia.org/wiki/File:Boeing_CH-47_Chinook_3-view_line_drawing.svg), Jetijones, CC BY 3.0
- A10 (aeroplane): [Fairchild Republic A-10 Thunderbolt II 3-view.svg](https://commons.wikimedia.org/wiki/File:Fairchild_Republic_A-10_Thunderbolt_II_3-view.svg), Kaboldy, CC BY-SA 3.0

- S76: our own drawing (`make_heli_drawings.py`); rotor, width at the tail plane and length over the rotors from Wikipedia, places along the body measured in [Sikorsky S-76D drawing.svg](https://commons.wikimedia.org/wiki/File:Sikorsky_S-76D_drawing.svg) (side view), Jetijones, CC BY 3.0; the rest is estimated
- AS50, R44, R22, EC45, A139, A109: our own drawings (`make_heli_drawings.py`); rotor diameters, body length of AS50, A109 and A139 and width of A139 from Wikipedia; R44 and EC45 laid out after the outlines in Shapes SVG by RexKramer1 (GPL-3.0); all other proportions are estimates

## CAD drawings
Hull shapes and decks (`hulls.js`, `decks.json`) are taken from DXF files supplied by the owner (cargo_ship, container, dredging_and_barges, tanker_ship, chemical_tanker_hanna, tugboat, Cargo-Ship-Blocks). They were free to download; the authors are not known. If you are the author, tell us and we will name you or remove the drawing. Until they are redrawn, `decks.json` and `hulls.js` are not offered under the GPL.

## Photos of real ships (ships/, dossiers.json)

- COSCO PACIFIC (IMO 9355551), 2018-07-18: Ramón Cutanda López, CC BY 2.0, resized, https://commons.wikimedia.org/wiki/File:Puerto_de_Prince_Rupert_(Columbia_Brit%C3%A1nica_-_Canad%C3%A1).jpg
- COSCO PACIFIC (IMO 9355551), 2012-05-18: BriYYZ, CC BY-SA 2.0, resized, https://commons.wikimedia.org/wiki/File:COSCO_Pacific_departing_(7228600534).jpg
- YM WISH (IMO 9684641), 2016-10-07: LuFiLa, CC BY-SA 4.0, resized, https://commons.wikimedia.org/wiki/File:YM_WISH_-_IMO_9684641,_Port_of_Hamburg.jpg
- YM WISH (IMO 9684641), 2015-08-04: Alf van Beem, CC0, resized, https://commons.wikimedia.org/wiki/File:YM_WISH_-_IMO_9684641,_Port_of_Antwerp.JPG
- LAMPARD (IMO 9723980), 2026-10-08: Quintin Soloviev, CC BY 4.0, resized, https://commons.wikimedia.org/wiki/File:Bulk_carrier_ships_at_Port_of_Brownsville.jpg
- LAMPARD (IMO 9723980), 2019-02-17: Alf van Beem, CC0, resized, https://commons.wikimedia.org/wiki/File:Lampard_(ship,_2015)_IMO_9723980_Vlothaven,_Port_of_Amsterdam_pic1.jpg
- ALPHA VISION (IMO 9597202), 2012-10-02: Jnanaranjan sahu, CC BY-SA 4.0, resized, https://commons.wikimedia.org/wiki/File:Ship_at_Paradeep_Port.jpg
- DA TAI SHAN (IMO 9803120), 2022-05-24: Calistemon, CC BY-SA 4.0, resized, https://commons.wikimedia.org/wiki/File:Asphalt_%26_Bitumen_Tanker_Da_Tai_Shan_at_Kwinana_Bulk_Jetty,_May_2022_02.jpg
- CSCL SUMMER (sister of CSCL BOHAI SEA), 2014-05-25: tdlucas5000, CC BY-SA 2.0, resized, https://commons.wikimedia.org/wiki/File:CSCL_Summer_(ship,_2014).jpg
- CSCL SOUTH CHINA SEA (sister of CSCL BOHAI SEA), 2021-01-30: Joe Mabel, CC BY-SA 4.0, resized, https://commons.wikimedia.org/wiki/File:Seattle_-_Cosco_ship_seen_from_Discovery_Park_01.jpg
- APL SOUTHAMPTON (sister of APL SALALAH), 2016-05-12: Jordiferrer, CC BY-SA 4.0, resized, https://commons.wikimedia.org/wiki/File:2016_Port_de_Barcelona_-_24.jpg
- APL SOUTHAMPTON (sister of APL SALALAH), 2016-05-12: Jordiferrer, CC BY-SA 4.0, resized, https://commons.wikimedia.org/wiki/File:2016_Port_de_Barcelona_-_28.jpg

## Skyfeed R5 adaptation
HPRadar Live interface and artwork from https://github.com/ngtrthanh/hpradar-live, adapted for local ADS-B, optional LAN metadata, user-initiated AIS, optional MLAT display and Skyfeed monitoring. This bundle uses a subset of the flags and airline logos. No sideview image library or ship photos are bundled.
Map data by OpenFreeMap, OpenMapTiles and OpenStreetMap contributors. https://www.openstreetmap.org/copyright
Licence texts included alongside this file: GPL.txt, MapLibre-LICENSE.txt, Noto-LICENSE.txt, flags-LICENSE.txt, fzstd-LICENSE.txt.
