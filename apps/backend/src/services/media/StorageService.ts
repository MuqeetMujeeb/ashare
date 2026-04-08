import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Readable } from 'stream';

function createS3Client(): S3Client {
  const config: Record<string, unknown> = {
    region: process.env.AWS_REGION || 'us-east-1',
  };

  // For local development with MinIO
  if (process.env.S3_ENDPOINT) {
    config.endpoint = process.env.S3_ENDPOINT;
    config.forcePathStyle = true;
    config.credentials = {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'admin',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'password',
    };
  }

  return new S3Client(config as ConstructorParameters<typeof S3Client>[0]);
}

let s3Client: S3Client | null = null;

function getS3(): S3Client {
  if (!s3Client) {
    s3Client = createS3Client();
  }
  return s3Client;
}

export class StorageService {
  async uploadBuffer(bucket: string, key: string, buffer: Buffer, contentType?: string): Promise<void> {
    const client = getS3();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType || 'application/octet-stream',
        ServerSideEncryption: 'AES256',
      }),
    );
  }

  async uploadStream(bucket: string, key: string, stream: Readable, contentType?: string): Promise<void> {
    const client = getS3();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: stream as unknown as ReadableStream,
        ContentType: contentType || 'application/octet-stream',
        ServerSideEncryption: 'AES256',
      }),
    );
  }

  async downloadBuffer(bucket: string, key: string): Promise<Buffer> {
    const client = getS3();
    const response = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );

    if (!response.Body) {
      throw new Error(`Empty response body for s3://${bucket}/${key}`);
    }

    const stream = response.Body as Readable;
    const chunks: Buffer[] = [];

    return new Promise<Buffer>((resolve, reject) => {
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
  }

  async deleteObject(bucket: string, key: string): Promise<void> {
    const client = getS3();
    await client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );
  }

  async getPresignedDownloadUrl(
    bucket: string,
    key: string,
    expiresInSeconds: number = 900,
    metadata?: Record<string, string>,
  ): Promise<string> {
    const client = getS3();
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ...(metadata && { ResponseContentDisposition: `attachment` }),
    });

    return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  }

  async getPresignedUploadUrl(
    bucket: string,
    key: string,
    expiresInSeconds: number = 900,
    contentType: string = 'application/octet-stream',
  ): Promise<string> {
    const client = getS3();
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
      ServerSideEncryption: 'AES256',
    });

    return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  }

  async objectExists(bucket: string, key: string): Promise<boolean> {
    const client = getS3();
    try {
      await client.send(
        new HeadObjectCommand({
          Bucket: bucket,
          Key: key,
        }),
      );
      return true;
    } catch {
      return false;
    }
  }

  async getObjectSize(bucket: string, key: string): Promise<number> {
    const client = getS3();
    const response = await client.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );
    return response.ContentLength || 0;
  }

  async listObjectsWithPrefix(bucket: string, prefix: string): Promise<Array<{ key: string; size: number }>> {
    const client = getS3();
    const results: Array<{ key: string; size: number }> = [];
    let continuationToken: string | undefined;

    do {
      const response = await client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        }),
      );

      if (response.Contents) {
        for (const obj of response.Contents) {
          if (obj.Key) {
            results.push({ key: obj.Key, size: obj.Size || 0 });
          }
        }
      }

      continuationToken = response.NextContinuationToken;
    } while (continuationToken);

    return results;
  }

  async getTotalStorageForPrefix(bucket: string, prefix: string): Promise<number> {
    const objects = await this.listObjectsWithPrefix(bucket, prefix);
    return objects.reduce((total, obj) => total + obj.size, 0);
  }
}

export const storageService = new StorageService();
