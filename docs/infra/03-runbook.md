# Operations Runbook

Panduan operasional harian untuk sistem koperasi.
Berisi perintah umum, troubleshooting, dan prosedur darurat.

## 1. Persiapan Awal

```bash
# Clone repo
git clone https://github.com/AN-s-Capstone-2026/core-koperasi.git koperasi
cd koperasi

# Copy .env
cp .env.example .env
# Edit .env — isi semua nilai wajib
nano .env

# Build dan start semua service
docker compose -f koperasi-core.yaml up -d --build

# Cek status
docker compose ps
```

Semua service harus berstatus `healthy` sebelum lanjut.

## 2. Perintah Harian

### Start / Stop

```bash
# Start semua
docker compose up -d

# Stop semua
docker compose down

# Stop tanpa hapus container
docker compose stop

# Restart service tertentu
docker compose restart api
```

### Lihat Log

```bash
# Semua service (follow)
docker compose logs -f

# Service tertentu
docker compose logs -f api
docker compose logs -f postgres
docker compose logs --tail=100 api
```

### Cek Status

```bash
# Status semua
docker compose ps

# Resource usage
docker stats

# Healthcheck detail
docker inspect --format='{{json .State.Health}}' koperasi-api | jq
```

### Masuk ke Container

```bash
# Shell di API
docker exec -it koperasi-api sh

# PostgreSQL
docker exec -it koperasi-postgres psql -U koperasi -d koperasi

# Redis
docker exec -it koperasi-redis redis-cli -a $REDIS_PASSWORD

# MinIO console (via browser)
# http://localhost:9001
```

## 3. Database

### Backup

```bash
# Backup ke file
docker exec koperasi-postgres pg_dump -U koperasi koperasi > backup_$(date +%Y%m%d).sql

# Backup terkompresi
docker exec koperasi-postgres pg_dump -U koperasi koperasi | gzip > backup_$(date +%Y%m%d).sql.gz
```

### Restore

```bash
# Restore dari file
cat backup_20261009.sql | docker exec -i koperasi-postgres psql -U koperasi -d koperasi

# Restore dari file terkompresi
gunzip -c backup_20261009.sql.gz | docker exec -i koperasi-postgres psql -U koperasi -d koperasi
```

### Backup Otomatis (Cron)

Tambahkan ke crontab host:

```cron
# Backup tiap hari jam 2 pagi
0 2 * * * docker exec koperasi-postgres pg_dump -U koperasi koperasi | gzip > /backup/koperasi_$(date +\%Y\%m\%d).sql.gz

# Hapus backup > 30 hari
30 2 * * * find /backup -name "koperasi_*.sql.gz" -mtime +30 -delete
```

## 4. Redis

### Cek Memory

```bash
docker exec -it koperasi-redis redis-cli -a $REDIS_PASSWORD INFO memory
```

### Lihat Keys

```bash
# Semua key (hati-hati kalau banyak)
docker exec -it koperasi-redis redis-cli -a $REDIS_PASSWORD KEYS '*'

# Key dengan pola tertentu
docker exec -it koperasi-redis redis-cli -a $REDIS_PASSWORD KEYS 'perm:user:*'
```

### Hapus Key Tertentu

```bash
docker exec -it koperasi-redis redis-cli -a $REDIS_PASSWORD DEL perm:user:1
```

### Flush (HATI-HATI)

```bash
# Hapus semua key — hanya untuk darurat
docker exec -it koperasi-redis redis-cli -a $REDIS_PASSWORD FLUSHALL
```

## 5. MinIO

### Backup Bucket

```bash
# Install mc (MinIO Client) di host
# Lalu:
mc alias set local http://localhost:9000 $MINIO_ACCESS_KEY $MINIO_SECRET_KEY
mc mirror local/koperasi-docs /backup/minio/
```

### Restore Bucket

```bash
mc mirror /backup/minio/ local/koperasi-docs
```

## 6. Troubleshooting

### Service tidak start

```bash
# Cek log
docker compose logs <service>

# Cek kenapa exit
docker inspect koperasi-<service> | jq '.[0].State'

# Cek resource
docker stats
df -h
free -h
```

### API tidak bisa connect ke Postgres

```bash
# Cek Postgres siap
docker exec koperasi-postgres pg_isready -U koperasi

# Cek network
docker exec koperasi-api ping postgres

# Cek env di API
docker exec koperasi-api env | grep POSTGRES
```

### Nginx 502 Bad Gateway

Artinya Nginx tidak bisa reach API.

```bash
# Cek API jalan
docker exec koperasi-nginx wget -qO- http://api:8000/

# Cek log API
docker compose logs api | tail -50

# Cek healthcheck API
docker inspect koperasi-api | jq '.[0].State.Health'
```

### Redis penuh

```bash
# Cek memory
docker exec koperasi-redis redis-cli -a $REDIS_PASSWORD INFO memory | grep used_memory_human

# Kalau penuh, cek key besar
docker exec koperasi-redis redis-cli -a $REDIS_PASSWORD --bigkeys
```

### Disk penuh

```bash
# Cek disk
df -h

# Cek volume Docker
docker system df

# Bersihkan yang tidak dipakai (hati-hati)
docker system prune -a
docker volume prune
```

**Jangan** `docker volume prune` kalau ada volume yang masih dipakai.

### Container restart terus

```bash
# Cek log
docker logs koperasi-api --tail 100

# Cek restart count
docker inspect koperasi-api | jq '.[0].RestartCount'
```

## 7. Update & Deploy

### Update Kode

```bash
# Pull kode terbaru
git pull

# Rebuild API
docker compose build api
docker compose up -d api

# Cek log
docker compose logs -f api
```

### Update Dependency

```bash
cd services/api
go get -u ./...
go mod tidy
docker compose build api
docker compose up -d api
```

### Migrasi Database

Kalau ada perubahan skema:

```bash
# Backup dulu
docker exec koperasi-postgres pg_dump -U koperasi koperasi > backup_pre_migration.sql

# Apply migrasi (via script atau manual)
docker exec -i koperasi-postgres psql -U koperasi -d koperasi < migrations/001_add_column.sql
```

## 8. Keamanan

### Rotasi Password

```bash
# 1. Update .env
nano .env

# 2. Restart service terkait
docker compose up -d postgres

# 3. Update password di DB (kalau perlu)
docker exec -it koperasi-postgres psql -U koperasi -c "ALTER USER koperasi WITH PASSWORD 'new-password';"
```

### Rotasi JWT Secret

**Peringatan:** semua user akan logout paksa.

```bash
# 1. Update JWT_SECRET di .env
# 2. Restart API
docker compose restart api
# 3. Semua token lama invalid, user harus login ulang
```

### Cek Siapa yang Akses

```sql
-- Login terakhir tiap user
SELECT ID_User, Username, Email, Updated_At
FROM "USER"
ORDER BY Updated_At DESC
LIMIT 20;

-- Audit log 24 jam terakhir
SELECT Timestamp, ID_User, Aksi, Entitas, Status, IP_Address
FROM AUDIT_LOG
WHERE Timestamp > NOW() - INTERVAL '24 hours'
ORDER BY Timestamp DESC;
```

## 9. Darurat

### API Down Total

```bash
# 1. Cek container
docker compose ps

# 2. Restart semua
docker compose restart

# 3. Kalau masih gagal, matikan & nyalakan
docker compose down
docker compose up -d

# 4. Kalau masih gagal, cek log
docker compose logs --tail=200
```

### Database Corrupt

```bash
# 1. Stop API dulu (biar tidak ada write)
docker compose stop api

# 2. Backup data yang masih bisa dibaca
docker exec koperasi-postgres pg_dump -U koperasi koperasi > emergency_backup.sql

# 3. Restore dari backup terakhir
docker compose stop postgres
docker volume rm koperasi_postgres_data
docker compose up -d postgres
cat backup_terakhir.sql | docker exec -i koperasi-postgres psql -U koperasi -d koperasi

# 4. Start API lagi
docker compose up -d api
```

### Disk Penuh Total

```bash
# 1. Cek apa yang makan disk
du -sh /var/lib/docker/volumes/*

# 2. Hapus log container
truncate -s 0 /var/lib/docker/containers/*/*-json.log

# 3. Hapus image lama
docker image prune -a

# 4. Kalau masih penuh, pindahkan volume ke disk lain
```

### Kehilangan `.env`

Kalau `.env` hilang, Anda harus:

1. Reset password Postgres via `docker exec`
2. Reset password Redis
3. Reset MinIO
4. Generate JWT secret baru (semua user logout)
5. **Data tetap aman** selama volume tidak dihapus

**Karena itu, backup `.env` di password manager.**

## 10. Checklist Harian

- [ ] Semua container `healthy` (`docker compose ps`)
- [ ] Disk tidak penuh (`df -h`)
- [ ] Backup database jalan (cek `/backup`)
- [ ] Tidak ada error di log API (`docker compose logs api | grep -i error`)
- [ ] Redis memory wajar (`docker exec koperasi-redis redis-cli INFO memory`)

## 11. Checklist Bulanan

- [ ] Restore backup ke environment test (verifikasi backup valid)
- [ ] Rotasi log
- [ ] Update image Docker (kalau ada patch keamanan)
- [ ] Review audit log untuk aktivitas mencurigakan
- [ ] Cek sertifikat TLS (kalau pakai Nginx langsung)
