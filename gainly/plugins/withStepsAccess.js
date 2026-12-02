const { AndroidConfig, withAndroidManifest } = require('@expo/config-plugins');

const SAMSUNG_HEALTH_PACKAGE = 'com.sec.android.app.shealth';

/**
 * Доступ к шагам без Health Connect:
 *  - ACTIVITY_RECOGNITION — для шагомера телефона (запрашивается в приложении);
 *  - <queries> с пакетом Samsung Health: без него Android 11+ скрывает приложение, и SDK не видит Samsung Health.
 */
module.exports = function withStepsAccess(config) {
  return withAndroidManifest(config, (c) => {
    AndroidConfig.Permissions.ensurePermissions(c.modResults, ['android.permission.ACTIVITY_RECOGNITION']);
    const manifest = c.modResults.manifest;
    manifest.queries = manifest.queries ?? [];
    const queries = manifest.queries;
    const has = queries.some((q) => (q.package ?? []).some((p) => p.$['android:name'] === SAMSUNG_HEALTH_PACKAGE));
    if (!has) {
      if (queries.length === 0) queries.push({});
      queries[0].package = [...(queries[0].package ?? []), { $: { 'android:name': SAMSUNG_HEALTH_PACKAGE } }];
    }
    return c;
  });
};
