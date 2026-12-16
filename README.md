# Step 1: Download the correct zip package
# Your system is Linux x64. Download electron-v45.7.0-linux-x64.zip directly from a mirror

wget https://npmmirror.com/mirrors/electron/45.7.0/electron-v45.7.0-linux-x64.zip


# Create the dist directory and extract
mkdir -p node_modules/electron/dist
unzip -oq /path/to/electron-v45.7.0-linux-x64.zip -d node_modules/electron/dist/



# temp startup
node start



# rebuild linux AppImage
rm -rf release
npm run dist:linux


# windows
rm -rf release
docker run --rm \
  -v ${PWD}:/project \
  -v ~/.cache/electron:/root/.cache/electron \
  -v ~/.cache/electron-builder:/root/.cache/electron-builder \
  electronuserland/builder:wine \
  /bin/bash -c "cd /project && npm ci && npx electron-builder --win"




cd torn-war-panel
npm install
npm start                    # run
npm run dist:win             # → release/TornWarPanel-Setup-1.0.0.exe
npm run dist:linux           # → release/TornWarPanel-1.0.0.AppImage


src/dashboard = HQ
src/setting
src/panel top war panel





python3 - <<'EOF'                                                                                            5m 57s
p = '/home/copycat/Desktop/project/torn/torn-war-panel/main.js'
s = open(p).read()

old = """      view.webContents.getTitle().then((title) => {
        tab.title = title || 'Torn';
        sendTabList();
      }).catch(() => {});"""

new = """      tab.title = view.webContents.getTitle() || 'Torn';
      sendTabList();"""

if old not in s:
    print("ERROR: old block not found. File may be different.")
else:
    s = s.replace(old, new, 1)
    open(p, 'w').write(s)
    print("FIXED: replaced getTitle().then block")
EOF