#!/bin/bash
# Veritabanı ve yüklenen dosyaların yedeği; her gece gamejam-yedek.timer çağırır. 30 günden eskiler silinir.
set -eu
umask 077
cd "$(dirname "$0")"
compose() { docker --context rootless compose "$@"; }
root=../../yedekler
name=$(date +%Y-%m-%d-%H-%M-%S)
mkdir -p "$root/$name.yarim"
# Önce veritabanı, sonra dosyalar: yedekteki her kaydın dosyası da yedekte bulunur.
compose exec -T db pg_dump -U postgres -d gamejam_prod --format=custom --no-owner --no-privileges > "$root/$name.yarim/veritabani.dump"
compose run --rm -T --no-deps kurulum tar -C /veri --exclude=./tmp -czf - . > "$root/$name.yarim/dosyalar.tar.gz"
mv "$root/$name.yarim" "$root/$name"
find "$root" -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime +30 -exec rm -rf {} +
echo "Yedek hazır: $name"
