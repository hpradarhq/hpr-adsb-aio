"""Patch only the temporary build tree. Stop if readsb hook sites change."""
from pathlib import Path
f=Path("build/src/net_io.c")
s=f.read_text()
def edit(before,after):
    global s
    if s.count(before)!=1:
        raise SystemExit("check readsb hook: "+before)
    s=s.replace(before,after)
edit('        if (strcmp(con->protocol, "beast_out") == 0)', '''        con->uuid = sky_identity(i, con->address, con->port, con->protocol);
        if (strcmp(con->protocol, "beast_out") == 0)''')
edit("    con->connected = 1;", "    con->connected = 1;\n    sky_event(con - Modes.net_connectors, 1, 0);")
edit("        con->connected = 0;", "        con->connected = 0;\n        sky_event(con - Modes.net_connectors, 0, 0);")
edit("        c->sendq_len -= bytesWritten;", """        c->sendq_len -= bytesWritten;
        if (c->con) sky_event(c->con - Modes.net_connectors, 2, bytesWritten);""")
edit("    c->bytesReceived += nread;", """    c->bytesReceived += nread;
    if (c->con && nread > 0) sky_event(c->con - Modes.net_connectors, 3, nread);""")
f.write_text("""// Skyfeed M1, 2026-12-30. Connector identity and TCP metrics.
extern char *sky_identity(int, const char *, const char *, const char *);
extern void sky_event(int, int, int);
"""+s)
