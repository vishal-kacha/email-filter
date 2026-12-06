import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";

const s3 = new S3Client({});
let domains;
let loadedAt = 0;

const load = async () => {
  const res = await s3.send(new GetObjectCommand({ Bucket: process.env.BUCKET, Key: "domains.txt" }));
  const text = await res.Body.transformToString();
  domains = new Set(text.split("\n").map((d) => d.trim().toLowerCase()).filter(Boolean));
  loadedAt = Date.now();
};

export const handler = async (event) => {
  if (!domains || Date.now() - loadedAt > 86400000) await load();
  const domain = (event.email || "").split("@")[1]?.toLowerCase();
  return { disposable: domains.has(domain) };
};
