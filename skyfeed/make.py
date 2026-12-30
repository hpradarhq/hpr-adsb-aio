"""Build PE32+ with GNU gcc + ld supporting i386pep, on a Linux x86_64 host."""
from pathlib import Path
from subprocess import run,check_output
import struct,os,math,re
from prepare import *
import json,textwrap,ssl,hashlib
root=ssl.PEM_cert_to_DER_cert(Path('ca/flightaware-root.cert.pem').read_text())
if hashlib.sha256(root).hexdigest()!='6c5167ab22712d5f1d1d4866af85267bffed8f6079c192dca020f7912346b24b':
    raise ValueError("Unexpected FlightAware root")
Path('out').mkdir(exist_ok=True)
Path('out/root.h').write_text('static const u8 flightRoot[]={'+','.join(map(str,root))+'};\n')
def compose_header(template, header, token, incoming, receiver):
    script=Path("relay.py").read_text().rstrip().replace("32159",str(incoming)).replace("30005",str(receiver))
    manifest=Path(template).read_text().replace("@RELAY@",textwrap.indent(script,"        "))
    assert manifest.count("%")==1 and "%s" in manifest and len(manifest.encode())<3500
    Path(header).write_text("#define "+token+" "+json.dumps(manifest)+"\n")
compose_header("compose.template","out/manifest.h","MANIFEST",32159,30005)
compose_header("piaware.template","out/piaware.h","PIAWARE_MANIFEST",32158,32005)
out=Path('out');out.mkdir(exist_ok=True)
def call(*a):run(list(a),check=True)
call('gcc','-c','-Wall','-Werror','-mabi=ms','-mno-red-zone','-maccumulate-outgoing-args','-Os','-fno-strict-aliasing','-ffreestanding','-fpie','-fno-ident','-fno-asynchronous-unwind-tables','-fno-unwind-tables','-fshort-wchar','-Wno-trigraphs','-fno-stack-protector','-fno-builtin','tray.c','-o','out/tray.o')
call('as','--64','out/assets.s','-o','out/assets.o')
libs={
 'secur32':'AcquireCredentialsHandleW FreeCredentialsHandle InitializeSecurityContextW DeleteSecurityContext QueryContextAttributesW EncryptMessage DecryptMessage FreeContextBuffer',
 'kernel32':'WaitNamedPipeW PeekNamedPipe SetHandleInformation CreateProcessW CreatePipe GetExitCodeProcess WaitForSingleObject GetCurrentProcess GetProcessTimes K32GetProcessMemoryInfo GetEnvironmentVariableW GetLastError LocalFree CreateFileW ReadFile WriteFile FlushFileBuffers MoveFileExW DeleteFileW CloseHandle CreateThread ExitProcess GetModuleFileNameW GetModuleHandleW GetPrivateProfileStringW GetSystemTimeAsFileTime GetTickCount64 Sleep',
 'user32':'AppendMenuW CreatePopupMenu CreateWindowExW DefWindowProcW DestroyMenu DestroyWindow DispatchMessageW FindWindowW GetCursorPos GetMessageW LoadIconW MessageBoxW PostMessageW PostQuitMessage RegisterClassW RegisterWindowMessageW SetForegroundWindow SetTimer TrackPopupMenu TranslateMessage',
 'shell32':'ShellExecuteW Shell_NotifyIconW',
 'advapi32':'RegOpenKeyExW RegQueryValueExW RegSetValueExW RegDeleteValueW RegCloseKey',
 'crypt32':'CertOpenStore CertCloseStore CertAddEncodedCertificateToStore CertCreateCertificateChainEngine CertGetCertificateChain CertVerifyCertificateChainPolicy CertFreeCertificateContext CertFreeCertificateChain CertFreeCertificateChainEngine CryptProtectData CryptUnprotectData',
 'ws2_32':'getaddrinfo freeaddrinfo inet_pton WSAGetLastError WSAStartup accept bind closesocket connect select getsockopt htons ioctlsocket listen recv send setsockopt socket',
 'msvcrt':'memcmp acos atan2 atof cos floor log10 memcpy memmove memset sprintf sqrt strcmp strlen strncmp strstr'
}
os.chdir('out')
ld=['ld','-mi386pep','--no-insert-timestamp']
for lib,names in libs.items():
    Path('symbols.def').write_text('LIBRARY '+lib+'.dll\nEXPORTS\n'+'\n'.join(names.split())+'\n')
    Path('symbols.s').write_text('.text\n'+''.join('.global '+f+'\n'+f+': ret\n' for f in names.split()))
    call('as','--64','symbols.s','-o','symbols.o')
    call(*ld,'--dll','--out-implib',lib+'.a','symbols.o','symbols.def','-o','dummy.dll')
Path('dummy.dll').unlink()
def pack(fmt,*a):return struct.pack('<'+fmt,*a)
def icon(w):
    # Pixel artwork built from concentric radar rings and a swept radius.
    pix=bytearray()
    for j in reversed(range(w)):
        for i in range(w):
            c=[0,0,0,0]
            for u in range(4):
                for v in range(4):
                    x=2*(i+(u+.5)/4)/w-1;y=2*(j+(v+.5)/4)/w-1
                    r=math.hypot(x,y)
                    if r>.99:continue
                    color=(10,31,47)
                    if r>.84 or abs(r-.49)<.052:color=(50,220,186)
                    if r<.135 or (abs(x+y)<.085 and x>=0 and r<.9):color=(223,255,254)
                    if math.hypot(x+.43,y-.23)<.145:color=(255,184,69)
                    for k,t in enumerate((*color,255)):c[k]+=t
            pix+=bytes((c[2]//16,c[1]//16,c[0]//16,c[3]//16))
    body=pix+bytes(((w+31)//32)*4*w)
    return pack('IiiHHIIiiII',40,w,2*w,1,32,0,len(body),0,0,0,0)+body
def rsrc(base):
    icons=[(w,icon(w)) for w in (16,32,48,64)]
    group=pack('HHH',0,1,len(icons))+b''.join(pack('BBBBHHIH',w,w,0,0,1,32,len(b),i+1) for i,(w,b) in enumerate(icons))
    tree={3:{i+1:{1033:b} for i,(_,b) in enumerate(icons)},14:{1:{1033:group}}}
    data=bytearray()
    def node(item):
        offset=len(data)
        if isinstance(item,bytes):
            data.extend(pack('IIII',base+offset+16,len(item),0,0));data.extend(item)
            while len(data)%4:data.append(0)
            return offset
        data.extend(pack('IIHHHH',0,0,0,0,0,len(item))+bytes(len(item)*8))
        for j,(k,v) in enumerate(item.items()):
            ptr=node(v);struct.pack_into('<II',data,offset+16+8*j,k,ptr)
        return 0x80000000|offset
    node(tree);return data
def build(base):
    Path('icons.bin').write_bytes(rsrc(base))
    Path('icons.s').write_text('.section .rsrc,"a"\n.incbin "icons.bin"\n')
    call('as','--64','icons.s','-o','icons.o')
    call(*ld,'--subsystem','windows:6.1','--major-os-version','6','--minor-os-version','1','--nxcompat','--dynamicbase','--high-entropy-va','--stack','2097152,65536','-s','-e','start','-o','Skyfeed-Tray.exe','tray.o','assets.o','icons.o',*[x+'.a' for x in libs])
    info=check_output(['objdump','-p','Skyfeed-Tray.exe']).decode()
    return int(re.search(r'Entry 2\s+([0-9a-f]+)',info)[1],16)
rva=build(0);assert rva>0 and rva==build(rva)
