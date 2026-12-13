#!/usr/bin/env node
/**
 * Generates a 2048-bit RSA keypair for WhatsApp Flow Data Exchange encryption,
 * optionally uploads the public key to Meta Graph API, and writes
 * WHATSAPP_FLOW_PRIVATE_KEY into backend/.env when --write-env is passed.
 *
 * Usage:
 *   node backend/scripts/setup-whatsapp-flow-key.js --write-env --upload
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const args = new Set(process.argv.slice(2));
const shouldWriteEnv = args.has('--write-env');
const shouldUpload = args.has('--upload');
const forceRegenerate = args.has('--force');

const envPath = path.resolve(__dirname, '../.env');

function parseEnv(content) {
  const map = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    map[key] = val;
  }
  return map;
}

function upsertEnvVar(filePath, key, value) {
  const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const escaped = value.replace(/\r?\n/g, '\\n');
  const line = `${key}="${escaped}"`;
  const regex = new RegExp(`^${key}=.*$`, 'm');
  const next = regex.test(existing)
    ? existing.replace(regex, line)
    : `${existing.replace(/\s*$/, '')}\n${line}\n`;
  fs.writeFileSync(filePath, next, 'utf8');
}

async function main() {
  const envMap = fs.existsSync(envPath) ? parseEnv(fs.readFileSync(envPath, 'utf8')) : {};
  let privateKeyPem = (envMap.WHATSAPP_FLOW_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  let publicKeyPem = '';

  if (privateKeyPem && !forceRegenerate) {
    console.log('ℹ️  Existing WHATSAPP_FLOW_PRIVATE_KEY found in backend/.env; deriving public key...');
    const pubKeyObj = crypto.createPublicKey(privateKeyPem);
    publicKeyPem = pubKeyObj.export({ type: 'spki', format: 'pem' }).toString();
  } else {
    console.log('🔐 Generating fresh RSA-2048 keypair for WhatsApp Flows...');
    const pair = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    privateKeyPem = pair.privateKey;
    publicKeyPem = pair.publicKey;
  }

  if (shouldWriteEnv) {
    upsertEnvVar(envPath, 'WHATSAPP_FLOW_PRIVATE_KEY', privateKeyPem);
    if (!Object.prototype.hasOwnProperty.call(envMap, 'WHATSAPP_FLOW_ID')) {
      upsertEnvVar(envPath, 'WHATSAPP_FLOW_ID', '');
    }
    if (!Object.prototype.hasOwnProperty.call(envMap, 'WHATSAPP_FLOW_MODE')) {
      upsertEnvVar(envPath, 'WHATSAPP_FLOW_MODE', 'draft');
    }
    console.log(`✅ Updated ${envPath} with WHATSAPP_FLOW_PRIVATE_KEY (WHATSAPP_FLOW_ID stays empty/off until enabled).`);
  }

  if (shouldUpload) {
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || envMap.WHATSAPP_PHONE_NUMBER_ID;
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN || envMap.WHATSAPP_ACCESS_TOKEN;

    if (!phoneId || !accessToken) {
      throw new Error('Missing WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN for Meta upload.');
    }

    const url = `https://graph.facebook.com/v20.0/${phoneId}/whatsapp_business_encryption`;
    const body = new URLSearchParams({ business_public_key: publicKeyPem });

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(`Meta upload failed (${res.status}): ${JSON.stringify(data)}`);
    }
    console.log(`✅ Uploaded public encryption key to Meta Phone ID ${phoneId}:`, data);
  } else {
    console.log('\n--- PUBLIC KEY (SPKI PEM) ---\n' + publicKeyPem);
  }
}

main().catch((err) => {
  console.error('❌ setup-whatsapp-flow-key failed:', err.message || err);
  process.exit(1);
});

