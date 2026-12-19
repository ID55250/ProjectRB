// Small persisted preferences. The session token lives in sessionStorage so
// every browser tab is its own player (handy for local testing) while a page
// refresh keeps your seat.

export type Lang = 'en' | 'th';

const LS = {
  name: 'rb10.name',
  color: 'rb10.color',
  lang: 'rb10.lang',
  muted: 'rb10.muted',
  motion: 'rb10.motion',
};

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function set(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

export const prefs = {
  get name() {
    return get(LS.name) ?? '';
  },
  set name(v: string) {
    set(LS.name, v);
  },
  get color() {
    const n = Number(get(LS.color));
    return Number.isInteger(n) && n >= 0 && n < 10 ? n : Math.floor(Math.random() * 10);
  },
  set color(v: number) {
    set(LS.color, String(v));
  },
  get lang(): Lang {
    const v = get(LS.lang);
    if (v === 'th' || v === 'en') return v;
    return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('th') ? 'th' : 'en';
  },
  set lang(v: Lang) {
    set(LS.lang, v);
  },
  get muted() {
    return get(LS.muted) === '1';
  },
  set muted(v: boolean) {
    set(LS.muted, v ? '1' : '0');
  },
};

export function sessionToken(): string {
  const key = 'rb10.token';
  try {
    let t = sessionStorage.getItem(key);
    if (!t || !/^[A-Za-z0-9_-]{16,64}$/.test(t)) {
      const bytes = new Uint8Array(18);
      crypto.getRandomValues(bytes);
      t = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      sessionStorage.setItem(key, t);
    }
    return t;
  } catch {
    return 'anon' + Math.random().toString(36).slice(2).padEnd(20, 'x');
  }
}
