// SPDX-License-Identifier: GPL-3.0-or-later
// Substitute Windows process/pipe functions. No Docker daemon or external endpoints.
#define WINDOWS 1
#include "api.h"
#include <assert.h>
#define SOL_SOCKET 65535
#define SO_ERROR 0x1007
static u64 ticks(void){return 123456;}
static double utc(void){return 0;}
#include "network.h"

static int offline,exits,starts,stops;
static char doc[4096];
int WaitNamedPipeW(W p,u32 ms){return !offline;}
u32 GetLastError(void){return 2;}
int CreatePipe(H*rd,H*wr,H a,u32 n){*rd=(H)1;*wr=(H)2;return 1;}
int WriteFile(H h,const void*b,u32 n,u32*w,H v){
 assert(n<sizeof doc);memcpy(doc,b,n);doc[n]=0;*w=n;return 1;
}
int CloseHandle(H h){return 1;}
int SetHandleInformation(H h,u32 x,u32 y){return 1;}
int CreateProcessW(W p,u16*cmd,H a,H b,int inherit,u32 flags,H env,W dir,H si,H pi){
 char args[512];int i=0;
 do{args[i]=(char)cmd[i];}while(cmd[i++]);
 int isPa=!!strstr(args,"-p skyfeed-piaware-r9 ");
 assert(isPa||strstr(args,"-p skyfeed-fr24-r9 "));
 assert(!strstr(args,cfg.fa.key)&&!strstr(args,cfg.fr.key));
 assert(!strstr(doc,isPa?cfg.fr.key:cfg.fa.key));
 assert(strstr(doc,isPa?"FEEDER_ID":"FR24KEY"));
 if(strstr(args,"up -d")){
   starts++;assert(strstr(doc,isPa?cfg.fa.key:cfg.fr.key));
 }else{
   stops++;assert(strstr(args,"down --timeout 3")&&!strstr(doc,isPa?cfg.fa.key:cfg.fr.key));
 }
 H handle=isPa?(H)3:(H)4;memcpy(pi,&handle,sizeof handle);return 1;
}
int PeekNamedPipe(H a,H b,u32 c,u32*d,u32*e,u32*f){*e=0;return 1;}
int ReadFile(H a,void*b,u32 c,u32*d,H e){assert(0);return 0;}
int GetExitCodeProcess(H h,u32*r){*r=exits;return 1;}
u32 WaitForSingleObject(H h,u32 n){return 0;}
int closesocket(S fd){return 0;}
void Sleep(u32 ms){}
int main(void){
 cfg.fa=(Feed){1,0,"12345678-1234-4567-89ab-0123456789ab",0};
 cfg.fr=(Feed){1,0,"abcdef1234567890",0};
 manage(&pia);assert(!pia.job&&!pia.dirty);
 cfg.fa.docker=1;offline=1;manage(&pia);
 assert(!pia.job&&!strcmp(pia.cliReason,"engine_offline"));
 offline=0;now+=5000;manage(&pia);manage(&flightradar);
 assert(pia.job&&flightradar.job&&pia.job!=flightradar.job&&starts==2);
 manage(&pia);manage(&flightradar);assert(pia.running&&flightradar.running);
 cfg.fa.docker=0;manage(&pia);
 assert(pia.dirty&&!pia.running&&pia.job&&flightradar.running);
 exits=1;manage(&pia);
 assert(pia.dirty&&!pia.job&&!strcmp(pia.runtime,"compose_error"));
 exits=0;now+=30000;manage(&pia);manage(&pia);
 assert(!pia.dirty&&!pia.job&&stops==2&&flightradar.running);
 cfg.fa.docker=1;manage(&pia);finished=1;shutdownRelays();
 assert(!pia.dirty&&!flightradar.dirty&&starts==3&&stops==4);
 return 0;
}
