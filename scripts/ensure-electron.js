const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const electronDir = path.join(__dirname, '..', 'node_modules', 'electron');
const binaryPath = path.join(electronDir, 'dist', 'electron');
const pathTxt = path.join(electronDir, 'path.txt');

if (!fs.existsSync(electronDir)) {
  process.exit(0);
}

if (fs.existsSync(binaryPath) && fs.existsSync(pathTxt)) {
  process.exit(0);
}

try {
  execSync('node install.js', { cwd: electronDir, stdio: 'inherit' });
} catch (err) {
  console.warn('[ensure-electron] Automatic install failed.');
  console.warn('[ensure-electron] Manually extract the correct electron zip into:');
  console.warn('  ' + path.join(electronDir, 'dist'));
  console.warn('[ensure-electron] Then create:');
  console.warn('  ' + pathTxt + '  (containing "electron")');
  process.exit(0);
}