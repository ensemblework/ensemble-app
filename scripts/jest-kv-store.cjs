// expo-sqlite's key-value store in tests: in memory (Jest has no SQLite). Mapped in package.json's app project.
const items = new Map();
const store = {
  getItem: (key) => (items.has(key) ? items.get(key) : null),
  setItem: (key, value) => void items.set(key, value),
  removeItem: (key) => void items.delete(key),
  clear: () => items.clear(),
  getItemAsync: async (key) => (items.has(key) ? items.get(key) : null),
  setItemAsync: async (key, value) => void items.set(key, value),
  removeItemAsync: async (key) => void items.delete(key),
};
module.exports = { __esModule: true, default: store, Storage: store };
