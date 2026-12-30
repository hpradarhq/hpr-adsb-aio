// SPDX-License-Identifier: GPL-3.0-or-later
typedef struct {char host[HOST];int busy,error;u32 ip;} Resolver;
static Resolver dns[N];
#ifdef WINDOWS
static u32 resolve(void*arg){
 AI hint={0},*list=NULL;hint.family=2;hint.type=1;
#else
static void*resolve(void*arg){
 struct addrinfo hint={0},*list=NULL;hint.ai_family=2;hint.ai_socktype=1;
#endif
 Resolver*d=arg;
 d->error=getaddrinfo(d->host,NULL,&hint,&list);
 if(!d->error&&list){
#ifdef WINDOWS
   d->ip=((Addr*)list->address)->ip;
#else
   d->ip=((Addr*)list->ai_addr)->ip;
#endif
   freeaddrinfo(list);
 }
 __atomic_store_n(&d->busy,2,__ATOMIC_RELEASE);return 0;
}
static void lookup(Resolver*d,const char*h){
 d->ip=0;d->error=0;sprintf(d->host,"%s",h);d->busy=1;
#ifdef WINDOWS
 H thread=CreateThread(NULL,0,resolve,d,0,NULL);
 if(thread){CloseHandle(thread);return;}
#else
 pthread_t thread;
 if(!pthread_create(&thread,NULL,resolve,d)){pthread_detach(thread);return;}
#endif
 d->error=-1;d->busy=2;
}
static void queueData(Source*r,const char*s,int len,int data){
 if(len+r->pending>QUEUE){r->overflows++;fail(r,"queue_full",0);return;}
 memcpy(r->queue+r->pending,s,len);
 memset(r->payload+r->pending,data,len);r->pending+=len;
}
static void distribute(int id,const char*data,int n){
 if(pa.state==2&&cfg.fa.on&&cfg.fa.docker&&cfg.fa.src==id)queueData(&pa,data,n,1);
 if(fr.state==2&&cfg.fr.src==id)queueData(&fr,data,n,1);
 if(!cfg.air.managed&&rb.state==2&&cfg.rb.src==id)queueData(&rb,data,n,1);
 for(int i=0;i<N;i++){
   Source*r=out+i;
   if(r->state==2&&cfg.tx[i].src==id)queueData(r,data,n,1);
 }
}
static void flushTX(Source*r){
 if(!r->pending)return;
 int n=send(r->fd,r->queue,r->pending,0);
 if(n<=0){int e=n?neterror():0;if(!n||!retry(e))fail(r,"send",e);return;}
 int data=0;for(int j=0;j<n;j++)data+=r->payload[j];
 if(data)r->lastByte=now;
 r->bytes+=n;r->session+=data;r->sentData+=data;r->pending-=n;
 if(r->pending){memmove(r->queue,r->queue+n,r->pending);memmove(r->payload,r->payload+n,r->pending);}
}
static void ping(Source*r,u8 c){
 if(!r->pingN){if(c==26)r->ping[r->pingN++]=26;return;}
 if(r->pingN==1){
   if(c=='P'){r->ping[1]='P';r->pingN=2;r->remaining=3;r->esc=0;}
   else r->pingN=c==26;
   return;
 }
 if(r->esc&&c!=26){r->pingN=1;ping(r,c);return;}
 r->ping[r->pingN++]=c;
 if(!r->esc&&c==26){r->esc=1;return;}
 r->esc=0;
 if(!--r->remaining){queueData(r,r->ping,r->pingN,0);r->pingN=0;r->pings++;}
}
static int looping(u32 ip,int port){
 if((ip&255)==127&&port==httpPort)return 1;
 for(int i=0;i<N;i++){
   u32 address;
   Input*x=cfg.rx+i;if(!x->on)continue;
   if((ip&255)==127&&port==x->relay)return 1;
   if(port==x->port&&inet_pton(2,x->host,&address)==1&&ip==address)return 1;
 }
 return 0;
}
static void txPump(int i){
 Source*r=out+i;Output*y=cfg.tx+i;Resolver*d=dns+i;
 if(paused||!y->on||!cfg.rx[y->src].on)return;
 if(!r->state&&now>=r->next){
   u32 ip=0;
   if(inet_pton(2,y->host,&ip)!=1){
     int state=__atomic_load_n(&d->busy,__ATOMIC_ACQUIRE);
     if(state==1)return;
     if(state==0||strcmp(d->host,y->host)){lookup(d,y->host);return;}
     d->busy=0;
     if(d->error||!d->ip){fail(r,"dns",d->error);return;}
     ip=d->ip;
   }
   if(!ip||looping(ip,y->port)){fail(r,"loop",0);return;}
   dial(r,ip);
 }
 if(r->state==1&&!ready(r))return;
 if(r->state==1||r->state==3){
   beginSession(r);r->pending=r->pingN=0;r->beat=now;
   if(*y->uuid){
      char hello[41]={26,(char)228};memcpy(hello+2,y->uuid,36);
      hello[38]=26;hello[39]='W';hello[40]='O';
      queueData(r,hello,sizeof hello,0);
      const char heart[11]={26,'1'};
      for(int k=0;k<5;k++)queueData(r,heart,sizeof heart,0);
   }
 }
 if(r->state!=2)return;
 int n=recv(r->fd,transfer,2048,0);
 if(!n){fail(r,"eof",0);return;}
 if(n<0){int e=neterror();if(!retry(e)){fail(r,"recv",e);return;}}
 if(n>0){
   r->received+=n;
   if(*y->uuid)for(int k=0;k<n&&r->state==2;k++)ping(r,(u8)transfer[k]);
 }
 if(r->state!=2)return;
 if(*y->uuid&&now-r->beat>=30000){
   r->beat=now;
   if(!r->session||now-r->lastByte>=10000){const char heart[11]={26,'1'};queueData(r,heart,sizeof heart,0);}
 }
 if(r->state==2)flushTX(r);
}
static int outputJSON(char*d){
 int n=1,cnt=0;d[0]=91;
 for(int i=0;i<N;i++){
   Source*r=out+i;Output*y=cfg.tx+i;if(!y->port)continue;
   const char *state=!y->on?"off":paused?"paused":r->state==1?"connecting":r->state!=2?
    (__atomic_load_n(&dns[i].busy,__ATOMIC_ACQUIRE)==1?"dns":"retry"):
    !r->session?"waiting":now-r->lastByte>=10000?"idle":"sending";
   n+=sprintf(d+n,"%s{\"id\":%d,\"endpoint\":\"%s:%d\",\"source\":%d,\"enabled\":%d,\"protocol\":\"%s\",\"state\":\"%s\",\"connected\":%s,\"connections\":%d",cnt++?",":"",i,y->host,y->port,y->src,y->on,cfg.rx[y->src].sbs?"sbs_out":*y->uuid?"beast_uuid":"beast_out",state,r->state==2?"true":"false",r->connections);
   n+=sprintf(d+n,",\"rx_bytes\":%.0f,\"tx_bytes\":%.0f,\"payload_bytes\":%.0f,\"session_payload\":%.0f,\"last_tx_ms\":%.0f,\"queue_bytes\":%d,\"overflows\":%d,\"pings\":%d,\"last_event\":\"%s\",\"last_error\":%d,\"kbit_s\":%.2f}",(double)r->received,(double)r->bytes,(double)r->sentData,(double)r->session,r->session?(double)(now-r->lastByte):-1.,r->pending,r->overflows,r->pings,r->stage,r->error,r->kbits);
 }
 return n+sprintf(d+n,"]");
}
