#!/bin/bash
set -euo pipefail
exec ssh -i "$HOME/.ssh/google_compute_engine" -o HostKeyAlias=compute.6713727124463636319 -o UserKnownHostsFile="$HOME/.ssh/google_compute_known_hosts" -o BatchMode=yes -o IdentitiesOnly=yes -o ConnectTimeout=15 chenkuichen@34.80.207.76 "$@"
