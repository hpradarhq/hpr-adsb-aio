import socket, subprocess, json, time, urllib.request
from contextlib import ExitStack
from pathlib import Path
host='127.0.0.1'
def server(ctx):
    s=ctx.enter_context(socket.create_server((host,0)));s.settimeout(3);return s
