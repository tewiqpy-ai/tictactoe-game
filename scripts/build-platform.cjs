const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { cpSync, copyFileSync, existsSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');

const root = realpathSync(join(__dirname, '..'));
const site = join(root, 'www');
const flutter = process.env.ARCADE_FLUTTER ?? 'flutter';

function run(program, args, folder = root) {
  const shell = process.platform === 'win32' && program !== process.execPath;
  const executable = shell && program.includes(' ') ? '"' + program + '"' : program;
  const result = spawnSync(executable, args, { cwd: folder, stdio: 'inherit', shell });
  if (result.status !== 0) throw result.error ?? new Error(program + ' exited with status ' + result.status);
}

if (!process.argv.includes('--stage')) {
  run(flutter, ['build', 'web', '--release', '--no-web-resources-cdn'], join(root, 'launcher'));
  run('npm', ['run', 'build', '--prefix', 'cosmo-match']);
}
for (const file of ['launcher/build/web/index.html', 'cosmo-match/dist/index.html']) {
  if (!existsSync(join(root, file))) throw new Error('Missing build output: ' + file);
}
if (existsSync(site)) {
  if (realpathSync(site) !== resolve(root, 'www')) throw new Error('Unexpected public build directory');
  rmSync(site, { recursive: true });
}
run(process.execPath, ['prepare-web.cjs']);
for (const [source, target] of [['launcher/build/web', 'hub'], ['cosmo-match/dist', 'cosmo-match']]) {
  const destination = join(site, target);
  cpSync(join(root, source), destination, { recursive: true });
}
const hubIndex = join(site, 'hub', 'index.html');
writeFileSync(hubIndex, readFileSync(hubIndex, 'utf8').replace('<base href="/">', '<base href="./">'));
copyFileSync(join(root, 'platform-bridge.mjs'), join(site, 'platform-bridge.mjs'));
copyFileSync(join(site, 'menu.html'), join(site, 'legacy-menu.html'));
const redirect = '<!doctype html><html lang="ru"><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<meta http-equiv="refresh" content="0;url=hub/index.html"><title>Игры для тиктокерских</title>' +
  '<a href="hub/index.html">Открыть игры</a></html>\n';
for (const entry of ['index.html', 'menu.html']) writeFileSync(join(site, entry), redirect);
writeFileSync(join(site, '.nojekyll'), '');

function list(folder) {
  return readdirSync(join(site, folder), { withFileTypes: true })
    .flatMap(file => file.isDirectory() ? list(folder + file.name + '/') : folder + file.name);
}
const assets = list('').sort().filter(file => !/^(?:\.|platform-sw\.js$)|\.(?:symbols|map)$|skwasm/.test(file));
const hash = createHash('sha256');
for (const file of assets) hash.update(file).update(readFileSync(join(site, file)));
const revision = hash.digest('hex').slice(0, 20);
const serviceWorker = readFileSync(join(__dirname, 'platform-sw.js'), 'utf8')
  .replace('__CACHE_VERSION__', revision)
  .replace('__ASSET_PATHS__', JSON.stringify(assets));
writeFileSync(join(site, 'platform-sw.js'), serviceWorker);
console.log('Platform staged in ' + site);
