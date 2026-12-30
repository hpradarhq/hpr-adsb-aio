// Return allow-listed diagnostics only. Never send raw CLI output to the HMI.
static const char*diagnoseCompose(const char*s){
 if(strstr(s,"port is already allocated")||strstr(s,"ports are not available")||strstr(s,"address already in use")||strstr(s,"only one usage"))return "port_busy";
 if(strstr(s,"unknown command")||strstr(s,"is not a docker command")||strstr(s,"not a docker command"))return "compose_missing";
 if(strstr(s,"context")&&strstr(s,"context not found"))return "context_missing";
 if(strstr(s,"permission denied")||strstr(s,"access is denied")||strstr(s,"elevated privileges"))return "permission_denied";
 if(strstr(s,"daemon is not running")||strstr(s,"cannot connect to the docker daemon")||strstr(s,"error during connect")||strstr(s,"failed to connect to the docker api")||strstr(s,"open //./pipe/")||strstr(s,"docker desktop is unable to start"))return "engine_offline";
 if(strstr(s,"no matching manifest")||strstr(s,"operating system is not supported")||strstr(s,"no match for platform"))return "platform_mismatch";
 if(strstr(s,"unauthorized")||strstr(s,"denied")||strstr(s,"forbidden")||strstr(s,"authentication required"))return "registry_denied";
 if(strstr(s,"too many requests")||strstr(s,"toomanyrequests"))return "registry_limit";
 if(strstr(s,"no space left"))return "disk_full";
 if(strstr(s,"no such host")||strstr(s,"dial tcp")||strstr(s,"i/o timeout")||strstr(s,"tls handshake timeout")||strstr(s,"x509:"))return "registry_network";
 if(strstr(s,"failed to resolve reference")||strstr(s,"manifest unknown")||strstr(s,"pull access"))return "image_pull";
 if(strstr(s,"yaml:")||strstr(s,"validating ")||strstr(s,"invalid compose")||strstr(s,"invalid interpolation")||strstr(s,"empty compose")||strstr(s,"unknown flag"))return "compose_config";
 if(strstr(s,"conflict")||strstr(s,"already in use"))return "container_conflict";
 return "compose_failed";
}
