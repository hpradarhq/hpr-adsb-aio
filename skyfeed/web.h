// SPDX-License-Identifier: GPL-3.0-or-later
static char*header(char*s,const char*name){
 int size=strlen(name);char*found=NULL;
 while((s=strstr(s,"\r\n"))){
   s+=2;if(!*s)break;
   int i=0;
   while(i<size&&s[i]&&(s[i]|32)==(name[i]|32))i++;
   if(i!=size||s[i]!=':')continue;
   if(found)return NULL;
   found=s+i+1;while(*found==' '||*found==9)found++;
 }
 return found;
}
static int matches(char*h,const char*v){
 int n=strlen(v);
 return h&&!strncmp(h,v,n)&&(h[n]==13||!h[n]);
}
static int respond(Query*q){
 int k=recv(q->fd,q->request+q->used,8191-q->used,0);
 if(k<=0){if(!k||!again())closefd(&q->fd);return 0;}
 q->used+=k;char*r=q->request;r[q->used]=0;
 char*end=strstr(r,"\r\n\r\n");
 if(!end){if(q->used>=8191)closefd(&q->fd);return 0;}
 *end=0;
 char address[64];sprintf(address,"http://127.0.0.1:%d",httpPort);
 int allowed=matches(header(r,"host"),address+7),gz=0,size=-1; const char*mime="application/json";q->offset=-1;
 char*body=q->data+512;
 if(allowed&&!strncmp(r,"GET ",4)){
   char path[48]={0};int i=0;
   for(;i<47&&r[i+4]!=' '&&r[i+4];i++)path[i]=r[i+4];
   if(i<47&&r[i+4]==' '){
     size=asset(!strcmp(path,"/")?"/index.html":path,&q->offset,&mime,&gz);
     if(size<0)size=json(body,path);
   }
 }else if(allowed&&!strncmp(r,"POST /flightaware/reason ",sizeof("POST /flightaware/reason ")-1)
          &&matches(header(r,"origin"),address)&&matches(header(r,"x-skyfeed"),"R9.4")
          &&!header(r,"transfer-encoding")&&matches(header(r,"content-length"),"0")
          &&end+4==r+q->used&&faDetailActive()){
   mime="text/plain; charset=utf-8";
   q->privateReply=1;size=sprintf(body,"%s",af.detail);
 }else if(allowed&&!strncmp(r,"POST /apply ",12)&&matches(header(r,"origin"),address)&&matches(header(r,"x-skyfeed"),"R3")&&!header(r,"transfer-encoding")){
   char*cl=header(r,"content-length"),str[6]={0};int i=0;
   if(cl)while(i<5&&cl[i]>='0'&&cl[i]<='9'){str[i]=cl[i];i++;}
   int want=cl&&(cl[i]==13||!cl[i])?num(str,6144):-1;
   int got=q->used-(int)(end+4-r);
   if(want>got&&q->used<8191){*end=13;return 0;}
   if(want==got&&want>0&&(int)strlen(end+4)==want){
     const char*err=parseConfig(end+4);
     if(!err){
       if(saveDisk(&candidate))applyConfig(&candidate,0);else err="save";
     }
     memset(&candidate,0,sizeof candidate);
     size=sprintf(body,"{\"ok\":%s,\"error\":\"%s\"}",err?"false":"true",err?err:"");
   }
 }
 memset(r,0,q->used);
 int ok=size>=0;if(!ok)size=0;
 int len=sprintf(q->data,"HTTP/1.0 %s\r\nContent-Type: %s\r\n%sCache-Control: no-store\r\nReferrer-Policy: strict-origin-when-cross-origin\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: SAMEORIGIN\r\nCross-Origin-Resource-Policy: same-origin\r\nConnection: close\r\nContent-Length: %d\r\n\r\n",ok?"200 OK":"404 Not Found",mime,gz?"Content-Encoding: gzip\r\n":"",size);
 if(q->offset<0){memmove(q->data+len,body,size);}q->headerSize=len;q->length=len+size;return 1;
}
