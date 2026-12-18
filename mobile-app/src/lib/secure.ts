// Where the app keeps its session: the phone's keychain or keystore through
// expo-secure-store. The web build used for previews keeps it for the tab only.

import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const memory = new Map<string, string>();
const web = Platform.OS === "web";

export async function readSecret(key: string): Promise<string | null> {
  if (web) return memory.get(key) ?? globalThis.sessionStorage?.getItem(key) ?? null;
  return SecureStore.getItemAsync(key);
}

export async function writeSecret(key: string, value: string): Promise<void> {
  if (web) {
    memory.set(key, value);
    globalThis.sessionStorage?.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

export async function removeSecret(key: string): Promise<void> {
  if (web) {
    memory.delete(key);
    globalThis.sessionStorage?.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}
