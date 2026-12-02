const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Windows: сборщик C++ (ninja) не создаёт папки с путём длиннее 260 символов, и сборка нативной части падает
 * на «No such file or directory». Выносим временные файлы CMake в короткую папку. На других системах ничего не меняется.
 */
module.exports = function withShortCxxPath(config) {
  return withAppBuildGradle(config, (c) => {
    if (process.platform !== 'win32' || c.modResults.contents.includes('gainlyShortCxx')) return c;
    c.modResults.contents = c.modResults.contents.replace(
      /android \{\n/,
      `android {
    // gainlyShortCxx
    externalNativeBuild {
        cmake {
            buildStagingDirectory file('C:/gcxx')
        }
    }
`,
    );
    return c;
  });
};
