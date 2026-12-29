/** Everything the site remembers, all of it on this device. Private browsing may refuse, and then it lasts for the visit. */
export const KEYS = ["pay", "costs", "plan", "coached", "swiped", "colours", "lang", "visitor", "plans", "rated"] as const;
export type Key = (typeof KEYS)[number];

export const keep = (key: Key, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
};
export const kept = (key: Key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
/** Only our own keys: other sites can share this address and its storage */
export const eraseAll = () => KEYS.forEach((k) => keep(k, null));

/** Opens the start again, as if for the first time */
export const startAgain = () => {
  window.history.replaceState(null, "", window.location.pathname);
  window.location.reload();
};
