const mem = new Map();

module.exports = {
  getItemAsync: jest.fn(async (key) => (mem.has(key) ? mem.get(key) : null)),
  setItemAsync: jest.fn(async (key, value) => {
    mem.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key) => {
    mem.delete(key);
  }),
  WHEN_UNLOCKED: 0,
};
