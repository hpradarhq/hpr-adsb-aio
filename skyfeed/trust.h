// SPDX-License-Identifier: GPL-3.0-or-later
// This trust store is temporary and is never installed into Windows.
#include "out/root.h"
typedef struct {u32 encoding;u8*der;u32 length;H info,store;} Certificate;
typedef struct {u32 size;H root,trust,other;u32 count;H extra;u32 flags,timeout,max,cycle;H exclusive,people;u32 options;} EngineOptions;
typedef struct {u32 size;struct {u32 type;struct {u32 n;const char**oids;} usage;} purpose;} ChainOptions;
typedef struct {u32 size,type,checks;W name;} ServerOptions;
typedef struct {u32 size,flags;ServerOptions*server;} PolicyOptions;
typedef struct {u32 size,error;int chain,element;H extra;} PolicyResult;
_Static_assert(sizeof(EngineOptions)==88&&sizeof(ChainOptions)==32&&sizeof(Certificate)==40&&sizeof(ServerOptions)==24&&sizeof(PolicyOptions)==16&&sizeof(PolicyResult)==24,"Win64 certificate API");
extern H CertOpenStore(H,u32,H,u32,H);
extern int CertCloseStore(H,u32),CertAddEncodedCertificateToStore(H,u32,const u8*,u32,u32,H);
extern int CertCreateCertificateChainEngine(EngineOptions*,H*),CertGetCertificateChain(H,Certificate*,H,H,ChainOptions*,u32,H,H*);
extern int CertVerifyCertificateChainPolicy(H,H,PolicyOptions*,PolicyResult*),CertFreeCertificateContext(Certificate*);
extern void CertFreeCertificateChain(H),CertFreeCertificateChainEngine(H);
static int verifyFlightAware(Cred*session){
 Certificate*leaf=NULL;
 H roots=NULL,engine=NULL,chain=NULL;
 int err=QueryContextAttributesW(session,0x53,&leaf);
 if(err||!leaf)return err?err:-101;
 EngineOptions opt={0};opt.size=sizeof opt;
 const char*usage="1.3.6.1.5.5.7.3.1"; // serverAuth
 ChainOptions req={0};req.size=sizeof req;req.purpose.usage.n=1;req.purpose.usage.oids=&usage;
 ServerOptions server={sizeof server,2,0,u"piaware.flightaware.com"};
 PolicyOptions policy={sizeof policy,0,&server};
 PolicyResult status={0};status.size=sizeof status;
 roots=CertOpenStore((H)2,0,NULL,0x2000,NULL);
 opt.exclusive=roots;
 if(!roots||!CertAddEncodedCertificateToStore(roots,1,flightRoot,sizeof flightRoot,1,NULL)
    ||!CertCreateCertificateChainEngine(&opt,&engine)
    ||!CertGetCertificateChain(engine,leaf,NULL,leaf->store,&req,4,NULL,&chain)
    ||!CertVerifyCertificateChainPolicy((H)4,chain,&policy,&status)){
    err=(int)GetLastError();if(!err)err=-102;
 }else err=(int)status.error;
 if(chain)CertFreeCertificateChain(chain);
 if(engine)CertFreeCertificateChainEngine(engine);
 if(roots)CertCloseStore(roots,0);
 CertFreeCertificateContext(leaf);
 return err;
}
