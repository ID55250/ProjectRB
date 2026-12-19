import { useCallback, useEffect, useMemo, useState } from 'react';
import { CatalogContext, fetchCatalog, type ClientCatalog } from './lib/catalog.ts';
import { I18nContext, makeT } from './lib/i18n.ts';
import { prefs, type Lang } from './lib/prefs.ts';
import { sfx } from './lib/sound.ts';
import { Icon } from './components/Icon.tsx';
import { Logo } from './components/Logo.tsx';
import { Home } from './screens/Home.tsx';
import { RoomScreen } from './screens/RoomScreen.tsx';

function parseRoute(): string | null {
  const m = /^\/room\/([1-9][0-9]{5})\/?$/.exec(location.pathname);
  return m ? m[1] : null;
}

export function App() {
  const [lang, setLangState] = useState<Lang>(prefs.lang);
  const [muted, setMuted] = useState(sfx.muted);
  const [catalog, setCatalog] = useState<ClientCatalog | null>(null);
  const [catalogError, setCatalogError] = useState(false);
  const [room, setRoom] = useState<string | null>(parseRoute);

  const setLang = useCallback((l: Lang) => {
    prefs.lang = l;
    setLangState(l);
  }, []);
  const i18n = useMemo(() => ({ t: makeT(lang), lang, setLang }), [lang, setLang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const loadCatalog = useCallback(() => {
    setCatalogError(false);
    fetchCatalog().then(setCatalog, () => setCatalogError(true));
  }, []);
  useEffect(loadCatalog, [loadCatalog]);

  useEffect(() => {
    const onPop = () => setRoom(parseRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = useCallback((code: string | null) => {
    const path = code ? `/room/${code}` : '/';
    if (location.pathname !== path) history.pushState(null, '', path);
    setRoom(code);
    window.scrollTo({ top: 0 });
  }, []);

  const t = i18n.t;
  return (
    <I18nContext.Provider value={i18n}>
      <div className="app">
        <div className="bg" aria-hidden="true" />
        <header className="topbar">
          <button className="brand" onClick={() => !room && go(null)} aria-label={t('nav.home')} disabled={!!room}>
            <Logo size={36} />
            <span className="brand-text">
              <b>RB10</b>
              <small>{t('app.title')}</small>
            </span>
          </button>
          <div className="topbar-actions">
            <button
              className="btn ghost icon-btn"
              aria-label={t('nav.sound')}
              aria-pressed={!muted}
              onClick={() => {
                sfx.setMuted(!muted);
                setMuted(!muted);
                if (muted) sfx.click();
              }}
            >
              <Icon name={muted ? 'soundOff' : 'soundOn'} />
            </button>
            <button className="btn ghost lang-btn" onClick={() => setLang(lang === 'en' ? 'th' : 'en')} data-testid="lang-toggle">
              <Icon name="globe" size={18} />
              <span>{lang === 'en' ? 'TH' : 'EN'}</span>
            </button>
          </div>
        </header>
        {!catalog ? (
          <div className="splash">
            {catalogError ? (
              <>
                <p>Could not reach the server.</p>
                <button className="btn primary" onClick={loadCatalog}>
                  Retry
                </button>
              </>
            ) : (
              <div className="spinner" aria-label="Loading" />
            )}
          </div>
        ) : (
          <CatalogContext.Provider value={catalog}>
            {room ? <RoomScreen key={room} code={room} onExit={() => go(null)} /> : <Home onEnter={go} />}
          </CatalogContext.Provider>
        )}
      </div>
    </I18nContext.Provider>
  );
}
