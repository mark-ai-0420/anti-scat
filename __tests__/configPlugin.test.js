const { configureManifest, configureAppBuildGradle, accessibilityXml } = require('../plugins/withAntiScatAndroid');
test('Android configuration is idempotent and keeps existing application entries', () => {
  const manifest = { application: [{ $: { 'android:name': '.MainApplication' }, service: [{ $: { 'android:name': 'UnrelatedService' } }] }] };
  configureManifest(manifest);
  const once = JSON.stringify(manifest);
  configureManifest(manifest);
  expect(JSON.stringify(manifest)).toBe(once);
  const services = manifest.application[0].service;
  expect(services).toHaveLength(3);
  expect(services[0].$['android:name']).toBe('UnrelatedService');
  const vpn = services.find(service => service.$['android:name'].endsWith('VpnService'));
  expect(vpn.$).toMatchObject({ 'android:permission': 'android.permission.BIND_VPN_SERVICE', 'android:exported': 'false', 'android:foregroundServiceType': 'specialUse' });
  expect(vpn.property[0].$['android:name']).toBe('android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE');
  const guard = services.find(service => service.$['android:name'].endsWith('AccessibilityService'));
  expect(guard.$['android:permission']).toBe('android.permission.BIND_ACCESSIBILITY_SERVICE');
  expect(guard['meta-data'][0].$['android:resource']).toBe('@xml/accessibility_service_config');
  expect(manifest['uses-permission'].map(entry => entry.$['android:name'])).toEqual(expect.arrayContaining(['android.permission.FOREGROUND_SERVICE', 'android.permission.FOREGROUND_SERVICE_SPECIAL_USE', 'android.permission.INTERNET']));
  expect(accessibilityXml).toContain('android:canRetrieveWindowContent="true"');
  expect(accessibilityXml).toContain('flagReportViewIds');
});
test('Android configuration creates a fresh service array', () => {
  const manifest = { application: [{ $: { 'android:name': '.MainApplication' } }] };
  configureManifest(manifest);
  expect(manifest.application[0].service).toHaveLength(2);
});

test('configureAppBuildGradle injects debuggableVariants = [] into react block', () => {
  const input = 'react {\n    entryFile = file("...")\n}';
  const output = configureAppBuildGradle(input);
  expect(output).toContain('debuggableVariants = []');
  expect(configureAppBuildGradle(output)).toBe(output); // idempotent
});
