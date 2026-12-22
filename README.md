# Destek Talebi Sistemi

Kullanıcıların IT ekibine destek talebi açıp takip edebildiği bir uygulama. Geliştirme devam ediyor.

## Özellikler
- Kayıt ve giriş (JWT, bcrypt ile şifre saklama)
- Rol kontrolü: müşteri yalnızca kendi taleplerini, personel tümünü görür
- Talep açma, listeleme ve personel tarafından durum güncelleme

## Teknolojiler
Node.js, Express, PostgreSQL, Docker

## Kurulum
```bash
cd server
npm install
cp .env.example .env   # JWT_SECRET değerini değiştirin
docker compose up -d
node index.js
```

## API
| Yöntem | Adres | Açıklama |
|---|---|---|
| POST | /api/register | Kayıt |
| POST | /api/login | Giriş |
| POST | /api/tickets | Talep açma |
| GET | /api/tickets | Talep listesi |
| PATCH | /api/tickets/:id | Durum güncelleme (personel) |

## Planlananlar
- React arayüzü
- Anlık mesajlaşma (Socket.io)
- Kategori ve öncelik önerisi