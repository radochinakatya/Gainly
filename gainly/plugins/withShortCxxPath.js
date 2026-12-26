const { withAppBuildGradle, withProjectBuildGradle } = require('expo/config-plugins');

/**
 * Windows: сборщик C++ (ninja) не создаёт папки с путём длиннее 260 символов, и сборка нативной части падает
 * на «No such file or directory». Выносим временные файлы CMake в короткую папку. На других системах ничего не меняется.
 * Касается и приложения, и нативных библиотек из node_modules (reanimated, worklets и т.д.): их .cxx иначе лежит
 * внутри node_modules, а ninja дописывает к нему ещё и полный путь исходника.
 */
module.exports = function withShortCxxPath(config) {
  if (process.platform !== 'win32') return config;
  // GAINLY_CXX_ROOT задаёт scripts/build-apk.ps1: каталог должен существовать до prebuild.
  const cxxRoot = (process.env.GAINLY_CXX_ROOT || 'C:/gcxx').replace(/\\/g, '/');

  config = withAppBuildGradle(config, (c) => {
    if (c.modResults.contents.includes('gainlyShortCxx')) return c;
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

  return withProjectBuildGradle(config, (c) => {
    if (c.modResults.contents.includes('gainlyShortCxxLibs')) return c;
    c.modResults.contents += `
// gainlyShortCxxLibs
subprojects { sub ->
    sub.plugins.withId('com.android.library') {
        def androidExt = sub.extensions.findByName('android')
        if (androidExt?.externalNativeBuild?.cmake != null) {
            androidExt.externalNativeBuild.cmake.buildStagingDirectory("${cxxRoot}/" + sub.name)
        }
    }
}
`;
    return c;
  });
};
