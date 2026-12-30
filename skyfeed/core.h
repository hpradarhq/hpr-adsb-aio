// SPDX-License-Identifier: GPL-3.0-or-later
#define MAXAC 1024
#define NEVER 0
#define HTTP_SIZE 524288
typedef struct {
 unsigned hex; u64 last,fix,altT,flightT,velT,rssiT,cprt[2];
 double lat,lon,gs,track,rssi;
 int category;int alt,la[2],lo[2];char flight[12];
} Plane;
static Plane planes[MAXAC];
static int currentSource,cprSource[MAXAC];
static u64 now;
static unsigned frames,good,invalid;
static Plane *findPlane(Plane*table,unsigned id){
  int oldest=0;
  for(int i=0;i<MAXAC;i++){
    if(table[i].hex==id){oldest=i;break;}
    if(!table[i].hex){oldest=i;break;}
    if(table[i].last<table[oldest].last)oldest=i;
  }
  Plane *a=&table[oldest];
  if(a->hex!=id||now-a->last>60000){memset(a,0,sizeof *a);a->hex=id;}
  a->last=now;
  return a;
}
static Plane *aircraft(unsigned id){good++;return findPlane(planes,id);}
static int valid(u64 t){return t&&now-t<=60000;}
static void flight(Plane*a,const char*s){
  int n=0;
  for(;*s&&n<8;s++)if((*s>='A'&&*s<='Z')||(*s>='a'&&*s<='z')||(*s>='0'&&*s<='9')||*s=='-')a->flight[n++]=*s;
  a->flight[n]=0;if(n)a->flightT=now;
}
static int number(const char*s){
  if(*s=='-')s++;
  int digits=0,dot=0;
  for(;*s;s++){
    if(*s=='.'&&!dot){dot=1;continue;}
    if(*s<'0'||*s>'9'||++digits>10)return 0;
  }
  return digits>0;
}
static void sbs(char*s){
 char *v[22];int n=1;v[0]=s;
 for(;*s;s++)if(*s==','){*s=0;if(n<22)v[n++]=s+1;}
 if(n<10||strcmp(v[0],"MSG")||strlen(v[4])!=6)return;
 while(n<22)v[n++]=s;
 unsigned id=0;
 for(int i=0;i<6;i++){
   int c=v[4][i],d=c>='0'&&c<='9'?c-'0':((c|32)>='a'&&(c|32)<='f'?(c|32)-'a'+10:-1);
   if(d<0)return;
   id=id*16+d;
 }
 if(!id||id==0xffffff)return;
 frames++;
 Plane*a=aircraft(id);
 if(*v[10])flight(a,v[10]);
 if(number(v[11])){double alt=atof(v[11]);if(alt>=-2000&&alt<=130000){a->alt=(int)alt;a->altT=now;}}
 if(number(v[12])&&number(v[13])){
    double gs=atof(v[12]),tr=atof(v[13]);
    if(gs>=0&&gs<4000&&tr>=0&&tr<=360){a->gs=gs;a->track=tr;a->velT=now;}
 }
 if(number(v[14])&&number(v[15])){
   double lat=atof(v[14]),lon=atof(v[15]);
   if(lat>=-90&&lat<=90&&lon>=-180&&lon<=180){a->lat=lat;a->lon=lon;a->fix=now;}
 }
}
#define PI 3.141592653589793
static int nl(double lat){
 if(lat<0)lat=-lat;
 if(lat>=87)return lat==87?2:1;
 if(lat<0.000001)return 59;
 double c=cos(lat*PI/180.0);
 return (int)floor(2*PI/acos(1-(1-cos(PI/30))/(c*c)));
}
static int posmod(int x,int m){return ((x%m)+m)%m;}
static void position(Plane*a,int odd,int lat,int lon){
 a->la[odd]=lat;a->lo[odd]=lon;a->cprt[odd]=now;
 if(!a->cprt[!odd]||now-a->cprt[!odd]>10000)return;
 double divisor=131072.0;
 int j=(int)floor((59*a->la[0]-60*a->la[1])/divisor+0.5);
 double lr[2];
 for(int p=0;p<2;p++){
   lr[p]=(360.0/(60-p))*(posmod(j,60-p)+a->la[p]/divisor);
   if(lr[p]>=270)lr[p]-=360;
   if(lr[p]<-90||lr[p]>90)return;
 }
 int zones=nl(lr[0]);if(zones!=nl(lr[1]))return;
 int m=(int)floor(((zones-1)*a->lo[0]-zones*a->lo[1])/divisor+0.5);
 int ni=zones-odd;if(ni<1)ni=1;
 double x=360.0*(posmod(m,ni)+lon/divisor)/ni;
 a->lat=lr[odd];a->lon=x>180?x-360:x;a->fix=now;
}
static int crcok(const u8*m){
 unsigned r=0;
 for(int i=0;i<14;i++){r^=(unsigned)m[i]<<16;for(int j=0;j<8;j++)r=(r<<1)^((r&0x800000)?0x1fff409:0);}
 return !r;
}
static void nativeFrame(int source,int id,const u8*b);
static void decodePlane(Plane*a,const u8*b){
 const u8*m=b+7;
 if(b[6]){a->rssi=20*log10(b[6]/255.0);a->rssiT=now;}
 int tc=m[4]>>3;
 if(tc>=1&&tc<=4){
   a->category=(14-tc)*16+(m[4]&7);
   char call[9];
   for(int k=0;k<8;k++){
     int bit=k*6,off=5+bit/8;
     int code=(((int)m[off]<<8|m[off+1])>>(10-bit%8))&63;
     call[k]=code>=1&&code<=26?'A'+code-1:(code>=48&&code<=57?code:' ');
   }
   call[8]=0;flight(a,call);
 }else if((tc>=9&&tc<=18)||(tc>=20&&tc<=22)){
   int ac=(m[5]<<4)|(m[6]>>4);
   if(tc<=18&&(ac&16)){a->alt=(((ac>>5)<<4)|(ac&15))*25-1000;a->altT=now;}
   position(a,(m[6]>>2)&1,((m[6]&3)<<15)|(m[7]<<7)|(m[8]>>1),((m[8]&1)<<16)|(m[9]<<8)|m[10]);
 }else if(tc==19&&((m[4]&7)==1||(m[4]&7)==2)){
   int x=((m[5]&3)<<8)|m[6], y=((m[7]&127)<<3)|(m[8]>>5);
   if(!x||!y)return;
   x=(x-1)*(m[5]&4?-1:1);y=(y-1)*(m[7]&128?-1:1);
   a->gs=sqrt((double)x*x+(double)y*y)*((m[4]&7)==2?4:1);
   a->track=atan2((double)x,(double)y)*180/PI;
   if(a->track<0)a->track+=360;
   a->velT=now;
 }
}
static void beast(const u8*b,int blocked){
 const u8 *m=b+7;
 if((m[0]>>3)!=17)return;
 if(!crcok(m)){invalid++;return;}
 int id=(m[1]<<16)|(m[2]<<8)|m[3];if(!id||id==0xffffff)return;
 Plane*a=aircraft(id);
 if(cprSource[a-planes]!=currentSource){a->cprt[0]=a->cprt[1]=0;cprSource[a-planes]=currentSource;}
 decodePlane(a,b);
 if(!blocked)nativeFrame(currentSource,id,b);
}
typedef struct{u8 bytes[24];int size,need,esc;} BeastReader;
#define N 8
typedef struct {BeastReader reader;char text[2050];int length,skip;} Parser;
static Parser parsers[N];
static void distribute(int id,const char*data,int n);



static void feed(int id,int channel,const char *buf,int n){
 Parser *p=parsers+id;
 BeastReader br=p->reader;
 int llen=p->length,discard=p->skip;
 char *line=p->text;
 currentSource=id;
 for(int i=0;i<n;i++){
  u8 v=(u8)buf[i];
  if(channel){
    if(v==10||v==13){line[llen]=0;if(llen&&!discard){
      if(llen>=4&&!strncmp(line,"MSG,",4)){
        line[llen]=13;line[llen+1]=10;distribute(id,line,llen+2);line[llen]=0;
      }
      sbs(line);
    }llen=discard=0;}
    else {if(llen<2047&&v>=32&&v<127)line[llen++]=(char)v;else discard=1;}
    continue;
  }
  if(br.esc){
    br.esc=0;
    if(v!=26){br.size=0;br.need=v=='3'?21:v=='2'?14:v=='1'?9:0;continue;}
  }else if(v==26){br.esc=1;continue;}
  if(br.need&&br.size<br.need){
   br.bytes[br.size++]=v;
   if(br.size==br.need){

     if(br.need!=9){
       frames++;
       u8 *b=br.bytes;
       int blocked=b[0]==255&&!b[1]&&b[2]==77&&b[3]==76&&b[4]==65&&(b[5]==84||b[5]==85||b[5]==96);
       if(br.need==21)beast(b,blocked);
       if(!blocked){
         char pkt[44]={26,br.need==21?'3':'2'};int z=2;
         for(int j=0;j<br.need;j++){pkt[z++]=b[j];if(b[j]==26)pkt[z++]=26;}
         distribute(id,pkt,z);
       }
     }
     br.size=br.need=0;
   }
  }
 }
 p->reader=br;p->length=llen;p->skip=discard;
}
static int snapshot(char *d,double unixTime){
 int n=sprintf(d,"{\"now\":%.3f,\"messages\":%u,\"decoded\":%u,\"crc_errors\":%u,\"aircraft\":[",unixTime,frames,good,invalid),k=0;
 for(int i=0;i<MAXAC;i++){
   Plane*a=&planes[i];if(!a->hex||!valid(a->last))continue;
   n+=sprintf(d+n,"%s{\"hex\":\"%06X\",\"seen\":%.1f",k++?",":"",a->hex,(now-a->last)/1000.0);
   if(valid(a->altT))n+=sprintf(d+n,",\"alt_baro\":%d",a->alt);
   if(a->category)n+=sprintf(d+n,",\"category\":\"%02X\"",(unsigned)a->category);
   if(valid(a->flightT))n+=sprintf(d+n,",\"flight\":\"%s\"",a->flight);
   if(valid(a->velT))n+=sprintf(d+n,",\"gs\":%.1f,\"track\":%.1f",a->gs,a->track);
   if(valid(a->fix))n+=sprintf(d+n,",\"lat\":%.6f,\"lon\":%.6f,\"seen_pos\":%.1f",a->lat,a->lon,(now-a->fix)/1000.0);
   if(valid(a->rssiT))n+=sprintf(d+n,",\"rssi\":%.1f",a->rssi);
   n+=sprintf(d+n,"}");
 }
 return n+sprintf(d+n,"]}");
}
