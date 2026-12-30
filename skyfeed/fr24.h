// SPDX-License-Identifier: GPL-3.0-or-later
static const char*runtime="off";
static u64 relayAck;
static const char*engine="unchecked";
static int cliExit=-1;
static const char*cliReason="";
#ifdef WINDOWS
#include "out/manifest.h"
#include "compose_diag.h"
extern int PeekNamedPipe(H,H,u32,u32*,u32*,u32*);
static H job,logPipe;
static char logTail[8193];
static u32 logLen;
static void readLog(void){
 for(int limit=0;logPipe&&limit<32;limit++){
   u32 available=0,n=0;
   if(!PeekNamedPipe(logPipe,NULL,0,NULL,&available,NULL)||!available)return;
   if(logLen>=7168){memmove(logTail,logTail+4096,logLen-4096);logLen-=4096;}
   if(!ReadFile(logPipe,logTail+logLen,available>1024?1024:available,&n,NULL)||!n)return;
   for(u32 i=0;i<n;i++){
     char*c=logTail+logLen+i;
     if(*c>='A'&&*c<='Z')*c+=32;
     if(!*c)*c=' ';
   }
   logLen+=n;logTail[logLen]=0;
 }
}
static void releaseLog(void){
 if(logPipe)CloseHandle(logPipe);
 logPipe=NULL;logLen=0;memset(logTail,0,sizeof logTail);
}
static int starting,dirty,running;
static u64 retryAt;
static Feed launched;
extern int WaitNamedPipeW(W,u32);
static int compose(int up){
 static char doc[4096];
 static u16 cli[512];
 int desktop=WaitNamedPipeW(u"\\\\.\\pipe\\dockerDesktopLinuxEngine",1);
 u32 desktopErr=desktop?0:GetLastError();
 if(!desktop&&desktopErr==2&&!WaitNamedPipeW(u"\\\\.\\pipe\\docker_engine",1)&&GetLastError()==2){
   engine="none";return -1;
 }
 engine=desktop?"desktop_linux":"docker_engine";
 const W parts[]={u"docker.exe --host npipe:////./pipe/",
   desktop?u"dockerDesktopLinuxEngine":u"docker_engine",
   u" compose --ansi never -p skyfeed-fr24-r9 -f - ",
   up?u"up -d --force-recreate":u"down --timeout 3"};
 int i=0;
 for(int j=0;j<4;j++)for(W p=parts[j];*p;)cli[i++]=*p++;
 cli[i]=0;
 H rd,wr;
 if(!CreatePipe(&rd,&wr,NULL,8192))return 0;
 Feed*a=&cfg.fr;
 u32 n=sprintf(doc,MANIFEST,up?a->key:""),sent=0;
 int ok=WriteFile(wr,doc,n,&sent,NULL)&&sent==n;
 memset(doc,0,sizeof doc);CloseHandle(wr);
 H sink=NULL;
 if(!CreatePipe(&logPipe,&sink,NULL,65536)){CloseHandle(rd);logPipe=NULL;return 0;}
 struct {u32 cb,pad;H reserved,desktop,title;u32 dims[7],flags;u16 show,count;H reserved2,input,output,error;} si={0};
 _Static_assert(sizeof(si)==104,"STARTUPINFOW");
 struct {H process,thread;u32 pid,tid;} pi={0};
 si.cb=sizeof si;si.flags=256;si.input=rd;si.output=si.error=sink;
 ok=ok&&SetHandleInformation(rd,1,1)&&SetHandleInformation(sink,1,1)&&
 CreateProcessW(u"C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe",cli,NULL,NULL,1,0x08000000,NULL,u"C:\\", &si,&pi);
 CloseHandle(sink);
 CloseHandle(rd);
 if(!ok){releaseLog();return 0;}
 CloseHandle(pi.thread);job=pi.process;starting=up;
 if(up){launched=*a;dirty=1;}
 return 1;
}
static void manage(void){
 int want=cfg.fr.on&&!finished;
 if(job){
   u32 result=1;
   readLog();if(WaitForSingleObject(job,0)!=0)return;
   readLog();
   GetExitCodeProcess(job,&result);CloseHandle(job);job=NULL;
   cliExit=(int)result;cliReason=result?diagnoseCompose(logTail):"";releaseLog();
   running=starting&&!result;
   if(!starting&&!result)dirty=0;
   runtime=result?"compose_error":running?"started":"off";
   retryAt=result&&want==starting?now+(!strcmp(cliReason,"engine_offline")?5000:30000):0;
 }
 if(running&&(!want||memcmp(&launched,&cfg.fr,sizeof(Feed)))){
   running=0;drop(&fr);relayAck=0;
 }
 if(running||(!want&&!dirty)||now<retryAt)return;
 int launchedJob=compose(want);
 if(launchedJob<0){
   cliExit=-1;cliReason="engine_offline";runtime="engine_offline";retryAt=now+5000;
 }else if(launchedJob){
   runtime=want?"starting":"stopping";cliExit=-1;cliReason="";
 }
 else{cliExit=-1;cliReason="cli_launch";runtime="docker_unavailable";retryAt=now+30000;}
}
static void shutdownFR(void){
 for(int i=0;job&&i<300;i++){readLog();if(WaitForSingleObject(job,100)==0)break;}
 if(job&&WaitForSingleObject(job,0)!=0)return;
 now=ticks();retryAt=0;manage();
 for(int i=0;job&&i<150;i++){readLog();if(WaitForSingleObject(job,100)==0)break;}
}
#else
static int running;
static void manage(void){
 int p=num(getenv("SKY_FR_PORT"),65535);
 running=cfg.fr.on&&p>0;if(running)fr.port=p;
 runtime=running?"mock":cfg.fr.on?"windows_only":"off";
}
#endif
static void frReset(void){
 closefd(&fr.fd);memset(&fr,0,sizeof fr);fr.fd=BAD;fr.port=32159;fr.output=1;relayAck=0;
}
static void frPump(void){
 manage();
 if(!cfg.fr.on||paused||!running)return;
 if(!fr.state&&now>=fr.next){
   u32 ip=0;inet_pton(2,"127.0.0.1",&ip);
   if(looping(ip,fr.port)){fail(&fr,"loop",0);return;}
   dial(&fr,ip);
 }
 if(fr.state==1&&!ready(&fr))return;
 if(fr.state==1||fr.state==3){beginSession(&fr);fr.stage[0]=0;fr.error=0;relayAck=0;}
 if(fr.state!=2)return;
 int n=recv(fr.fd,transfer,1024,0);
 if(!n){fail(&fr,"eof",0);return;}
 if(n<0){int e=neterror();if(!retry(e)){fail(&fr,"recv",e);return;}}
 if(n>0){
   for(int j=0;j<n;j++)if(transfer[j]!='R'){fail(&fr,"relay_protocol",0);return;}
   fr.received+=n;relayAck=now;
 }
 flushTX(&fr);
 if(now-fr.lastRate>=1000){
    fr.kbits=(fr.bytes-fr.byteBase)*8./(now-fr.lastRate);
    fr.byteBase=fr.bytes;fr.lastRate=now;
 }
}
static int frJSON(char*d){
 const char*s=!cfg.fr.on?"off":paused?"paused":!running?runtime:fr.state!=2?"retry":!fr.session?"waiting":now-fr.lastByte>10000?"idle":!relayAck||now-relayAck>10000?"waiting_client":"sending";
 return sprintf(d,",\"fr24\":{\"engine\":\"%s\",\"compose_exit\":%d,\"compose_reason\":\"%s\",\"enabled\":%d,\"source\":%d,\"state\":\"%s\",\"runtime\":\"%s\",\"protocol\":\"beast_out\",\"connected\":%s,\"relay_ack_ms\":%.0f,\"tx_bytes\":%.0f,\"queue_bytes\":%d,\"overflows\":%d,\"connections\":%d,\"last_event\":\"%s\",\"last_error\":%d,\"authenticated\":null,\"kbit_s\":%.2f,\"cloud_verified\":false}",engine,cliExit,cliReason,cfg.fr.on,cfg.fr.src,s,runtime,fr.state==2?"true":"false",relayAck&&fr.state==2?(double)(now-relayAck):-1.,(double)fr.sentData,fr.pending,fr.overflows,fr.connections,fr.stage,fr.error,fr.kbits);
}
