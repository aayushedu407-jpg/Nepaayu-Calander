import fs from 'node:fs';
import path from 'node:path';

const gradlePath = path.resolve('android/app/build.gradle');
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');

if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');

  if (!gradle.includes('arm64-v8a')) {
    const ndkBlock = `
        ndk {
            abiFilters "arm64-v8a"
        }`;
    gradle = gradle.replace(/(defaultConfig\s*\{)/, `$1${ndkBlock}`);
  }

  // Also ensure APK splits aren't duplicating other ABIs and keep clean single arm64-v8a output
  fs.writeFileSync(gradlePath, gradle, 'utf8');
  console.log('Configured android/app/build.gradle for arm64-v8a only.');
} else {
  throw new Error('Missing android/app/build.gradle. Run `npx cap add android` first.');
}

if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const requiredPermissions = [
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.RECEIVE_BOOT_COMPLETED',
    'android.permission.VIBRATE',
  ];

  for (const perm of requiredPermissions) {
    if (!manifest.includes(perm)) {
      manifest = manifest.replace(
        /<application\b/,
        `    <uses-permission android:name="${perm}" />\n\n    <application`,
      );
    }
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Ensured notification & boot permissions in AndroidManifest.xml.');
} else {
  throw new Error('Missing android/app/src/main/AndroidManifest.xml.');
}
