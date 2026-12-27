const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('catalog');
config.resolver.sourceExts.push('md');
if (!config.resolver.assetExts.includes('wasm')) config.resolver.assetExts.push('wasm');
config.transformer.babelTransformerPath = require.resolve('./metro-md-transformer');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  middleware(req, res, next);
};
module.exports = config;
