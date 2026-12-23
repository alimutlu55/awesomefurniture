/** What a person is told whose browser keeps nothing for the page. */
export const BLOCKED_STORAGE_MESSAGE = 'This browser blocks cookies and site data here, so your designs are not kept. Allow them, then load the page again.';

/** Stands in for the storage of such a browser: nothing is in it, and it says why when it is asked to keep something. */
export const BLOCKED_STORAGE: Storage = {
  length: 0, key: () => null, getItem: () => null, removeItem() {}, clear() {},
  setItem() { throw new Error(BLOCKED_STORAGE_MESSAGE); },
};
