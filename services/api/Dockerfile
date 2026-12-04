# Stage 1: Builder
FROM golang:1.26-alpine AS builder

WORKDIR /app
RUN apk add --no-cache git

# Copy dependency files dulu (biar cache optimal)
COPY go.mod go.sum ./
RUN go mod download

# Copy seluruh kode
COPY . .

# Build binary statis
RUN CGO_ENABLED=0 GOOS=linux go build \
    -ldflags="-s -w" \
    -o api \
    ./cmd/api
RUN CGO_ENABLED=0 GOOS=linux go build \
    -ldflags="-s -w" \
    -o bootstrap-admin \
    ./cmd/bootstrap-admin


# Stage 2: Runtime
FROM alpine:3.19

WORKDIR /app

# Install yang dibutuhin runtime
RUN apk add --no-cache \
    ca-certificates \
    tzdata \
    wget

# Set timezone
ENV TZ=Asia/Jakarta

# Copy binary dari builder
COPY --from=builder /app/api .
COPY --from=builder /app/bootstrap-admin .

# Expose port (dokumentasi)
EXPOSE 8000

# Jalanin
CMD ["./api"]
