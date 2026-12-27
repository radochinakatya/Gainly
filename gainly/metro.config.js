const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('catalog');
config.resolver.sourceExts.push('md');
config.transformer.babelTransformerPath = require.resolve('./metro-md-transformer');
module.exports = config;
