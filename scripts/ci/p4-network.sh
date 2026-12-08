#!/bin/bash
set -euo pipefail
p4_uid=$(id -u jcvp4ci)
if ! iptables -C OUTPUT -m owner --uid-owner "$p4_uid" -j JCV_CI_WORKER 2>/dev/null; then
  iptables -A OUTPUT -m owner --uid-owner "$p4_uid" -j JCV_CI_WORKER
fi
