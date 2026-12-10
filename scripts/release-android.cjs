const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync, statSync } = require('node:fs');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
const infoPath = resolve(root, 'release-info.json');
const info = JSON.parse(readFileSync(infoPath, 'utf8'));
const packageName = 'com.tictactoe.tiktoker';
const repository = 'tewiqpy-ai/tictactoe-game';
const exposedCertificate = 'fb040556c0ab81f3e078c4abe81a30c67cc2d13afeff8f1cb0999d8745f5d4f8';

function run(program, args) {
  const result = spawnSync(program, args, { encoding: 'utf8' });
  if (result.status !== 0) throw result.error ?? new Error(`${program} failed (${result.status})`);
  return result.stdout;
}

function confirmTag(tag) {
  if (tag !== `v${info.versionName}` || !/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error('Tag and release-info version differ');
  const gradle = readFileSync(resolve(root, 'android/app/build.gradle'), 'utf8');
  const pubspec = readFileSync(resolve(root, 'launcher/pubspec.yaml'), 'utf8');
  if (!gradle.includes(`versionName "${info.versionName}"`) || Number(gradle.match(/^\s*versionCode\s+(\d+)\s*$/m)?.[1]) !== info.versionCode
    || !pubspec.includes(`version: ${info.versionName}+${info.versionCode}`)) {
    throw new Error('Android, Flutter and release-info versions differ');
  }
}

const [action, tag, artifact, aapt, signer] = process.argv.slice(2);
confirmTag(tag);
if (action === 'prepare') {
  const releasedAt = new Date(process.env.ARCADE_RELEASE_DATE || Date.now()).toISOString();
  info.releasedAt = releasedAt;
  info.status = 'stable';
  info.history = info.history.map(item => item.version === info.versionName ? { ...item, releasedAt } : item);
  writeFileSync(infoPath, JSON.stringify(info, null, 2) + '\n');
} else if (action === 'verify') {
  const pin = (process.env.ANDROID_STABLE_CERT_SHA256 ?? '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(pin) || pin === exposedCertificate) {
    throw new Error('Configure a stable signing certificate other than the exposed historical key');
  }
  const packageDetails = run(aapt, ['dump', 'badging', artifact]);
  const packageIdentity = packageDetails.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m);
  const minSdk = Number(packageDetails.match(/^sdkVersion:'(\d+)'/m)?.[1]);
  if (!packageIdentity || packageIdentity[1] !== packageName || Number(packageIdentity[2]) !== info.versionCode
    || packageIdentity[3] !== info.versionName || !Number.isInteger(minSdk)
    || info.status !== 'stable' || !Number.isFinite(Date.parse(info.releasedAt))) {
    throw new Error('Unexpected package metadata in the built APK');
  }
  const signing = run(signer, ['verify', '--print-certs', artifact]);
  const certificates = [...signing.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([0-9a-f]{64})$/gmi)]
    .map(match => match[1].toLowerCase());
  if (certificates.length !== 1 || certificates[0] !== pin) throw new Error('Release signer does not match the stable pin');
  const sha1 = signing.match(/^Signer #1 certificate SHA-1 digest: ([0-9a-f]{40})$/mi)?.[1]?.toLowerCase();
  const firebase = JSON.parse(readFileSync(resolve(root, 'android/app/google-services.json'), 'utf8'));
  const androidApp = firebase.client.find(client => client.client_info.android_client_info?.package_name === packageName);
  if (!sha1 || !androidApp?.oauth_client?.some(client => client.client_type === 1 &&
    client.android_info?.package_name === packageName && client.android_info.certificate_hash?.toLowerCase() === sha1)) {
    throw new Error('Release signer is absent from the Android OAuth configuration');
  }
  const lineage = run(signer, ['lineage', '--in', artifact, '--print-certs']).toLowerCase();
  if (!lineage.includes(exposedCertificate) || !lineage.includes(pin)) {
    throw new Error('Release APK does not contain a verified signing lineage from the installed release');
  }
  const notes = readFileSync(resolve(root, 'CHANGELOG.md'), 'utf8').replaceAll('\r\n', '\n')
    .split(/^## /m).find(section => section.startsWith(`${info.versionName}\n`))?.split('\n').slice(1).join('\n').trim();
  if (!notes) throw new Error('Missing changelog for this version');
  const sha256 = createHash('sha256').update(readFileSync(artifact)).digest('hex');
  writeFileSync('update.json', JSON.stringify({
    name: `Игры для тиктокерских ${info.versionName}`, channel: 'stable', applicationId: packageName,
    versionName: info.versionName, versionCode: info.versionCode, releasedAt: info.releasedAt,
    notes, bytes: statSync(artifact).size, sha256, minSdk,
    compatibility: `Для Android с API ${minSdk} и выше. Обновление сохраняет данные при совместимой подписи.`,
    url: `https://github.com/${repository}/releases/download/${tag}/app-release.apk`,
  }, null, 2) + '\n');
  writeFileSync('app-release.apk.sha256', `${sha256}  app-release.apk\n`);
  writeFileSync('release-notes.md', notes + '\n');
} else throw new Error('Expected prepare or verify');
