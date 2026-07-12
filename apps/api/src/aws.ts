// Portable AWS clients — AWS_ENDPOINT_URL set = Floci, unset = real AWS.
import { S3Client } from "@aws-sdk/client-s3";
import { SNSClient } from "@aws-sdk/client-sns";
import { SESClient } from "@aws-sdk/client-ses";

const endpoint = process.env.AWS_ENDPOINT_URL || undefined;
const region = process.env.AWS_REGION || "us-east-1";
const credentials = endpoint
  ? { accessKeyId: process.env.AWS_ACCESS_KEY_ID || "test", secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "test" }
  : undefined;

export const isLocal = Boolean(endpoint);
export const s3 = new S3Client({ endpoint, region, credentials, forcePathStyle: true });
export const sns = new SNSClient({ endpoint, region, credentials });
export const ses = new SESClient({ endpoint, region, credentials });

// Public base for object URLs used in <img src>. On Floci this is the emulator origin.
export const PUBLIC_S3 = process.env.AWS_PUBLIC_URL || endpoint || "http://localhost:4566";
export const MEDIA_BUCKET = process.env.MEDIA_BUCKET || "blog-media";
export const MAIL_FROM = process.env.MAIL_FROM || "blog@yogin.local";
