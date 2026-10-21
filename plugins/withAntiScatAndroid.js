const { withAndroidManifest, withDangerousMod, withAppBuildGradle, AndroidConfig } = require('@expo/config-plugins');
const fs = require('fs/promises');
const path = require('path');

const PREFIX = 'expo.modules.antiscatengine.';
const accessibilityXml = `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
  android:accessibilityEventTypes="typeWindowStateChanged|typeWindowContentChanged|typeViewTextChanged"
  android:accessibilityFeedbackType="feedbackGeneric"
  android:notificationTimeout="200"
  android:canRetrieveWindowContent="true"
  android:accessibilityFlags="flagReportViewIds|flagRetrieveInteractiveWindows"
  android:description="@string/anti_scat_accessibility_description" />
`;

function configureManifest(manifest) {
  const permissions = manifest['uses-permission'] || (manifest['uses-permission'] = []);
  for (const name of ['INTERNET', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_SPECIAL_USE', 'POST_NOTIFICATIONS']) {
    if (!permissions.some(item => item.$['android:name'] === `android.permission.${name}`)) {
      permissions.push({ $: { 'android:name': `android.permission.${name}` } });
    }
  }
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow({ manifest });
  const services = app.service || (app.service = []);
  const replaceService = service => {
    const existing = services.findIndex(item => item.$['android:name'] === service.$['android:name']);
    if (existing >= 0) services[existing] = service; else services.push(service);
  };
  replaceService({
    $: { 'android:name': `${PREFIX}AntiScatVpnService`, 'android:permission': 'android.permission.BIND_VPN_SERVICE', 'android:exported': 'false', 'android:foregroundServiceType': 'specialUse' },
    'intent-filter': [{ action: [{ $: { 'android:name': 'android.net.VpnService' } }] }],
    property: [{ $: { 'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE', 'android:value': 'Local DNS filtering VPN for user-enabled gambling protection' } }]
  });
  replaceService({
    $: { 'android:name': `${PREFIX}AntiScatAccessibilityService`, 'android:permission': 'android.permission.BIND_ACCESSIBILITY_SERVICE', 'android:exported': 'true' },
    'intent-filter': [{ action: [{ $: { 'android:name': 'android.accessibilityservice.AccessibilityService' } }] }],
    'meta-data': [{ $: { 'android:name': 'android.accessibilityservice', 'android:resource': '@xml/accessibility_service_config' } }]
  });
  return manifest;
}

function configureAppBuildGradle(contents) {
  if (!contents.includes('debuggableVariants = []')) {
    return contents.replace(/react\s*\{/, 'react {\n    debuggableVariants = []');
  }
  return contents;
}

function withAntiScatAndroid(config) {
  config = withAndroidManifest(config, result => { configureManifest(result.modResults.manifest); return result; });
  config = withAppBuildGradle(config, result => {
    result.modResults.contents = configureAppBuildGradle(result.modResults.contents);
    return result;
  });
  return withDangerousMod(config, ['android', async result => {
    const res = path.join(result.modRequest.platformProjectRoot, 'app/src/main/res');
    await fs.mkdir(path.join(res, 'xml'), { recursive: true });
    await fs.mkdir(path.join(res, 'values'), { recursive: true });
    await fs.writeFile(path.join(res, 'xml/accessibility_service_config.xml'), accessibilityXml);
    await fs.writeFile(path.join(res, 'values/anti_scat_strings.xml'), `<?xml version="1.0" encoding="utf-8"?><resources><string name="anti_scat_accessibility_description">Reads browser addresses and visible WebView links to block gambling redirects. With your commitment lock enabled, intervenes on this app’s Settings removal controls. Processing stays on device. You can disable this service in Android Settings.</string></resources>`);
    return result;
  }]);
}
module.exports = withAntiScatAndroid;
module.exports.configureManifest = configureManifest;
module.exports.configureAppBuildGradle = configureAppBuildGradle;
module.exports.accessibilityXml = accessibilityXml;
