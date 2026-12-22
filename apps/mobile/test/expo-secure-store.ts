const store = new Map<string, string>();

export const getItem = (key: string) => store.get(key) ?? null;
export const setItem = (key: string, value: string) => void store.set(key, value);
export const deleteItemAsync = async (key: string) => void store.delete(key);
