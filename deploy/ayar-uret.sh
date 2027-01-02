#!/bin/bash
# İlk kurulumda gizli ayarları sunucunun kendisinde üretir; hiçbir değer ekrana yazılmaz. Var olan dosyaya dokunmaz.
set -eu
umask 077
cd "$(dirname "$0")/../.."
mkdir -p ayarlar yedekler
secret() { openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n'; }
if [ -e ayarlar/site.env ] || [ -e ayarlar/db.env ]; then echo "Ayarlar zaten var, değişmedi."; exit 0; fi
db=$(openssl rand -hex 24)
cat > ayarlar/db.env <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 24)
APP_DB_PASSWORD=$db
EOF
cat > ayarlar/site.env <<EOF
DATABASE_URL=postgresql://gamejam_app:$db@db:5432/gamejam_prod
# Alan adı hazır olunca: APP_URL=https://ALANADI ve GAMES_URL=https://oyun.ALANADI
APP_URL=http://localhost:18082
GAMES_URL=http://127.0.0.1:18082
GAMES_SECRET=$(secret)
TWO_FACTOR_KEY=$(secret)
MALWARE_SCANNER=off
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=
SMTP_PASSWORD=
EOF
: > ayarlar/demo.env
for name in YONETICI ORGANIZATOR ORGANIZATOR2 EGITMEN YARDIMCI JURI KATILIMCI ILKGIRIS; do
  echo "DEMO_PASSWORD_$name=$(openssl rand -hex 10 | sed 's/...../&-/g; s/-$//')" >> ayarlar/demo.env
done
echo "Ayarlar üretildi."
