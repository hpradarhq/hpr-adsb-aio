"""One receiver, loopback only. No feeder settings inherited."""
import json, os, platform, signal, socket, subprocess, sys, tempfile, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HOST = '127.0.0.1'

def iq(path, seconds):
    payload = bytes.fromhex('8D40621D58C382D690C8AC2863A7')
    pre = '1010000101000000'
    bits = pre + ''.join('10' if b=='1' else '01' for v in payload for b in f'{v:08b}')
    s = ''.join(c*6 for c in bits)
    pulse = b''.join(bytes([127+20*s[i:i+5].count('1'),127]) for i in range(0,len(s),5))
    with path.open('wb') as f:
        for _ in range(seconds):
            f.write(pulse.ljust(4800,b'\x7f')*1000)

class Beast:
    def __init__(self):
        self.escaped = False
        self.left = self.frames = 0
    def feed(self, buf):
        for b in buf:
            if self.escaped:
                self.escaped = False
                if b != 26:
                    self.left = {50:14,51:21}.get(b,0)
                    continue
            elif b == 26:
                self.escaped = True
                continue
            if self.left:
                self.left -= 1
                if self.left == 0:
                    self.frames += 1

def sample(pid):
    fields = Path(f'/proc/{pid}/stat').read_text().split()
    return (int(fields[13])+int(fields[14]))/os.sysconf('SC_CLK_TCK'), int(fields[23])*os.sysconf('SC_PAGE_SIZE')/1048576

def measure(proc, folder, seconds, simulated):
    deadline = time.monotonic()+15
    while True:
        if proc.poll() is not None:
            raise RuntimeError('decoder exited during startup')
        try:
            stream = socket.create_connection((HOST,39005 if simulated else 30005),timeout=.5)
            break
        except OSError:
            if time.monotonic()>deadline:
                raise RuntimeError('Beast startup timeout')
            time.sleep(.2)
    with stream:
        if proc.poll() is not None:
            raise RuntimeError('decoder stopped')
        start = time.monotonic()
        cpu0, peak = sample(proc.pid)
        parser = Beast()
        last = start
        while time.monotonic()-start < seconds:
            try:
                data = stream.recv(32768)
                if not data:
                    raise RuntimeError('Beast closed')
                parser.feed(data)
            except socket.timeout:
                pass
            if time.monotonic()-last >= 1:
                peak = max(peak,sample(proc.pid)[1])
                last = time.monotonic()
        cpu, rss = sample(proc.pid)
        dt = time.monotonic()-start
        state = json.loads((folder/'aircraft.json').read_text())
        planes = state['aircraft']
        ok = parser.frames>0 and state['messages']>0
        if simulated:
            ok = ok and any(p['hex'].lower()=='40621d' for p in planes)
        print(json.dumps(dict(build='R10-pi3-lab',source='UC8_TEST' if simulated else 'USB',
              arch=platform.machine(),seconds=round(dt,2),beast_frames=parser.frames,
              frames_s=round(parser.frames/dt,2),messages=state['messages'],aircraft=len(planes),
              cpu_core_pct=round(100*(cpu-cpu0)/dt,2),rss_sample_max_mib=round(max(peak,rss),2),
              result='PASS' if ok else 'NO_DATA')))
        return 0 if ok else 3

def main():
    mode, duration = sys.argv[1:]
    seconds = int(duration)
    if mode not in ('replay','test') or not 3<=seconds<=86400:
        raise ValueError('test duration 3..86400 seconds')
    simulated = mode=='replay'
    if simulated and seconds!=3:
        raise ValueError('replay takes 3 seconds')
    beast,web = (39005,19089) if simulated else (30005,18089)
    for port in (beast,web):
        with socket.socket() as s:
            s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
            s.bind((HOST,port))
    with tempfile.TemporaryDirectory(dir='/dev/shm') as tmp:
        folder=Path(tmp)
        env=dict(SKY_PORT=str(web),SKY_MODE='aio', SKY_INPUTS='', SKY_OUTPUTS='', SKY_LISTEN='beast_out:30005',
                 SKY_BIND=HOST, SKY_LISTEN_BIND=HOST, SKY_DEVICE='0', SKY_GAIN='auto')
        if simulated:
            path=folder/'test.uc8'
            iq(path,7)
            env.update(SKY_IQ=str(path),SKY_TEST_BEAST='1')
        exe=ROOT/'build/skyfeed'
        args=subprocess.check_output([exe,'--check'],env=env).decode().splitlines()
        if any('connector' in x for x in args) or f'--net-bo-port={beast}' not in args:
            raise RuntimeError('unexpected route')
        print('UC8 SIMULATION' if simulated else 'USB RTL-SDR', f'127.0.0.1:{beast} | http://127.0.0.1:{web}/',file=sys.stderr)
        proc=subprocess.Popen([exe],env=env,cwd=tmp,stdout=sys.stderr)
        try:
            return measure(proc,Path(f"/dev/shm/skyfeed-{os.getuid()}-{web}"),seconds,simulated)
        finally:
            if proc.poll() is None:
                proc.terminate()
                try: proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()

if __name__=='__main__':
    signal.signal(signal.SIGTERM,lambda *_:sys.exit(143))
    try: sys.exit(main())
    except KeyboardInterrupt: sys.exit(130)
    except (RuntimeError,OSError,ValueError,subprocess.SubprocessError) as e:
        sys.exit(str(e))
