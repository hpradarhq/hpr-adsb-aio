// SPDX-License-Identifier: GPL-3.0-or-later
// FlightAware PiAware ADEPT 2.2. Existing feeder IDs only.
static Source fa={.fd=BAD,.output=1,.port=1200};
static Resolver faDNS;
static struct {
 Plane planes[MAXAC];u64 last[MAXAC],until,scan,reply;
 int login,auth,blocked,used,miss,certRequested,verified;unsigned reports;
 const char *status,*reason,*identity,*blockedEvent;
 char line[8192],detail[512];
 u64 detailUntil;
} af;
static int readFA(const char*,int);
#include "secure.h"
static void faReset(void){
 closefd(&fa.fd);tlsFree();memset(&af,0,sizeof af);
 memset(&fa,0,sizeof fa);fa.fd=BAD;fa.output=1;fa.port=1200;
}
static void faError(const char*why,int e){
 fail(&fa,why,e);tlsFree();af.auth=af.login=0;
 if(af.miss<6)af.miss++;
 fa.next=now+(3000ULL<<(af.miss-1));
}
static void faFrame(int source,int id,const u8*b){
 if(paused||!af.auth||fa.state!=2||source!=cfg.fa.src)return;
 Plane*p=findPlane(af.planes,id);decodePlane(p,b);
}
static void putBE(u8*b,u32 v,int n){while(n){b[--n]=(u8)v;v>>=8;}}
static int tagFA(u8*b,int n,int bit,u64 t){
 b[bit/8]|=(128>>(bit%8));b[n++]=(u8)((now-t)/1000);b[n++]=0;return n;
}
static int armorFA(char*out,const u8*b,int len){
 int n=0;out[n++]='!';out[n++]=9;
 for(int i=0;i<len;i++){
   if(b[i]==9||b[i]==10||b[i]==92){out[n++]=92;out[n++]=b[i]==9?'t':b[i]==10?'n':92;}
   else out[n++]=(char)b[i];
 }
 return n;
}
static int reportFA(Plane*p,u64 prev,char*out){
 // 40-bit field map, MSB first. The 9E TSV label is outside the 2.2 enum.
 u8 b[96]={0x41,0x04};int n=6;
 if(p->altT>prev&&now-p->altT<10000){
   n=tagFA(b,n,4,p->altT);putBE(b+n,p->alt,4);n+=4;
 }
 putBE(b+n,(u32)utc(),4);n+=4;putBE(b+n,p->hex,3);n+=3;
 if(p->flightT>prev&&now-p->flightT<15000&&*p->flight){
   n=tagFA(b,n,14,p->flightT);memset(b+n,32,8);memcpy(b+n,p->flight,strlen(p->flight));n+=8;
 }
 if(p->fix>prev&&now-p->fix<10000){
   n=tagFA(b,n,26,p->fix);
   putBE(b+n,(int)(p->lat*100000+(p->lat<0?-.5:.5)),4);n+=4;
   putBE(b+n,(int)(p->lon*100000+(p->lon<0?-.5:.5)),4);n+=4;
   memset(b+n,0,3);n+=3; // unknown integrity / containment
 }
 if(p->velT>prev&&now-p->velT<10000&&p->gs<1000){
   n=tagFA(b,n,31,p->velT);putBE(b+n,(unsigned)(p->gs*10+.5),2);n+=2;
   n=tagFA(b,n,35,p->velT);putBE(b+n,(unsigned)(p->track*10+.5)%3600,2);n+=2;
 }
 if(n==13)return 0;
 int z=armorFA(out,b,n);
 memcpy(out+z,"\t_v\t9E\n",7);return z+7;
}
// PiAware programs/piaware/login.tcl encodes an explicitly configured
// feeder ID as a two-element Tcl list. uuidOK restricts the value to safe ASCII.
static int loginFA(char*b){
 return sprintf(b,"adsbprogram\tSkyfeed\tclock\t%u\tcompression_version\t2.2\tconnected_host\tpiaware.flightaware.com\tfeeder_id\tconfig %s\ttransprogram\tSkyfeed\ttype\tlogin\n",(unsigned)utc(),cfg.fa.key);
}
// Local display only. Mask tokens with digits, addresses, opaque IDs or markup.
// Process a whole token before truncation, so an ID cannot be split at the limit.
static void faDetail(const char*s){
 if(!s)return;
 int n=0;
 while(*s){
   while(*s&&(u8)*s<=32)s++;
   if(!*s)break;
   const char*start=s;
   int hide=0;
   while((u8)*s>32){
     int c=*s++|32;
     if((u8)*s<=32&&(s[-1]=='.'||s[-1]==':'||s[-1]==','||s[-1]=='!'||s[-1]=='?'))continue;
     if(!(c>='a'&&c<='z')&&s[-1]!='_'&&s[-1]!='-'&&s[-1]!=39)hide=1;
   }
   int len=(int)(s-start);
   if(hide||len>24){start="[hidden]";len=8;}
   if(n+len+5>=(int)sizeof af.detail){memcpy(af.detail+n," ...",4);n+=4;break;}
   if(n)af.detail[n++]=' ';
   memcpy(af.detail+n,start,len);n+=len;
 }
 af.detail[n]=0;
 if(n)af.detailUntil=now+120000;
}
static int faDetailActive(void){
 return af.blocked&&af.detailUntil>now&&!paused&&cfg.fa.on&&!cfg.fa.docker;
}
// Only categories are exposed through telemetry.
static const char*faReason(char*s){
 if(!s||!*s)return "unspecified";
 for(char*p=s;*p;p++)if(*p>='A'&&*p<='Z')*p+=32;
 if(strstr(s,"already connected")||strstr(s,"already in use")||strstr(s,"duplicate")||strstr(s,"concurrent"))return "duplicate_session";
 if(!strncmp(s,"mac ",4)||strstr(s," mac:")||strstr(s,"mac address")||strstr(s,"macaddress")||strstr(s,"mac_address")||strstr(s," mac ")||!strcmp(s,"mac"))return "mac";
 if(strstr(s,"version")||strstr(s,"upgrade"))return "version";
 if(strstr(s,"feeder")||strstr(s,"uuid")||strstr(s,"site id"))return "feeder_id";
 if(strstr(s,"clock")||strstr(s,"time skew"))return "clock";
 if(strstr(s,"missing")||strstr(s,"required"))return "missing_field";
 if(strstr(s,"not authorized")||strstr(s,"unauthorized")||strstr(s,"denied"))return "authorization";
 if(strstr(s,"unsupported")||strstr(s,"not supported"))return "unsupported";
 if(strstr(s,"malformed")||strstr(s,"bad format")||strstr(s,"parse error")||strstr(s,"invalid login"))return "format";
 if(strstr(s,"client")||strstr(s,"piaware"))return "client";
 if(strstr(s,"temporarily unavailable")||strstr(s,"try again later"))return "temporary";
 return "other";
}
static const char*faIdentity(char*id){
 if(!id)return "absent";
 if(!strncmp(id,"config ",7))id+=7;
 if(!uuidOK(id))return "invalid";
 for(int i=0;i<36;i++)if((id[i]|32)!=(cfg.fa.key[i]|32))return "different";
 return "match";
}
static int responseFA(char*l){
 char *reason=NULL,*type=NULL,*status=NULL,*id=NULL,*clock=NULL,*interval=NULL;
 while(l){
   char*k=field(&l,9),*v=field(&l,9);if(!v)return 0;
   char**slot=!strcmp(k,"reason")?&reason:!strcmp(k,"type")?&type:!strcmp(k,"status")?&status:!strcmp(k,"feeder_id")?&id:!strcmp(k,"clock")?&clock:!strcmp(k,"interval")?&interval:NULL;
   if(slot){if(*slot)return 0;*slot=v;}
 }
 if(!type||!af.login)return 0;
 if(!strcmp(type,"login_response")){
   if(af.auth||!status)return 0;
   af.status=!strcmp(status,"ok")?"ok":!strcmp(status,"fail")?"fail":!strcmp(status,"error")?"error":!strcmp(status,"denied")?"denied":"other";
   af.identity=faIdentity(id);
   if(strcmp(status,"ok")){
     faDetail(reason);af.reason=faReason(reason);af.blockedEvent="login_rejected";
   }else if(id&&strcmp(af.identity,"match")){
     af.blockedEvent=!strcmp(af.identity,"invalid")?"feeder_id_invalid":"feeder_id_mismatch";
   }
   if(af.blockedEvent){af.blocked=1;return 0;}
   af.auth=1;af.miss=0;af.until=now+360000;
 }else if(!strcmp(type,"alive")&&af.auth){
   int sec=interval?num(interval,3600):300;if(sec<1)sec=300;
   af.until=now+sec*1200ULL;
   if(clock){
     for(int i=0;clock[i];i++)if(i>=12||clock[i]<'0'||clock[i]>'9')return 0;
     u8 b[9]={0x01};unsigned ts=(unsigned)utc();putBE(b+5,ts,4);
     char line[120];int n=armorFA(line,b,9);
     n+=sprintf(line+n,"\toffset\t%.0f\ttype\talive\n",(double)ts-atof(clock));
     if(tlsWrite(line,n)<0)return 0;
     fa.pings++;
   }
 }else if(!strcmp(type,"shutdown"))return 0;
 af.reply=now;return 1;
}
static int readFA(const char*b,int n){
 for(int i=0;i<n;i++){
   if(!b[i]||af.used>=8191)return 0;
   if(b[i]==10){
     if(af.used&&af.line[af.used-1]==13)af.used--;
     af.line[af.used]=0;af.used=0;
     int ok=responseFA(af.line);
     memset(af.line,0,sizeof af.line);
     if(!ok)return 0;
   }else af.line[af.used++]=b[i];
 }
 return 1;
}
static void faPump(void){
 if(af.detailUntil&&now>=af.detailUntil){
   memset(af.detail,0,sizeof af.detail);af.detailUntil=0;
 }
 if(!cfg.fa.on||cfg.fa.docker||paused||af.blocked)return;
 if(!fa.state){
   if(tls.ready||af.login)tlsFree();
   af.auth=af.login=0;
   if(now<fa.next)return;
   u32 ip=0;
#ifdef WINDOWS
   int st=__atomic_load_n(&faDNS.busy,__ATOMIC_ACQUIRE);
   if(!st){lookup(&faDNS,"piaware.flightaware.com");return;}
   if(st==1)return;
   faDNS.busy=0;ip=faDNS.ip;
   if(!ip||faDNS.error||(ip&255)==127){faError("dns",faDNS.error);return;}
#else
   (void)faDNS;int port=num(getenv("SKY_FA_PORT"),65535);
   if(port<=0)return;
   fa.port=port;inet_pton(2,"127.0.0.1",&ip);
#endif
   dial(&fa,ip);
 }
 if(fa.state==1&&!ready(&fa))return;
 if(fa.state==1||fa.state==3){
   tlsFree();beginSession(&fa);fa.stage[0]=0;fa.error=0;
   int miss=af.miss;memset(&af,0,sizeof af);af.miss=miss;af.until=now+20000;
   if(tlsStart()<0){faError("tls_setup",fa.error);return;}
 }
 if(fa.state!=2)return;
 if(now>=af.until){faError(!tls.ready?"tls_timeout":!af.auth?"auth_timeout":"alive_timeout",0);return;}
 int n=recv(fa.fd,transfer,sizeof transfer,0);
 if(!n){faError("eof",0);return;}
 if(n<0){int e=neterror();if(!retry(e)){faError("recv",e);return;}n=0;}
 fa.received+=n;
 if(tlsInput(transfer,n)<0){faError(af.blocked?af.blockedEvent:tls.ready?"protocol":"tls_verify",fa.error);return;}
 if(tls.ready&&af.verified&&!af.login){
   char b[400];
   int len=loginFA(b);
   int sent=tlsWrite(b,len);
   memset(b,0,sizeof b);
   if(sent<0){faError("login_write",fa.error);return;}
   af.login=1;af.until=now+15000;
 }
 if(af.auth&&af.verified&&tls.ready&&now-af.scan>=1000){
   af.scan=now;
   static char batch[8192];int len=0;
   for(int i=0;i<MAXAC;i++){
     Plane*p=af.planes+i;
     if(!p->hex||p->last<=af.last[i]||now-af.last[i]<5000||now-p->last>6000)continue;
     if(len>7900)break;
     int k=reportFA(p,af.last[i],batch+len);if(k){len+=k;af.reports++;af.last[i]=now;}
   }
   if(len){
     if(fa.pending+len+512>QUEUE||tlsWrite(batch,len)<0){fa.overflows++;faError("queue",fa.error);return;}
     memset(fa.payload+fa.pending-len,1,len);
   }
 }
 flushTX(&fa);
 if(now-fa.lastRate>=1000){
    fa.kbits=(fa.bytes-fa.byteBase)*8./(now-fa.lastRate);
    fa.byteBase=fa.bytes;fa.lastRate=now;
 }
}
static const char*faDiagnostic(int code){
 switch((u32)code){
 case 0x90320:return "client_cert_requested_again";
 case 0x8009030e:return "no_client_credentials";
 case 0x80090326:return "tls_alert_or_illegal_message";
 case 0x80090331:return "algorithm_mismatch";
 case 0x80090325:case 0x800b0109:return "untrusted_root";
 case 0x800b010a:return "chain_incomplete";
 case 0x800b0101:case 0x80090328:return "certificate_expired_or_clock";
 case 0x800b010f:case 0x80090322:return "hostname_mismatch";
 case 0x800b0110:return "certificate_usage";
 case 0x800b010c:return "certificate_revoked";
 case (u32)-13:return "tls13_required";
 default:return code?"handshake_error":"";
 }
}
static int faJSON(char*d){
 const char*s=!cfg.fa.on?"off":paused?"paused":af.blocked?"rejected":fa.state==1?"connecting":fa.state!=2?(__atomic_load_n(&faDNS.busy,__ATOMIC_ACQUIRE)==1?"dns":"retry"):!tls.ready?"tls":!af.auth?"auth":!fa.session?"waiting":now-fa.lastByte>15000?"idle":"sending";
 return sprintf(d,",\"flightaware\":{\"id_format\":\"config_uuid\",\"reason_available\":%s,\"login_status\":\"%s\",\"reason_class\":\"%s\",\"id_check\":\"%s\",\"trust\":\"piaware_root\",\"client_cert_requested\":%s,\"server_cert_verified\":%s,\"tls_detail\":\"%s\",\"enabled\":%d,\"source\":%d,\"state\":\"%s\",\"protocol\":\"adept_2.2\",\"connected\":%s,\"tls\":%s,\"authenticated\":%s,\"reports_queued\":%u,\"tx_bytes\":%.0f,\"wire_bytes\":%.0f,\"rx_bytes\":%.0f,\"last_tx_ms\":%.0f,\"queue_bytes\":%d,\"overflows\":%d,\"connections\":%d,\"pings\":%d,\"last_event\":\"%s\",\"last_error\":%d,\"kbit_s\":%.2f,\"cloud_verified\":false}",faDetailActive()?"true":"false",af.status?af.status:"",af.reason?af.reason:"",af.identity?af.identity:"",af.certRequested?"true":"false",af.verified?"true":"false",!strcmp(fa.stage,"tls_verify")?faDiagnostic(fa.error):"",cfg.fa.on,cfg.fa.src,s,fa.state==2?"true":"false",tls.ready&&fa.state==2?"true":"false",af.auth&&fa.state==2?"true":"false",af.reports,(double)fa.sentData,(double)fa.bytes,(double)fa.received,fa.session?(double)(now-fa.lastByte):-1.,fa.pending,fa.overflows,fa.connections,fa.pings,fa.stage,fa.error,fa.kbits);
}
