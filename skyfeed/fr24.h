// SPDX-License-Identifier: GPL-3.0-or-later
// Each Compose project owns its process, diagnostics, credential and Beast socket.
typedef struct {
 Feed*feed;
 Source*socket;
 int port,running,dirty,cliExit;
 const char *runtime,*engine,*cliReason;
 u64 relayAck;
#ifdef WINDOWS
 H job,logPipe;
 char logTail[8193];
 u32 logLen;
 int starting;
 u64 retryAt;
 Feed launched;
#endif
} Relay;
#define RELAY_INIT(f,s,p) {.feed=f,.socket=s,.port=p,.cliExit=-1,.runtime="off",.engine="unchecked",.cliReason=""}
static Relay flightradar=RELAY_INIT(&cfg.fr,&fr,32159);
static Relay pia=RELAY_INIT(&cfg.fa,&pa,32158);
static int relayWanted(Relay*r){
 return !finished&&r->feed->on&&(r!=&pia||cfg.fa.docker);
}
#ifdef WINDOWS
#include "out/manifest.h"
#include "out/piaware.h"
#include "compose_diag.h"
extern int PeekNamedPipe(H,H,u32,u32*,u32*,u32*);
static void readLog(Relay*r){
 for(int limit=0;r->logPipe&&limit<32;limit++){
   u32 available=0,n=0;
   if(!PeekNamedPipe(r->logPipe,NULL,0,NULL,&available,NULL)||!available)return;
   if(r->logLen>=7168){memmove(r->logTail,r->logTail+4096,r->logLen-4096);r->logLen-=4096;}
   if(!ReadFile(r->logPipe,r->logTail+r->logLen,available>1024?1024:available,&n,NULL)||!n)return;
   for(u32 i=0;i<n;i++){
     char*c=r->logTail+r->logLen+i;
     if(*c>='A'&&*c<='Z')*c+=32;
     if(!*c)*c=' ';
   }
   r->logLen+=n;r->logTail[r->logLen]=0;
 }
}
static void releaseLog(Relay*r){
 if(r->logPipe)CloseHandle(r->logPipe);
 r->logPipe=NULL;r->logLen=0;memset(r->logTail,0,sizeof r->logTail);
}
extern int WaitNamedPipeW(W,u32);
static int compose(Relay*r,int up){
 static char doc[4096];
 static u16 cli[512];
 int desktop=WaitNamedPipeW(u"\\\\.\\pipe\\dockerDesktopLinuxEngine",1);
 u32 desktopErr=desktop?0:GetLastError();
 if(!desktop&&desktopErr==2&&!WaitNamedPipeW(u"\\\\.\\pipe\\docker_engine",1)&&GetLastError()==2){
   r->engine="none";return -1;
 }
 r->engine=desktop?"desktop_linux":"docker_engine";
 const W parts[]={u"docker.exe --host npipe:////./pipe/",
   desktop?u"dockerDesktopLinuxEngine":u"docker_engine",
   r==&pia?u" compose --ansi never -p skyfeed-piaware-r9 -f - ":u" compose --ansi never -p skyfeed-fr24-r9 -f - ",
   up?u"up -d --force-recreate":u"down --timeout 3"};
 int i=0;
 for(int j=0;j<4;j++)for(W p=parts[j];*p;)cli[i++]=*p++;
 cli[i]=0;
 H rd,wr;
 if(!CreatePipe(&rd,&wr,NULL,8192))return 0;
 Feed*a=r->feed;
 u32 n=sprintf(doc,r==&pia?PIAWARE_MANIFEST:MANIFEST,up?a->key:""),sent=0;
 int ok=WriteFile(wr,doc,n,&sent,NULL)&&sent==n;
 memset(doc,0,sizeof doc);CloseHandle(wr);
 H sink=NULL;
 if(!CreatePipe(&r->logPipe,&sink,NULL,65536)){CloseHandle(rd);r->logPipe=NULL;return 0;}
 struct {u32 cb,pad;H reserved,desktop,title;u32 dims[7],flags;u16 show,count;H reserved2,input,output,error;} si={0};
 _Static_assert(sizeof(si)==104,"STARTUPINFOW");
 struct {H process,thread;u32 pid,tid;} pi={0};
 si.cb=sizeof si;si.flags=256;si.input=rd;si.output=si.error=sink;
 ok=ok&&SetHandleInformation(rd,1,1)&&SetHandleInformation(sink,1,1)&&
 CreateProcessW(u"C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe",cli,NULL,NULL,1,0x08000000,NULL,u"C:\\", &si,&pi);
 CloseHandle(sink);
 CloseHandle(rd);
 if(!ok){releaseLog(r);return 0;}
 CloseHandle(pi.thread);r->job=pi.process;r->starting=up;
 if(up){r->launched=*a;r->dirty=1;}
 return 1;
}
static void manage(Relay*r){
 int want=relayWanted(r);
 if(r->job){
   u32 result=1;
   readLog(r);if(WaitForSingleObject(r->job,0)!=0)return;
   readLog(r);
   GetExitCodeProcess(r->job,&result);CloseHandle(r->job);r->job=NULL;
   r->cliExit=(int)result;r->cliReason=result?diagnoseCompose(r->logTail):"";releaseLog(r);
   r->running=r->starting&&!result;
   if(!r->starting&&!result){r->dirty=0;memset(&r->launched,0,sizeof r->launched);}
   r->runtime=result?"compose_error":r->running?"started":"off";
   r->retryAt=result&&want==r->starting?now+(!strcmp(r->cliReason,"engine_offline")?5000:30000):0;
 }
 if(r->running&&(!want||memcmp(&r->launched,r->feed,sizeof(Feed)))){
   r->running=0;drop(r->socket);r->relayAck=0;
 }
 if(r->running||(!want&&!r->dirty)||now<r->retryAt)return;
 int launchedJob=compose(r,want);
 if(launchedJob<0){
   r->cliExit=-1;r->cliReason="engine_offline";r->runtime="engine_offline";r->retryAt=now+5000;
 }else if(launchedJob){
   r->runtime=want?"starting":"stopping";r->cliExit=-1;r->cliReason="";
 }
 else{r->cliExit=-1;r->cliReason="cli_launch";r->runtime="docker_unavailable";r->retryAt=now+30000;}
}
static void shutdownRelays(void){
 // Request both shutdowns together, with one deadline for pending pulls.
 for(int i=0;i<450;i++){
   now=ticks();
   Relay*all[]={&flightradar,&pia};
   int busy=0;
   for(int j=0;j<2;j++){
     Relay*r=all[j];
     if(i==0)r->retryAt=0;
     manage(r);
     busy|=!!r->job;
   }
   if(!busy)return;
   Sleep(100);
 }
}
#else
static void manage(Relay*r){
 int p=num(getenv(r==&pia?"SKY_PA_PORT":"SKY_FR_PORT"),65535);
 r->running=relayWanted(r)&&p>0;
 if(r->running)r->socket->port=p;
 r->runtime=r->running?"mock":relayWanted(r)?"windows_only":"off";
}
#endif
static void relayReset(Relay*r){
 Source*f=r->socket;
 closefd(&f->fd);memset(f,0,sizeof *f);f->fd=BAD;f->port=r->port;f->output=1;r->relayAck=0;
#ifdef WINDOWS
 r->retryAt=0;
#endif
}
static void relayPump(Relay*r){
 Source*f=r->socket;
 manage(r);
 if(!relayWanted(r)||paused||!r->running)return;
 if(!f->state&&now>=f->next){
   u32 ip=0;inet_pton(2,"127.0.0.1",&ip);
   if(looping(ip,f->port)){fail(f,"loop",0);return;}
   dial(f,ip);
 }
 if(f->state==1&&!ready(f))return;
 if(f->state==1||f->state==3){beginSession(f);f->stage[0]=0;f->error=0;r->relayAck=0;}
 if(f->state!=2)return;
 int n=recv(f->fd,transfer,1024,0);
 if(!n){fail(f,"eof",0);return;}
 if(n<0){int e=neterror();if(!retry(e)){fail(f,"recv",e);return;}}
 if(n>0){
   for(int j=0;j<n;j++)if(transfer[j]!='R'){fail(f,"relay_protocol",0);return;}
   f->received+=n;r->relayAck=now;
 }
 flushTX(f);
 if(now-f->lastRate>=1000){
    f->kbits=(f->bytes-f->byteBase)*8./(now-f->lastRate);
    f->byteBase=f->bytes;f->lastRate=now;
 }
}
static int relayJSON(Relay*r,char*d){
 Source*f=r->socket;
 const char*s=!relayWanted(r)&&!r->dirty?"off":paused?"paused":!r->running?r->runtime:f->state!=2?"retry":!f->session?"waiting":now-f->lastByte>10000?"idle":!r->relayAck||now-r->relayAck>10000?"waiting_client":"sending";
 return sprintf(d,",\"%s\":{\"engine\":\"%s\",\"compose_exit\":%d,\"compose_reason\":\"%s\",\"enabled\":%d,\"source\":%d,\"state\":\"%s\",\"runtime\":\"%s\",\"protocol\":\"%s\",\"connected\":%s,\"relay_ack_ms\":%.0f,\"tx_bytes\":%.0f,\"queue_bytes\":%d,\"overflows\":%d,\"connections\":%d,\"last_event\":\"%s\",\"last_error\":%d,\"authenticated\":null,\"kbit_s\":%.2f,\"cloud_verified\":false}",r==&pia?"flightaware":"fr24",r->engine,r->cliExit,r->cliReason,r->feed->on,r->feed->src,s,r->runtime,r==&pia?"piaware_docker":"beast_out",f->state==2?"true":"false",r->relayAck&&f->state==2?(double)(now-r->relayAck):-1.,(double)f->sentData,f->pending,f->overflows,f->connections,f->stage,f->error,f->kbits);
}
