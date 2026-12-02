const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Подписывает release-сборку своим ключом из keystore/keystore.properties (файл и ключ в git не попадают).
 * Если файла нет, остаётся стандартная отладочная подпись, и сборка не ломается.
 */
module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    let g = c.modResults.contents;
    if (g.includes('gainlyRelease')) return c;
    g = g.replace(
      /signingConfigs \{\n/,
      `signingConfigs {
        gainlyRelease {
            def props = new Properties()
            def f = rootProject.file('../keystore/keystore.properties')
            if (f.exists()) {
                f.withInputStream { props.load(it) }
                storeFile rootProject.file('../' + props['storeFile'])
                storePassword props['storePassword']
                keyAlias props['keyAlias']
                keyPassword props['keyPassword']
            }
        }
`,
    );
    g = g.replace(/(release \{\n\s*\/\/ Caution![^\n]*\n\s*\/\/ see[^\n]*\n\s*)signingConfig signingConfigs\.debug/, `$1signingConfig rootProject.file('../keystore/keystore.properties').exists() ? signingConfigs.gainlyRelease : signingConfigs.debug`);
    c.modResults.contents = g;
    return c;
  });
};
