// SPDX-License-Identifier: GPL-3.0-or-later
// Memory transport. All outbound TLS records go through the bounded FA queue.
static int wire(const void*p,int n){
 if(n<0||n>QUEUE-fa.pending)return -1;
 memcpy(fa.queue+fa.pending,p,n);memset(fa.payload+fa.pending,0,n);fa.pending+=n;return 1;
}
#ifdef WINDOWS
typedef struct {S a,b;} Cred;
typedef struct {u32 n,type;void*p;} SecBuf;
typedef struct {u32 version,count;SecBuf*buf;} SecDesc;
extern int AcquireCredentialsHandleW(H,W,u32,H,H,H,H,Cred*,u64*);
extern int FreeCredentialsHandle(Cred*),DeleteSecurityContext(Cred*),FreeContextBuffer(H);
extern int InitializeSecurityContextW(Cred*,Cred*,W,u32,u32,u32,SecDesc*,u32,Cred*,SecDesc*,u32*,u64*);
extern int QueryContextAttributesW(Cred*,u32,H),EncryptMessage(Cred*,u32,SecDesc*,u32),DecryptMessage(Cred*,SecDesc*,u32,u32*);
static struct {
 Cred client,session;int got,have,used,ready;
 u32 sizes[5];u8 in[65536],out[20000];
} tls;
static void tlsFree(void){
 if(tls.have)DeleteSecurityContext(&tls.session);
 if(tls.got)FreeCredentialsHandle(&tls.client);
 memset(&tls,0,sizeof tls);
}
#include "trust.h"
static int tlsStart(void){
 struct {u32 version,count;H certs,store;u32 maps;H mappers;u32 life,flags,num;H params;} opt={0};
 _Static_assert(sizeof(opt)==64,"SCH_CREDENTIALS");
 opt.version=5;opt.flags=0x10|0x08; // no client credentials, verify via application-scoped SSL chain policy below
 u64 expiry;
 int e=AcquireCredentialsHandleW(NULL,u"Microsoft Unified Security Protocol Provider",2,NULL,&opt,NULL,NULL,&tls.client,&expiry);
 if(e){fa.error=e;return -1;}
 tls.got=1;return 1;
}
// No client identity in the credential handle. Schannel may ask again
// when the peer sends CertificateRequest. Re-submit the same token once.
#define SKY_SUPPLIED_CREDS 0x80u
#define SKY_NEED_CERT 0x00090320
static int handshake(void){
 static u8 token[sizeof tls.in];
 memcpy(token,tls.in,tls.used);
 SecBuf in[2]={{tls.used,2,token},{0}},out={0,2,NULL};
 SecDesc input={0,2,in},output={0,1,&out};
 u32 attr=0;u64 expiry;
 int e=InitializeSecurityContextW(&tls.client,tls.have?&tls.session:NULL,u"piaware.flightaware.com",
    0x80000|0x8000|0x100|0x10|0x4|0x8|(af.certRequested?SKY_SUPPLIED_CREDS:0),0,0x10,tls.have?&input:NULL,0,&tls.session,&output,&attr,&expiry);
 if(e==SKY_NEED_CERT){
   if(out.p)FreeContextBuffer(out.p);
   if(af.certRequested||!tls.have||!tls.used){fa.error=e;return -1;}
   af.certRequested=1;
   return 1;
 }
 int ok=1;
 if(out.p){if(out.n)ok=wire(out.p,out.n);FreeContextBuffer(out.p);}
 if(e==(int)0x80090318)return 0;
 if(e&&e!=0x90312){fa.error=e;return -1;}
 tls.have=1;if(ok<0)return -1;
 int extra=in[1].type==5?(int)in[1].n:0;
 if(extra<0||extra>tls.used)return -1;
 memmove(tls.in,tls.in+tls.used-extra,extra);tls.used=extra;
 if(!e){
   u32 ci[7];
   if(QueryContextAttributesW(&tls.session,90,ci)||!(ci[0]&0x2000)){fa.error=-13;return -1;}
   if(QueryContextAttributesW(&tls.session,4,tls.sizes))return -1;
   e=verifyFlightAware(&tls.session);
   if(e){fa.error=e;return -1;}
   af.verified=1;tls.ready=1;
 }
 return 1;
}
static int tlsWrite(const char*p,int n){
 u32 head=tls.sizes[0],tail=tls.sizes[1];
 if(n<0||(u32)n>tls.sizes[2]||head+tail+n>sizeof tls.out)return -1;
 memcpy(tls.out+head,p,n);
 SecBuf b[4]={{head,7,tls.out},{n,1,tls.out+head},{tail,6,tls.out+head+n},{0}};
 SecDesc d={0,4,b};
 int e=EncryptMessage(&tls.session,0,&d,0);if(e){fa.error=e;return -1;}
 for(int i=0;i<3;i++)if(wire(b[i].p,b[i].n)<0)return -1;
 return 1;
}
static int tlsInput(const char*p,int n){
 if(n>(int)sizeof tls.in-tls.used)return -1;
 memcpy(tls.in+tls.used,p,n);tls.used+=n;
 for(int j=0;j<32;j++){
   if(!tls.ready){
     if(tls.have&&!tls.used)break;
     int v=handshake();if(v<=0)return v;
     continue;
   }
   if(!tls.used)break;
   SecBuf b[4]={{tls.used,1,tls.in},{0},{0},{0}};SecDesc d={0,4,b};
   int e=DecryptMessage(&tls.session,&d,0,NULL);
   if(e==(int)0x80090318)return 0;
   if(e&&e!=0x90321){fa.error=e;return -1;}
   int extra=0;
   for(int k=0;k<4;k++){
     if(b[k].type==1&&b[k].n&&!readFA(b[k].p,b[k].n))return -1;
     if(b[k].type==5)extra=b[k].n;
   }
   if(extra<0||extra>tls.used)return -1;
   memmove(tls.in,tls.in+tls.used-extra,extra);tls.used=extra;
   if(e){tls.ready=0;af.verified=0;}
 }
 return 1;
}
#else
// Test harness uses OpenSSL on loopback only, with an explicit test CA.
#include <openssl/ssl.h>
#include <openssl/err.h>
static struct {SSL_CTX*ctx;SSL*s;int ready;} tls;
static void tlsFree(void){SSL_free(tls.s);SSL_CTX_free(tls.ctx);memset(&tls,0,sizeof tls);}
static int tlsStart(void){
 const char*ca=getenv("SKY_FA_CA");
 tls.ctx=SSL_CTX_new(TLS_client_method());
 if(!tls.ctx||!ca||!SSL_CTX_load_verify_locations(tls.ctx,ca,NULL))return -1;
 SSL_CTX_set_min_proto_version(tls.ctx,TLS1_3_VERSION);
 SSL_CTX_set_verify(tls.ctx,SSL_VERIFY_PEER,NULL);
 tls.s=SSL_new(tls.ctx);if(!tls.s||!SSL_set1_host(tls.s,"piaware.flightaware.com"))return -1;
 SSL_set_tlsext_host_name(tls.s,"piaware.flightaware.com");
 SSL_set_bio(tls.s,BIO_new(BIO_s_mem()),BIO_new(BIO_s_mem()));SSL_set_connect_state(tls.s);return 1;
}
static int drainFA(void){
 char b[4096];int n;
 while((n=BIO_read(SSL_get_wbio(tls.s),b,sizeof b))>0)if(wire(b,n)<0)return -1;
 return 1;
}
static int tlsWrite(const char*p,int n){return SSL_write(tls.s,p,n)==n?drainFA():-1;}
static int tlsInput(const char*p,int n){
 if(n&&BIO_write(SSL_get_rbio(tls.s),p,n)!=n)return -1;
 char b[4096];
 for(;;){
   ERR_clear_error();
   int v=tls.ready?SSL_read(tls.s,b,sizeof b):SSL_do_handshake(tls.s);
   if(v<=0){int e=SSL_get_error(tls.s,v);if(e!=SSL_ERROR_WANT_READ&&e!=SSL_ERROR_WANT_WRITE){fa.error=e;return -1;}break;}
   if(!tls.ready){tls.ready=1;af.verified=1;}else if(!readFA(b,v))return -1;
 }
 return drainFA();
}
#endif
