import { fireEvent } from '@testing-library/react';
import React from 'react';
import { useLocation } from 'react-router';

import { changeTheme } from '../../../redux/actions/user';
import { getRenderWithProviders } from '../../../testUtils';
import TopBar from '../TopBar';

vi.mock('../../../redux/actions/user', () => ({
  changeTheme: vi.fn((theme) => ({ type: 'CHANGE_THEME', theme })),
}));
vi.mock('../../../redux/actions/settings', async (importOriginal) => ({
  ...(await importOriginal()),
  setMapType: vi.fn((mapType) => ({ type: 'SET_MAP_TYPE', mapType })),
}));
vi.mock('../../DesktopComponent', () => ({
  default: ({ children }) => <div>{children}</div>,
}));
vi.mock('../../MobileComponent', () => ({ default: () => null }));
vi.mock('../../ToolMenu', () => ({ default: () => null }));
vi.mock('../LanguageMenu', () => ({ default: () => null }));
vi.mock('../LanguageMenu/LanguageMenuComponent', () => ({
  default: () => null,
}));
vi.mock('../SMLogo', () => ({ default: () => null }));

const renderWithProviders = getRenderWithProviders({
  user: { theme: 'default', locale: 'en', page: 'home' },
  navigator: {},
  breadcrumb: [],
});

describe('<TopBar />', () => {
  beforeEach(() => {
    useLocation.mockReturnValue({ pathname: '/fi/', search: '' });
    localStorage.clear();
    changeTheme.mockClear();
  });

  it('saves the theme only as SM:theme when contrast is toggled', () => {
    const { container } = renderWithProviders(<TopBar />);
    fireEvent.click(container.querySelector('#ContrastLink'));

    expect(localStorage.getItem('SM:theme')).toBe('dark');
    expect(localStorage.getItem('theme')).toBeNull();
    expect(changeTheme).toHaveBeenCalledWith('dark');
  });

  it('restores the theme from SM:theme and ignores legacy theme key', () => {
    localStorage.setItem('theme', 'legacy-test-value');
    localStorage.setItem('SM:theme', 'test-theme');
    renderWithProviders(<TopBar />);

    expect(changeTheme).toHaveBeenCalledTimes(1);
    expect(changeTheme).toHaveBeenCalledWith('test-theme');
  });
});
