import './hsl-icons.css';
import './index.css';
import './print.css';
import './service-map-icons.css';
import './App.css';

import { StyledEngineProvider } from '@mui/material';
// To add css variables for hds components
import {
  CookieBanner,
  CookieConsentContextProvider,
  useCookieConsentContext,
} from 'hds-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { IntlProvider, useIntl } from 'react-intl';
import { useSelector } from 'react-redux';
import {
  createBrowserRouter,
  createRoutesFromElements,
  Route,
  Routes,
  useLocation,
} from 'react-router';
import { RouterProvider } from 'react-router/dom';

import config from '../config';
import featureFlags from '../config/featureFlags';
import ogImage from './assets/images/servicemap-meta-img.png';
import { DataFetcher, Navigator } from './components';
import useMatomo from './components/Matomo/hooks/useMatomo';
import MatomoContext from './components/Matomo/matomo-context';
import MatomoTracker from './components/Matomo/MatomoTracker';
import useCookieConsentSettings from './config/useCookieConsentSettings';
import DefaultLayout from './layouts';
import EmbedLayout from './layouts/EmbedLayout';
import { selectMobility, selectSenses } from './redux/selectors/settings';
import { getLocale } from './redux/selectors/user';
import ThemeWrapper from './themes/ThemeWrapper';
import isClient from './utils';
import LocaleUtility from './utils/locale';
import { isEmbed } from './utils/path';
import { servicemapTrackPageView } from './utils/tracking';
import EmbedderView from './views/EmbedderView';

// General meta tags for app
function MetaTags() {
  const intl = useIntl();
  return (
    <Helmet>
      <title>{intl.formatMessage({ id: 'app.title' })}</title>
      <meta
        property="og:site_name"
        content={intl.formatMessage({ id: 'app.title' })}
      />
      {isClient() && <meta property="og:url" content={window.location} />}
      <meta
        property="og:description"
        content={intl.formatMessage({ id: 'app.description' })}
      />
      <meta property="og:image" data-react-helmet="true" content={ogImage} />
      <meta name="twitter:card" data-react-helmet="true" content="summary" />
      <meta
        name="twitter:image:alt"
        data-react-helmet="true"
        content={intl.formatMessage({ id: 'app.og.image.alt' })}
      />
    </Helmet>
  );
}

// HDS CookieBanner does not remove its banner element when unmounted
function RemoveCookieBannerOnUnmount() {
  const { removeBanner } = useCookieConsentContext();
  useEffect(() => () => removeBanner(), [removeBanner]);
  return null;
}

function App() {
  const locale = useSelector(getLocale);
  const intlData = LocaleUtility.intlData(locale);
  const { trackPageView } = useMatomo();
  const location = useLocation();
  const senses = useSelector(selectSenses);
  const mobility = useSelector(selectMobility);

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Remove the server-side injected CSS.
  useEffect(() => {
    const jssStyles = document.getElementById('jss-server-side');
    if (jssStyles) {
      jssStyles.remove();
    }
  }, []);

  useEffect(() => {
    // Simple custom servicemap page view tracking
    servicemapTrackPageView();

    if (!isEmbed()) {
      trackPageView({
        href: window.location.href,
        ...(config.matomoMobilityDimensionID &&
          config.matomoSensesDimensionID && {
            customDimensions: [
              { id: config.matomoMobilityDimensionID, value: mobility || '' },
              { id: config.matomoSensesDimensionID, value: senses?.join(',') },
            ],
          }),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search, mobility, senses]);

  const cookieConsentProps = useCookieConsentSettings();
  // Banner and settings page providers must not be mounted at the same time:
  // both would create the shared HDS instance and race its initialization
  const isCookiesPage = /\/cookies\/?$/.test(location.pathname);
  const showCookieBanner =
    mounted && !isEmbed() && featureFlags.smCookies && !isCookiesPage;

  return (
    <StyledEngineProvider>
      <ThemeWrapper>
        <IntlProvider {...intlData}>
          <MetaTags />
          {/* <StylesProvider generateClassName={generateClassName}> */}
          <div className="App">
            <Routes>
              <Route path="embedder/*" element={<EmbedderView />} />
              <Route path="embed/*" element={<EmbedLayout />} />
              <Route path="*" element={<DefaultLayout />} />
            </Routes>
            <Navigator />
            <DataFetcher />
            {showCookieBanner && (
              <CookieConsentContextProvider {...cookieConsentProps}>
                <CookieBanner />
                <RemoveCookieBannerOnUnmount />
              </CookieConsentContextProvider>
            )}
          </div>
          {/* </StylesProvider> */}
        </IntlProvider>
      </ThemeWrapper>
    </StyledEngineProvider>
  );
}

// Wrapper to get language route
function LanguageWrapper() {
  const matomoTracker = useMemo(() => {
    if (config.matomoUrl && config.matomoSiteId && config.matomoEnabled) {
      return new MatomoTracker({
        urlBase: `//${config.matomoUrl}/`,
        siteId: config.matomoSiteId,
        trackerUrl: 'tracker.php',
        srcUrl: 'piwik.min.js',
        enabled: config.matomoEnabled === 'true' && !isEmbed(),
        linkTracking: false,
        configurations: {
          requireCookieConsent: undefined,
        },
      });
    }

    return null;
  }, []);

  // Only create router on client side
  if (isClient()) {
    const router = createBrowserRouter(
      createRoutesFromElements(<Route path="/:lng/*" element={<App />} />)
    );

    return (
      <MatomoContext.Provider value={matomoTracker}>
        <RouterProvider router={router} />
      </MatomoContext.Provider>
    );
  }

  return (
    <Routes>
      <Route path="/:lng/*" element={<App />} />
    </Routes>
  );
}

export default LanguageWrapper;
