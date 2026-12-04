import config from '../../../../config';
import SettingsUtility from '../../../utils/settings';
import { toggleCity, toggleOrganization } from '../settings';

const [city] = config.cities;
const [{ id: organizationId }] = config.organizations;

const allFalse = (keys) => Object.fromEntries(keys.map((key) => [key, false]));

describe('city and organization settings storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('stores filters under prefixed keys and reads them back', async () => {
    const dispatch = vi.fn();
    await toggleCity({
      ...allFalse(config.cities),
      [city]: true,
    })(dispatch);
    await toggleOrganization({
      ...allFalse(config.organizations.map((org) => org.id)),
      [organizationId]: true,
    })(dispatch);

    expect(localStorage.getItem(`SM:city:${city}`)).toBe('true');
    expect(localStorage.getItem(`SM:organization:${organizationId}`)).toBe(
      'true'
    );
    expect(localStorage.getItem(`SM:${city}`)).toBeNull();
    expect(localStorage.getItem(`SM:${organizationId}`)).toBeNull();

    const settings = SettingsUtility.getSettingsFromLocalStorage();
    expect(settings.cities[city]).toBe(true);
    expect(settings.organizations[organizationId]).toBe(true);
  });

  it('ignores legacy unprefixed filter keys', () => {
    localStorage.setItem(`SM:${city}`, 'true');
    localStorage.setItem(`SM:${organizationId}`, 'true');

    const settings = SettingsUtility.getSettingsFromLocalStorage();
    expect(settings.cities[city]).toBe(false);
    expect(settings.organizations[organizationId]).toBe(false);
  });
});
