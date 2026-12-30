# SPDX-License-Identifier: GPL-3.0-or-later
import socket, select, contextlib

def pump(src, dst):
    for sock in (src,dst):
        sock.settimeout(3)
    while True:
        r,_,_=select.select([src,dst],[],[],1)
        if dst in r and not dst.recv(4096):
            return
        if src in r:
            data=src.recv(32768)
            if not data:
                return
            dst.sendall(data)
            src.sendall(b'R')

def main():
    with socket.create_server(('0.0.0.0',32159)) as incoming, socket.create_server(('127.0.0.1',30005)) as receiver:
        while True:
            with contextlib.suppress(OSError), incoming.accept()[0] as src:
                while True:
                    r,_,_=select.select([src,receiver],[],[],1)
                    if receiver in r:
                        with receiver.accept()[0] as dst:
                            pump(src,dst)
                        break
                    if src in r and not src.recv(32768):
                        break
if __name__=='__main__':
    main()
