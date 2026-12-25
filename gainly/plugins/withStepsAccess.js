const { AndroidConfig, withAndroidManifest } = require('@expo/config-plugins');

const SAMSUNG_HEALTH_PACKAGE = 'com.sec.android.app.shealth';
const HEALTH_CONNECT_PACKAGE = 'com.google.android.apps.healthdata';
const READ_STEPS = 'android.permission.health.READ_STEPS';

function ensurePackageQuery(queries, name) {
  const has = queries.some((q) => (q.package ?? []).some((p) => p.$['android:name'] === name));
  if (has) return;
  if (queries.length === 0) queries.push({});
  queries[0].package = [...(queries[0].package ?? []), { $: { 'android:name': name } }];
}

/**
 * Доступ к шагам:
 *  - ACTIVITY_RECOGNITION — шагомер телефона;
 *  - READ_STEPS — только чтение шагов из Health Connect, куда их пишет Samsung Health;
 *  - <queries> на Samsung Health и Health Connect, иначе Android 11+ их не видит;
 *  - экран обоснования разрешений, без него Health Connect не показывает окно доступа.
 */
module.exports = function withStepsAccess(config) {
  return withAndroidManifest(config, (c) => {
    AndroidConfig.Permissions.ensurePermissions(c.modResults, ['android.permission.ACTIVITY_RECOGNITION', READ_STEPS]);
    const manifest = c.modResults.manifest;
    manifest.queries = manifest.queries ?? [];
    ensurePackageQuery(manifest.queries, SAMSUNG_HEALTH_PACKAGE);
    ensurePackageQuery(manifest.queries, HEALTH_CONNECT_PACKAGE);

    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults);
    activity['intent-filter'] = activity['intent-filter'] ?? [];
    const hasRationale = activity['intent-filter'].some((f) =>
      (f.action ?? []).some((a) => a.$['android:name'] === 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE'),
    );
    if (!hasRationale) {
      activity['intent-filter'].push({
        action: [{ $: { 'android:name': 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE' } }],
      });
    }

    app['activity-alias'] = app['activity-alias'] ?? [];
    const hasAlias = app['activity-alias'].some((a) => a.$['android:name'] === 'ViewPermissionUsageActivity');
    if (!hasAlias) {
      app['activity-alias'].push({
        $: {
          'android:name': 'ViewPermissionUsageActivity',
          'android:exported': 'true',
          'android:targetActivity': '.MainActivity',
          'android:permission': 'android.permission.START_VIEW_PERMISSION_USAGE',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.intent.action.VIEW_PERMISSION_USAGE' } }],
            category: [{ $: { 'android:name': 'android.intent.category.HEALTH_PERMISSIONS' } }],
          },
        ],
      });
    }
    return c;
  });
};
