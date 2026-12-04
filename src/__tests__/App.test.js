import { render, screen } from '@testing-library/react';
import { useLocation } from 'react-router';

import App from '../App';

const mocks = vi.hoisted(() => ({
  config: {},
  featureFlags: { smCookies: true },
  isEmbed: vi.fn(),
  trackPageView: vi.fn(),
  servicemapTrackPageView: vi.fn(),
  removeBanner: vi.fn(),
  MatomoTracker: vi.fn(),
}));

vi.mock('../../config', () => ({ default: mocks.config }));
vi.mock('../../config/featureFlags', () => ({ default: mocks.featureFlags }));
vi.mock('../utils/path', () => ({ isEmbed: mocks.isEmbed }));
vi.mock('../utils/tracking', () => ({
  servicemapTrackPageView: mocks.servicemapTrackPageView,
}));
vi.mock('../utils/locale', () => ({
  default: {
    intlData: () => ({
      locale: 'en',
      messages: {
        'app.title': 'Test title',
        'app.description': 'Test description',
        'app.og.image.alt': 'Test alt',
      },
    }),
  },
}));
vi.mock('../components/Matomo/hooks/useMatomo', () => ({
  default: () => ({ trackPageView: mocks.trackPageView }),
}));
vi.mock('../components/Matomo/MatomoTracker', () => ({
  default: mocks.MatomoTracker,
}));
vi.mock('../config/useCookieConsentSettings', () => ({
  default: () => ({ siteSettings: 'test-settings' }),
}));
vi.mock('react-redux', () => ({ useSelector: (selector) => selector() }));
vi.mock('../redux/selectors/user', () => ({ getLocale: () => 'en' }));
vi.mock('../redux/selectors/settings', () => ({
  selectMobility: () => 'wheelchair',
  selectSenses: () => ['hearing', 'visual'],
}));
vi.mock('react-helmet-async', () => ({ Helmet: () => null }));
vi.mock('../themes/ThemeWrapper', () => ({
  default: ({ children }) => children,
}));
vi.mock('../components', () => ({
  DataFetcher: () => <div data-testid="data-fetcher" />,
  Navigator: () => <div data-testid="navigator" />,
}));
vi.mock('../layouts', () => ({
  default: () => <div data-testid="default-layout" />,
}));
vi.mock('../layouts/EmbedLayout', () => ({
  default: () => <div data-testid="embed-layout" />,
}));
vi.mock('../views/EmbedderView', () => ({
  default: () => <div data-testid="embedder-view" />,
}));
vi.mock('hds-react', () => ({
  CookieBanner: () => <div data-testid="cookie-banner" />,
  CookieConsentContextProvider: ({ children }) => (
    <div data-testid="cookie-provider">{children}</div>
  ),
  useCookieConsentContext: () => ({ removeBanner: mocks.removeBanner }),
}));

const renderAt = (path) => {
  window.history.pushState({}, '', path);
  return render(<App />);
};

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // setupTests.js globally mocks useLocation to a fixed '/fi/' path
    vi.mocked(useLocation).mockImplementation(() => ({
      pathname: window.location.pathname,
      search: window.location.search,
    }));
    mocks.isEmbed.mockReturnValue(false);
    mocks.featureFlags.smCookies = true;
    Object.keys(mocks.config).forEach((key) => delete mocks.config[key]);
  });

  it.each([
    ['/en/', 'default-layout'],
    ['/en/embed/', 'embed-layout'],
    ['/en/embedder/', 'embedder-view'],
  ])('renders the matching layout for %s', async (path, testId) => {
    renderAt(path);

    expect(await screen.findByTestId(testId)).toBeInTheDocument();
    expect(screen.getAllByTestId(/layout|view/)).toHaveLength(1);
    expect(screen.getByTestId('navigator')).toBeInTheDocument();
    expect(screen.getByTestId('data-fetcher')).toBeInTheDocument();
  });

  it('removes the server-side injected styles on mount', async () => {
    const style = document.createElement('style');
    style.id = 'jss-server-side';
    document.head.appendChild(style);

    renderAt('/en/');
    await screen.findByTestId('default-layout');

    expect(document.getElementById('jss-server-side')).toBeNull();
  });

  describe('page view tracking', () => {
    it('tracks with custom dimensions when dimension ids are configured', async () => {
      mocks.config.matomoMobilityDimensionID = 1;
      mocks.config.matomoSensesDimensionID = 2;

      renderAt('/en/');
      await screen.findByTestId('default-layout');

      expect(mocks.servicemapTrackPageView).toHaveBeenCalled();
      expect(mocks.trackPageView).toHaveBeenCalledWith({
        href: window.location.href,
        customDimensions: [
          { id: 1, value: 'wheelchair' },
          { id: 2, value: 'hearing,visual' },
        ],
      });
    });

    it('tracks without custom dimensions when ids are missing', async () => {
      renderAt('/en/');
      await screen.findByTestId('default-layout');

      expect(mocks.trackPageView).toHaveBeenCalledWith({
        href: window.location.href,
      });
    });

    it('skips Matomo tracking in embed mode', async () => {
      mocks.isEmbed.mockReturnValue(true);

      renderAt('/en/embed/');
      await screen.findByTestId('embed-layout');

      expect(mocks.servicemapTrackPageView).toHaveBeenCalled();
      expect(mocks.trackPageView).not.toHaveBeenCalled();
    });
  });

  describe('cookie banner', () => {
    it('shows the banner and removes it on unmount', async () => {
      const { unmount } = renderAt('/en/');

      expect(await screen.findByTestId('cookie-banner')).toBeInTheDocument();
      expect(mocks.removeBanner).not.toHaveBeenCalled();

      unmount();
      expect(mocks.removeBanner).toHaveBeenCalled();
    });

    it.each([
      ['on the cookies page', '/en/cookies', () => {}],
      ['in embed mode', '/en/', () => mocks.isEmbed.mockReturnValue(true)],
      [
        'when the feature flag is off',
        '/en/',
        () => {
          mocks.featureFlags.smCookies = false;
        },
      ],
    ])('is hidden %s', async (_name, path, setup) => {
      setup();

      renderAt(path);
      await screen.findByTestId('default-layout');

      expect(screen.queryByTestId('cookie-banner')).toBeNull();
    });
  });

  describe('Matomo tracker', () => {
    it('is created when Matomo is configured', async () => {
      Object.assign(mocks.config, {
        matomoUrl: 'matomo.test',
        matomoSiteId: '1',
        matomoEnabled: 'true',
      });

      renderAt('/en/');
      await screen.findByTestId('default-layout');

      expect(mocks.MatomoTracker).toHaveBeenCalledWith(
        expect.objectContaining({
          urlBase: '//matomo.test/',
          siteId: '1',
          enabled: true,
        })
      );
    });

    it('is not created when Matomo is not configured', async () => {
      renderAt('/en/');
      await screen.findByTestId('default-layout');

      expect(mocks.MatomoTracker).not.toHaveBeenCalled();
    });
  });
});
