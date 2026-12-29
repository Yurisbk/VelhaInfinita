import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
} from 'react';
import { sanitizeName } from '../utils/sanitizeName';
import { useI18n } from '../i18n/I18nContext';

interface PlayerContextValue {
  playerId: string;
  playerName: string;
  setPlayerName: (name: string) => void;
  hasConsented: boolean;
  giveConsent: (name: string) => void;
  /** Call after the server deleted the player: clears the cookies and starts over as a first visit. */
  forgetPlayer: () => void;
  /**
   * Call right before joining an online game: re-reads the cookies another tab may have changed. If the consent
   * is gone or the id changed, resets this tab (the consent gate shows again) and returns false.
   */
  confirmConsent: () => boolean;
  /** false while the id is known to have never reached the server (no ranked profile to look up). */
  mayHaveProfile: boolean;
  /** Bumped by markProfile: pages that show the ELO refetch on change. */
  profileVersion: number;
  /** Call when the server applied a ranked result: it now has a fresh profile for this id. */
  markProfile: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

const COOKIE_PLAYER    = 'ttt_player';
const COOKIE_CONSENT   = 'ttt_consent';
const COOKIE_PLAYER_ID = 'ttt_player_id';
const COOKIE_MAX_AGE   = 60 * 60 * 24 * 365; // 1 year
// Tells the other tabs of this browser that the data was deleted (BroadcastChannel, or the storage event where it is missing).
const DELETED_CHANNEL  = 'ttt_player';
const DELETED_KEY      = 'ttt_player_deleted';

function getCookie(name: string): string | null {
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

function setCookie(name: string, value: string, maxAge: number): void {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${maxAge}; path=/; SameSite=Lax${secure}`;
}

/** The id this browser consented with, read from the cookies right now (another tab may have changed them). */
export function readConsentedId(): string | null {
  return getCookie(COOKIE_CONSENT) === 'true' ? getCookie(COOKIE_PLAYER_ID) : null;
}

function uuidv4(): string {
  // randomUUID only exists in secure contexts (HTTPS/localhost); plain HTTP falls back to getRandomValues.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  // Fallback for a nickname that sanitizes to nothing, in the visitor's language.
  const defaultName = useI18n().t.common.player;
  // No cookie before consent (plan 2026-11-15-base-legal, C3): a new id lives only in memory until giveConsent.
  // A legacy ttt_player_id cookie is kept, so its ELO and data deletion still work.
  const [playerId, setPlayerId] = useState<string>(() => getCookie(COOKIE_PLAYER_ID) ?? uuidv4());
  // After a reload a consented id that never played ranked gets one lookup, answered 204 (no profile).
  const [mayHaveProfile, setMayHaveProfile] = useState<boolean>(() => getCookie(COOKIE_PLAYER_ID) !== null);
  // Read cookies synchronously so the first render (e.g. /perfil) already knows
  // whether the player consented and what their name is.
  const [hasConsented, setHasConsented]  = useState<boolean>(() => getCookie(COOKIE_CONSENT) === 'true');
  const [playerName, setPlayerNameState] = useState<string>(() =>
    getCookie(COOKIE_CONSENT) === 'true' ? sanitizeName(getCookie(COOKIE_PLAYER) ?? '', '') : '',
  );

  // Consent from an older version, or a deleted id cookie: persist the id so ELO and deletion keep pointing at it.
  useEffect(() => {
    if (hasConsented && getCookie(COOKIE_PLAYER_ID) === null) setCookie(COOKIE_PLAYER_ID, playerId, COOKIE_MAX_AGE);
  }, [hasConsented, playerId]);

  const setPlayerName = useCallback(
    (raw: string) => {
      const name = sanitizeName(raw, defaultName);
      setPlayerNameState(name);
      if (hasConsented) setCookie(COOKIE_PLAYER, name, COOKIE_MAX_AGE);
    },
    [hasConsented, defaultName],
  );

  const [profileVersion, setProfileVersion] = useState(0);

  // Back to "not consented" with whatever id the cookies hold now; no id cookie (deleted) gets a fresh one,
  // so a game played before reloading never reuses the deleted id.
  const reloadFromCookies = useCallback(() => {
    const id = getCookie(COOKIE_PLAYER_ID);
    setPlayerId(id ?? uuidv4());
    setMayHaveProfile(id !== null);
    setHasConsented(false);
    setPlayerNameState('');
  }, []);

  const channelRef = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === 'function') {
      const channel = new BroadcastChannel(DELETED_CHANNEL);
      channel.onmessage = reloadFromCookies;
      channelRef.current = channel;
      return () => { channel.close(); channelRef.current = null; };
    }
    const onStorage = (e: StorageEvent) => { if (e.key === DELETED_KEY) reloadFromCookies(); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [reloadFromCookies]);

  const giveConsent = useCallback((raw: string) => {
    const name = sanitizeName(raw, defaultName);
    // Another tab may have accepted first: keep its id, so one browser never splits into two players.
    const cookieId = getCookie(COOKIE_PLAYER_ID);
    const id = cookieId ?? playerId;
    setCookie(COOKIE_PLAYER_ID, id,     COOKIE_MAX_AGE);
    setCookie(COOKIE_CONSENT,   'true', COOKIE_MAX_AGE);
    setCookie(COOKIE_PLAYER,    name,   COOKIE_MAX_AGE);
    setPlayerId(id);
    if (cookieId) setMayHaveProfile(true);
    setHasConsented(true);
    setPlayerNameState(name);
  }, [playerId, defaultName]);

  const forgetPlayer = useCallback(() => {
    for (const name of [COOKIE_PLAYER_ID, COOKIE_PLAYER, COOKIE_CONSENT]) setCookie(name, '', 0);
    reloadFromCookies();
    if (channelRef.current) channelRef.current.postMessage('deleted');
    else {
      try { localStorage.setItem(DELETED_KEY, String(Date.now())); }
      catch { /* storage blocked: confirmConsent before each join still stops the other tabs */ }
    }
  }, [reloadFromCookies]);

  const confirmConsent = useCallback(() => {
    if (readConsentedId() === playerId) return true;
    reloadFromCookies();
    return false;
  }, [playerId, reloadFromCookies]);

  const markProfile = useCallback(() => {
    setMayHaveProfile(true);
    setProfileVersion((v) => v + 1);
  }, []);

  return (
    <PlayerContext.Provider value={{ playerId, playerName, setPlayerName, hasConsented, giveConsent, forgetPlayer, confirmConsent, mayHaveProfile, profileVersion, markProfile }}>
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer deve ser usado dentro de PlayerProvider');
  return ctx;
}
