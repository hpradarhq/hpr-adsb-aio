// SPDX-License-Identifier: GPL-3.0-or-later
static double ram=-1,cpu=-1;
static int importR5(Config*c,const void*data,unsigned length){
 if(length==__builtin_offsetof(Config,fr)){
   memset(c,0,sizeof *c);memcpy(c,data,length);
   if(c->magic!=0x53330801)return 0;
   c->magic=MAGIC;return 1;
 }
 unsigned r7=__builtin_offsetof(Config,fa);
 if(length==r7){
   memset(c,0,sizeof *c);memcpy(c,data,length);
   if(c->magic!=0x53330701)return 0;
   c->magic=MAGIC;return 1;
 }
 if(length!=r7-sizeof(Air))return 0;
 memset(c,0,sizeof *c);
 memcpy((u8*)c+sizeof(Air),data,length);
 if(c->magic!=0x53330501)return 0;
 c->magic=MAGIC;
 return 1;
}
#ifdef WINDOWS
static u16 configPath[32768],tempPath[32768],command[32772];
static int systemPaths(void){
 u32 n=GetEnvironmentVariableW(u"LOCALAPPDATA",configPath,32768);
 if(!n||n>32700)return 0;
 memcpy(tempPath,configPath,n*2);
 memcpy(configPath+n,u"\\Skyfeed-Tray-R9.dat",sizeof(u"\\Skyfeed-Tray-R9.dat"));
 memcpy(tempPath+n,u"\\Skyfeed-Tray-R9.tmp",sizeof(u"\\Skyfeed-Tray-R9.tmp"));
 command[0]='"';n=GetModuleFileNameW(NULL,command+1,32768);
 if(!n||n>=32768)return 0;
 command[n+1]='"';return 1;
}
static int autoRun(int action){
 H key;W name=u"HPRadar Skyfeed R3";
 if(RegOpenKeyExW((H)(I)-2147483647,u"Software\\Microsoft\\Windows\\CurrentVersion\\Run",0,action<0?1:3,&key))return -1;
 u16 val[262];u32 len=sizeof val,kind=0,n=0;
 while(command[n])n++;
 int success=-1;
 int err=RegQueryValueExW(key,name,NULL,&kind,val,&len);
 if(action<0)success=err==2?0:!err&&kind==1&&len==(n+1)*2&&!memcmp(val,command,len)?1:2;
 else if(action==0){if(err==2||!RegDeleteValueW(key,name))success=0;}
 else if(n<260&&!RegSetValueExW(key,name,0,1,command,(n+1)*2))success=1;
 RegCloseKey(key);return success;
}
static int saveDisk(Config *cfg){
 Blob src={sizeof *cfg,(u8*)cfg},dst={0};
 if(!CryptProtectData(&src,u"Skyfeed R3",NULL,NULL,NULL,1,&dst))return 0;
 H f=CreateFileW(tempPath,0x40000000,0,NULL,2,128,NULL);
 int ok=0;u32 count;
 if(f!=(H)-1){
   ok=WriteFile(f,dst.data,dst.len,&count,NULL)&&count==dst.len&&FlushFileBuffers(f);
   CloseHandle(f);ok=ok&&MoveFileExW(tempPath,configPath,9);
   if(!ok)DeleteFileW(tempPath);
 }
 LocalFree(dst.data);return ok;
}
static int loadDisk(Config*cfg){
 static u8 bytes[32768];u32 count=0;
 int legacy=0;
 H f=CreateFileW(configPath,0x80000000,1,NULL,3,128,NULL);
 if(f==(H)-1&&GetLastError()==2){
   unsigned n=0;while(configPath[n])n++;
   configPath[n-5]='8';f=CreateFileW(configPath,0x80000000,1,NULL,3,128,NULL);
   if(f==(H)-1&&GetLastError()==2){
     configPath[n-5]='7';
   f=CreateFileW(configPath,0x80000000,1,NULL,3,128,NULL);
   }
   if(f==(H)-1&&GetLastError()==2){
     configPath[n-5]='5';f=CreateFileW(configPath,0x80000000,1,NULL,3,128,NULL);
   }
   configPath[n-5]='9';legacy=1;
 }
 if(f==(H)-1)return GetLastError()==2?0:-1;
 int ok=ReadFile(f,bytes,sizeof bytes,&count,NULL);CloseHandle(f);
 Blob src={count,bytes},dst={0};
 if(!ok||!CryptUnprotectData(&src,NULL,NULL,NULL,NULL,1,&dst))return -1;
 if(legacy){
   ok=importR5(cfg,dst.data,dst.len);
 }else{
   ok=dst.len==sizeof *cfg;
   if(ok)memcpy(cfg,dst.data,sizeof *cfg);
 }
 memset(dst.data,0,dst.len);LocalFree(dst.data);
 return ok&&cfg->magic==MAGIC?1:-1;
}
static void measure(void){
 static u64 last,base;
 if(now-last<1000)return;
 H h=GetCurrentProcess();u64 a,b,k,u;
 struct {u32 size,faults;S peak,working,rest[6];} m={0};m.size=sizeof m;
 if(K32GetProcessMemoryInfo(h,&m,sizeof m))ram=m.working/1048576.;
 if(GetProcessTimes(h,&a,&b,&k,&u)){
   if(last)cpu=(double)(k+u-base)/(100.*(now-last));
   base=k+u;last=now;
 }
}
#else
#include <netdb.h>
#include <pthread.h>
#include <sys/resource.h>
static int saveDisk(Config *cfg){
 char*path=getenv("TESTCFG");if(!path)return 1;
 FILE*f=fopen(path,"wb");if(!f)return 0;
 int ok=fwrite(cfg,sizeof *cfg,1,f)==1;fclose(f);return ok;
}
static int loadDisk(Config*cfg){
 char*path=getenv("TESTCFG");if(!path)return 0;
 FILE*f=fopen(path,"rb");if(!f)return 0;
 unsigned char buf[sizeof(Config)+1];
 size_t len=fread(buf,1,sizeof buf,f);fclose(f);
 if(len!=sizeof(Config))return importR5(cfg,buf,len)?1:-1;
 memcpy(cfg,buf,len);return cfg->magic==MAGIC?1:-1;
}
static void measure(void){}
#endif
