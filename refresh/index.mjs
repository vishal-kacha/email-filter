import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

const s3 = new S3Client({});

export const handler = async () => {
  const res = await fetch("https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf");
  if (!res.ok) throw new Error("fetch failed");
  await s3.send(new PutObjectCommand({ Bucket: process.env.BUCKET, Key: "domains.txt", Body: await res.text() }));
};
