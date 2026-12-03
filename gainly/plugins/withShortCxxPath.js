const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Windows: сборщик C++ (ninja) не создаёт папки с путём длиннее 260 символов, и сборка нативной части падает
 * на «No such file or directory». Выносим временные файлы CMake в короткую папку. На других системах ничего не меняется.
 */
module.exports = function withShortCxxPath(config) {
  return withAppBuildGradle(config, (c) => {
    if (process.platform !== 'win32' || c.modResults.contents.includes('gainlyShortCxx')) return c;
    // GAINLY_CXX_ROOT задаёт scripts/build-apk.ps1: каталог должен существовать до prebuild.
    const cxxRoot = (process.env.GAINLY_CXX_ROOT || 'C:/gcxx').replace(/\\/g, '/');
    const injected = c.modResults.contents.replace(
      /android \{[ \t]*\r?\n/,
      `android {\n    // gainlyShortCxx\n    externalNativeBuild {\n        cmake {\n            buildStagingDirectory file('${cxxRoot}')\n        }\n    }\n`,
    );
    if (injected === c.modResults.contents) {
      throw new Error('withShortCxxPath: в android/app/build.gradle не найден блок android {');
    }
    c.modResults.contents = injected;
    return c;
  });
};
