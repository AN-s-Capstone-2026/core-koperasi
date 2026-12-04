package storage

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/url"
	"strings"
	"time"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

type MinIOStorage struct {
	client *minio.Client
	bucket string
}

func NewMinIOStorage(ctx context.Context, endpoint, accessKey, secretKey, bucket string) (*MinIOStorage, error) {
	if endpoint == "" || accessKey == "" || secretKey == "" || bucket == "" {
		return nil, errors.New("MINIO_ENDPOINT, MINIO_ACCESS_KEY, MINIO_SECRET_KEY, and MINIO_BUCKET must be configured")
	}

	secure := false
	if strings.Contains(endpoint, "://") {
		parsed, err := url.Parse(endpoint)
		if err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
			return nil, fmt.Errorf("invalid MinIO endpoint %q", endpoint)
		}
		secure = parsed.Scheme == "https"
		endpoint = parsed.Host
	}

	client, err := minio.New(endpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(accessKey, secretKey, ""),
		Secure: secure,
	})
	if err != nil {
		return nil, fmt.Errorf("create MinIO client: %w", err)
	}

	exists, err := client.BucketExists(ctx, bucket)
	if err != nil {
		return nil, fmt.Errorf("check MinIO bucket %q: %w", bucket, err)
	}
	if !exists {
		if err := client.MakeBucket(ctx, bucket, minio.MakeBucketOptions{}); err != nil {
			return nil, fmt.Errorf("create MinIO bucket %q: %w", bucket, err)
		}
	}

	return &MinIOStorage{client: client, bucket: bucket}, nil
}

func (s *MinIOStorage) Upload(ctx context.Context, key string, content io.Reader, size int64, contentType string) error {
	_, err := s.client.PutObject(ctx, s.bucket, key, content, size, minio.PutObjectOptions{
		ContentType: contentType,
	})
	if err != nil {
		return fmt.Errorf("upload object to MinIO: %w", err)
	}
	return nil
}

func (s *MinIOStorage) Delete(ctx context.Context, key string) error {
	if err := s.client.RemoveObject(ctx, s.bucket, key, minio.RemoveObjectOptions{}); err != nil {
		return fmt.Errorf("delete object from MinIO: %w", err)
	}
	return nil
}

func (s *MinIOStorage) Read(ctx context.Context, key string, maxSize int64) ([]byte, error) {
	object, err := s.client.GetObject(ctx, s.bucket, key, minio.GetObjectOptions{})
	if err != nil {
		return nil, fmt.Errorf("open object from MinIO: %w", err)
	}
	defer object.Close()

	if _, err := object.Stat(); err != nil {
		return nil, fmt.Errorf("stat object in MinIO: %w", err)
	}
	data, err := io.ReadAll(io.LimitReader(object, maxSize+1))
	if err != nil {
		return nil, fmt.Errorf("read object from MinIO: %w", err)
	}
	if int64(len(data)) > maxSize {
		return nil, fmt.Errorf("object exceeds maximum size of %d bytes", maxSize)
	}
	return data, nil
}

func (s *MinIOStorage) SignedURL(ctx context.Context, key string) (string, error) {
	signedURL, err := s.client.PresignedGetObject(ctx, s.bucket, key, time.Hour, url.Values{})
	if err != nil {
		return "", fmt.Errorf("create MinIO signed URL: %w", err)
	}
	return signedURL.String(), nil
}

// SignedURLWithExpiry membuat signed URL dengan masa berlaku kustom.
// Dipakai dokumen RAT yang kontraknya membatasi maksimal 5 menit.
func (s *MinIOStorage) SignedURLWithExpiry(ctx context.Context, key string, expiry time.Duration) (string, error) {
	if expiry <= 0 || expiry > 5*time.Minute {
		expiry = 5 * time.Minute
	}
	signedURL, err := s.client.PresignedGetObject(ctx, s.bucket, key, expiry, url.Values{})
	if err != nil {
		return "", fmt.Errorf("create MinIO signed URL: %w", err)
	}
	return signedURL.String(), nil
}