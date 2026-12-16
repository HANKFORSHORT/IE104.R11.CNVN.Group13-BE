#!/bin/sh
set -e

tailscaled --tun=userspace-networking --state=mem: &
sleep 3
tailscale up --authkey="$TS_AUTHKEY" --hostname=render-backend

socat TCP-LISTEN:3306,fork,reuseaddr,bind=127.0.0.1 \
  EXEC:"tailscale nc 100.121.210.70 3306" &
sleep 2

exec node server.js
