from pathlib import Path
import gzip, json
out=Path('out')
out.mkdir(exist_ok=True)
files=sorted(p for p in Path('live').rglob('*') if p.is_file() and p.suffix in {'.json','.html','.js','.css','.txt','.md','.svg','.woff2','.webp'})
mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'}
with open('page.h','w') as h,open('out/assets.bin','wb') as pack:
 h.write('extern const char assetblob[];\nstatic int asset(const char*path,int*offset,const char**mime,int*gz){\n')
 for f in files:
  p='/'+f.relative_to('live').as_posix()
  if len(p)>=47 or '"' in p:raise ValueError(p)
  data=f.read_bytes()
  gz=f.suffix not in ('.html','.woff2','.webp')
  if gz:data=gzip.compress(data,compresslevel=7,mtime=0)
  h.write(f' if(!strcmp(path,"{p}")){{*offset={pack.tell()};*mime="{mime.get(f.suffix,"text/plain; charset=utf-8")}";*gz={int(gz)};return {len(data)};}}\n')
  pack.write(data)
 h.write('return -1;}\n')
Path('out/assets.s').write_text('.section .rodata\n.globl assetblob\nassetblob:\n.incbin "out/assets.bin"\n.section .note.GNU-stack,"",@progbits\n')
