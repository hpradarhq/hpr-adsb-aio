// SPDX-License-Identifier: GPL-3.0-or-later
// Deterministic SSPI test doubles. Only this test executable links these.
#define WINDOWS 1
#include "api.h"
#include <assert.h>
#define QUEUE 32768
static struct {int pending,error;char queue[QUEUE],payload[QUEUE];} fa;
static struct {int certRequested,verified;} af;
static int readFA(const char*p,int n){assert(0);return 0;}
#include "secure.h"
static int calls,releases,repeated,policyError,verified;
static Certificate leaf;
static char tmp[4];
int InitializeSecurityContextW(Cred*c,Cred*s,W host,u32 flags,u32 zero,u32 repr,SecDesc*input,u32 reserved,Cred*session,SecDesc*output,u32*attrs,u64*expiry){
 calls++;
 if(calls==1){assert(!s&&!input);return 0x90312;}
 assert(s&&input&&input->buf[0].n==4&&!memcmp(input->buf[0].p,"abcd",4));
 if(calls==2){
   assert(!(flags&0x80));
   memset(input->buf[0].p,0,4);
   output->buf[0].p=tmp;output->buf[0].n=4;
   return 590624;
 }
 assert(calls==3&&(flags&0x80));
 return repeated?590624:0;
}
int FreeContextBuffer(H p){assert(p==tmp);releases++;return 0;}
int QueryContextAttributesW(Cred*c,u32 kind,H p){
 if(kind==90)*(u32*)p=0x2000;
 else if(kind==0x53)*(Certificate**)p=&leaf;
 else assert(kind==4);
 return 0;
}
int DecryptMessage(Cred*c,SecDesc*d,u32 n,u32*p){assert(0);return -1;}
u32 GetLastError(void){return 1;}
H CertOpenStore(H a,u32 b,H c,u32 d,H e){return &leaf;}
int CertAddEncodedCertificateToStore(H s,u32 a,const u8*b,u32 n,u32 d,H e){assert(b==flightRoot);return 1;}
int CertCreateCertificateChainEngine(EngineOptions*o,H*p){assert(o->exclusive==&leaf);*p=&leaf;return 1;}
int CertGetCertificateChain(H a,Certificate*b,H c,H d,ChainOptions*opts,u32 flags,H e,H*chain){
 assert(!strcmp(*opts->purpose.usage.oids,"1.3.6.1.5.5.7.3.1"));*chain=&leaf;return 1;
}
int CertVerifyCertificateChainPolicy(H policy,H chain,PolicyOptions*o,PolicyResult*r){
 assert(policy==(H)4&&!o->flags&&!o->server->checks&&o->server->type==2);
 assert(!memcmp(o->server->name,u"piaware.flightaware.com",sizeof(u"piaware.flightaware.com")));
 verified++;r->error=policyError;return 1;
}
void CertFreeCertificateChain(H a){}
void CertFreeCertificateChainEngine(H a){}
int CertFreeCertificateContext(Certificate*a){return 1;}
int CertCloseStore(H a,u32 b){return 1;}
int main(void){
 for(int mode=0;mode<3;mode++){
   calls=releases=verified=0;repeated=mode==1;policyError=mode==2?(int)0x800b010f:0;
   memset(&tls,0,sizeof tls);memset(&af,0,sizeof af);memset(&fa,0,sizeof fa);
   assert(tlsInput("",0)==1);
   int result=tlsInput("abcd",4);
   assert(calls==3&&releases==1&&af.certRequested&&fa.pending==0);
   assert(verified==!repeated);
   if(mode==0)assert(result==1&&tls.ready&&af.verified);
   else assert(result<0&&!tls.ready&&!af.verified&&fa.error==(repeated?590624:policyError));
 }
 return 0;
}
