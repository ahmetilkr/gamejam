#!/bin/bash
# Gece yedeğini kullanıcının kendi zamanlayıcısına ekler; root gerekmez.
set -eu
units=~/.config/systemd/user
mkdir -p "$units"
cat > "$units/gamejam-yedek.service" <<EOF
[Unit]
Description=Game Jam yedek
[Service]
Type=oneshot
ExecStart=$(cd "$(dirname "$0")" && pwd)/yedek.sh
EOF
cat > "$units/gamejam-yedek.timer" <<EOF
[Unit]
Description=Game Jam gece yedeği
[Timer]
OnCalendar=*-*-* 04:10:00 Europe/Istanbul
Persistent=true
[Install]
WantedBy=timers.target
EOF
systemctl --user daemon-reload
systemctl --user enable --now gamejam-yedek.timer
