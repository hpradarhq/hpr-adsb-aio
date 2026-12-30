// SPDX-License-Identifier: GPL-3.0-or-later
// AirNav Systems rbfeeder.proto, airnav_proc_packets.h and airnav_net.c.
// Only existing-key authentication, keepalive and DF17 flight updates.
#define SKY_BUILD 20261230163600ULL
static Resolver airDNS;
static struct {
 Plane table[MAXAC];
 u8 dirty[MAXAC],rx[65539];
 int used,authenticated,status,blocked;
 unsigned reports,batches;
 u64 batchAt,pingAt,replyAt;
} an;
static void clearNative(void){memset(&an,0,sizeof an);}
static int signedIn(void){return cfg.air.managed&&rb.state==2&&an.authenticated&&!paused;}
static void nativeFrame(int source,int id,const u8*b){
 faFrame(source,id,b);
 if(!signedIn()||source!=cfg.rb.src)return;
 Plane*p=findPlane(an.table,id);
 decodePlane(p,b);an.dirty[p-an.table]=1;
}
static int encodeInt(u8*out,u64 v){
 int n=0;
 while(v>=128){out[n++]=(u8)(v|128);v>>=7;}
 out[n++]=(u8)v;return n;
}
static int readInt(const u8*b,int len,int*off,u64*v){
 *v=0;
 for(int i=0;i<10&&*off<len;i++){
   u8 x=b[(*off)++];
   if(i==9&&x>1)return 0;
   *v|=(u64)(x&127)<<(7*i);
   if(!(x&128))return 1;
 }
 return 0;
}
static int replyStatus(const u8*b,int n){
 int i=0,status=-1;
 while(i<n){
   u64 t,v;
   if(!readInt(b,n,&i,&t)||t<8||t>0xffffffffULL)return -1;
   if((t>>3)==1&&t!=8)return -1;
   switch(t&7){
    case 0:
     if(!readInt(b,n,&i,&v))return -1;
     if(t==8){if(v>9||status!=-1)return -1;status=(int)v;}
     break;
    case 1:i+=8;break;
    case 2:if(!readInt(b,n,&i,&v)||v>(u64)(n-i))return -1;
     i+=(int)v;break;
    case 5:i+=4;break;
    default:return -1;
   }
 }
 return i==n?status:-1;
}
static void sendNative(int type,const u8*b,int n){
 char head[5]={'~','#',(char)((n+1)>>8),(char)(n+1),(char)type};
 if(n+5>QUEUE-rb.pending){rb.overflows++;fail(&rb,"queue_full",0);return;}
 queueData(&rb,head,5,type==4);queueData(&rb,(const char*)b,n,type==4);
}
static void sendAuth(void){
 u8 b[48]={10,32};
 memcpy(b+2,cfg.air.key,32);
 b[34]=16;b[35]=6; // PC_X64
 b[36]=24;
 int n=encodeInt(b+37,SKY_BUILD);
 sendNative(1,b,37+n);
 memset(b,0,sizeof b);
}
static void acceptByte(u8 x){
 an.rx[an.used++]=x;
 if((an.used==1&&x!='~')||(an.used==2&&x!='#')){fail(&rb,"framing",0);return;}
 if(an.used<4)return;
 int n=256*an.rx[2]+an.rx[3];
 if(!n){fail(&rb,"length",0);return;}
 if(an.used!=4+n)return;
 an.used=0;
 if(an.rx[4]!=2)return; // ignore remote commands
 int s=replyStatus(an.rx+5,n-1);
 if(s<0){fail(&rb,"protobuf",0);return;}
 an.status=s;an.replyAt=now;
 if(s==4){
   if(!an.authenticated){an.authenticated=1;an.batchAt=an.pingAt=now;}
 }else if(s==5||s==9||s==8||s==0||s==2){
   an.blocked=s==5||s==9;
   fail(&rb,s==5?"key_rejected":s==9?"min_version":"server_error",s);
   rb.next=now+30000;
 }
}
static int flightFields(u8*d,Plane*p){
 int n=0;
 d[n++]=8;n+=encodeInt(d+n,p->hex);
 int addrLen=n;
 if(p->flightT&&now-p->flightT<30000&&p->flight[0]){
   int l=(int)strlen(p->flight);d[n++]=26;d[n++]=(u8)l;memcpy(d+n,p->flight,l);n+=l;
 }
 if(p->altT&&now-p->altT<10000){d[n++]=32;n+=encodeInt(d+n,(u64)(long long)p->alt);}
 if(p->fix&&now-p->fix<10000){
   d[n++]=49;memcpy(d+n,&p->lat,8);n+=8;
   d[n++]=57;memcpy(d+n,&p->lon,8);n+=8;
 }
 if(p->velT&&now-p->velT<10000){
   d[n++]=64;n+=encodeInt(d+n,(unsigned)(p->track+.5)%360);
   d[n++]=72;n+=encodeInt(d+n,(unsigned)(p->gs+.5));
 }
 return n==addrLen?0:n;
}
static void sendFlights(void){
 static u8 packet[16000];
 int n=0,count=0;
 for(int i=0;i<MAXAC&&n<15900;i++){
   if(!an.dirty[i])continue;
   an.dirty[i]=0;
   Plane*p=an.table+i;
   if(now-p->last>5000)continue;
   int len=flightFields(packet+n+2,p);
   if(!len)continue;
   packet[n]=10;packet[n+1]=(u8)len;n+=len+2;count++;
 }
 if(n){sendNative(4,packet,n);if(rb.state==2){an.reports+=count;an.batches++;}}
}
static void nativePump(void){
 if(an.blocked)return;
 if(!rb.state&&now>=rb.next){
#ifdef WINDOWS
   int state=__atomic_load_n(&airDNS.busy,__ATOMIC_ACQUIRE);
   if(state==1)return;
   if(!state){lookup(&airDNS,"rpiserver-ng.rb24.com");return;}
   airDNS.busy=0;
   if(airDNS.error||!airDNS.ip){fail(&rb,"dns",airDNS.error);return;}
   u32 ip=airDNS.ip;
   if((ip&255)==127||looping(ip,rb.port)){fail(&rb,"address",0);return;}
#else
   // POSIX test harness never sends to AirNav.
   (void)airDNS;
   const char*port=getenv("SKY_MOCK_PORT");
   if(!port||num(port,65535)<1)return;
   rb.port=num(port,65535);u32 ip=0;inet_pton(2,"127.0.0.1",&ip);
#endif
   dial(&rb,ip);
 }
 if(rb.state==1&&!ready(&rb))return;
 if(rb.state==1||rb.state==3){
   clearNative();beginSession(&rb);rb.stage[0]=0;rb.error=0;sendAuth();
 }
 if(rb.state!=2)return;
 int n=recv(rb.fd,transfer,sizeof transfer,0);
 if(!n){fail(&rb,"eof",0);return;}
 if(n<0){int e=neterror();if(!retry(e)){fail(&rb,"recv",e);return;}}
 if(n>0){rb.received+=n;for(int i=0;i<n&&rb.state==2;i++)acceptByte((u8)transfer[i]);}
 if(rb.state!=2)return;
 if(!an.authenticated){if(now-rb.since>15000){fail(&rb,"auth_timeout",0);rb.next=now+30000;}return;}
 if(now-an.pingAt>=30000){const u8 pingData[]={8,1};sendNative(3,pingData,2);an.pingAt=now;rb.pings++;}
 if(rb.state==2&&now-an.batchAt>=1000){sendFlights();an.batchAt=now;}
}
