"""Read-only MCP stdio bridge. Run with Python 3 and optional local port."""
import json, sys
from http.client import HTTPConnection

port = int(sys.argv[1]) if len(sys.argv) > 1 else 18089
if not 18089 <= port <= 18098:
    raise SystemExit("Expected dashboard port 18089..18098")
tools = {"skyfeed_telemetry": ("telemetry", "Read CPU, RAM, input and output rates, counters, status and AirNav adapter."),
         "skyfeed_aircraft": ("aircraft", "List up to 100 recently seen aircraft, including callsign and position when available.")}
versions = ("2025-11-25","2025-06-18","2025-03-26","2024-11-05")
def call(name):
    conn = HTTPConnection("127.0.0.1",port,timeout=3)
    try:
        conn.request("GET","/"+tools[name][0]+".json")
        r=conn.getresponse()
        if r.status != 200: raise ValueError()
        data=json.loads(r.read(524288))
        if name=="skyfeed_aircraft":
            data["total"]=len(data["aircraft"])
            data["aircraft"]=sorted(data["aircraft"],key=lambda a:a["seen"])[:100]
        else:
            for item in data["routes"]: item.pop("first_hex",None)
        return {"content":[{"type":"text","text":json.dumps(data,separators=(",",":"))}]}
    except Exception:
        return {"isError":True,"content":[{"type":"text","text":"Skyfeed JSON unavailable on local port "+str(port)}]}
    finally:conn.close()
def reply(m):
    if not isinstance(m,dict) or m.get("jsonrpc")!="2.0":return {"error":{"code":-32600,"message":"Invalid request"}}
    if "id" not in m:return None
    p=m.get("params") or {}
    if not isinstance(p,dict):return {"error":{"code":-32602,"message":"Invalid params"}}
    method=m.get("method")
    if method=="initialize":
        v=p.get("protocolVersion")
        result={"protocolVersion":v if v in versions else versions[0],"serverInfo":{"name":"skyfeed","version":"3.0.0"},"capabilities":{"tools":{"listChanged":False}}}
    elif method=="ping":result={}
    elif method=="tools/list":
        result={"tools":[{"name":k,"description":v[1],"inputSchema":{"type":"object","properties":{},"additionalProperties":False},"annotations":{"readOnlyHint":True}} for k,v in tools.items()]}
    elif method=="tools/call":
        name=p.get("name")
        if not isinstance(name,str) or name not in tools or p.get("arguments",{})!={}:return {"error":{"code":-32602,"message":"Unknown tool or arguments"}}
        result=call(name)
    else:return {"error":{"code":-32601,"message":"Method not found"}}
    return {"result":result}
for line in sys.stdin.buffer:
    try:
        m=json.loads(line);answer=reply(m)
        if answer is None:continue
        ident=m.get("id") if isinstance(m,dict) else None
    except ValueError:
        ident=None;answer={"error":{"code":-32700,"message":"Parse error"}}
    print(json.dumps({"jsonrpc":"2.0","id":ident,**answer}),flush=True)
