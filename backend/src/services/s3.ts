import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  ListObjectsV2Command,
  CreateBucketCommand,
  HeadBucketCommand,
  BucketLocationConstraint,
} from "@aws-sdk/client-s3";

const client = new S3Client({ region: process.env.AWS_REGION });

function bucket(): string {
  const b = process.env.S3_BUCKET_NAME;
  if (!b) throw new Error("S3_BUCKET_NAME not set");
  return b;
}

export async function ensureBucketExists(): Promise<void> {
  const name = bucket();
  try {
    await client.send(new HeadBucketCommand({ Bucket: name }));
  } catch (err: unknown) {
    const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
    const is404 =
      e.name === "NotFound" ||
      e.name === "NoSuchBucket" ||
      e.$metadata?.httpStatusCode === 404;
    if (!is404) throw err;

    const region = process.env.AWS_REGION ?? "us-east-1";
    await client.send(
      new CreateBucketCommand({
        Bucket: name,
        ...(region !== "us-east-1" && {
          CreateBucketConfiguration: {
            LocationConstraint: region as BucketLocationConstraint,
          },
        }),
      })
    );
    console.log(`S3 bucket created: ${name}`);
  }
}

export async function putObject(key: string, body: object): Promise<void> {
  await client.send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: JSON.stringify(body),
      ContentType: "application/json",
    })
  );
}

export async function getObject<T>(key: string): Promise<T> {
  const response = await client.send(
    new GetObjectCommand({ Bucket: bucket(), Key: key })
  );
  if (!response.Body) throw new Error(`Empty body for S3 key: ${key}`);
  const raw = await response.Body.transformToString("utf-8");
  return JSON.parse(raw) as T;
}

export async function listObjects(prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let continuationToken: string | undefined;

  do {
    const response = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket(),
        Prefix: prefix,
        ContinuationToken: continuationToken,
      })
    );
    for (const obj of response.Contents ?? []) {
      if (obj.Key) keys.push(obj.Key);
    }
    continuationToken = response.NextContinuationToken;
  } while (continuationToken);

  return keys;
}
