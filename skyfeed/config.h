// SPDX-License-Identifier: GPL-3.0-or-later
#define MAGIC 0x53330901
#define HOST 128
typedef struct{int on,sbs,port,relay;char host[HOST];} Input;
typedef struct{int on,src,port;char host[HOST],uuid[37];} Output;
typedef struct {int on,src,port;char peer[32];} Bridge;
typedef struct{int managed;char key[33],lat[20],lon[20],alt[20];} Air;
typedef struct{int on,src;char key[37];u8 docker,tag[2];} Feed;
_Static_assert(sizeof(Feed)==48,"preserve R9 profile layout");
typedef struct{Air air;Bridge rb;int magic;Input rx[N];Output tx[N];Feed fa,fr;} Config;
static Config cfg,candidate;
static unsigned revision=1;
#include "platform.h"
static void defaults(void){
 cfg.magic=MAGIC;
 cfg.rb=(Bridge){0,0,32004,""};
 cfg.rx[0]=(Input){1,0,30005,30005,"192.0.2.1"};
 cfg.rx[1]=(Input){1,1,30003,30003,"192.0.2.2"};
 cfg.tx[0]=(Output){0,0,30004,"skyfeed.hpradar.com",""};
 cfg.tx[1]=(Output){0,0,30004,"feed1.adsbexchange.com",""};
}
static int num(const char*s,int max){
 if(!s||!*s)return -1;
 int n=0;
 for(;*s;s++){if(*s<'0'||*s>'9'||n>100000000)return -1;n=n*10+*s-'0';if(n>max)return -1;}
 return n;
}
static char*field(char**text,char sep){
 char*s=*text;if(!s)return NULL;
 char*end=s;while(*end&&*end!=sep)end++;
 if(*end){*end=0;*text=end+1;}else *text=NULL;
 return s;
}
static int hostname(char*s){
 if(!s||!*s||strlen(s)>=HOST)return 0;
 int length=0;
 for(int j=0;s[j];j++){
   char c=s[j];if(c>='A'&&c<='Z')s[j]=c+=32;
   if(c=='.'){if(!length||s[j-1]=='-')return 0;length=0;continue;}
   if(!(c>='a'&&c<='z')&&!(c>='0'&&c<='9')&&!(c=='-'&&length))return 0;
   if(++length>63)return 0;
 }
 return length&&s[strlen(s)-1]!='-';
}
static int uuidOK(char*s){
 if(strlen(s)!=36)return 0;
 for(int i=0;i<36;i++){
   int c=s[i];
   if(i==8||i==13||i==18||i==23){if(c!='-')return 0;}
   else if(!(c>='0'&&c<='9')&&!((c|32)>='a'&&(c|32)<='f'))return 0;
 }
 return strcmp(s,"00000000-0000-0000-0000-000000000000")!=0;
}
static int adsbx(const char*h){
 int n=strlen(h);
 return !strcmp(h,"adsbexchange.com")||(n>17&&!strcmp(h+n-17,".adsbexchange.com"));
}
static int privateIP(char*s){
 u32 a;
 if(!s||strlen(s)>15||inet_pton(2,s,&a)!=1)return 0;
 unsigned first=a&255,next=(a>>8)&255;
 return first==10||first==127||(first==192&&next==168)||(first==172&&next>=16&&next<=31);
}
static int coord(char*s,int max,int integer){
 if(!s||!*s||strlen(s)>18)return 0;
 char*p=s+(*s=='-');int dot=0;
 if(*p<'0'||*p>'9')return 0;
 for(;*p;p++)if(*p=='.'&&!integer&&!dot&&p[1])dot=1;
 else if(*p<'0'||*p>'9')return 0;
 double v=atof(s);return v>=-max&&v<=max;
}
static const char*parseConfig(char*text){
 Config*c=&candidate;memset(c,0,sizeof *c);c->magic=MAGIC;
 if(num(field(&text,10),999999999)!=(int)revision)return "stale";
 int seen=0,feen=0,treen=0;
 while(text&&*text){
   char*row=field(&text,10),*type=field(&row,',');
   if(!strcmp(type,"T")){
     Feed*f=&c->fr;
     f->on=num(field(&row,','),1);f->src=num(field(&row,','),N-1);
     char*k=field(&row,',');
     if(treen++||!k||row||f->on<0||f->src<0)return "fr";
     if(!strcmp(k,"*"))k=cfg.fr.key;
     if(strcmp(k,"-")){
       if(strlen(k)!=16)return "fr";
       for(int j=0;j<16;j++)if(!(k[j]>='0'&&k[j]<='9')&&!((k[j]|32)>='a'&&(k[j]|32)<='z'))return "fr";
       memcpy(f->key,k,17);
     }
     if(f->on&&!*f->key)return "fr";
     continue;
   }
   if(!strcmp(type,"F")){
     Feed*f=&c->fa;
     f->on=num(field(&row,','),1);f->src=num(field(&row,','),N-1);
     char*k=field(&row,',');
     int mode=row?num(field(&row,','),1):cfg.fa.docker;
     if(feen++||!k||row||f->on<0||f->src<0||mode<0||mode>1)return "fa";
     f->docker=mode;
     if(mode){f->tag[0]='P';f->tag[1]='A';}
     if(!strcmp(k,"*"))k=cfg.fa.key;
     if(strcmp(k,"-")){
       if(!uuidOK(k))return "fa";
       memcpy(f->key,k,37);
     }
     if(f->on&&!*f->key)return "fa";
     continue;
   }
   if(!strcmp(type,"A")){
     Air*a=&c->air;
     char*m=field(&row,','),*k=field(&row,','),*lat=field(&row,','),*lon=field(&row,','),*alt=field(&row,',');
     if(seen++||!alt||row||(a->managed=num(m,1))<0)return "air";
     if(!strcmp(k,"*"))k=cfg.air.key;
     if(strcmp(k,"-")){
       if(strlen(k)!=32)return "key";
       for(int j=0;j<32;j++)if(!(k[j]>='0'&&k[j]<='9')&&!((k[j]|32)>='a'&&(k[j]|32)<='z'))return "key";
       memcpy(a->key,k,33);
     }
     if(*lat||*lon||*alt){
       if(!coord(lat,90,0)||!coord(lon,180,0)||!coord(alt,10000,1))return "air";
       sprintf(a->lat,"%s",lat);sprintf(a->lon,"%s",lon);sprintf(a->alt,"%s",alt);
     }
     continue;
   }
   int i=num(field(&row,','),N-1),on=num(field(&row,','),1),mode=num(field(&row,','),N-1);
   char*h=field(&row,',');int port=num(field(&row,','),65535);
   char*arg=field(&row,',');
   if(i<0||on<0||mode<0||(!hostname(h)&&!(h&&!strcmp(type,"B")&&!strcmp(h,"-")))||port<1||!arg||row)return "syntax";
   if(!strcmp(type,"I")){
     int relay=num(arg,65535);Input*x=c->rx+i;u32 ip;
     if(x->port||mode>1||relay<0||inet_pton(2,h,&ip)!=1||!ip)return "ipv4";
     x->on=on;x->sbs=mode;x->port=port;x->relay=relay;memcpy(x->host,h,strlen(h)+1);
   }else if(!strcmp(type,"O")){
     Output*y=c->tx+i,*prev=cfg.tx+i;
     if(y->port)return "duplicate";
     y->on=on;y->src=mode;y->port=port;memcpy(y->host,h,strlen(h)+1);
     if(!strcmp(arg,"*")){
       if(!prev->uuid[0]||strcmp(prev->host,h)||prev->port!=port)return "reenter";
       arg=prev->uuid;
     }
     if(strcmp(arg,"-")){
       if(!uuidOK(arg))return "uuid";
       memcpy(y->uuid,arg,37);
     }
   }else if(!strcmp(type,"B")){
     if(c->rb.port||strcmp(arg,"push")||(strcmp(h,"rpiserver-ng.rb24.com")&&(on||strcmp(h,"-"))&&!privateIP(h)))return "lan";
     c->rb.on=on;c->rb.port=port;c->rb.src=mode;
     if(strcmp(h,"-"))sprintf(c->rb.peer,"%s",h);
   }else return "syntax";
 }
 for(int i=0;i<N;i++){
   Input*x=c->rx+i;Output*y=c->tx+i;
   Bridge*b=&c->rb;
   if(c->fr.on){
     if(!c->rx[c->fr.src].on||c->rx[c->fr.src].sbs)return "beast";
     if(x->on&&(x->relay==32159||x->relay==18754||(!strncmp(x->host,"127.",4)&&(x->port==32159||x->port==18754))))return "loop";
     if(y->on&&y->port==32159)return "duplicate";
     if(b->on&&b->port==32159)return "duplicate";
   }
   if(c->fa.on&&c->fa.docker){
     if(x->on&&(x->relay==32158||(!strncmp(x->host,"127.",4)&&x->port==32158)))return "loop";
     if((y->on&&y->port==32158)||(b->on&&b->port==32158))return "duplicate";
   }
   if(c->fa.on&&(!c->rx[c->fa.src].on||c->rx[c->fa.src].sbs))return "beast";
   if(!b->port)return "lan";
   if(c->air.managed){
     if(strcmp(b->peer,"rpiserver-ng.rb24.com")||b->port!=33755)return "air";
     if(b->on&&!*c->air.key)return "air";
   }
   if(!c->air.managed&&!strcmp(b->peer,"rpiserver-ng.rb24.com"))return "air";
   if(b->on){
     if(!c->rx[b->src].on||c->rx[b->src].sbs)return "beast";
     if(!strncmp(b->peer,"127.",4)&&(b->port==httpPort||(x->on&&b->port==x->relay)))return "loop";
     if(x->on&&b->port==x->port&&!strcmp(x->host,b->peer))return "loop";
     if(y->on&&b->port==y->port&&!strcmp(y->host,b->peer))return "duplicate";
   }
   if(y->port){
     Input*src=c->rx+y->src;
     if(!src->port)return "source";
     if(src->sbs&&(y->uuid[0]||adsbx(y->host)||!strcmp(y->host,"skyfeed.hpradar.com")))return "beast";
     if(y->on&&adsbx(y->host)&&!y->uuid[0])return "uuid";
     if(y->on&&!src->on)return "disabled";
   }
   for(int j=0;j<N;j++){
     Input*a=c->rx+j;Output*b=c->tx+j;
     if(x->on&&a->on&&i!=j&&((x->relay&&x->relay==a->relay)||(x->port==a->port&&!strcmp(x->host,a->host))))return "duplicate";
     if(y->on&&b->on&&i!=j&&y->port==b->port&&!strcmp(y->host,b->host)&&y->src==b->src)return "duplicate";
     if(y->on&&a->on&&y->port==a->port&&!strcmp(y->host,a->host))return "loop";
     if(x->on&&x->relay&&x->relay==httpPort)return "loop";
     if(x->on&&!strncmp(x->host,"127.",4)&&(x->port==httpPort||(a->on&&a->relay==x->port)))return "loop";
   }
 }
 return NULL;
}
static int configJSON(char*d){
 int n=sprintf(d,"{\"revision\":%u,\"inputs\":[",revision),cnt=0;
 for(int i=0;i<N;i++){
   Input*x=cfg.rx+i;if(!x->port)continue;
   n+=sprintf(d+n,"%s{\"id\":%d,\"on\":%d,\"sbs\":%d,\"host\":\"%s\",\"port\":%d,\"relay\":%d}",cnt++?",":"",i,x->on,x->sbs,x->host,x->port,x->relay);
 }
 n+=sprintf(d+n,"],\"outputs\":[");cnt=0;
 for(int i=0;i<N;i++){
   Output*y=cfg.tx+i;if(!y->port)continue;
   n+=sprintf(d+n,"%s{\"id\":%d,\"on\":%d,\"src\":%d,\"host\":\"%s\",\"port\":%d,\"hasUUID\":%d}",cnt++?",":"",i,y->on,y->src,y->host,y->port,!!*y->uuid);
 }
 Bridge*b=&cfg.rb;
 return n+sprintf(d+n,"],\"fr24\":{\"on\":%d,\"src\":%d,\"hasKey\":%d},\"flightaware\":{\"docker\":%d,\"on\":%d,\"src\":%d,\"hasKey\":%d},\"airnav\":{\"on\":%d,\"src\":%d,\"port\":%d,\"peer\":\"%s\",\"managed\":%d,\"hasKey\":%d,\"lat\":\"%s\",\"lon\":\"%s\",\"alt\":\"%s\"}}",cfg.fr.on,cfg.fr.src,!!*cfg.fr.key,cfg.fa.docker,cfg.fa.on,cfg.fa.src,!!*cfg.fa.key,b->on,b->src,b->port,b->peer,cfg.air.managed,!!*cfg.air.key,cfg.air.lat,cfg.air.lon,cfg.air.alt);
}
