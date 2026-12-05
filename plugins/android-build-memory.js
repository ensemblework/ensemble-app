// Keeps the Android build inside the memory of Expo's free build machine
// (4 vCPUs, about 16 GB). Without it, Gradle compiles several native (C++)
// libraries at once, each with about six compiler processes, next to its own
// 4 GB process and the Kotlin compiler, and the machine kills the build
// ("Gradle build daemon disappeared unexpectedly").
//
// - org.gradle.workers.max=1: one Gradle task at a time, so one C++ library
//   compiles at a time. EAS's own GRADLE_OPTS does not set it.
// - kotlin.daemon.jvmargs: a smaller Kotlin compiler process (it would
//   otherwise take the same 4 GB as Gradle).
const { withGradleProperties } = require('expo/config-plugins');

const PROPERTIES = {
  'org.gradle.workers.max': '1',
  'kotlin.daemon.jvmargs': '-Xmx2048m -XX:MaxMetaspaceSize=512m',
};

module.exports = function withAndroidBuildMemory(config) {
  return withGradleProperties(config, (gradle) => {
    for (const [key, value] of Object.entries(PROPERTIES)) {
      gradle.modResults = gradle.modResults.filter((item) => !(item.type === 'property' && item.key === key));
      gradle.modResults.push({ type: 'property', key, value });
    }
    return gradle;
  });
};
