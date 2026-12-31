// SPDX-License-Identifier: GPL-3.0-or-later
#define _GNU_SOURCE
#include <arpa/inet.h>
#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/file.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <sys/time.h>
#include <unistd.h>
#include "ui.h"

static char *args[180], stations[49152]="[";
static int count, nstations, server;
static void fail(const char *s){fprintf(stderr,"Skyfeed: %s\n",s);exit(2);}
static const char *env(const char *k,const char *fallback){
    const char *s=getenv(k);return s?s:fallback;
}
static void add(const char *key,const char *value){
    if(count>=179||asprintf(&args[count],"%s%s",key,value)<0)fail("argument limit");
    count++;
}
static int port(const char *p){
    if(!*p||strlen(p)>5||strspn(p,"0123456789")!=strlen(p)||atoi(p)<1||atoi(p)>65535)
        fail("invalid port");
    return atoi(p);
}
static void station(const char *id,const char *type){
    size_t n=strlen(stations);
    int r=snprintf(stations+n,sizeof stations-n,
       "%s{\"id\":\"%s\",\"protocol\":\"%s\",\"tag\":\"%02d\",\"pos\":null}",
       nstations?",":"",id,type,nstations+1);
    if(r<0||(size_t)r>=sizeof stations-n-2)fail("station list too large");
    ++nstations;
}
#define MAX_ROUTES 128
#include <stdatomic.h>
#include <strings.h>
typedef struct {
    char host[254], endpoint[262], proto[32], uuid[37];
    int input, port;
    atomic_int up;
    atomic_uint connects;
    atomic_ullong rx,tx;
} Route;
static Route routes[MAX_ROUTES];
static int nr, raw_sources, needs_raw, outputs, sbs_outputs, push;
static struct {const char *name,*flag;int number;} listeners[]={
    {"beast_in","--net-bi-port=",0},{"raw_in","--net-ri-port=",0},
    {"sbs_in","--net-sbs-in-port=",0},
    {"beast_out","--net-bo-port=",0},{"raw_out","--net-ro-port=",0},
    {"sbs_out","--net-sbs-port=",0},{"beast_reduce_out","--net-beast-reduce-out-port=",0},
    {"json_out","--net-json-port=",0},{"vrs_out","--net-vrs-port=",0},
    {NULL,NULL,0}
};
static char *trim(char *s){
    while(isspace((unsigned char)*s))s++;
    size_t n=strlen(s);
    while(n&&isspace((unsigned char)s[n-1]))s[--n]=0;
    return s;
}
static int flag(const char *key){
    const char *v=env(key,"0");
    if(!strcmp(v,"1"))return 1;
    if(strcmp(v,"0"))fail("expected boolean 0 or 1");
    return 0;
}
static void identity(Route *r,const char *opt){
    if(strncmp(opt,"uuid=",5))fail("expected uuid=UUID or uuid=@VARIABLE");
    const char *s=opt+5;
    if(*s=='@'){
        s++;
        if(!*s||strspn(s,"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_")!=strlen(s))
            fail("invalid UUID reference");
        s=env(s,"");
    }
    if(strlen(s)!=36)fail("missing or invalid UUID");
    for(int i=0;i<36;i++){
        if((i==8||i==13||i==18||i==23)?s[i]!='-':!isxdigit((unsigned char)s[i]))fail("invalid UUID");
    }
    if(!strcmp(s,"00000000-0000-0000-0000-000000000000"))fail("nil UUID");
    strcpy(r->uuid,s);
}
static void route(const char *host,const char *p,const char *proto,const char *opt,int expected){
    if(nr>=MAX_ROUTES)fail("more than 128 routes");
    if(!*host||strlen(host)>253||!strcmp(host,"silent_fail"))fail("invalid host");
    for(const char *q=host;*q;q++)
        if(!isalnum((unsigned char)*q)&&*q!='-'&&*q!='.'&&*q!='_')fail("invalid host");
    Route *r=&routes[nr];
    r->port=port(p);
    strcpy(r->host,host);
    snprintf(r->endpoint,sizeof r->endpoint,"%s:%d",host,r->port);
    for(int i=0;i<nr;i++)if(!strcasecmp(routes[i].endpoint,r->endpoint))
        fail("duplicate endpoint or input/output loop");
    int plus=!strcmp(proto,"beast_reduce_plus_out");
    int beast=plus||!strcmp(proto,"beast_out")||!strcmp(proto,"beast_reduce_out")||!strcmp(proto,"raw_out");
    int sbs=!strcmp(proto,"sbs_out");
    if(!strcmp(proto,"beast_in")||!strcmp(proto,"raw_in")||!strcmp(proto,"sbs_in")||!strcmp(proto,"uat_in")){
        r->input=1;
        if(strcmp(proto,"sbs_in"))raw_sources++;
    }else if(beast||sbs||!strcmp(proto,"json_out")||!strcmp(proto,"vrs_out")){
        outputs++;needs_raw|=beast;sbs_outputs|=sbs;
    }else fail("unsupported protocol; MLAT requires a separate client");
    if(expected>=0&&r->input!=expected)fail("wrong direction for route");
    if(!strcmp(proto,"json_out")||!strcmp(proto,"vrs_out"))sbs_outputs=1;
    if(plus){
        if(!opt)fail("beast_reduce_plus_out requires explicit uuid=");
        identity(r,opt);
    }else if(opt)fail("only Reduce Plus accepts uuid=");
    strcpy(r->proto,proto);
    if(r->input)station(r->endpoint,proto);
    char spec[320];
    snprintf(spec,sizeof spec,"%s,%d,%s",host,r->port,proto);
    add("--net-connector=",spec);
    nr++;
}
static void endpoint(const char *hp,const char *proto,const char *opt,int expected){
    char *a=strdup(hp);if(!a)fail("no memory");
    char *p=strchr(a,':');if(!p)fail("expected host:port");
    *p++=0;
    route(a,p,proto,opt,expected);free(a);
}
// expected: 1 = inputs, 0 = outputs, -1 = readsb, -2 = Ultrafeeder adsb subset.
static void parse(const char *list,int expected){
    char *copy=strdup(list);if(!copy)fail("no memory");
    char *rest=copy,*s;
    while((s=strsep(&rest,";"))){
        if(!*trim(s))continue;
        char *v[6]={0};int n=0;
        while(s&&n<6)v[n++]=trim(strsep(&s,","));
        if(s)fail("too many route fields");
        if(expected>=0){
            if(n<2||n>3)fail("expected host:port,protocol[,uuid=@KEY]");
            endpoint(v[0],v[1],v[2],expected);
        }else{
            int offset=expected==-2;
            if(offset&&strcmp(v[0],"adsb"))fail("only adsb entries supported in ULTRAFEEDER_CONFIG");
            if(n-offset<3||n-offset>4)fail("expected host,port,protocol[,uuid=@KEY]");
            route(v[offset],v[offset+1],v[offset+2],v[offset+3],-1);
        }
    }
    free(copy);
}
static void listen_ports(int core){
    const char *bind=env("SKY_LISTEN_BIND","127.0.0.1");
    struct in_addr addr;
    if(inet_pton(AF_INET,bind,&addr)!=1)fail("invalid SKY_LISTEN_BIND");
    add("--net-bind-address=",bind);
    char *list=strdup(env("SKY_LISTEN",""));if(!list)fail("no memory");
    char *rest=list,*s;
    while((s=strsep(&rest,";"))){
        s=trim(s);if(!*s)continue;
        char *p=strchr(s,':');if(!p)fail("expected protocol:port");
        *p++=0;int number=port(p),i=0;
        if(!core&&number==port(env("SKY_PORT","18089")))fail("web/listener collision");
        for(int k=0;listeners[k].name;k++)if(listeners[k].number==number)fail("duplicate listen port");
        for(int k=0;k<nr;k++)if(routes[k].port==number&&
            (!strcmp(routes[k].host,bind)||!strcasecmp(routes[k].host,"localhost")||!strncmp(routes[k].host,"127.",4)))
            fail("connector points back to local listener");
        while(listeners[i].name&&strcmp(s,listeners[i].name))i++;
        if(!listeners[i].name||listeners[i].number)fail("unknown or duplicate listener");
        listeners[i].number=number;add(listeners[i].flag,p);
        if(strstr(s,"_in")){
            if(!strcmp(s,"sbs_in")&&number%10==6)fail("SBS input ports ending in 6 have implicit auxiliary listeners; choose another");
            char name[48];snprintf(name,sizeof name,"listen:%d",number);
            station(name,s);push=1;
            if(strcmp(s,"sbs_in"))raw_sources++;
            continue;
        }
        outputs++;
        if(!strcmp(s,"sbs_out")||!strcmp(s,"json_out")||!strcmp(s,"vrs_out"))sbs_outputs=1;
        if(!strncmp(s,"beast",5)||!strcmp(s,"raw_out"))needs_raw=1;
    }
    free(list);
}
static void configure(int core){
    const char *legacy=env("READSB_NET_CONNECTOR",""),*ultra=env("ULTRAFEEDER_CONFIG","");
    const char *target=env("SKY_TARGET",""),*sbs=env("SKY_SBS_OUT","");
    const char *out=env("SKY_OUTPUTS",""),*id=env("ADSBX_UUID","");
    if(*legacy||*ultra){
        if((*legacy&&*ultra)||*out||*target||*sbs||*env("SKY_INPUTS",""))
            fail("choose only one connector format");
        parse(*legacy?legacy:ultra,*legacy?-1:-2);
    }else{
        parse(env("SKY_INPUTS","192.168.11.179:30005,beast_in;192.168.11.227:30003,sbs_in"),1);
        if(getenv("SKY_OUTPUTS")){
            if(*target||*sbs)fail("SKY_OUTPUTS replaces SKY_TARGET and SKY_SBS_OUT");
            parse(out,0);
        }else{
            if(*target)endpoint(target,"beast_reduce_out",NULL,0);
            if(*id)endpoint(env("SKY_ADSBX","feed1.adsbexchange.com:30004"),"beast_reduce_plus_out","uuid=@ADSBX_UUID",0);
            if(*sbs)endpoint(sbs,"sbs_out",NULL,0);
        }
    }
    listen_ports(core);
    if(!nstations)fail("missing receiver");
    if(!raw_sources&&needs_raw)fail("SBS alone cannot feed Beast or raw");
    if(outputs&&(push||raw_sources>1||(sbs_outputs&&nstations>1))&&!flag("SKY_ALLOW_MIXED"))
        fail("multiple receivers: isolate by station or explicitly allow a merged feed with SKY_ALLOW_MIXED=1");
}
char *sky_identity(int i,const char *host,const char *p,const char *proto){
    if(i<0||i>=nr||strcmp(routes[i].host,host)||routes[i].port!=atoi(p)||strcmp(routes[i].proto,proto))
        fail("readsb connector order mismatch");
    return *routes[i].uuid?routes[i].uuid:NULL;
}
void sky_event(int i,int event,int n){
    if(i<0||i>=nr)return;
    Route *r=&routes[i];
    if(event==1){atomic_fetch_add(&r->connects,1);atomic_store(&r->up,1);}
    else if(event==0)atomic_store(&r->up,0);
    else if(event==2)atomic_fetch_add(&r->tx,n);
    else if(event==3)atomic_fetch_add(&r->rx,n);
}
static void route_report(int fd){
    dprintf(fd,"HTTP/1.0 200 OK\r\nCache-Control: no-store\r\nContent-Type: application/json\r\n\r\n{\"routes\":[");
    for(int i=0;i<nr;i++){
        Route *r=&routes[i];
        dprintf(fd,"%s{\"endpoint\":\"%s\",\"protocol\":\"%s\",\"direction\":\"%s\","
           "\"connected\":%s,\"connections\":%u,\"rx_bytes\":%llu,\"tx_bytes\":%llu,"
           "\"received\":null,\"credited\":null}",i?",":"",r->endpoint,r->proto,r->input?"in":"out",
           atomic_load(&r->up)?"true":"false",atomic_load(&r->connects),atomic_load(&r->rx),atomic_load(&r->tx));
    }
    dprintf(fd,"],\"listeners\":[");int first=1;
    for(int i=0;listeners[i].name;i++)if(listeners[i].number){
        dprintf(fd,"%s{\"protocol\":\"%s\",\"port\":%d}",first?"":",",listeners[i].name,listeners[i].number);first=0;
    }
    dprintf(fd,"]}");
}
static int sendall(int fd,const char *s,size_t n){
    while(n){ssize_t sent=send(fd,s,n,MSG_NOSIGNAL);if(sent<=0)return -1;s+=sent;n-=sent;}
    return 0;
}
static void handle(int c){
    char buf[8192]={0};size_t n=0;
    struct timeval tv={1,0};
    setsockopt(c,SOL_SOCKET,SO_RCVTIMEO,&tv,sizeof tv);
    setsockopt(c,SOL_SOCKET,SO_SNDTIMEO,&tv,sizeof tv);
    for(int tries=0;tries<8 && n<sizeof buf-1 && !strstr(buf,"\r\n\r\n");tries++){
        ssize_t r=read(c,buf+n,sizeof buf-1-n);if(r<=0)return;n+=r;
    }
    char path[64]={0};if(sscanf(buf,"GET %63s",path)!=1)return;
    if(!strcmp(path,"/routes.json")){route_report(c);return;}
    int html=!strcmp(path,"/")||!strcmp(path,"/index.html");
    int fd=-1;const char *data=NULL;
    if(html)data=page;
    else if(!strcmp(path,"/stations.json"))data=stations;
    else if(!strcmp(path,"/clients.json")||!strcmp(path,"/aircraft.json"))
        fd=open(path+1,O_RDONLY|O_NOFOLLOW);
    if(!data&&fd<0){dprintf(c,"HTTP/1.0 404 Not Found\r\n\r\n");return;}
    dprintf(c,"HTTP/1.0 200 OK\r\nCache-Control: no-store\r\nContent-Type: %s; charset=utf-8\r\nConnection: close\r\n\r\n",html?"text/html":"application/json");
    if(data){sendall(c,data,strlen(data));return;}
    ssize_t r;while((r=read(fd,buf,sizeof buf))>0)if(sendall(c,buf,r))break;
    close(fd);
}
static void *serve(void *unused){
    (void)unused;
    for(;;){int c=accept(server,NULL,NULL);if(c<0){if(errno!=EINTR)sleep(1);continue;}handle(c);close(c);}
    return NULL;
}
static void web(void){
    char dir[128];snprintf(dir,sizeof dir,"/dev/shm/skyfeed-%u-%d",(unsigned)getuid(),port(env("SKY_PORT","18089")));
    if(mkdir(dir,0700)&&errno!=EEXIST)fail("cannot create tmpfs directory");
    int d=open(dir,O_DIRECTORY|O_NOFOLLOW|O_RDONLY);struct stat st;
    if(d<0||fstat(d,&st)||st.st_uid!=getuid()||(st.st_mode&077)||flock(d,LOCK_EX|LOCK_NB)||fchdir(d))
        fail("tmpfs directory not private or already in use");
    unlink("clients.json");unlink("aircraft.json");
    struct sockaddr_in a={.sin_family=AF_INET,.sin_port=htons(port(env("SKY_PORT","18089")))};
    if(inet_pton(AF_INET,env("SKY_BIND","127.0.0.1"),&a.sin_addr)!=1)fail("invalid SKY_BIND");
    server=socket(AF_INET,SOCK_STREAM,0);int yes=1;
    setsockopt(server,SOL_SOCKET,SO_REUSEADDR,&yes,sizeof yes);
    if(bind(server,(void*)&a,sizeof a)||listen(server,16))fail("HTTP bind failed");
    pthread_t t;if(pthread_create(&t,NULL,serve,NULL))fail("HTTP thread failed");
    pthread_detach(t);
}
int __real_main(int,char**);
int __wrap_main(int argc,char **argv){
    if(argc==2&&!strcmp(argv[1],"--version"))return __real_main(argc,argv);
    int check=argc==2&&!strcmp(argv[1],"--check");
    if(argc!=1&&!check)fail("usage: skyfeed [--check | --version] (see README for environment)");
    const char *mode=env("SKY_MODE","lite");
    int core=!strcmp(mode,"core"),aio=!strcmp(mode,"aio");
    if(!core&&!aio&&strcmp(mode,"lite"))fail("choose core, lite or aio");
    const char *iq=env("SKY_IQ","");
    if(*iq&&(!aio||*iq!='/'))fail("SKY_IQ requires aio and an absolute UC8 path");
    add("",argv[0]);add("","--quiet");
    if(aio){
        add("","--net");
        if(*iq){
            add("","--device-type=ifile");add("--ifile=",iq);add("","--iformat=UC8");add("","--throttle");
            station("IQ-replay","UC8");
        }else{
            add("","--device-type=rtlsdr");add("--device=",env("SKY_DEVICE","0"));add("--gain=",env("SKY_GAIN","auto"));
            station("USB-RTL","RTL-SDR");
        }
    }else add("","--net-only");
    if(!core){
        struct in_addr ip;
        if(inet_pton(AF_INET,env("SKY_BIND","127.0.0.1"),&ip)!=1)fail("invalid web address");
        port(env("SKY_PORT","18089"));
    }
    if(!*iq){raw_sources=aio;configure(core);}
    else { add("","--net-bind-address=127.0.0.1"); if(flag("SKY_TEST_BEAST"))add("","--net-bo-port=39005"); }
    strcat(stations,"]");
    if(!core){add("","--write-json=.");add("","--devel=enableClientsJson");}
    if(check){for(int i=0;i<count;i++)puts(args[i]);return 0;}
    if(!core){signal(SIGPIPE,SIG_IGN);web();}
    return __real_main(count,args);
}
