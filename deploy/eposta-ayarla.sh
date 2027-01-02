#!/bin/bash
# Gönderen Gmail hesabını sorar, sunucudaki ayara yazar ve siteyi yeniler. Şifre ekranda görünmez.
set -eu
umask 077
cd "$(dirname "$0")"
file=../../ayarlar/site.env
read -rp "Gmail adresi: " user
read -rsp "Uygulama şifresi (16 harf, yazarken görünmez): " password; echo
password=${password//[[:space:]]/}
[[ $user =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]] || { echo "Adres geçersiz, hiçbir şey değişmedi."; exit 1; }
[[ $password =~ ^[a-z]{16}$ ]] || { echo "Uygulama şifresi 16 küçük harf olmalı, hiçbir şey değişmedi."; exit 1; }
grep -vE '^SMTP_(USER|PASSWORD)=' "$file" > "$file.yeni"
printf 'SMTP_USER=%s\nSMTP_PASSWORD=%s\n' "$user" "$password" >> "$file.yeni"
mv "$file.yeni" "$file"
docker --context rootless compose up -d --wait site calisan
echo "Tamam, e-posta açıldı."
