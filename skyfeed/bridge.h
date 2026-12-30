// SPDX-License-Identifier: GPL-3.0-or-later
#include "native.h"
// Client only. A configured RBFeeder host accepts a Beast TCP stream.
static void bridgePump(void){
 Bridge*b=&cfg.rb;
 if(!b->on||paused)return;
 if(cfg.air.managed){nativePump();return;}
 if(!rb.state&&now>=rb.next){
    u32 ip=0;
    if(inet_pton(2,b->peer,&ip)!=1||!ip||looping(ip,b->port)){fail(&rb,"address",ADDR_CODE);return;}
    dial(&rb,ip);
 }
 if(rb.state==1&&!ready(&rb))return;
 if(rb.state==1||rb.state==3)beginSession(&rb);
 if(rb.state!=2)return;
 int n=recv(rb.fd,transfer,512,0);
 if(!n)fail(&rb,"eof",0);
 else if(n<0){int e=neterror();if(!retry(e))fail(&rb,"recv",e);}
 else rb.received+=n;
}
static void applyConfig(Config*newcfg,int first){
 int changed[N]={0};
 for(int i=0;i<N;i++){
   Input*x=newcfg->rx+i;
   if(first||memcmp(x,cfg.rx+i,sizeof *x)){
     changed[i]=1;
     drop(in+i);closefd(&local[i]);memset(in+i,0,sizeof(Source));
     in[i].fd=BAD;in[i].port=x->port;sprintf(in[i].ip,"%s",x->host);
   }
 }
 enabled=0;
 for(int i=0;i<N;i++){
   Input*x=newcfg->rx+i;enabled+=x->on;
   if(x->on&&x->relay&&local[i]==BAD){
     if(strcmp(x->host,"127.0.0.1")||x->port!=x->relay)local[i]=listener(x->relay);
   }
   Output*y=newcfg->tx+i;
   if(first||changed[y->src]||memcmp(y,cfg.tx+i,sizeof *y)){
     closefd(&out[i].fd);memset(out+i,0,sizeof(Source));
     out[i].fd=BAD;out[i].output=1;out[i].port=y->port;
   }
 }
 if(first||memcmp(&newcfg->air,&cfg.air,sizeof(Air))||changed[newcfg->rb.src]||memcmp(&newcfg->rb,&cfg.rb,sizeof(Bridge))){
   clearNative();closefd(&rb.fd);memset(&rb,0,sizeof rb);rb.output=1;rb.fd=BAD;rb.port=newcfg->rb.port;
 }
 if(first||changed[newcfg->fa.src]||memcmp(&newcfg->fa,&cfg.fa,sizeof(Feed))){faReset();relayReset(&pia);}
 if(first||changed[newcfg->fr.src]||memcmp(&newcfg->fr,&cfg.fr,sizeof(Feed)))relayReset(&flightradar);
 if(!first){cfg=*newcfg;revision++;}
}
