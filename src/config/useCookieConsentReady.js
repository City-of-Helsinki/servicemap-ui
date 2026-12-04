import { useEffect, useState } from 'react';

const READY_EVENT = 'hds-cookie-consent-ready';

// HDS fires the event once, so it is tracked from module load to also cover
// pages that mount after the consent instance has finished initializing
let consentInitialized = false;
if (typeof window !== 'undefined') {
  window.addEventListener(READY_EVENT, () => {
    consentInitialized = true;
  });
}

/**
 * HDS CookieConsentContextProvider reports ready as soon as the global consent
 * instance exists, which is before its site settings have finished loading.
 * Components calling the instance (e.g. CookieSettingsPage) must wait for the
 * HDS ready event instead.
 */
const useCookieConsentReady = () => {
  const [ready, setReady] = useState(consentInitialized);

  useEffect(() => {
    if (consentInitialized) {
      setReady(true);
      return undefined;
    }
    const onReady = () => setReady(true);
    window.addEventListener(READY_EVENT, onReady);
    return () => window.removeEventListener(READY_EVENT, onReady);
  }, []);

  return ready;
};

export default useCookieConsentReady;
