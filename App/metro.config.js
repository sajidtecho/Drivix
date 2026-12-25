const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Push 'tflite' to support loading TFLite files in the application
config.resolver.assetExts.push('tflite');

// Stub native-only react-native-maps on web to avoid codegenNativeComponent SSR/bundle crashes
const webMapsStubPath = path.resolve(__dirname, 'src/stubs/react-native-maps.web.tsx');
const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    platform === 'web' &&
    (moduleName === 'react-native-maps' || moduleName.startsWith('react-native-maps/'))
  ) {
    return {
      filePath: webMapsStubPath,
      type: 'sourceFile',
    };
  }

  if (typeof defaultResolveRequest === 'function') {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
