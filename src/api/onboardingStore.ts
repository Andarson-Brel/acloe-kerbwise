import AsyncStorage from '@react-native-async-storage/async-storage';

// Only a "seen the intro" flag. No courier or customer data.
const KEY = 'kerbwise.onboarding.v1';

export async function hasSeenOnboarding(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY)) === 'done';
  } catch {
    return false;
  }
}

export async function markOnboardingSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, 'done');
  } catch {
    // Worst case the intro shows again next launch.
  }
}

export async function resetOnboarding(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // Ignore.
  }
}
