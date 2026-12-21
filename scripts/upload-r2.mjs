import { spawnSync } from 'node:child_process';
import { access, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const accountId = process.env.R2_ACCOUNT_ID?.trim();
const bucket = process.env.R2_BUCKET?.trim();
const missing = [
  !accountId && 'R2_ACCOUNT_ID',
  !bucket && 'R2_BUCKET',
  !process.env.AWS_ACCESS_KEY_ID && 'AWS_ACCESS_KEY_ID',
  !process.env.AWS_SECRET_ACCESS_KEY && 'AWS_SECRET_ACCESS_KEY',
].filter(Boolean);

if (missing.length) {
  throw new Error(`Set the following environment variables before uploading: ${missing.join(', ')}`);
}

const mediaDirectory = path.join(root, 'web', 'media');
const questionFile = path.join(root, 'web', 'data', 'questions.json');
const auditFile = path.join(root, 'web', 'data', 'audit.json');
const mediaFiles = await readdir(mediaDirectory);

if (mediaFiles.length === 0) {
  throw new Error(`No media files found in ${mediaDirectory}`);
}

await Promise.all([access(questionFile), access(auditFile)]);

const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
const cors = JSON.stringify({
  CORSRules: [{
    AllowedOrigins: ['https://aelbehairy.github.io', 'http://localhost:4173'],
    AllowedMethods: ['GET', 'HEAD'],
    AllowedHeaders: ['*'],
    ExposeHeaders: ['ETag', 'Accept-Ranges', 'Content-Length', 'Content-Range'],
    MaxAgeSeconds: 3600,
  }],
});

function runAws(args) {
  const result = spawnSync('aws', ['--endpoint-url', endpoint, '--region', 'auto', ...args], {
    cwd: root,
    stdio: 'inherit',
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`AWS CLI failed with exit status ${result.status ?? 'unknown'}`);
  }
}

runAws([
  's3api', 'put-bucket-cors',
  '--bucket', bucket,
  '--cors-configuration', cors,
]);

runAws([
  's3', 'sync',
  mediaDirectory,
  `s3://${bucket}/media/`,
  '--cache-control', 'public, max-age=31536000, immutable',
  '--only-show-errors',
]);

for (const file of [questionFile, auditFile]) {
  runAws([
    's3', 'cp',
    file,
    `s3://${bucket}/data/${path.basename(file)}`,
    '--content-type', 'application/json',
    '--cache-control', 'public, max-age=300',
  ]);
}

console.log(`Uploaded ${mediaFiles.length} media files and the question data to R2.`);
