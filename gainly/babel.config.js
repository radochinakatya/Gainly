// Явный preset: release-сборка (Gradle → expo export:embed) обязана прогнать
// worklets/reanimated и React Compiler. Без этого файла Expo CLI подставляет
// тот же preset сам, но любая сборка мимо CLI получает бандл, который падает на старте.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
  };
};
