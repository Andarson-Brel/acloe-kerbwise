// Extends app.json. Plain HTTP (cleartext) is allowed on Android only when the build sets
// KERBWISE_ANDROID_CLEARTEXT=1, which only the `apk-test` profile in eas.json does. That profile
// exists to test a release APK against the local mock API (`node courier-server.js`), which is http://.
// Every other build keeps Android's default: HTTPS only.
module.exports = ({ config }) => {
  if (process.env.KERBWISE_ANDROID_CLEARTEXT !== '1') return config;
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ['expo-build-properties', { android: { usesCleartextTraffic: true } }]],
  };
};
