#include <openssl/ssl.h>
#include <openssl/err.h>
// POSIX test harness for the same stream, HTTP, map data and forwarding code.
#include <stdio.h>
#include <stdlib.h>
#include <signal.h>
#include <math.h>
#include <string.h>
#include <unistd.h>
#include <errno.h>
#include <fcntl.h>
#include <time.h>
#include <sys/socket.h>
#include <arpa/inet.h>
typedef unsigned char u8;
typedef socklen_t Len;
typedef unsigned short u16;
typedef unsigned u32;
typedef unsigned long long u64;
typedef int S;
static u64 ticks(void){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec*1000ULL+t.tv_nsec/1000000;}
static double utc(void){struct timespec t;clock_gettime(CLOCK_REALTIME,&t);return t.tv_sec+t.tv_nsec/1e9;}
#define closesocket close
#include "network.h"
int main(int argc,char **argv){
 if(argc!=6)return 1;
 signal(SIGPIPE,SIG_IGN);
 defaults();
 for(int i=0;i<2;i++){ memset(cfg.rx[i].host,0,HOST);strcpy(cfg.rx[i].host,"127.0.0.1");cfg.rx[i].port=atoi(argv[i+1]);cfg.rx[i].relay=atoi(argv[i+3]);}
 httpPort=atoi(argv[5]);if(setup()!=1)return 2;
 while(!finished){tick();usleep(12000);}
}
