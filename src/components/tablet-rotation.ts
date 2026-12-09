import * as Device from 'expo-device';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect } from 'react';

/**
 * Phones stay in portrait (`orientation` in app.json). Tablets turn every way:
 * a native iPad build reads `UISupportedInterfaceOrientations~ipad`, and Expo
 * Go, which applies the app's portrait setting to every device, is told here
 * at launch that a tablet may rotate. The layout follows the window's width
 * (src/components/adaptive.ts), so a turned iPad gets the landscape layout.
 */
export function useTabletRotation() {
  useEffect(() => {
    if (process.env.EXPO_OS === 'web' || Device.deviceType !== Device.DeviceType.TABLET) return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.ALL).catch(() => undefined);
  }, []);
}
