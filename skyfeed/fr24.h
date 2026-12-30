// SPDX-License-Identifier: GPL-3.0-or-later
static const char*runtime="off";
static u64 relayAck;
#ifdef WINDOWS
#include "out/manifest.h"
static H job;
static int starting,dirty,running;
static u64 retryAt;
static Feed launched;
static int compose(int up){
 static char doc[4096];
 static u16 cli[512];
 W cmd=up?u"docker.exe --context desktop-linux compose -p skyfeed-fr24-r9 -f - up -d --force-recreate":u"docker.exe --context desktop-linux compose -p skyfeed-fr24-r9 -f - down --timeout 3";
 int i=0;do{cli[i]=cmd[i];}while(cmd[i++]);
 H rd,wr;
 if(!CreatePipe(&rd,&wr,NULL,8192))return 0;
 Feed*a=&cfg.fr;
 u32 n=sprintf(doc,MANIFEST,up?a->key:""),sent=0;
 int ok=WriteFile(wr,doc,n,&sent,NULL)&&sent==n;
 memset(doc,0,sizeof doc);CloseHandle(wr);
 H nul=CreateFileW(u"NUL",0x40000000,3,NULL,3,128,NULL);
 struct {u32 cb,pad;H reserved,desktop,title;u32 dims[7],flags;u16 show,count;H reserved2,input,output,error;} si={0};
 _Static_assert(sizeof(si)==104,"STARTUPINFOW");
 struct {H process,thread;u32 pid,tid;} pi={0};
 si.cb=sizeof si;si.flags=256;si.input=rd;si.output=si.error=nul;
 ok=ok&&nul!=(H)-1&&SetHandleInformation(rd,1,1)&&SetHandleInformation(nul,1,1)&&
 CreateProcessW(u"C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe",cli,NULL,NULL,1,0x08000000,NULL,u"C:\\", &si,&pi);
 if(nul!=(H)-1)CloseHandle(nul);
 CloseHandle(rd);
 if(!ok)return 0;
 CloseHandle(pi.thread);job=pi.process;starting=up;
 if(up){launched=*a;dirty=1;}
 return 1;
}
static void manage(void){
 int want=cfg.fr.on&&!finished;
 if(job){
   u32 result=1;
   if(WaitForSingleObject(job,0)!=0)return;
   GetExitCodeProcess(job,&result);CloseHandle(job);job=NULL;
   running=starting&&!result;
   if(!starting&&!result)dirty=0;
   runtime=result?"compose_error":running?"started":"off";
   retryAt=result&&want==starting?now+30000:0;
 }
 if(running&&(!want||memcmp(&launched,&cfg.fr,sizeof(Feed)))){
   running=0;drop(&fr);relayAck=0;
 }
 if(running||(!want&&!dirty)||now<retryAt)return;
 if(compose(want))runtime=want?"starting":"stopping";
 else{runtime="docker_unavailable";retryAt=now+30000;}
}
static void shutdownFR(void){
 if(job&&WaitForSingleObject(job,30000)!=0)return;
 now=ticks();retryAt=0;manage();
 if(job)WaitForSingleObject(job,15000);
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
 return sprintf(d,",\"fr24\":{\"enabled\":%d,\"source\":%d,\"state\":\"%s\",\"runtime\":\"%s\",\"protocol\":\"beast_out\",\"connected\":%s,\"relay_ack_ms\":%.0f,\"tx_bytes\":%.0f,\"queue_bytes\":%d,\"overflows\":%d,\"connections\":%d,\"last_event\":\"%s\",\"last_error\":%d,\"authenticated\":null,\"kbit_s\":%.2f,\"cloud_verified\":false}",cfg.fr.on,cfg.fr.src,s,runtime,fr.state==2?"true":"false",relayAck&&fr.state==2?(double)(now-relayAck):-1.,(double)fr.sentData,fr.pending,fr.overflows,fr.connections,fr.stage,fr.error,fr.kbits);
}
