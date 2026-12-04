import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

import { DefaultRoutes, EmbedRoutes } from '..';

const mocks = vi.hoisted(() => ({
  featureFlags: { smCookies: true },
  consentReady: true,
  stub: async (id) => {
    const { createElement } = await import('react');
    return {
      default: ({ children, ...props }) =>
        createElement(
          'div',
          { 'data-testid': id, 'data-props': JSON.stringify(props) },
          children
        ),
    };
  },
}));

vi.mock('../../../config/featureFlags', () => ({
  default: mocks.featureFlags,
}));
vi.mock('../../components', async () => ({
  ErrorTrigger: (await mocks.stub('ErrorTrigger')).default,
}));
vi.mock('../../config/useCookieConsentReady', () => ({
  default: () => mocks.consentReady,
}));
vi.mock('../../config/useCookieConsentSettings', () => ({
  default: () => ({ siteSettings: 'test-settings' }),
}));
vi.mock('hds-react', async () => ({
  CookieConsentContextProvider: (await mocks.stub('CookieProvider')).default,
  CookieSettingsPage: (await mocks.stub('CookieSettingsPage')).default,
}));
vi.mock('../../layouts/components/PageHandler', () =>
  mocks.stub('PageHandler')
);
vi.mock('../../layouts/components/ViewTitle', () => mocks.stub('ViewTitle'));
vi.mock('../../views/AddressView', () => mocks.stub('AddressView'));
vi.mock('../../views/AreaView', () => mocks.stub('AreaView'));
vi.mock('../../views/DivisionView', () => mocks.stub('DivisionView'));
vi.mock('../../views/EventDetailView', () => mocks.stub('EventDetailView'));
vi.mock('../../views/FeedbackView', () => mocks.stub('FeedbackView'));
vi.mock('../../views/HomeView', () => mocks.stub('HomeView'));
vi.mock('../../views/InfoView', () => mocks.stub('InfoView'));
vi.mock('../../views/SearchView', () => mocks.stub('SearchView'));
vi.mock('../../views/ServiceTreeView', () => mocks.stub('ServiceTreeView'));
vi.mock('../../views/ServiceView', () => mocks.stub('ServiceView'));
vi.mock('../../views/UnitView', () => mocks.stub('UnitView'));
vi.mock('../../views/UnitView/components/ExtendedData', () =>
  mocks.stub('ExtendedData')
);

const renderAt = (Routes, path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes />
    </MemoryRouter>
  );

const propsOf = (testId) =>
  JSON.parse(screen.getByTestId(testId).dataset.props);

describe('DefaultRoutes', () => {
  beforeEach(() => {
    mocks.featureFlags.smCookies = true;
    mocks.consentReady = true;
  });

  it.each([
    ['/', 'HomeView', 'home'],
    ['/search', 'SearchView', 'search'],
    ['/unit/1', 'UnitView', 'unit'],
    ['/service/1', 'ServiceView', 'service'],
    ['/event/1', 'EventDetailView', 'event'],
    ['/address/a/b', 'AddressView', 'address'],
    ['/services', 'ServiceTreeView', 'serviceTree'],
    ['/mobility', 'ServiceTreeView', 'mobilityTree'],
    ['/info', 'InfoView', 'info'],
    ['/info/some-page', 'InfoView', 'info'],
    ['/feedback', 'FeedbackView', 'feedback'],
    ['/unit/1/feedback', 'FeedbackView', 'unit'],
    ['/area', 'AreaView', 'area'],
    ['/division', 'DivisionView', 'division'],
    ['/division/a/b', 'DivisionView', 'division'],
  ])('%s renders %s with page handler "%s"', (path, view, page) => {
    renderAt(DefaultRoutes, path);

    expect(screen.getByTestId(view)).toBeInTheDocument();
    expect(propsOf('PageHandler').page).toBe(page);
  });

  it('renders a title for wrapped routes', () => {
    renderAt(DefaultRoutes, '/search');
    expect(propsOf('ViewTitle').messageId).toBe('general.pageTitles.search');
  });

  it('renders HomeView together with DivisionView on division routes', () => {
    renderAt(DefaultRoutes, '/division');

    expect(screen.getByTestId('HomeView')).toBeInTheDocument();
    expect(screen.queryByTestId('ViewTitle')).not.toBeInTheDocument();
  });

  it.each([
    ['/unit/1/events', 'events'],
    ['/unit/1/reservations', 'reservations'],
    ['/unit/1/services', 'services'],
    ['/unit/1/educationServices', 'educationServices'],
    ['/unit/1/educationServices/2024', 'educationServices'],
  ])('%s renders ExtendedData of type %s', (path, type) => {
    renderAt(DefaultRoutes, path);

    expect(propsOf('ExtendedData').type).toBe(type);
    expect(propsOf('PageHandler').page).toBe('unit');
  });

  it('renders ErrorTrigger with badUrl for unknown paths', () => {
    renderAt(DefaultRoutes, '/does/not/exist');

    expect(propsOf('ErrorTrigger').error).toBe('badUrl');
  });

  describe('cookies route', () => {
    it('renders the settings page with consent props once consent is ready', () => {
      renderAt(DefaultRoutes, '/cookies');

      expect(propsOf('CookieProvider').siteSettings).toBe('test-settings');
      expect(screen.getByTestId('CookieSettingsPage')).toBeInTheDocument();
    });

    it('does not render the settings page before consent is ready', () => {
      mocks.consentReady = false;
      renderAt(DefaultRoutes, '/cookies');

      expect(screen.getByTestId('CookieProvider')).toBeInTheDocument();
      expect(
        screen.queryByTestId('CookieSettingsPage')
      ).not.toBeInTheDocument();
    });

    it('falls through to ErrorTrigger when smCookies flag is off', () => {
      mocks.featureFlags.smCookies = false;
      renderAt(DefaultRoutes, '/cookies');

      expect(screen.getByTestId('ErrorTrigger')).toBeInTheDocument();
      expect(screen.queryByTestId('CookieProvider')).not.toBeInTheDocument();
    });
  });
});

describe('EmbedRoutes', () => {
  it.each([
    ['/unit/1', 'UnitView', 'unit'],
    ['/event/1', 'EventDetailView', 'event'],
    ['/search', 'SearchView', 'search'],
    ['/service/1', 'ServiceView', 'service'],
    ['/address/a/b', 'AddressView', 'address'],
    ['/division', 'DivisionView', 'division'],
    ['/division/a/b', 'DivisionView', 'division'],
    ['/area', 'AreaView', 'area'],
  ])('%s renders %s in embed mode', (path, view, page) => {
    renderAt(EmbedRoutes, path);

    expect(screen.getByTestId(view)).toBeInTheDocument();
    expect(propsOf('PageHandler')).toEqual({ embed: true, page });
    expect(screen.queryByTestId('ViewTitle')).not.toBeInTheDocument();
  });

  it('renders nothing for unknown paths', () => {
    renderAt(EmbedRoutes, '/info');

    expect(screen.queryByTestId('PageHandler')).not.toBeInTheDocument();
  });
});
