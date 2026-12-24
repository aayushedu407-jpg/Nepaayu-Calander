import fs from 'node:fs';
import path from 'node:path';

const groovyGradlePath = path.resolve('android/app/build.gradle');
const kotlinGradlePath = path.resolve('android/app/build.gradle.kts');
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
const iconDir = path.resolve('android/app/src/main/res/drawable');
const iconPath = path.join(iconDir, 'ic_stat_patro.xml');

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

// Provide a valid monochrome drawable for @capacitor/local-notifications smallIcon
// (Android looks up smallIcon in res/drawable, not res/mipmap).
fs.mkdirSync(iconDir, { recursive: true });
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
fs.writeFileSync(iconPath, notificationIconXml, 'utf8');
console.log('Generated monochrome notification icon res/drawable/ic_stat_patro.xml.');
