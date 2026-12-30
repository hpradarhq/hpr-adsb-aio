#include <assert.h>
#include <stdio.h>
#include <string.h>
#include "compose_diag.h"
int main(void){
 const char *example[][2]={
  {"error during connect: open //./pipe/docker_engine", "engine_offline"},
  {"denied: ghcr.io","registry_denied"},
  {"could not pull: dial tcp no such host","registry_network"},
  {"ports are not available: 127.0.0.1:18754","port_busy"},
  {"no matching manifest for windows/amd64","platform_mismatch"},
  {"yaml: invalid interpolation","compose_config"},
  {"unknown command: compose","compose_missing"},
  {"docker: access is denied","permission_denied"},
  {"example-secret-only","compose_failed"}
 };
 for(size_t i=0;i<sizeof(example)/sizeof(*example);i++)
   assert(!strcmp(diagnoseCompose(example[i][0]),example[i][1]));
 puts("PASS Compose classifications and non-disclosure of raw output");
}
