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

const ABI_SPLITS_START = '// nepaayu-abi-splits:start';
const ABI_SPLITS_END = '// nepaayu-abi-splits:end';
const ABI_VERSION_START = '// nepaayu-abi-version-codes:start';
const ABI_VERSION_END = '// nepaayu-abi-version-codes:end';

/** Finds the index of the closing brace matching the opening brace at openIdx. */
function findMatchingBrace(source, openIdx) {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = openIdx; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (inSingle) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }
    if (inDouble) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
    } else if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
    } else if (ch === "'") {
      inSingle = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Removes any conflicting abiFilters inside android.defaultConfig.ndk (required for Gradle ABI splits). */
function removeLegacyNdkAbiFilters(source) {
  const defaultCfgMatch = /\bdefaultConfig\s*\{/.exec(source);
  if (!defaultCfgMatch) {
    return { content: source, changed: false };
  }
  const openIdx = defaultCfgMatch.index + defaultCfgMatch[0].length - 1;
  const closeIdx = findMatchingBrace(source, openIdx);
  if (closeIdx === -1) {
    return { content: source, changed: false };
  }

  let body = source.slice(openIdx + 1, closeIdx);
  const ndkMatch = /[ \t]*\bndk\s*\{/.exec(body);
  if (!ndkMatch) {
    return { content: source, changed: false };
  }

  const ndkOpenIdx = ndkMatch.index + ndkMatch[0].length - 1;
  const ndkCloseIdx = findMatchingBrace(body, ndkOpenIdx);
  if (ndkCloseIdx === -1) {
    return { content: source, changed: false };
  }

  const ndkInner = body.slice(ndkOpenIdx + 1, ndkCloseIdx);
  if (!/\babiFilters\b/.test(ndkInner)) {
    return { content: source, changed: false };
  }

  const cleanedInner = ndkInner.replace(/^[ \t]*abiFilters[^\r\n]*\r?\n?/gm, '');
  const hasOtherSettings = cleanedInner
    .replace(/\/\/[^\r\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim().length > 0;

  if (hasOtherSettings) {
    body = `${body.slice(0, ndkOpenIdx + 1)}${cleanedInner}${body.slice(ndkCloseIdx)}`;
  } else {
    let startCut = ndkMatch.index;
    while (startCut > 0 && (body[startCut - 1] === '\n' || body[startCut - 1] === '\r')) {
      startCut -= 1;
    }
    body = `${body.slice(0, startCut)}${body.slice(ndkCloseIdx + 1)}`;
  }

  return {
    content: `${source.slice(0, openIdx + 1)}${body}${source.slice(closeIdx)}`,
    changed: true,
  };
}

function buildAbiBlock(kotlinDsl, indent = '        ') {
  if (kotlinDsl) {
    return `${indent}abi {
${indent}    isEnable = true
${indent}    reset()
${indent}    include("armeabi-v7a", "arm64-v8a")
${indent}    isUniversalApk = false
${indent}}`;
  }
  return `${indent}abi {
${indent}    enable true
${indent}    reset()
${indent}    include "armeabi-v7a", "arm64-v8a"
${indent}    universalApk false
${indent}}`;
}

function buildAbiSplitsBlock(kotlinDsl) {
  return `    ${ABI_SPLITS_START}
    splits {
${buildAbiBlock(kotlinDsl, '        ')}
    }
    ${ABI_SPLITS_END}`;
}

function buildAbiVersionCodesBlock(kotlinDsl) {
  if (kotlinDsl) {
    return `${ABI_VERSION_START}
androidComponents {
    onVariants(selector().all()) { variant ->
        val abiCodes = mapOf("armeabi-v7a" to 1, "arm64-v8a" to 2)
        variant.outputs.forEach { output ->
            val abiFilter = output.filters.find {
                it.filterType == com.android.build.api.variant.FilterConfiguration.FilterType.ABI
            }
            val abiOffset = abiFilter?.let { abiCodes[it.identifier] }
            if (abiOffset != null) {
                val baseVersionCode = android.defaultConfig.versionCode ?: 1
                output.versionCode.set(baseVersionCode * 10 + abiOffset)
            }
        }
    }
}
${ABI_VERSION_END}`;
  }
  return `${ABI_VERSION_START}
androidComponents {
    onVariants(selector().all()) { variant ->
        def abiCodes = ['armeabi-v7a': 1, 'arm64-v8a': 2]
        variant.outputs.each { output ->
            def abiFilter = output.filters.find {
                it.filterType == com.android.build.api.variant.FilterConfiguration.FilterType.ABI
            }
            def abiOffset = abiFilter != null ? abiCodes[abiFilter.identifier] : null
            if (abiOffset != null) {
                def baseVersionCode = android.defaultConfig.versionCode ?: 1
                output.versionCode.set(baseVersionCode * 10 + abiOffset)
            }
        }
    }
}
${ABI_VERSION_END}`;
}

const originalGradle = gradle;
const ndkCleanup = removeLegacyNdkAbiFilters(gradle);
gradle = ndkCleanup.content;
if (ndkCleanup.changed) {
  console.log(
    `Removed legacy ndk abiFilters restriction from ${path.relative(process.cwd(), gradlePath)} so both arm64-v8a and armeabi-v7a splits can build.`,
  );
}

const splitsBlock = buildAbiSplitsBlock(isKotlinDsl);
const markedSplitsPattern = new RegExp(
  `[ \\t]*${ABI_SPLITS_START}[\\s\\S]*?${ABI_SPLITS_END}`,
);

if (markedSplitsPattern.test(gradle)) {
  gradle = gradle.replace(markedSplitsPattern, splitsBlock);
} else {
  const androidMatch = /^android\s*\{/m.exec(gradle);
  if (!androidMatch) {
    throw new Error(
      `Could not find android block in ${path.relative(process.cwd(), gradlePath)} to configure ABI splits.`,
    );
  }
  const androidOpenIdx = androidMatch.index + androidMatch[0].length - 1;
  const androidCloseIdx = findMatchingBrace(gradle, androidOpenIdx);
  if (androidCloseIdx === -1) {
    throw new Error(
      `Could not match closing brace for android block in ${path.relative(process.cwd(), gradlePath)}.`,
    );
  }

  let androidBody = gradle.slice(androidOpenIdx + 1, androidCloseIdx);
  const existingSplitsMatch = /^[ \t]*splits\s*\{/m.exec(androidBody);
  if (existingSplitsMatch) {
    const splitsOpenIdx = existingSplitsMatch.index + existingSplitsMatch[0].length - 1;
    const splitsCloseIdx = findMatchingBrace(androidBody, splitsOpenIdx);
    if (splitsCloseIdx === -1) {
      throw new Error(
        `Could not match closing brace for splits block in ${path.relative(process.cwd(), gradlePath)}.`,
      );
    }
    let splitsBody = androidBody.slice(splitsOpenIdx + 1, splitsCloseIdx);
    const existingAbiMatch = /^[ \t]*abi\s*\{/m.exec(splitsBody);
    const abiBlock = buildAbiBlock(isKotlinDsl, '        ');
    if (existingAbiMatch) {
      const abiOpenIdx = existingAbiMatch.index + existingAbiMatch[0].length - 1;
      const abiCloseIdx = findMatchingBrace(splitsBody, abiOpenIdx);
      if (abiCloseIdx === -1) {
        throw new Error(
          `Could not match closing brace for splits.abi block in ${path.relative(process.cwd(), gradlePath)}.`,
        );
      }
      splitsBody = `${splitsBody.slice(0, existingAbiMatch.index)}${abiBlock}${splitsBody.slice(abiCloseIdx + 1)}`;
    } else {
      splitsBody = `\n${abiBlock}\n${splitsBody}`;
    }
    androidBody = `${androidBody.slice(0, splitsOpenIdx + 1)}${splitsBody}${androidBody.slice(splitsCloseIdx)}`;
    gradle = `${gradle.slice(0, androidOpenIdx + 1)}${androidBody}${gradle.slice(androidCloseIdx)}`;
  } else {
    gradle = `${gradle.slice(0, androidOpenIdx + 1)}\n${splitsBlock}\n${gradle.slice(androidOpenIdx + 1)}`;
  }
}

const versionCodesBlock = buildAbiVersionCodesBlock(isKotlinDsl);
const markedVersionPattern = new RegExp(
  `${ABI_VERSION_START}[\\s\\S]*?${ABI_VERSION_END}`,
);

if (markedVersionPattern.test(gradle)) {
  gradle = gradle.replace(markedVersionPattern, versionCodesBlock);
} else if (!gradle.includes('FilterConfiguration.FilterType.ABI')) {
  gradle = `${gradle.trimEnd()}\n\n${versionCodesBlock}\n`;
}

if (gradle !== originalGradle) {
  fs.writeFileSync(gradlePath, gradle, 'utf8');
  console.log(
    `Configured ${path.relative(process.cwd(), gradlePath)} with ABI splits for arm64-v8a and armeabi-v7a (universalApk=false) and distinct per-ABI versionCodes.`,
  );
} else {
  console.log(
    `${path.relative(process.cwd(), gradlePath)} already configured with arm64-v8a and armeabi-v7a ABI splits.`,
  );
}

if (!fs.existsSync(manifestPath)) {
  throw new Error('Missing android/app/src/main/AndroidManifest.xml.');
}

let manifest = fs.readFileSync(manifestPath, 'utf8');
const requiredPermissions = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.VIBRATE',
  'android.permission.ACCESS_NETWORK_STATE',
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

// 8. Android Home Screen Widgets (Small 2x1 & Large 4x2), adaptive theme tokens & drawables.
const valuesNightDir = path.join(resDir, 'values-night');
const xmlDir = path.join(resDir, 'xml');
const layoutDir = path.join(resDir, 'layout');
const javaPkgDir = path.resolve('android/app/src/main/java/com/nepalipatro/app');

fs.mkdirSync(valuesNightDir, { recursive: true });
fs.mkdirSync(xmlDir, { recursive: true });
fs.mkdirSync(layoutDir, { recursive: true });
fs.mkdirSync(javaPkgDir, { recursive: true });

// Update strings.xml with widget labels & descriptions
stringsXml = upsertXmlString(stringsXml, 'widget_small_label', 'Today BS Date (Compact)');
stringsXml = upsertXmlString(
  stringsXml,
  'widget_small_description',
  'Compact Nepaayu Calendar widget with Nepali BS date and English AD date.',
);
stringsXml = upsertXmlString(stringsXml, 'widget_large_label', 'Nepaayu Calendar & Upcoming');
stringsXml = upsertXmlString(
  stringsXml,
  'widget_large_description',
  "Shows today's Nepali BS date alongside your next birthday and upcoming reminders.",
);
fs.writeFileSync(stringsPath, stringsXml, 'utf8');

const widgetColorsLightXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="nepaayu_widget_bg">#F4F7F0</color>
    <color name="nepaayu_widget_surface">#FFFFFF</color>
    <color name="nepaayu_widget_border">#DCE5D4</color>
    <color name="nepaayu_widget_text_primary">#11240A</color>
    <color name="nepaayu_widget_text_muted">#4F5F49</color>
    <color name="nepaayu_widget_accent">#123104</color>
    <color name="nepaayu_widget_accent_soft">#E4EEE0</color>
    <color name="nepaayu_widget_holiday">#BF263D</color>
</resources>
`;
fs.writeFileSync(path.join(valuesDir, 'widget_colors.xml'), widgetColorsLightXml, 'utf8');

const widgetColorsNightXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="nepaayu_widget_bg">#0B1109</color>
    <color name="nepaayu_widget_surface">#131C11</color>
    <color name="nepaayu_widget_border">#243220</color>
    <color name="nepaayu_widget_text_primary">#F1F5ED</color>
    <color name="nepaayu_widget_text_muted">#ABB9A4</color>
    <color name="nepaayu_widget_accent">#8AD16D</color>
    <color name="nepaayu_widget_accent_soft">#1F2C1C</color>
    <color name="nepaayu_widget_holiday">#F47285</color>
</resources>
`;
fs.writeFileSync(path.join(valuesNightDir, 'widget_colors.xml'), widgetColorsNightXml, 'utf8');

const widgetBgXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="@color/nepaayu_widget_bg" />
    <stroke android:width="1dp" android:color="@color/nepaayu_widget_border" />
    <corners android:radius="20dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'nepaayu_widget_bg.xml'), widgetBgXml, 'utf8');

const widgetBgLightXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#F4F7F0" />
    <stroke android:width="1dp" android:color="#DCE5D4" />
    <corners android:radius="20dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'nepaayu_widget_bg_light.xml'), widgetBgLightXml, 'utf8');

const widgetBgDarkXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#0B1109" />
    <stroke android:width="1dp" android:color="#243220" />
    <corners android:radius="20dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'nepaayu_widget_bg_dark.xml'), widgetBgDarkXml, 'utf8');

const widgetBgAmoledXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#000000" />
    <stroke android:width="1dp" android:color="#20281D" />
    <corners android:radius="20dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'nepaayu_widget_bg_amoled.xml'), widgetBgAmoledXml, 'utf8');

const widgetChipBgXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="@color/nepaayu_widget_surface" />
    <stroke android:width="1dp" android:color="@color/nepaayu_widget_border" />
    <corners android:radius="14dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'nepaayu_widget_chip_bg.xml'), widgetChipBgXml, 'utf8');

const widgetChipBgLightXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#FFFFFF" />
    <stroke android:width="1dp" android:color="#DCE5D4" />
    <corners android:radius="14dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'nepaayu_widget_chip_bg_light.xml'), widgetChipBgLightXml, 'utf8');

const widgetChipBgDarkXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#131C11" />
    <stroke android:width="1dp" android:color="#243220" />
    <corners android:radius="14dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'nepaayu_widget_chip_bg_dark.xml'), widgetChipBgDarkXml, 'utf8');

const widgetChipBgAmoledXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#0C0F0B" />
    <stroke android:width="1dp" android:color="#1F261C" />
    <corners android:radius="14dp" />
</shape>
`;
fs.writeFileSync(path.join(drawableDir, 'nepaayu_widget_chip_bg_amoled.xml'), widgetChipBgAmoledXml, 'utf8');

const smallWidgetInfoXml = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/widget_small_description"
    android:initialLayout="@layout/nepaayu_widget_small"
    android:minWidth="140dp"
    android:minHeight="60dp"
    android:minResizeWidth="110dp"
    android:minResizeHeight="50dp"
    android:resizeMode="horizontal|vertical"
    android:targetCellWidth="2"
    android:targetCellHeight="1"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`;
fs.writeFileSync(path.join(xmlDir, 'nepaayu_small_widget_info.xml'), smallWidgetInfoXml, 'utf8');

const largeWidgetInfoXml = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/widget_large_description"
    android:initialLayout="@layout/nepaayu_widget_large"
    android:minWidth="250dp"
    android:minHeight="130dp"
    android:minResizeWidth="220dp"
    android:minResizeHeight="110dp"
    android:resizeMode="horizontal|vertical"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`;
fs.writeFileSync(path.join(xmlDir, 'nepaayu_large_widget_info.xml'), largeWidgetInfoXml, 'utf8');

const smallWidgetLayoutXml = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_small_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/nepaayu_widget_bg"
    android:gravity="center_vertical"
    android:orientation="vertical"
    android:paddingStart="14dp"
    android:paddingTop="10dp"
    android:paddingEnd="14dp"
    android:paddingBottom="10dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <ImageView
            android:layout_width="14dp"
            android:layout_height="14dp"
            android:contentDescription="@string/app_name"
            android:src="@drawable/ic_stat_patro"
            android:tint="@color/nepaayu_widget_accent" />

        <TextView
            android:id="@+id/widget_small_kicker"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_marginStart="6dp"
            android:layout_weight="1"
            android:ellipsize="end"
            android:maxLines="1"
            android:text="NEPAAYU · BS"
            android:textColor="@color/nepaayu_widget_accent"
            android:textSize="10sp"
            android:textStyle="bold" />
    </LinearLayout>

    <TextView
        android:id="@+id/widget_small_bs_date"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:ellipsize="end"
        android:maxLines="1"
        android:text="1 Baisakh 2083"
        android:textColor="@color/nepaayu_widget_text_primary"
        android:textSize="16sp"
        android:textStyle="bold" />

    <TextView
        android:id="@+id/widget_small_ad_sub"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="2dp"
        android:ellipsize="end"
        android:maxLines="1"
        android:text="Wednesday · Apr 14, 2026"
        android:textColor="@color/nepaayu_widget_text_muted"
        android:textSize="11sp" />
</LinearLayout>
`;
fs.writeFileSync(path.join(layoutDir, 'nepaayu_widget_small.xml'), smallWidgetLayoutXml, 'utf8');

const largeWidgetLayoutXml = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_large_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/nepaayu_widget_bg"
    android:orientation="vertical"
    android:padding="14dp">

    <LinearLayout
        android:id="@+id/widget_large_header"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:id="@+id/widget_large_kicker"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="NEPAAYU CALENDAR"
                android:textColor="@color/nepaayu_widget_accent"
                android:textSize="10sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_large_bs_date"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="1 Baisakh 2083 BS"
                android:textColor="@color/nepaayu_widget_text_primary"
                android:textSize="18sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_large_ad_sub"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="1dp"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Wednesday · Apr 14, 2026"
                android:textColor="@color/nepaayu_widget_text_muted"
                android:textSize="11sp" />
        </LinearLayout>

        <ImageView
            android:layout_width="20dp"
            android:layout_height="20dp"
            android:contentDescription="@string/app_name"
            android:src="@drawable/ic_stat_patro"
            android:tint="@color/nepaayu_widget_accent" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_marginTop="10dp"
        android:layout_weight="1"
        android:orientation="horizontal">

        <LinearLayout
            android:id="@+id/widget_large_birthday_card"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_marginEnd="6dp"
            android:layout_weight="1"
            android:background="@drawable/nepaayu_widget_chip_bg"
            android:gravity="center_vertical"
            android:orientation="vertical"
            android:paddingStart="10dp"
            android:paddingTop="8dp"
            android:paddingEnd="10dp"
            android:paddingBottom="8dp">

            <TextView
                android:id="@+id/widget_large_bday_label"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:text="NEXT BIRTHDAY"
                android:textColor="@color/nepaayu_widget_accent"
                android:textSize="9sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_large_bday_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="No birthdays saved"
                android:textColor="@color/nepaayu_widget_text_primary"
                android:textSize="13sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_large_bday_sub"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="1dp"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Tap to add BS birthdays"
                android:textColor="@color/nepaayu_widget_text_muted"
                android:textSize="11sp" />
        </LinearLayout>

        <LinearLayout
            android:id="@+id/widget_large_event_card"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_marginStart="6dp"
            android:layout_weight="1"
            android:background="@drawable/nepaayu_widget_chip_bg"
            android:gravity="center_vertical"
            android:orientation="vertical"
            android:paddingStart="10dp"
            android:paddingTop="8dp"
            android:paddingEnd="10dp"
            android:paddingBottom="8dp">

            <TextView
                android:id="@+id/widget_large_event_label"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:text="UPCOMING"
                android:textColor="@color/nepaayu_widget_holiday"
                android:textSize="9sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_large_event_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="No upcoming events"
                android:textColor="@color/nepaayu_widget_text_primary"
                android:textSize="13sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_large_event_sub"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="1dp"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Tap to view calendar"
                android:textColor="@color/nepaayu_widget_text_muted"
                android:textSize="11sp" />
        </LinearLayout>
    </LinearLayout>
</LinearLayout>
`;
fs.writeFileSync(path.join(layoutDir, 'nepaayu_widget_large.xml'), largeWidgetLayoutXml, 'utf8');

// 9. Write Java helper, AppWidgetProviders, and Capacitor WidgetBridgePlugin.
const nepaliDateHelperJava = `package com.nepalipatro.app;

import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.TimeZone;

/**
 * Pure offline Bikram Sambat (1970-2100 BS) calendar helper anchored to Asia/Kathmandu (UTC+05:45).
 * Matches src/utils/bsCalendar.ts identically so widgets always stay accurate across midnight.
 */
public final class NepaliDateHelper {
    public static final int BS_MIN_YEAR = 1970;
    public static final int BS_MAX_YEAR = 2100;

    private static final int[] P_1975 = {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30};
    private static final int[] P_1976 = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31};
    private static final int[] P_1977 = {30, 32, 31, 32, 31, 31, 29, 30, 30, 29, 29, 31};
    private static final int[] P_1978 = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30};
    private static final int[] P_1981 = {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 29, 31};
    private static final int[] P_1985 = {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30};
    private static final int[] P_1987 = {31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30};
    private static final int[] P_1989 = {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30};
    private static final int[] P_1991 = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30};
    private static final int[] P_1992 = {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31};
    private static final int[] P_1998 = {31, 31, 32, 31, 32, 30, 30, 29, 30, 29, 30, 30};
    private static final int[] P_2000 = {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31};
    private static final int[] P_2062 = {30, 32, 31, 32, 31, 31, 29, 30, 29, 30, 29, 31};

    private static final int[][] BS_YEAR_MONTHS = new int[][]{
        P_1978, P_1998, P_1976, P_2000, P_1978, // 1970-1974
        P_1975, P_1976, P_1977, P_1978, P_1975, P_1976, P_1981, P_1978, P_1975, P_1976, // 1975-1984
        P_1985, P_1978, P_1987, P_1976, P_1989, P_1978, P_1991, P_1992, P_1989, P_1978, // 1985-1994
        P_1991, P_1992, P_1978, P_1998, P_1976, P_2000, P_1978, P_1975, P_1976, P_2000, // 1995-2004
        P_1978, P_1975, P_1976, P_1981, P_1978, P_1975, P_1976, P_1985, P_1978, P_1975, // 2005-2014
        P_1976, P_1985, P_1978, P_1987, P_1992, P_1989, P_1978, P_1991, P_1992, P_1989, // 2015-2024
        P_1978, P_1976, P_2000, P_1978, P_1998, P_1976, P_2000, P_1978, P_1975, P_1976, // 2025-2034
        P_1977, P_1978, P_1975, P_1976, P_1985, P_1978, P_1975, P_1976, P_1985, P_1978, // 2035-2044
        P_1987, P_1976, P_1989, P_1978, P_1991, P_1992, P_1989, P_1978, P_1991, P_1992, // 2045-2054
        P_1978, P_1998, P_1976, P_2000, P_1978, P_1975, P_1976, P_2062, P_1978, P_1975, // 2055-2064
        P_1976, P_1981, P_1978, P_1975, P_1976, P_1985, P_1978, P_1987, P_1976, P_1989, // 2065-2074
        P_1978, P_1991, P_1992, P_1989, P_1978, P_1991, P_1992, P_1978, P_1978, P_1976, // 2075-2084
        P_2000, P_1978, P_1975, P_1976, P_2000, P_1978, P_1975, P_1976, P_1981, P_1978, // 2085-2094
        P_1975, P_1976, P_1985, P_1978, P_1975, P_1976                                  // 2095-2100
    };

    private static final String[] BS_MONTHS_EN = {
        "Baisakh", "Jestha", "Asar", "Shrawan", "Bhadra", "Ashwin",
        "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra"
    };

    private static final String[] BS_MONTHS_NE = {
        "वैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज",
        "कात्तिक", "मंसिर", "पुष", "माघ", "फागुन", "चैत"
    };

    private static final String[] AD_MONTHS_SHORT = {
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    };

    private static final String[] WEEKDAYS_EN = {
        "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"
    };

    private static final String[] WEEKDAYS_NE = {
        "आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहीबार", "शुक्रबार", "शनिबार"
    };

    private static final char[] DEVANAGARI_DIGITS = {
        '०', '१', '२', '३', '४', '५', '६', '७', '८', '९'
    };

    private NepaliDateHelper() {}

    public static final class TodayInfo {
        public final int bsYear;
        public final int bsMonth;
        public final int bsDay;
        public final int adYear;
        public final int adMonth;
        public final int adDay;
        public final int weekdayIndex;

        TodayInfo(int bsYear, int bsMonth, int bsDay, int adYear, int adMonth, int adDay, int weekdayIndex) {
            this.bsYear = bsYear;
            this.bsMonth = bsMonth;
            this.bsDay = bsDay;
            this.adYear = adYear;
            this.adMonth = adMonth;
            this.adDay = adDay;
            this.weekdayIndex = weekdayIndex;
        }

        public String formatBsHeadline(boolean nepaliScript) {
            String monthName = nepaliScript ? BS_MONTHS_NE[bsMonth - 1] : BS_MONTHS_EN[bsMonth - 1];
            String base = bsDay + " " + monthName + " " + bsYear + (nepaliScript ? " बि.सं." : " BS");
            return nepaliScript ? toDevanagari(base) : base;
        }

        public String formatAdSubtitle(boolean nepaliScript) {
            String weekday = nepaliScript ? WEEKDAYS_NE[weekdayIndex] : WEEKDAYS_EN[weekdayIndex];
            String adStr = AD_MONTHS_SHORT[adMonth - 1] + " " + adDay + ", " + adYear;
            return weekday + " · " + adStr;
        }
    }

    public static String toDevanagari(String input) {
        StringBuilder sb = new StringBuilder(input.length());
        for (int i = 0; i < input.length(); i++) {
            char c = input.charAt(i);
            if (c >= '0' && c <= '9') {
                sb.append(DEVANAGARI_DIGITS[c - '0']);
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    public static TodayInfo getTodayKathmandu() {
        TimeZone utc = TimeZone.getTimeZone("UTC");
        GregorianCalendar epochCal = new GregorianCalendar(utc);
        epochCal.clear();
        epochCal.set(1913, Calendar.APRIL, 13, 0, 0, 0);
        long epochDayMs = epochCal.getTimeInMillis();

        long ktmNowMs = System.currentTimeMillis() + (5L * 60L + 45L) * 60_000L;
        GregorianCalendar ktmCal = new GregorianCalendar(utc);
        ktmCal.setTimeInMillis(ktmNowMs);

        int adYear = ktmCal.get(Calendar.YEAR);
        int adMonth = ktmCal.get(Calendar.MONTH) + 1;
        int adDay = ktmCal.get(Calendar.DAY_OF_MONTH);
        int weekdayIndex = ktmCal.get(Calendar.DAY_OF_WEEK) - 1;

        GregorianCalendar adMidnight = new GregorianCalendar(utc);
        adMidnight.clear();
        adMidnight.set(adYear, adMonth - 1, adDay, 0, 0, 0);
        long remaining = Math.round((adMidnight.getTimeInMillis() - epochDayMs) / 86_400_000.0);
        if (remaining < 0) remaining = 0;

        int bsYear = BS_MIN_YEAR;
        int bsMonth = 1;
        int bsDay = 1;

        for (int yIdx = 0; yIdx < BS_YEAR_MONTHS.length; yIdx++) {
            int[] months = BS_YEAR_MONTHS[yIdx];
            int yearSum = 0;
            for (int m = 0; m < 12; m++) yearSum += months[m];
            if (remaining < yearSum || yIdx == BS_YEAR_MONTHS.length - 1) {
                bsYear = BS_MIN_YEAR + yIdx;
                for (int mIdx = 0; mIdx < 12; mIdx++) {
                    int mDays = months[mIdx];
                    if (remaining < mDays || mIdx == 11) {
                        bsMonth = mIdx + 1;
                        bsDay = (int) Math.min(mDays, remaining + 1);
                        break;
                    }
                    remaining -= mDays;
                }
                break;
            }
            remaining -= yearSum;
        }

        return new TodayInfo(bsYear, bsMonth, bsDay, adYear, adMonth, adDay, weekdayIndex);
    }

    /**
     * Computes whole calendar days from today (Asia/Kathmandu, UTC+05:45) to an ISO date ("YYYY-MM-DD").
     * Returns Integer.MIN_VALUE if the date string is empty or malformed.
     */
    public static int daysUntilAdIso(String adIso, TodayInfo today) {
        if (adIso == null || adIso.length() != 10) return Integer.MIN_VALUE;
        try {
            int y = Integer.parseInt(adIso.substring(0, 4));
            int m = Integer.parseInt(adIso.substring(5, 7));
            int d = Integer.parseInt(adIso.substring(8, 10));
            TimeZone utc = TimeZone.getTimeZone("UTC");
            GregorianCalendar target = new GregorianCalendar(utc);
            target.clear();
            target.set(y, m - 1, d, 0, 0, 0);
            GregorianCalendar nowCal = new GregorianCalendar(utc);
            nowCal.clear();
            nowCal.set(today.adYear, today.adMonth - 1, today.adDay, 0, 0, 0);
            return (int) Math.round((target.getTimeInMillis() - nowCal.getTimeInMillis()) / 86_400_000.0);
        } catch (Exception ex) {
            return Integer.MIN_VALUE;
        }
    }

    public static String formatCountdown(int daysUntil) {
        if (daysUntil == 0) return "Today";
        if (daysUntil == 1) return "Tomorrow";
        if (daysUntil > 1) return "In " + daysUntil + " days";
        return "Passed";
    }
}
`;
fs.writeFileSync(path.join(javaPkgDir, 'NepaliDateHelper.java'), nepaliDateHelperJava, 'utf8');

const smallWidgetProviderJava = `package com.nepalipatro.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.widget.RemoteViews;

public class NepaayuSmallWidgetProvider extends AppWidgetProvider {
    public static final String PREFS_NAME = "NepaayuWidgetPrefs";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean nepaliScript = "ne".equals(prefs.getString("digitScript", "ne"));
        String themeMode = prefs.getString("themeMode", "system");

        NepaliDateHelper.TodayInfo today = NepaliDateHelper.getTodayKathmandu();
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.nepaayu_widget_small);
        views.setTextViewText(R.id.widget_small_bs_date, today.formatBsHeadline(nepaliScript));
        views.setTextViewText(R.id.widget_small_ad_sub, today.formatAdSubtitle(nepaliScript));

        applyTheme(views, themeMode);

        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("nepaayu://open?tab=calendar"));
        intent.setPackage(context.getPackageName());
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            101,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_small_root, pendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    private static void applyTheme(RemoteViews views, String themeMode) {
        if ("pitch-black".equals(themeMode)) {
            views.setInt(R.id.widget_small_root, "setBackgroundResource", R.drawable.nepaayu_widget_bg_amoled);
            views.setTextColor(R.id.widget_small_kicker, Color.parseColor("#9CDE82"));
            views.setTextColor(R.id.widget_small_bs_date, Color.parseColor("#FFFFFF"));
            views.setTextColor(R.id.widget_small_ad_sub, Color.parseColor("#A3B19D"));
        } else if ("dark".equals(themeMode)) {
            views.setInt(R.id.widget_small_root, "setBackgroundResource", R.drawable.nepaayu_widget_bg_dark);
            views.setTextColor(R.id.widget_small_kicker, Color.parseColor("#8AD16D"));
            views.setTextColor(R.id.widget_small_bs_date, Color.parseColor("#F1F5ED"));
            views.setTextColor(R.id.widget_small_ad_sub, Color.parseColor("#ABB9A4"));
        } else if ("light".equals(themeMode)) {
            views.setInt(R.id.widget_small_root, "setBackgroundResource", R.drawable.nepaayu_widget_bg_light);
            views.setTextColor(R.id.widget_small_kicker, Color.parseColor("#123104"));
            views.setTextColor(R.id.widget_small_bs_date, Color.parseColor("#11240A"));
            views.setTextColor(R.id.widget_small_ad_sub, Color.parseColor("#4F5F49"));
        }
    }
}
`;
fs.writeFileSync(path.join(javaPkgDir, 'NepaayuSmallWidgetProvider.java'), smallWidgetProviderJava, 'utf8');

const largeWidgetProviderJava = `package com.nepalipatro.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.widget.RemoteViews;

public class NepaayuLargeWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(NepaayuSmallWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE);
        boolean nepaliScript = "ne".equals(prefs.getString("digitScript", "ne"));
        String themeMode = prefs.getString("themeMode", "system");

        NepaliDateHelper.TodayInfo today = NepaliDateHelper.getTodayKathmandu();
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.nepaayu_widget_large);
        views.setTextViewText(R.id.widget_large_bs_date, today.formatBsHeadline(nepaliScript));
        views.setTextViewText(R.id.widget_large_ad_sub, today.formatAdSubtitle(nepaliScript));

        String bdaySub = prefs.getString("nextBirthdaySub", "Tap to add BS birthdays");
        String bdayAdIso = prefs.getString("nextBirthdayAdIso", "");
        int bdayDays = NepaliDateHelper.daysUntilAdIso(bdayAdIso, today);
        if (bdayDays != Integer.MIN_VALUE) {
            int turningAge = prefs.getInt("nextBirthdayTurningAge", -1);
            bdaySub = NepaliDateHelper.formatCountdown(bdayDays)
                + (turningAge > 0 ? " · Turns " + turningAge : "");
        }

        String eventSub = prefs.getString("nextEventSub", "Tap to view calendar");
        String eventAdIso = prefs.getString("nextEventAdIso", "");
        int eventDays = NepaliDateHelper.daysUntilAdIso(eventAdIso, today);
        if (eventDays != Integer.MIN_VALUE) {
            String rawSubtitle = prefs.getString("nextEventSubtitle", "");
            eventSub = NepaliDateHelper.formatCountdown(eventDays)
                + (rawSubtitle != null && !rawSubtitle.isEmpty() ? " · " + rawSubtitle : "");
        }

        views.setTextViewText(
            R.id.widget_large_bday_title,
            prefs.getString("nextBirthdayTitle", "No birthdays saved")
        );
        views.setTextViewText(R.id.widget_large_bday_sub, bdaySub);
        views.setTextViewText(
            R.id.widget_large_event_title,
            prefs.getString("nextEventTitle", "No upcoming events")
        );
        views.setTextViewText(R.id.widget_large_event_sub, eventSub);

        applyTheme(views, themeMode);

        views.setOnClickPendingIntent(
            R.id.widget_large_header,
            createTabPendingIntent(context, 201, "calendar")
        );
        views.setOnClickPendingIntent(
            R.id.widget_large_birthday_card,
            createTabPendingIntent(context, 202, "birthdays")
        );
        views.setOnClickPendingIntent(
            R.id.widget_large_event_card,
            createTabPendingIntent(context, 203, "alerts")
        );

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    private static PendingIntent createTabPendingIntent(Context context, int reqCode, String tab) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("nepaayu://open?tab=" + tab));
        intent.setPackage(context.getPackageName());
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            context,
            reqCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static void applyTheme(RemoteViews views, String themeMode) {
        if ("pitch-black".equals(themeMode)) {
            views.setInt(R.id.widget_large_root, "setBackgroundResource", R.drawable.nepaayu_widget_bg_amoled);
            views.setInt(R.id.widget_large_birthday_card, "setBackgroundResource", R.drawable.nepaayu_widget_chip_bg_amoled);
            views.setInt(R.id.widget_large_event_card, "setBackgroundResource", R.drawable.nepaayu_widget_chip_bg_amoled);
            views.setTextColor(R.id.widget_large_kicker, Color.parseColor("#9CDE82"));
            views.setTextColor(R.id.widget_large_bs_date, Color.parseColor("#FFFFFF"));
            views.setTextColor(R.id.widget_large_ad_sub, Color.parseColor("#A3B19D"));
            views.setTextColor(R.id.widget_large_bday_label, Color.parseColor("#9CDE82"));
            views.setTextColor(R.id.widget_large_bday_title, Color.parseColor("#FFFFFF"));
            views.setTextColor(R.id.widget_large_bday_sub, Color.parseColor("#A3B19D"));
            views.setTextColor(R.id.widget_large_event_label, Color.parseColor("#FFA8B5"));
            views.setTextColor(R.id.widget_large_event_title, Color.parseColor("#FFFFFF"));
            views.setTextColor(R.id.widget_large_event_sub, Color.parseColor("#A3B19D"));
        } else if ("dark".equals(themeMode)) {
            views.setInt(R.id.widget_large_root, "setBackgroundResource", R.drawable.nepaayu_widget_bg_dark);
            views.setInt(R.id.widget_large_birthday_card, "setBackgroundResource", R.drawable.nepaayu_widget_chip_bg_dark);
            views.setInt(R.id.widget_large_event_card, "setBackgroundResource", R.drawable.nepaayu_widget_chip_bg_dark);
            views.setTextColor(R.id.widget_large_kicker, Color.parseColor("#8AD16D"));
            views.setTextColor(R.id.widget_large_bs_date, Color.parseColor("#F1F5ED"));
            views.setTextColor(R.id.widget_large_ad_sub, Color.parseColor("#ABB9A4"));
            views.setTextColor(R.id.widget_large_bday_label, Color.parseColor("#8AD16D"));
            views.setTextColor(R.id.widget_large_bday_title, Color.parseColor("#F1F5ED"));
            views.setTextColor(R.id.widget_large_bday_sub, Color.parseColor("#ABB9A4"));
            views.setTextColor(R.id.widget_large_event_label, Color.parseColor("#F47285"));
            views.setTextColor(R.id.widget_large_event_title, Color.parseColor("#F1F5ED"));
            views.setTextColor(R.id.widget_large_event_sub, Color.parseColor("#ABB9A4"));
        } else if ("light".equals(themeMode)) {
            views.setInt(R.id.widget_large_root, "setBackgroundResource", R.drawable.nepaayu_widget_bg_light);
            views.setInt(R.id.widget_large_birthday_card, "setBackgroundResource", R.drawable.nepaayu_widget_chip_bg_light);
            views.setInt(R.id.widget_large_event_card, "setBackgroundResource", R.drawable.nepaayu_widget_chip_bg_light);
            views.setTextColor(R.id.widget_large_kicker, Color.parseColor("#123104"));
            views.setTextColor(R.id.widget_large_bs_date, Color.parseColor("#11240A"));
            views.setTextColor(R.id.widget_large_ad_sub, Color.parseColor("#4F5F49"));
            views.setTextColor(R.id.widget_large_bday_label, Color.parseColor("#123104"));
            views.setTextColor(R.id.widget_large_bday_title, Color.parseColor("#11240A"));
            views.setTextColor(R.id.widget_large_bday_sub, Color.parseColor("#4F5F49"));
            views.setTextColor(R.id.widget_large_event_label, Color.parseColor("#BF263D"));
            views.setTextColor(R.id.widget_large_event_title, Color.parseColor("#11240A"));
            views.setTextColor(R.id.widget_large_event_sub, Color.parseColor("#4F5F49"));
        }
    }
}
`;
fs.writeFileSync(path.join(javaPkgDir, 'NepaayuLargeWidgetProvider.java'), largeWidgetProviderJava, 'utf8');

const widgetBridgePluginJava = `package com.nepalipatro.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {
    @PluginMethod
    public void updateWidgetData(PluginCall call) {
        Context context = getContext();
        SharedPreferences.Editor editor = context
            .getSharedPreferences(NepaayuSmallWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE)
            .edit();

        editor.putString("todayBsText", call.getString("todayBsText", ""));
        editor.putString("todayAdText", call.getString("todayAdText", ""));
        editor.putString("weekdayText", call.getString("weekdayText", ""));
        editor.putString("nextBirthdayTitle", call.getString("nextBirthdayTitle", "No birthdays saved"));
        editor.putString("nextBirthdaySub", call.getString("nextBirthdaySub", "Tap to add BS birthdays"));
        editor.putString("nextBirthdayAdIso", call.getString("nextBirthdayAdIso", ""));
        Integer turningAge = call.getInt("nextBirthdayTurningAge", -1);
        editor.putInt("nextBirthdayTurningAge", turningAge != null ? turningAge : -1);
        editor.putString("nextEventTitle", call.getString("nextEventTitle", "No upcoming events"));
        editor.putString("nextEventSub", call.getString("nextEventSub", "Tap to view calendar"));
        editor.putString("nextEventAdIso", call.getString("nextEventAdIso", ""));
        editor.putString("nextEventSubtitle", call.getString("nextEventSubtitle", ""));
        editor.putString("themeMode", call.getString("themeMode", "system"));
        editor.putString("digitScript", call.getString("digitScript", "ne"));
        editor.putString("updatedAtIso", call.getString("updatedAtIso", ""));
        editor.apply();

        broadcastRefresh(context);
        JSObject ret = new JSObject();
        ret.put("updated", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void refreshWidgets(PluginCall call) {
        broadcastRefresh(getContext());
        JSObject ret = new JSObject();
        ret.put("refreshed", true);
        call.resolve(ret);
    }

    private void broadcastRefresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] smallIds = manager.getAppWidgetIds(new ComponentName(context, NepaayuSmallWidgetProvider.class));
        if (smallIds.length > 0) {
            Intent smallIntent = new Intent(context, NepaayuSmallWidgetProvider.class);
            smallIntent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            smallIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, smallIds);
            context.sendBroadcast(smallIntent);
        }
        int[] largeIds = manager.getAppWidgetIds(new ComponentName(context, NepaayuLargeWidgetProvider.class));
        if (largeIds.length > 0) {
            Intent largeIntent = new Intent(context, NepaayuLargeWidgetProvider.class);
            largeIntent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            largeIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, largeIds);
            context.sendBroadcast(largeIntent);
        }
    }
}
`;
fs.writeFileSync(path.join(javaPkgDir, 'WidgetBridgePlugin.java'), widgetBridgePluginJava, 'utf8');

// 10. Register WidgetBridgePlugin in MainActivity.java & add widget receivers + deep link in AndroidManifest.xml
const mainActivityPath = path.join(javaPkgDir, 'MainActivity.java');
if (fs.existsSync(mainActivityPath)) {
  let mainAct = fs.readFileSync(mainActivityPath, 'utf8');
  if (!mainAct.includes('WidgetBridgePlugin')) {
    if (!mainAct.includes('import android.os.Bundle;')) {
      mainAct = mainAct.replace(
        /(import com\.getcapacitor\.BridgeActivity;)/,
        'import android.os.Bundle;\n$1',
      );
    }
    if (/super\.onCreate\s*\(\s*savedInstanceState\s*\)/.test(mainAct)) {
      mainAct = mainAct.replace(
        /(super\.onCreate\s*\(\s*savedInstanceState\s*\)\s*;)/,
        'registerPlugin(WidgetBridgePlugin.class);\n        $1',
      );
    } else {
      mainAct = mainAct.replace(
        /public class MainActivity extends BridgeActivity\s*\{[\s\S]*?\}/,
        `public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridgePlugin.class);
        super.onCreate(savedInstanceState);
    }
}`,
      );
    }
    fs.writeFileSync(mainActivityPath, mainAct, 'utf8');
  }
  let mainActUpdated = fs.readFileSync(mainActivityPath, 'utf8');
  if (!mainActUpdated.includes('ContactsBridgePlugin')) {
    if (!mainActUpdated.includes('import android.os.Bundle;')) {
      mainActUpdated = mainActUpdated.replace(
        /(import com\.getcapacitor\.BridgeActivity;)/,
        'import android.os.Bundle;\n$1',
      );
    }
    if (/super\.onCreate\s*\(\s*savedInstanceState\s*\)/.test(mainActUpdated)) {
      mainActUpdated = mainActUpdated.replace(
        /(super\.onCreate\s*\(\s*savedInstanceState\s*\)\s*;)/,
        'registerPlugin(ContactsBridgePlugin.class);\n        $1',
      );
    }
    fs.writeFileSync(mainActivityPath, mainActUpdated, 'utf8');
  }
}

// 11. Write NepaayuContactsSyncJobService & Capacitor ContactsBridgePlugin (zero dangerous permissions).
const contactsSyncJobServiceJava = `package com.nepalipatro.app;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.Context;
import android.content.SharedPreferences;

/**
 * Lightweight periodic background job for Nepaayu Google Contacts sync.
 * Marks pendingSyncDue so the next active app/WebView session runs an immediate delta sync
 * using the in-memory OAuth session without storing tokens natively.
 */
public class NepaayuContactsSyncJobService extends JobService {
    public static final String PREFS_NAME = "NepaayuContactsPrefs";
    public static final String KEY_PENDING_SYNC = "pendingSyncDue";
    public static final int JOB_ID = 4102;

    @Override
    public boolean onStartJob(JobParameters params) {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_PENDING_SYNC, true).apply();
        jobFinished(params, false);
        return false;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return false;
    }
}
`;
fs.writeFileSync(
  path.join(javaPkgDir, 'NepaayuContactsSyncJobService.java'),
  contactsSyncJobServiceJava,
  'utf8',
);

const contactsBridgePluginJava = `package com.nepalipatro.app;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ContactsBridge")
public class ContactsBridgePlugin extends Plugin {
    @PluginMethod
    public void dialPhone(PluginCall call) {
        String rawPhone = call.getString("phone", "");
        String cleaned = rawPhone == null ? "" : rawPhone.replaceAll("[^+\\\\d]", "");
        if (cleaned.length() < 3) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            call.resolve(ret);
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + cleaned));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not open phone dialer.", ex);
        }
    }

    @PluginMethod
    public void sendSms(PluginCall call) {
        String rawPhone = call.getString("phone", "");
        String body = call.getString("body", "");
        String cleaned = rawPhone == null ? "" : rawPhone.replaceAll("[^+\\\\d]", "");
        if (cleaned.length() < 3) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            call.resolve(ret);
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + cleaned));
            if (body != null && !body.isEmpty()) {
                intent.putExtra("sms_body", body);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not open SMS composer.", ex);
        }
    }

    @PluginMethod
    public void openGoogleContact(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (rawUrl == null || !rawUrl.startsWith("https://contacts.google.com/")) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            call.resolve(ret);
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(rawUrl));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not open Google Contacts.", ex);
        }
    }

    @PluginMethod
    public void schedulePeriodicSync(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        int intervalHours = call.getInt("intervalHours", 12);
        long intervalMs = Math.max(4, Math.min(24, intervalHours)) * 60L * 60L * 1000L;
        try {
            JobScheduler scheduler = (JobScheduler) getContext().getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (scheduler == null) {
                JSObject ret = new JSObject();
                ret.put("scheduled", false);
                call.resolve(ret);
                return;
            }
            if (!enabled) {
                scheduler.cancel(NepaayuContactsSyncJobService.JOB_ID);
                JSObject ret = new JSObject();
                ret.put("scheduled", true);
                call.resolve(ret);
                return;
            }
            ComponentName component = new ComponentName(getContext(), NepaayuContactsSyncJobService.class);
            JobInfo jobInfo = new JobInfo.Builder(NepaayuContactsSyncJobService.JOB_ID, component)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(intervalMs)
                .setPersisted(true)
                .build();
            int result = scheduler.schedule(jobInfo);
            JSObject ret = new JSObject();
            ret.put("scheduled", result == JobScheduler.RESULT_SUCCESS);
            call.resolve(ret);
        } catch (Exception ex) {
            JSObject ret = new JSObject();
            ret.put("scheduled", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void consumePendingBackgroundSync(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(
            NepaayuContactsSyncJobService.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        boolean due = prefs.getBoolean(NepaayuContactsSyncJobService.KEY_PENDING_SYNC, false);
        if (due) {
            prefs.edit().putBoolean(NepaayuContactsSyncJobService.KEY_PENDING_SYNC, false).apply();
        }
        JSObject ret = new JSObject();
        ret.put("due", due);
        call.resolve(ret);
    }
}
`;
fs.writeFileSync(
  path.join(javaPkgDir, 'ContactsBridgePlugin.java'),
  contactsBridgePluginJava,
  'utf8',
);

let updatedManifest = fs.readFileSync(manifestPath, 'utf8');
let widgetManifestUpdated = false;

if (!updatedManifest.includes('android:windowSoftInputMode')) {
  const updated = updatedManifest.replace(
    /(<activity\b[^>]*android:name="\.MainActivity")/,
    '$1\n            android:windowSoftInputMode="adjustResize"',
  );
  if (updated !== updatedManifest) {
    updatedManifest = updated;
    widgetManifestUpdated = true;
  }
}

if (!updatedManifest.includes('android:scheme="nepaayu"')) {
  const deepLinkFilter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="nepaayu" android:host="open" />
            </intent-filter>`;
  updatedManifest = updatedManifest.replace(
    /(<activity[\s\S]*?android:name="\.MainActivity"[\s\S]*?>)/,
    `$1${deepLinkFilter}`,
  );
  widgetManifestUpdated = true;
}

if (!updatedManifest.includes('NepaayuSmallWidgetProvider')) {
  const widgetReceivers = `
        <receiver
            android:name=".NepaayuSmallWidgetProvider"
            android:exported="true"
            android:label="@string/widget_small_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/nepaayu_small_widget_info" />
        </receiver>

        <receiver
            android:name=".NepaayuLargeWidgetProvider"
            android:exported="true"
            android:label="@string/widget_large_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/nepaayu_large_widget_info" />
        </receiver>
    </application>`;
  updatedManifest = updatedManifest.replace('</application>', widgetReceivers);
  widgetManifestUpdated = true;
}

if (!updatedManifest.includes('NepaayuContactsSyncJobService')) {
  const syncServiceDecl = `
        <service
            android:name=".NepaayuContactsSyncJobService"
            android:permission="android.permission.BIND_JOB_SERVICE"
            android:exported="false" />
    </application>`;
  updatedManifest = updatedManifest.replace('</application>', syncServiceDecl);
  widgetManifestUpdated = true;
}

if (!updatedManifest.includes('xmlns:tools=')) {
  updatedManifest = updatedManifest.replace(
    /<manifest\b/,
    '<manifest xmlns:tools="http://schemas.android.com/tools"',
  );
  widgetManifestUpdated = true;
}

const restoreReceiverBlock = `
        <receiver
            android:name="com.capacitorjs.plugins.localnotifications.LocalNotificationRestoreReceiver"
            android:directBootAware="true"
            android:exported="false"
            tools:node="merge">
            <intent-filter>
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
            </intent-filter>
        </receiver>`;

if (!updatedManifest.includes('android.intent.action.MY_PACKAGE_REPLACED')) {
  updatedManifest = updatedManifest.replace(
    '</application>',
    `${restoreReceiverBlock}\n    </application>`,
  );
  widgetManifestUpdated = true;
} else if (
  updatedManifest.includes(
    'com.capacitorjs.plugins.localnotifications.LocalNotificationRestoreReceiver',
  ) &&
  !updatedManifest.includes('tools:node="merge"')
) {
  updatedManifest = updatedManifest.replace(
    /<receiver\b[^>]*android:name="com\.capacitorjs\.plugins\.localnotifications\.LocalNotificationRestoreReceiver"[^>]*>[\s\S]*?<\/receiver>/,
    restoreReceiverBlock.trimStart(),
  );
  widgetManifestUpdated = true;
}

if (widgetManifestUpdated) {
  fs.writeFileSync(manifestPath, updatedManifest, 'utf8');
}
console.log('Generated Android Home Screen Widgets, WidgetBridgePlugin, ContactsBridgePlugin, JobScheduler service, merged notification restore filters, and deep links.');



