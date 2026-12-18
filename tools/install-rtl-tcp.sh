#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-only
# Run on a Linux receiver as the user who normally runs rtl_tcp.
set -euo pipefail
fail(){ echo "$*" >&2; exit 1; }
[[ -d /run/systemd/system ]] || fail "A Linux host running systemd is required."
host=${1:-}
if [[ $host == 0.0.0.0 ]]; then
 echo "RTL_TCP will listen on all IPv4 interfaces without authentication. Restrict access to trusted clients." >&2
else
 [[ $host =~ ^[0-9]+(\.[0-9]+){3}$ ]] || fail "Supply the receiver's LAN IPv4 address or 0.0.0.0."
 ip -4 -o address show | awk '{split($4,a,"/");print a[1]}' | grep -Fx "$host" >/dev/null || fail "Address is not assigned to this host."
fi
user=$(id -un)
[[ $user =~ ^[a-zA-Z_][a-zA-Z0-9_.-]*$ && $EUID != 0 ]] || fail "Run as your normal SDR user without sudo. The installer requests sudo when needed."
bin=$(command -v rtl_tcp) || fail "Install rtl_tcp first (Debian/Ubuntu package rtl-sdr)."
[[ $bin =~ ^/[a-zA-Z0-9_./+-]+$ ]] || fail "Unsupported rtl_tcp executable path."
command -v ss >/dev/null || fail "Install iproute2 first."
unit=inmartracker-rtl-tcp.service
dest=/etc/systemd/system/$unit
if [[ -e $dest ]] && ! grep -Fxq '# Managed by InmarTracker' "$dest"; then
 fail "Existing unmanaged unit at $dest. Leaving it untouched."
fi
tmp=$(mktemp -d)
trap 'rm -f "$tmp/$unit"; rmdir "$tmp"' EXIT
cat > "$tmp/$unit" <<UNIT
# Managed by InmarTracker
[Unit]
Description=InmarTracker RTL_TCP receiver
Wants=network-online.target
After=network-online.target
StartLimitIntervalSec=0

[Service]
User=$user
ExecStart=$bin -a $host -p 1234 -s 2400000 -f 1545500000
Restart=always
RestartSec=5s
NoNewPrivileges=yes

[Install]
WantedBy=multi-user.target
UNIT
systemd-analyze verify "$tmp/$unit"
sudo install -m 0644 -o root -g root "$tmp/$unit" "$dest"
sudo systemctl daemon-reload
sudo systemctl enable "$unit"
listeners=$(ss -H -ltn 'sport = :1234')
if [[ -n $listeners ]]; then
 echo "Port 1234 is busy. Existing listener left running. Service enabled for next boot."
 echo "Ensure no other boot service claims this port or SDR."
else
 sudo systemctl start "$unit"
 sleep 2
 systemctl is-active "$unit"
 ss -H -ltn 'sport = :1234' | grep -F "$host:1234" || fail "Check journalctl -u $unit"
fi
