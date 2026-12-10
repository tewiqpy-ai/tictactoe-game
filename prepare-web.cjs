const { copyFileSync, cpSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');

const assets = [
  'index.html', 'menu.html', 'tictactoe.html', 'history.html', 'clicker-game.html',
  'arcade.css', 'favicon.svg', 'auth.js', 'firebase-config.js', 'tictactoe.js',
  'survival-content.js', 'survival.js', 'android-updates.mjs', 'android-updates.css', 'release-info.json'
];

const destination = join(__dirname, 'www');
mkdirSync(destination, { recursive: true });
for (const asset of assets) copyFileSync(join(__dirname, asset), join(destination, asset));
cpSync(join(__dirname, 'siren'), join(destination, 'siren'), { recursive: true,
  filter: path => !path.endsWith('.test.mjs') });
