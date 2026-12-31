"""Local Beast client plus raw AVR / SBS listeners and push sources."""
from contextlib import ExitStack
import socket, time, subprocess, pathlib, sys
exe=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'build/skyfeed').resolve()
host='127.0.0.1'
payload=bytes.fromhex('8D40621D58C382D690C8AC2863A7')
beast=b'\x1a3'+bytes.fromhex('01020304050690')+payload
raw=b'*'+payload.hex().upper().encode()+b';\n'
sbs=b'MSG,3,1,1,ABCDEF,1,2026/12/29,10:20:00.000,2026/12/29,10:20:00.000,,38000,,,52.25,3.93,,,0,0,0,0\r\n'
def conn(port):
    for _ in range(50):
        try:return socket.create_connection((host,port),timeout=.5)
        except ConnectionRefusedError:time.sleep(.04)
    raise AssertionError('listener not up')
def recv(c):
    data=b''
    while True:
        try:b=c.recv(65536)
        except socket.timeout:break
        if not b:break
        data+=b
    return data
for proto,packet,outs in [('beast_in',beast,['beast_out','raw_out','beast_reduce_out']),
                          ('raw_in',raw,['beast_out','raw_out']),
                          ('sbs_in',sbs,['sbs_out'])]:
    with ExitStack() as tmp:
        used=[]
        for k in range(1+len(outs)):
            while True:
                s=tmp.enter_context(socket.create_server((host,0)))
                port=s.getsockname()[1]
                if port%10!=6:break
            used.append(port)
    cfg=dict(SKY_MODE='core',SKY_INPUTS='',SKY_ALLOW_MIXED='1',
             SKY_LISTEN=';'.join(f'{x}:{y}' for x,y in zip([proto]+outs,used)))
    p=subprocess.Popen([exe],env=cfg,stderr=subprocess.PIPE,stdout=subprocess.DEVNULL)
    try:
        with ExitStack() as ctx:
            src,*dst=[ctx.enter_context(conn(port)) for port in used]
            time.sleep(.15)
            src.sendall(packet*10)
            for kind,sock in zip(outs,dst):
                data=recv(sock)
                expected=payload if kind.startswith('beast') else (payload.hex().upper().encode() if kind=='raw_out' else b'ABCDEF')
                assert expected in data,(kind,data[:150])
            print(proto,outs,'PASS')
    finally:
        p.terminate();log=p.communicate(timeout=5)[1]
        if p.returncode not in (0,-15):print(log[-400:])
