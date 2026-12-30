// SPDX-License-Identifier: GPL-3.0-or-later
#include "core.h"
#include "page.h"
#define BAD ((S)-1)
#define NC 12
#define QUEUE 32768
typedef struct {u16 family,port;u32 ip;u8 pad[8];} Addr;
typedef struct {
 int output,pending,pingN,remaining,esc,pings,overflows;
 char queue[QUEUE],payload[QUEUE],ping[8];
 u64 received,sentData,beat,localBytes;
 char ip[32]; int port,state,connections,lastFrames;
 u64 since,bytes,next,lastRate,byteBase;
 double rate,kbits;
 int attempts,error,headLen;
 char stage[24],head[49];
 u64 session,lastByte,records,accepted,crcErrors,reads;
 S fd;
} Source;
static Source in[N],out[N];
static S httpd=BAD,local[N];
static int httpPort=18089;
#include "config.h"
static Source pa={.fd=BAD,.output=1,.port=32158};
static Source rb,fr={.fd=BAD,.output=1,.port=32159};
static u64 started;
static int enabled;

static volatile int paused,resetRequest,connected,active,finished;
typedef struct{S fd;int type,pending;char queue[QUEUE];} Consumer;
typedef struct{S fd;u64 since;int length,sent,used,offset,headerSize,privateReply;char request[8192],data[HTTP_SIZE];} Query;
static Consumer consumers[NC];
static Query queries[8];
static char transfer[16384];
#ifdef WINDOWS
static int neterror(void){return WSAGetLastError();}
static int retry(int code){return code==10035;}
#define TIMEOUT_CODE 10060
#define ADDR_CODE 10022
#else
#include <sys/select.h>
static int neterror(void){return errno;}
static int retry(int code){return code==EAGAIN||code==EWOULDBLOCK||code==EINPROGRESS;}
#define TIMEOUT_CODE ETIMEDOUT
#define ADDR_CODE EINVAL
#endif
static int again(void){return retry(neterror());}
static int nonblock(S s){
#ifdef WINDOWS
 u32 val=1;return ioctlsocket(s,0x8004667eU,&val);
#else
 return fcntl(s,F_SETFL,O_NONBLOCK);
#endif
}
static S bindIP(int port,const char*ip){
 S s=socket(2,1,6);if(s==BAD)return BAD;
 Addr a={2,htons((u16)port),0,{0}};if(inet_pton(2,ip,&a.ip)!=1){closesocket(s);return BAD;}
#ifdef WINDOWS
 int one=1;setsockopt(s,65535,-5,(const char*)&one,4);
#else
 int one=1;setsockopt(s,SOL_SOCKET,SO_REUSEADDR,&one,4);
#endif
 if(nonblock(s)||bind(s,(void*)&a,16)||listen(s,16)){closesocket(s);return BAD;}
 return s;
}
static S listener(int port){return bindIP(port,"127.0.0.1");}
static void closefd(S *s){if(*s!=BAD)closesocket(*s);*s=BAD;}
static void drop(Source *r){
 closefd(&r->fd);r->state=0;r->next=now+3000;r->rate=0;r->kbits=0;
 r->pending=0;
 if(r->output)return;
 int index=r-in;
 memset(parsers+index,0,sizeof(Parser));
 for(int i=0;i<MAXAC;i++)if(cprSource[i]==index)planes[i].cprt[0]=planes[i].cprt[1]=0;
 for(int j=0;j<NC;j++)if(consumers[j].type==(int)(r-in))closefd(&consumers[j].fd);
}
static void flushout(Consumer *c){
 if(c->fd==BAD||!c->pending)return;
 int n=send(c->fd,c->queue,c->pending,0);
 if(n>0){in[c->type].localBytes+=n;c->pending-=n;if(c->pending)memmove(c->queue,c->queue+n,c->pending);}
 else if(n==0||!again())closefd(&c->fd);
}
static void fail(Source*r,const char *stage,int code){
 r->error=code;sprintf(r->stage,"%s",stage);drop(r);
}
static int ready(Source*r){
#ifdef WINDOWS
 WinSet w={1,{r->fd}},ex={1,{r->fd}};
 WinTime t={0,0};
 int ok=select(0,NULL,&w,&ex,&t);
#else
 fd_set w,ex;FD_ZERO(&w);FD_ZERO(&ex);
 if(r->fd>=FD_SETSIZE){fail(r,"select",EINVAL);return 0;}
 FD_SET(r->fd,&w);FD_SET(r->fd,&ex);
 struct timeval t={0,0};
 int ok=select(r->fd+1,NULL,&w,&ex,&t);
#endif
 if(ok<0){fail(r,"select",neterror());return 0;}
 if(!ok){if(now-r->since>=5000)fail(r,"timeout",TIMEOUT_CODE);return 0;}
 int e=0;Len sz=sizeof e;
 if(getsockopt(r->fd,SOL_SOCKET,SO_ERROR,(void*)&e,&sz)){fail(r,"getsockopt",neterror());return 0;}
 if(e){fail(r,"connect",e);return 0;}
#ifdef WINDOWS
 if(ex.count||!w.count){fail(r,"connect",0);return 0;}
#endif
 return 1;
}
static void dial(Source*r,u32 ip){
 r->attempts++;
 r->fd=socket(2,1,6);
 Addr addr={2,htons((u16)r->port),ip,{0}};
 if(r->fd==BAD){fail(r,"socket",neterror());return;}
 if(nonblock(r->fd)){fail(r,"nonblock",neterror());return;}
 r->since=now;r->state=1;
 if(connect(r->fd,(void*)&addr,16)){
    int err=neterror();if(!retry(err))fail(r,"connect",err);
 }else r->state=3;
}
static void beginSession(Source*r){
 r->state=2;r->connections++;r->since=r->lastRate=now;r->byteBase=r->bytes;r->lastFrames=0;
 r->session=r->lastByte=r->records=r->accepted=r->crcErrors=r->reads=0;
 r->headLen=0;r->head[0]=0;
}
#include "output.h"
#include "flightaware.h"
#include "fr24.h"
#include "bridge.h"
static void pump(int channel){
 Source*r=in+channel;
 if(paused||!cfg.rx[channel].on)return;
 if(!r->state&&now>=r->next){
   u32 ip;if(inet_pton(2,r->ip,&ip)!=1){fail(r,"address",ADDR_CODE);return;}
   dial(r,ip);
 }
 if(r->state==1&&!ready(r))return;
 if(r->state==1||r->state==3)beginSession(r);
 if(r->state!=2)return;
 for(int j=0;j<8;j++){
   int n=recv(r->fd,transfer,sizeof transfer,0);
   if(!n){fail(r,"eof",0);break;}
   if(n<0){int e=neterror();if(!retry(e))fail(r,"recv",e);break;}
   r->bytes+=n;r->session+=n;r->lastByte=now;r->reads++;
   for(int k=0;k<n&&r->headLen<16;k++){
     int pos=r->headLen++;
     sprintf(r->head+pos*3,"%02X ",(unsigned)(u8)transfer[k]);
   }
   unsigned prev=frames,decoded=good,badcrc=invalid;
   feed(channel,cfg.rx[channel].sbs,transfer,n);r->lastFrames+=frames-prev;
   r->records+=frames-prev;r->accepted+=good-decoded;r->crcErrors+=invalid-badcrc;
   for(int i=0;i<NC;i++){
     Consumer*c=consumers+i;
     if(c->type!=channel||c->fd==BAD)continue;
     if(c->pending+n>QUEUE){closefd(&c->fd);continue;}
     memcpy(c->queue+c->pending,transfer,n);c->pending+=n;
     flushout(c);
   }
 }
 if(now-r->lastRate>=1000&&r->state==2){
   double dt=now-r->lastRate;
   r->rate=r->lastFrames*1000.0/dt;r->lastFrames=0;
   r->kbits=(r->bytes-r->byteBase)*8.0/dt;r->lastRate=now;r->byteBase=r->bytes;
 }
}
static const char* protocol(int i){return cfg.rx[i].sbs?"sbs_in":"beast_in";}
static int json(char*d,const char*path){
 double ts=utc();
 if(!strcmp(path,"/aircraft.json"))return snapshot(d,ts);
 int station=!strcmp(path,"/stations.json"),client=!strcmp(path,"/clients.json");
 if(!strcmp(path,"/config.json"))return configJSON(d);
 if(!station&&!client&&strcmp(path,"/routes.json")&&strcmp(path,"/telemetry.json"))return -1;
 int n=station?sprintf(d,"["):client?sprintf(d,"{\"now\":%.3f,\"clients\":[",ts):sprintf(d,"{\"build\":\"R9.4\",\"routes\":[");
 int emitted=0;
 for(int i=0;i<N;i++){
  Source*r=in+i;
  if(!cfg.rx[i].on||(client&&r->state!=2))continue;
  if(emitted++)d[n++]=',';
  if(station)n+=sprintf(d+n,"{\"id\":\"%s:%d\",\"protocol\":\"%s\",\"tag\":\"0%d\",\"pos\":null}",r->ip,r->port,protocol(i),i+1);
  else if(client)n+=sprintf(d+n,"[null,\"%s:%d\",%.1f,%d,%.1f]",r->ip,r->port,r->kbits,(int)((now-r->since)/1000),r->rate);
  else {
    const char *state=paused?"paused":r->state==1?"connecting":r->state!=2?"retry":
     !r->session?"waiting":now-r->lastByte>=10000?"idle":!r->records?"bytes_only":!r->accepted?"frames_only":"decoded";
    n+=sprintf(d+n,"{\"endpoint\":\"%s:%d\",\"protocol\":\"%s\",\"direction\":\"in\",\"connected\":%s,\"connections\":%d,\"rx_bytes\":%.0f,\"local_tx_bytes\":%.0f,\"id\":%d,\"kbit_s\":%.2f,\"msg_s\":%.2f",r->ip,r->port,protocol(i),r->state==2?"true":"false",r->connections,(double)r->bytes,(double)r->localBytes,i,r->kbits,r->rate);
    n+=sprintf(d+n,",\"state\":\"%s\",\"attempts\":%d,\"connected_s\":%d,\"session_bytes\":%.0f,\"reads\":%.0f,\"last_rx_ms\":%.0f",state,r->attempts,r->state==2?(int)((now-r->since)/1000):0,(double)r->session,(double)r->reads,r->session?(double)(now-r->lastByte):-1.);
    n+=sprintf(d+n,",\"frames\":%.0f,\"decoded\":%.0f,\"crc_errors\":%.0f,\"first_hex\":\"%s\",\"last_event\":\"%s\",\"last_error\":%d}",(double)r->records,(double)r->accepted,(double)r->crcErrors,r->head,r->stage,r->error);
  }
 }
 if(station)return n+sprintf(d+n,"]");
 if(client)return n+sprintf(d+n,"]}");
 n+=sprintf(d+n,"],\"paused\":%s,\"listeners\":[",paused?"true":"false");
 emitted=0;
 for(int i=0;i<N;i++)if(cfg.rx[i].on&&cfg.rx[i].relay){
   int count=0;for(int j=0;j<NC;j++)if(consumers[j].fd!=BAD&&consumers[j].type==i)count++;
   n+=sprintf(d+n,"%s{\"protocol\":\"%s\",\"port\":%d,\"listening\":%d,\"clients\":%d}",emitted++?",":"",cfg.rx[i].sbs?"sbs_out":"beast_out",cfg.rx[i].relay,local[i]!=BAD,count);
 }
 n+=sprintf(d+n,"],\"now\":%.3f,\"uptime_s\":%.0f,\"cpu_pct_core\":%.2f,\"working_set_mib\":%.2f,\"aircraft\":%d,\"outputs\":",ts,(now-started)/1000.,cpu,ram,active);
 n+=outputJSON(d+n);n+=(cfg.fa.docker||pia.dirty)?relayJSON(&pia,d+n):faJSON(d+n);n+=relayJSON(&flightradar,d+n);
 const char*state=!cfg.rb.on?"off":paused?"paused":rb.state==1?"connecting":rb.state!=2?"retry":!rb.session?"waiting":now-rb.lastByte>=10000?"idle":"sending";
 if(cfg.air.managed&&cfg.rb.on&&!paused){
   if(an.blocked)state="rejected";
   else if(rb.state==2&&!signedIn())state="auth";
 }
 n+=sprintf(d+n,",\"airnav\":{\"direction\":\"out\",\"protocol\":\"%s\",\"state\":\"%s\",\"enabled\":%d,\"source\":%d,\"port\":%d,\"peer\":\"%s\",\"listening\":false,\"connected\":%d,\"connections\":%d,\"attempts\":%d,\"rx_bytes\":%.0f,\"tx_bytes\":%.0f,\"last_tx_ms\":%.0f,\"kbit_s\":%.2f,\"queue_bytes\":%d,\"overflows\":%d,\"last_event\":\"%s\",\"last_error\":%d,\"cloud_verified\":false,\"managed\":%d,\"authenticated\":%s,\"reply_status\":%d,\"reports_queued\":%u,\"batches_queued\":%u,\"pings\":%d}}",cfg.air.managed?"airnav_proto":"beast_out",state,cfg.rb.on,cfg.rb.src,cfg.rb.port,cfg.rb.peer,rb.state==2,rb.connections,rb.attempts,(double)rb.received,(double)rb.sentData,rb.session?(double)(now-rb.lastByte):-1.,rb.kbits,rb.pending,rb.overflows,rb.stage,rb.error,cfg.air.managed,signedIn()?"true":"false",an.replyAt?an.status:-1,an.reports,an.batches,rb.pings);
 return n;
}
#include "web.h"
static void finishQuery(Query*q){
 if(q->privateReply){
   memset(q->data,0,1024);
   q->privateReply=0;
 }
 closefd(&q->fd);
}
static void webquery(Query*q){
 if(q->fd==BAD)return;
 if(now-q->since>(q->length?30000:5000)){finishQuery(q);return;}
 if(!q->length){
   if(!respond(q))return;
 }
 int left=q->length-q->sent;
 const char*src;
 if(q->offset>=0&&q->sent>=q->headerSize)src=assetblob+q->offset+(q->sent-q->headerSize);
 else {src=q->data+q->sent;if(q->offset>=0)left=q->headerSize-q->sent;}
 int k=send(q->fd,src,left>262144?262144:left,0);
 if(k>0)q->sent+=k;
 if(q->sent==q->length||k==0||(k<0&&!again()))finishQuery(q);
}
static int setup(void){
 started=now=ticks();
 for(int i=0;i<N;i++)in[i].fd=out[i].fd=local[i]=BAD;
 rb.fd=BAD;rb.output=1;
 for(int i=0;i<NC;i++)consumers[i].fd=BAD;
 for(int i=0;i<8;i++)queries[i].fd=BAD;
 for(int i=0;i<10;i++){httpd=listener(httpPort);if(httpd!=BAD)break;httpPort++;}
 if(httpd==BAD)return 0;
 if(loadDisk(&candidate)<0)return -1;
 if(candidate.magic==MAGIC)cfg=candidate;
 // Older R9 profiles used these three bytes as padding. Require an explicit mode tag.
 if(cfg.fa.docker!=1||cfg.fa.tag[0]!='P'||cfg.fa.tag[1]!='A'){
   cfg.fa.docker=0;memset(cfg.fa.tag,0,sizeof cfg.fa.tag);
 }
 applyConfig(&cfg,1);
 return 1;
}
static void tick(void){
 now=ticks();
 if(resetRequest){
   resetRequest=0;relayReset(&flightradar);relayReset(&pia);faReset();clearNative();drop(&rb);rb.next=0;
   for(int i=0;i<N;i++){drop(in+i);in[i].next=0;drop(out+i);out[i].next=0;}
 }
 for(int i=0;i<8;i++){
   Query*q=queries+i;
   if(q->fd==BAD){
     S s=accept(httpd,NULL,NULL);
     if(s==BAD)continue;
     if(nonblock(s)){closesocket(s);continue;}
     q->used=q->length=q->sent=0;q->fd=s;q->since=now;
   }
   webquery(q);
 }
 for(int j=0;j<N;j++)if(local[j]!=BAD&&!paused){
   S s=accept(local[j],NULL,NULL);
   if(s!=BAD){
     int i=0;while(i<NC&&consumers[i].fd!=BAD)i++;
     if(i==NC||nonblock(s))closesocket(s);
     else{consumers[i].fd=s;consumers[i].pending=0;consumers[i].type=j;}
   }
 }
 for(int i=0;i<NC;i++){
    Consumer*c=consumers+i;
    if(c->fd==BAD)continue;
    int k=recv(c->fd,transfer,512,0);
    if(!k||(k<0&&!again()))closefd(&c->fd);
    flushout(c);
 }
 relayPump(&flightradar);relayPump(&pia);
 if(!pia.dirty)faPump();
 bridgePump();measure();
 int links=0;
 for(int i=0;i<N;i++){txPump(i);pump(i);links+=in[i].state==2;}
 connected=links;
 for(int i=0;i<=N;i++){
   Source*r=i<N?out+i:&rb;
   if(r->state!=2)continue;
   flushTX(r);
   if(now-r->lastRate>=1000){
     r->kbits=(r->bytes-r->byteBase)*8./(now-r->lastRate);r->lastRate=now;r->byteBase=r->bytes;
   }
 }
 static u64 prev;
 if(now-prev>=500){
   int n=0;for(int i=0;i<MAXAC;i++)if(valid(planes[i].last))n++;
   active=n;prev=now;
 }
}
