// ============================================================
// BY ONE AYO — Device ID Utility
// Generates and persists a unique device identifier for guest users
// ============================================================

const DEVICE_ID_KEY = 'arena_device_id';

let cachedDeviceId: string | null = null;

export async function getOrCreateDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;

  try {
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    let deviceId = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (!deviceId) {
      deviceId = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      await AsyncStorage.setItem(DEVICE_ID_KEY, deviceId);
    }
    cachedDeviceId = deviceId;
    return deviceId;
  } catch {
    // Fallback: ephemeral ID (guest data lost on app restart)
    return `eph_${Date.now()}`;
  }
}
