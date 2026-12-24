import fs from 'node:fs';
import path from 'node:path';

const APP_DISPLAY_NAME = 'Nepaayu Calendar';
const SPLASH_BG_HEX = '#FAF6EE';
const KAPPA = 0.5522847498;

/** Formats a number compactly for Android VectorDrawable pathData. */
function fmt(n) {
  return Number(n.toFixed(3)).toString();
}

/** Builds an exact cubic-Bézier rounded rectangle path (100% aapt2-safe). */
function roundedRectPath(x, y, w, h, r) {
  const rx = Math.min(r, w / 2);
  const ry = Math.min(r, h / 2);
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  const x2 = x + w;
  const y2 = y + h;
  return [
    `M${fmt(x + rx)},${fmt(y)}`,
    `L${fmt(x2 - rx)},${fmt(y)}`,
    `C${fmt(x2 - rx + kx)},${fmt(y)} ${fmt(x2)},${fmt(y + ry - ky)} ${fmt(x2)},${fmt(y + ry)}`,
    `L${fmt(x2)},${fmt(y2 - ry)}`,
    `C${fmt(x2)},${fmt(y2 - ry + ky)} ${fmt(x2 - rx + kx)},${fmt(y2)} ${fmt(x2 - rx)},${fmt(y2)}`,
    `L${fmt(x + rx)},${fmt(y2)}`,
    `C${fmt(x + rx - kx)},${fmt(y2)} ${fmt(x)},${fmt(y2 - ry + ky)} ${fmt(x)},${fmt(y2 - ry)}`,
    `L${fmt(x)},${fmt(y + ry)}`,
    `C${fmt(x)},${fmt(y + ry - ky)} ${fmt(x + rx - kx)},${fmt(y)} ${fmt(x + rx)},${fmt(y)}Z`,
  ].join('');
}

/** Builds an exact cubic-Bézier circle path (100% aapt2-safe). */
function circlePath(cx, cy, r) {
  const k = r * KAPPA;
  return [
    `M${fmt(cx)},${fmt(cy - r)}`,
    `C${fmt(cx + k)},${fmt(cy - r)} ${fmt(cx + r)},${fmt(cy - k)} ${fmt(cx + r)},${fmt(cy)}`,
    `C${fmt(cx + r)},${fmt(cy + k)} ${fmt(cx + k)},${fmt(cy + r)} ${fmt(cx)},${fmt(cy + r)}`,
    `C${fmt(cx - k)},${fmt(cy + r)} ${fmt(cx - r)},${fmt(cy + k)} ${fmt(cx - r)},${fmt(cy)}`,
    `C${fmt(cx - r)},${fmt(cy - k)} ${fmt(cx - k)},${fmt(cy - r)} ${fmt(cx)},${fmt(cy - r)}Z`,
  ].join('');
}

/** Exact approved Nepaayu Calendar vector mark layers (source geometry: 104×108). */
function buildColorMarkPaths() {
  return `
        <!-- Outer rounded calendar body -->
        <path
            android:fillColor="#FFFFFF"
            android:strokeColor="#DCE5D4"
            android:strokeWidth="2"
            android:pathData="${roundedRectPath(12, 20, 80, 72, 22)}" />

        <!-- Forest-green top header band -->
        <path
            android:fillColor="#123104"
            android:pathData="M12,42C12,29.85 21.85,20 34,20L70,20C82.15,20 92,29.85 92,42L92,45L12,45Z" />

        <!-- Subtle top-edge highlight on header -->
        <path
            android:fillColor="#1A4507"
            android:fillAlpha="0.45"
            android:pathData="M34,22L70,22C80.5,22 89.2,30.1 89.95,40.5L14.05,40.5C14.8,30.1 23.5,22 34,22Z" />

        <!-- Left binding ring -->
        <path
            android:fillColor="#123104"
            android:pathData="${roundedRectPath(31, 10, 9, 20, 4.5)}" />
        <path
            android:fillColor="#FAF6EE"
            android:pathData="${circlePath(35.5, 16, 2.2)}" />

        <!-- Right binding ring -->
        <path
            android:fillColor="#123104"
            android:pathData="${roundedRectPath(64, 10, 9, 20, 4.5)}" />
        <path
            android:fillColor="#FAF6EE"
            android:pathData="${circlePath(68.5, 16, 2.2)}" />

        <!-- Minimal clean header tick bars -->
        <path
            android:fillColor="#E6EFE0"
            android:fillAlpha="0.7"
            android:pathData="${roundedRectPath(31, 34, 16, 3.5, 1.75)}" />
        <path
            android:fillColor="#E6EFE0"
            android:fillAlpha="0.45"
            android:pathData="${roundedRectPath(57, 34, 16, 3.5, 1.75)}" />

        <!-- Inner BS calendar grid tiles (row 1) -->
        <path
            android:fillColor="#EEF3E9"
            android:pathData="${roundedRectPath(26, 54, 13, 11, 3.5)}" />
        <path
            android:fillColor="#123104"
            android:pathData="${roundedRectPath(45.5, 54, 13, 11, 3.5)}" />
        <path
            android:fillColor="#FDE9EE"
            android:pathData="${roundedRectPath(65, 54, 13, 11, 3.5)}" />
        <path
            android:fillColor="#C82348"
            android:pathData="${circlePath(71.5, 59.5, 2.4)}" />

        <!-- Inner BS calendar grid tiles (row 2) -->
        <path
            android:fillColor="#EEF3E9"
            android:pathData="${roundedRectPath(26, 70, 13, 11, 3.5)}" />
        <path
            android:fillColor="#EEF3E9"
            android:pathData="${roundedRectPath(45.5, 70, 13, 11, 3.5)}" />
        <path
            android:fillColor="#DCE8D4"
            android:pathData="${roundedRectPath(65, 70, 13, 11, 3.5)}" />

        <!-- Subtle cream dot inside highlighted active day tile -->
        <path
            android:fillColor="#FAF6EE"
            android:pathData="${circlePath(52, 59.5, 2.1)}" />`;
}

/** Monochrome themed-icon version using evenOdd cutouts for true transparency. */
function buildMonochromeMarkPaths() {
  return `
        <!-- Outer rounded calendar body outline -->
        <path
            android:strokeColor="#000000"
            android:strokeWidth="4"
            android:pathData="${roundedRectPath(12, 20, 80, 72, 22)}" />

        <!-- Header band with punched-out tick bars -->
        <path
            android:fillColor="#000000"
            android:fillType="evenOdd"
            android:pathData="M12,42C12,29.85 21.85,20 34,20L70,20C82.15,20 92,29.85 92,42L92,45L12,45Z${roundedRectPath(31, 34, 16, 3.5, 1.75)}${roundedRectPath(57, 34, 16, 3.5, 1.75)}" />

        <!-- Binding rings with punched-out inner holes -->
        <path
            android:fillColor="#000000"
            android:fillType="evenOdd"
            android:pathData="${roundedRectPath(31, 10, 9, 20, 4.5)}${circlePath(35.5, 16, 2.2)}" />
        <path
            android:fillColor="#000000"
            android:fillType="evenOdd"
            android:pathData="${roundedRectPath(64, 10, 9, 20, 4.5)}${circlePath(68.5, 16, 2.2)}" />

        <!-- Inner BS calendar grid tiles (active center tile punched, holiday tile ringed) -->
        <path
            android:fillColor="#000000"
            android:pathData="${roundedRectPath(26, 54, 13, 11, 3.5)}" />
        <path
            android:fillColor="#000000"
            android:fillType="evenOdd"
            android:pathData="${roundedRectPath(45.5, 54, 13, 11, 3.5)}${circlePath(52, 59.5, 2.1)}" />
        <path
            android:fillColor="#000000"
            android:fillType="evenOdd"
            android:pathData="${roundedRectPath(65, 54, 13, 11, 3.5)}${circlePath(71.5, 59.5, 2.4)}" />
        <path
            android:fillColor="#000000"
            android:pathData="${roundedRectPath(26, 70, 13, 11, 3.5)}" />
        <path
            android:fillColor="#000000"
            android:pathData="${roundedRectPath(45.5, 70, 13, 11, 3.5)}" />
        <path
            android:fillColor="#000000"
            android:pathData="${roundedRectPath(65, 70, 13, 11, 3.5)}" />`;
}

/** Updates or inserts a named <string> element in Android strings.xml without altering other keys. */
function upsertXmlString(xml, name, value) {
  const escaped = value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll("'", "\\'");
  const pattern = new RegExp(`(<string\\s+name="${name}"[^>]*>)[\\s\\S]*?(</string>)`);
  if (pattern.test(xml)) {
    return xml.replace(pattern, `$1${escaped}$2`);
  }
  return xml.replace('</resources>', `    <string name="${name}">${escaped}</string>\n</resources>`);
}

/** Updates or inserts a named <color> element in Android colors.xml. */
function upsertXmlColor(xml, name, hex) {
  const pattern = new RegExp(`(<color\\s+name="${name}"[^>]*>)[\\s\\S]*?(</color>)`);
  if (pattern.test(xml)) {
    return xml.replace(pattern, `$1${hex}$2`);
  }
  return xml.replace('</resources>', `    <color name="${name}">${hex}</color>\n</resources>`);
}

function removeIfExists(filePath) {
  if (fs.existsSync(filePath)) {
    fs.rmSync(filePath, { force: true });
  }
}

const groovyGradlePath = path.resolve('android/app/build.gradle');
const kotlinGradlePath = path.resolve('android/app/build.gradle.kts');
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
const resDir = path.resolve('android/app/src/main/res');
const drawableDir = path.join(resDir, 'drawable');
const drawableV24Dir = path.join(resDir, 'drawable-v24');
const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
const valuesDir = path.join(resDir, 'values');
const valuesV31Dir = path.join(resDir, 'values-v31');
const stringsPath = path.join(valuesDir, 'strings.xml');
const colorsPath = path.join(valuesDir, 'colors.xml');
const stylesPath = path.join(valuesDir, 'styles.xml');
const stylesV31Path = path.join(valuesV31Dir, 'styles.xml');
const notificationIconPath = path.join(drawableDir, 'ic_stat_patro.xml');
const assetsRoot = path.resolve('android-assets');

const isKotlinDsl = fs.existsSync(kotlinGradlePath);
const gradlePath = isKotlinDsl ? kotlinGradlePath : groovyGradlePath;

if (!fs.existsSync(gradlePath)) {
  throw new Error(
    'Missing android/app/build.gradle (or build.gradle.kts). Run `npx cap add android` first.',
  );
}

let gradle = fs.readFileSync(gradlePath, 'utf8');

if (!gradle.includes('arm64-v8a')) {
  const ndkBlock = isKotlinDsl
    ? `
        ndk {
            abiFilters += "arm64-v8a"
        }`
    : `
        ndk {
            abiFilters "arm64-v8a"
        }`;

  const updated = gradle.replace(/(defaultConfig\s*\{)/, `$1${ndkBlock}`);
  if (updated === gradle || !updated.includes('arm64-v8a')) {
    throw new Error(
      `Could not find defaultConfig block in ${path.relative(process.cwd(), gradlePath)} to inject arm64-v8a abiFilters.`,
    );
  }
  gradle = updated;
  fs.writeFileSync(gradlePath, gradle, 'utf8');
  console.log(`Configured ${path.relative(process.cwd(), gradlePath)} for arm64-v8a only.`);
} else {
  console.log(`${path.relative(process.cwd(), gradlePath)} already configured for arm64-v8a.`);
}

if (!fs.existsSync(manifestPath)) {
  throw new Error('Missing android/app/src/main/AndroidManifest.xml.');
}

let manifest = fs.readFileSync(manifestPath, 'utf8');
const requiredPermissions = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.VIBRATE',
];

let manifestChanged = false;
for (const perm of requiredPermissions) {
  if (!manifest.includes(perm)) {
    const updated = manifest.replace(
      /<application\b/,
      `    <uses-permission android:name="${perm}" />\n\n    <application`,
    );
    if (updated === manifest) {
      throw new Error('Could not find <application> tag in AndroidManifest.xml.');
    }
    manifest = updated;
    manifestChanged = true;
  }
}

if (!manifest.includes('android:enableOnBackInvokedCallback')) {
  const updated = manifest.replace(
    /<application\b/,
    '<application\n        android:enableOnBackInvokedCallback="true"',
  );
  if (updated !== manifest) {
    manifest = updated;
    manifestChanged = true;
  }
}

if (manifestChanged) {
  fs.writeFileSync(manifestPath, manifest, 'utf8');
}
console.log('Ensured notification, boot, vibrate permissions & predictive Back opt-in in AndroidManifest.xml.');

// 1. Update visible Android display name (keep package_name & custom_url_scheme untouched).
fs.mkdirSync(valuesDir, { recursive: true });
let stringsXml = fs.existsSync(stringsPath)
  ? fs.readFileSync(stringsPath, 'utf8')
  : '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>\n';
stringsXml = upsertXmlString(stringsXml, 'app_name', APP_DISPLAY_NAME);
stringsXml = upsertXmlString(stringsXml, 'title_activity_main', APP_DISPLAY_NAME);
fs.writeFileSync(stringsPath, stringsXml, 'utf8');
console.log(`Updated app_name & title_activity_main to "${APP_DISPLAY_NAME}" in res/values/strings.xml.`);

// 2. Ensure splash background color resource exists in colors.xml (keep ic_launcher_background
//    exclusively in values/ic_launcher_background.xml to avoid duplicate Android resource errors).
let colorsXml = fs.existsSync(colorsPath)
  ? fs.readFileSync(colorsPath, 'utf8')
  : '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>\n';
colorsXml = upsertXmlColor(colorsXml, 'nepaayu_splash_bg', SPLASH_BG_HEX);
colorsXml = colorsXml.replace(/\s*<color\s+name="ic_launcher_background"[^>]*>[\s\S]*?<\/color>/g, '');
fs.writeFileSync(colorsPath, colorsXml, 'utf8');

const launcherBgColorPath = path.join(valuesDir, 'ic_launcher_background.xml');
let launcherBgColorXml = fs.existsSync(launcherBgColorPath)
  ? fs.readFileSync(launcherBgColorPath, 'utf8')
  : '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>\n';
launcherBgColorXml = upsertXmlColor(launcherBgColorXml, 'ic_launcher_background', SPLASH_BG_HEX);
fs.writeFileSync(launcherBgColorPath, launcherBgColorXml, 'utf8');

// 3. Provide monochrome notification smallIcon drawable for @capacitor/local-notifications.
fs.mkdirSync(drawableDir, { recursive: true });
const notificationIconXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M19,4h-1V2h-2v2H8V2H6v2H5C3.89,4 3.01,4.9 3.01,6L3,20c0,1.1 0.89,2 2,2h14c1.1,0 2,-0.9 2,-2V6C21,4.9 20.1,4 19,4zM19,20H5V10h14V20zM19,8H5V6h14V8zM12,12c1.1,0 2,0.9 2,2c0,1.1 -0.9,2 -2,2s-2,-0.9 -2,-2C10,12.9 10.9,12 12,12z" />
</vector>
`;
fs.writeFileSync(notificationIconPath, notificationIconXml, 'utf8');
console.log('Generated monochrome notification icon res/drawable/ic_stat_patro.xml.');

// 4. Remove stale Capacitor default v24 icon drawables and density-specific splash PNGs so
//    our exact Nepaayu Calendar VectorDrawables and splash.png always take precedence.
removeIfExists(path.join(drawableV24Dir, 'ic_launcher_foreground.xml'));
removeIfExists(path.join(drawableV24Dir, 'ic_launcher_background.xml'));
removeIfExists(path.join(drawableDir, 'ic_launcher_foreground.png'));
removeIfExists(path.join(drawableDir, 'ic_launcher_background.png'));
removeIfExists(path.join(drawableDir, 'splash.xml'));

for (const entry of fs.readdirSync(resDir, { withFileTypes: true })) {
  if (entry.isDirectory() && /^drawable-(?:port|land)-/.test(entry.name)) {
    removeIfExists(path.join(resDir, entry.name, 'splash.png'));
  }
}

// 5. Write exact approved adaptive launcher icons (108×108 viewport, 66dp safe-zone centered).
const adaptiveScale = 0.62;
const adaptiveTx = 54 - 52 * adaptiveScale;
const adaptiveTy = 54 - 51.5 * adaptiveScale;

const adaptiveBackgroundXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="M0,0H108V108H0Z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:type="radial"
                android:centerX="54"
                android:centerY="41"
                android:gradientRadius="65">
                <item android:color="#E7F0DE" android:offset="0" />
                <item android:color="${SPLASH_BG_HEX}" android:offset="1" />
            </gradient>
        </aapt:attr>
    </path>
</vector>
`;
fs.writeFileSync(path.join(drawableDir, 'ic_launcher_background.xml'), adaptiveBackgroundXml, 'utf8');

const adaptiveForegroundXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <group
        android:translateX="${fmt(adaptiveTx)}"
        android:translateY="${fmt(adaptiveTy)}"
        android:scaleX="${adaptiveScale}"
        android:scaleY="${adaptiveScale}">${buildColorMarkPaths()}
    </group>
</vector>
`;
fs.writeFileSync(path.join(drawableDir, 'ic_launcher_foreground.xml'), adaptiveForegroundXml, 'utf8');

const adaptiveMonochromeXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <group
        android:translateX="${fmt(adaptiveTx)}"
        android:translateY="${fmt(adaptiveTy)}"
        android:scaleX="${adaptiveScale}"
        android:scaleY="${adaptiveScale}">${buildMonochromeMarkPaths()}
    </group>
</vector>
`;
fs.writeFileSync(path.join(drawableDir, 'ic_launcher_monochrome.xml'), adaptiveMonochromeXml, 'utf8');

fs.mkdirSync(anydpiDir, { recursive: true });
const adaptiveLauncherXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`;
fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveLauncherXml, 'utf8');
fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveLauncherXml, 'utf8');
console.log('Generated adaptive launcher icon VectorDrawables (background, foreground, monochrome).');

// 6. Copy pre-rendered high-resolution legacy launcher PNGs and pre-Android-12 splash.png.
const mipmapDensities = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
let copiedCount = 0;
for (const density of mipmapDensities) {
  const srcDir = path.join(assetsRoot, `mipmap-${density}`);
  const dstDir = path.join(resDir, `mipmap-${density}`);
  fs.mkdirSync(dstDir, { recursive: true });
  for (const filename of ['ic_launcher.png', 'ic_launcher_round.png']) {
    const srcFile = path.join(srcDir, filename);
    if (!fs.existsSync(srcFile)) {
      throw new Error(`Missing pre-rendered Android icon asset: ${path.relative(process.cwd(), srcFile)}`);
    }
    fs.copyFileSync(srcFile, path.join(dstDir, filename));
    removeIfExists(path.join(dstDir, 'ic_launcher_foreground.png'));
    copiedCount += 1;
  }
}

const splashSrc = path.join(assetsRoot, 'drawable', 'splash.png');
if (!fs.existsSync(splashSrc)) {
  throw new Error(`Missing pre-rendered splash asset: ${path.relative(process.cwd(), splashSrc)}`);
}
fs.copyFileSync(splashSrc, path.join(drawableDir, 'splash.png'));
copiedCount += 1;
console.log(`Copied ${copiedCount} pre-rendered Nepaayu Calendar PNG assets into android/app/src/main/res.`);

// 7. Write Android 12+ native splash screen VectorDrawable (288×288 centered inside 160dp safe zone)
//    and values-v31/styles.xml so the native splash seamlessly hands off to the cream custom splash.
const splashScale = 1.5;
const splashTx = 144 - 52 * splashScale;
const splashTy = 144 - 51.5 * splashScale;

const splashLogoXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="288dp"
    android:height="288dp"
    android:viewportWidth="288"
    android:viewportHeight="288">
    <group
        android:translateX="${fmt(splashTx)}"
        android:translateY="${fmt(splashTy)}"
        android:scaleX="${splashScale}"
        android:scaleY="${splashScale}">${buildColorMarkPaths()}
    </group>
</vector>
`;
fs.writeFileSync(path.join(drawableDir, 'ic_splash_logo.xml'), splashLogoXml, 'utf8');

let launchParent = 'Theme.SplashScreen';
if (fs.existsSync(stylesPath)) {
  const baseStyles = fs.readFileSync(stylesPath, 'utf8');
  const match = baseStyles.match(
    /<style\s+name="AppTheme\.NoActionBarLaunch"\s+parent="([^"]+)"/,
  );
  if (match) {
    launchParent = match[1];
  }
}

const postSplashItem = launchParent.includes('SplashScreen')
  ? `\n        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>`
  : '';

fs.mkdirSync(valuesV31Dir, { recursive: true });
const stylesV31Xml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme.NoActionBarLaunch" parent="${launchParent}">
        <item name="android:windowBackground">@color/nepaayu_splash_bg</item>
        <item name="android:windowSplashScreenBackground">@color/nepaayu_splash_bg</item>
        <item name="android:windowSplashScreenAnimatedIcon">@drawable/ic_splash_logo</item>
        <item name="android:windowSplashScreenIconBackgroundColor">@color/nepaayu_splash_bg</item>${postSplashItem}
    </style>
</resources>
`;
fs.writeFileSync(stylesV31Path, stylesV31Xml, 'utf8');
console.log('Generated Android 12+ native splash screen icon (ic_splash_logo.xml) and values-v31/styles.xml.');

