import * as SecureStore from 'expo-secure-store';

const KEY = 'gainly.qwen.apiKey';

/** Ключ API лежит в защищённом хранилище телефона, а не в резервной копии и не в БД. */
export async function getApiKey(): Promise<string> {
  try {
    return (await SecureStore.getItemAsync(KEY)) ?? '';
  } catch {
    return '';
  }
}

export async function setApiKey(value: string): Promise<void> {
  try {
    if (value.trim()) await SecureStore.setItemAsync(KEY, value.trim());
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // защищённое хранилище недоступно (например, веб): ключ просто не сохранится
  }
}
