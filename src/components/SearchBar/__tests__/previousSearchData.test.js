import { getAddressNavigatorParamsConnector } from '../../../utils/address';
import LocalStorageUtility from '../../../utils/localStorage';
import {
  getFullHistory,
  getPreviousSearches,
  removeSearchFromHistory,
  saveSearchToHistory,
} from '../previousSearchData';

const validEntry = {
  searchText: 'test',
  object_type: 'service',
  name: { fi: 'Test' },
  id: 1,
  weight: 1,
  weightedLastSearch: 1000,
  v: 1,
};

describe('previous search timestamps', () => {
  it('reads the stored update timestamp as a number', () => {
    vi.spyOn(LocalStorageUtility, 'getItem').mockImplementation((key) =>
      key === 'history:updated' ? String(Date.now() + 86400000) : null
    );
    const saveItem = vi
      .spyOn(LocalStorageUtility, 'saveItem')
      .mockImplementation(() => {});

    saveSearchToHistory('library', { object_type: 'service' });

    expect(saveItem).toHaveBeenCalled();
  });
});

describe('previous search storage', () => {
  let store;
  let warn;

  beforeEach(() => {
    store = {};
    vi.spyOn(LocalStorageUtility, 'getItem').mockImplementation(
      (k) => store[k] ?? null
    );
    vi.spyOn(LocalStorageUtility, 'saveItem').mockImplementation((k, v) => {
      store[k] = v;
    });
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([undefined, '', '[]'])('returns [] for stored %j', (value) => {
    if (value !== undefined) store['history:new'] = value;

    expect(getPreviousSearches()).toEqual([]);
    expect(getFullHistory()).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each(['{not json', '{"a":1}', '"text"', '42'])(
    'resets invalid stored value %j on every function',
    (value) => {
      const operations = [
        () => expect(getPreviousSearches()).toEqual([]),
        () => expect(getFullHistory()).toEqual([]),
        () => saveSearchToHistory('abc', { object_type: 'unit' }),
        () => removeSearchFromHistory(validEntry, () => {}),
      ];

      operations.forEach((operation) => {
        store['history:new'] = value;
        warn.mockClear();

        expect(operation).not.toThrow();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(Array.isArray(JSON.parse(store['history:new']))).toBe(true);
      });
    }
  );

  it('drops only invalid entries and persists the cleaned array', () => {
    store['history:new'] = JSON.stringify([
      null,
      42,
      { ...validEntry, searchText: 5 },
      { ...validEntry, weight: '1' },
      { ...validEntry, weightedLastSearch: null },
      { searchText: 'x', weight: 1, weightedLastSearch: 1 },
      { ...validEntry, object_type: 'address', isExact: true },
      {
        ...validEntry,
        object_type: 'address',
        isExact: true,
        municipality: null,
      },
      validEntry,
    ]);

    expect(getFullHistory()).toEqual([validEntry]);
    expect(JSON.parse(store['history:new'])).toEqual([validEntry]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['service without name', { object_type: 'service', id: 1 }],
    ['service without id', { object_type: 'service', name: { fi: 'A' } }],
    ['unit without id', { object_type: 'unit', name: { fi: 'A' } }],
    ['address with string name', { object_type: 'address', name: 'A' }],
    [
      'servicenode with non-array ids',
      { object_type: 'servicenode', name: { fi: 'A' }, ids: 5 },
    ],
    [
      'servicenode with empty ids',
      { object_type: 'servicenode', name: { fi: 'A' }, ids: [] },
    ],
    ['searchHistory without text', { object_type: 'searchHistory' }],
  ])('drops %s', (_label, fields) => {
    const base = { weight: 1, weightedLastSearch: 1, v: 1 };
    store['history:new'] = JSON.stringify([
      { searchText: 'bad', ...base, ...fields },
      validEntry,
    ]);

    expect(getFullHistory()).toEqual([validEntry]);
    expect(getPreviousSearches()).toEqual([validEntry]);
    expect(JSON.parse(store['history:new'])).toEqual([validEntry]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('contains storage write failures and still runs the callback', () => {
    LocalStorageUtility.saveItem.mockImplementation(() => {
      throw new Error('quota');
    });
    const callback = vi.fn();

    [undefined, '1'].forEach((updated) => {
      store['history:updated'] = updated;
      warn.mockClear();

      expect(() =>
        saveSearchToHistory('abc', { object_type: 'unit' })
      ).not.toThrow();
      expect(warn).toHaveBeenCalledTimes(2);
    });

    warn.mockClear();
    expect(() => removeSearchFromHistory(validEntry, callback)).not.toThrow();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('leaves a valid array untouched and unwarned on all functions', () => {
    const second = {
      ...validEntry,
      searchText: 'other',
      weightedLastSearch: 2,
    };
    const serialized = JSON.stringify([validEntry, second]);
    store['history:new'] = serialized;

    expect(getFullHistory()).toEqual([validEntry, second]);
    expect(getPreviousSearches()).toEqual([validEntry, second]);
    expect(store['history:new']).toBe(serialized);

    removeSearchFromHistory(second, () => {});
    expect(JSON.parse(store['history:new'])).toEqual([validEntry]);

    saveSearchToHistory('test', { object_type: 'service' });
    expect(JSON.parse(store['history:new'])).toHaveLength(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it('persists only whitelisted fields per object_type and keeps navigation working', () => {
    const name = { fi: 'Testikatu 1', en: 'Test street 1' };
    const extra = { extra: 'x', postal_code_area: { postal_code: '00000' } };
    const items = [
      {
        object_type: 'address',
        name,
        full_name: name,
        municipality: { id: 'testcity', name: { fi: 'Testikaupunki' }, x: 1 },
        isExact: true,
        ...extra,
      },
      { object_type: 'unit', id: 1, name, ...extra },
      { object_type: 'service', id: 2, name, ...extra },
      { object_type: 'servicenode', ids: [3, 4], name, ...extra },
      { object_type: 'searchHistory', text: 'abc', ...extra },
      { object_type: 'other', id: 5, ...extra },
    ];
    items.forEach((item, i) => saveSearchToHistory(`s${i}`, item));

    const stored = getFullHistory().map((entry) => {
      expect(entry.v).toBe(1);
      const content = { ...entry };
      ['weight', 'weightedLastSearch', 'searchText', 'v'].forEach(
        (field) => delete content[field]
      );
      return content;
    });
    expect(stored).toEqual([
      {
        object_type: 'address',
        name,
        full_name: name,
        municipality: { id: 'testcity', name: { fi: 'Testikaupunki' } },
        isExact: true,
      },
      { object_type: 'unit', id: 1, name },
      { object_type: 'service', id: 2, name },
      { object_type: 'servicenode', ids: [3, 4], name },
      { object_type: 'searchHistory', text: 'abc' },
      { object_type: 'other' },
    ]);
    expect(getAddressNavigatorParamsConnector(getFullHistory()[0])).toEqual({
      municipality: 'testcity',
      name: 'Testikatu 1',
    });
  });

  it('discards unversioned entries, ignores newer-version entries and preserves them on write', () => {
    const legacy = { ...validEntry, searchText: 'legacy' };
    delete legacy.v;
    const newer = { searchText: 'newer', object_type: 'service', v: 2 };
    store['history:new'] = JSON.stringify([legacy, newer, validEntry]);

    expect(getFullHistory()).toEqual([validEntry]);
    expect(getPreviousSearches()).toEqual([validEntry]);
    expect(JSON.parse(store['history:new'])).toEqual([validEntry, newer]);
    expect(warn).toHaveBeenCalledTimes(1);

    saveSearchToHistory('fresh', { object_type: 'unit' });
    expect(JSON.parse(store['history:new']).map((e) => e.searchText)).toEqual([
      'test',
      'fresh',
      'newer',
    ]);

    removeSearchFromHistory(validEntry, () => {});
    expect(JSON.parse(store['history:new'])).toContainEqual(newer);
  });

  describe('valid data behaviour', () => {
    const now = 1_700_000_000_000;
    const halfDay = 43200000;
    const readStored = () => JSON.parse(store['history:new']);

    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(now);
      store['history:updated'] = String(now + 1000);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('dedups by text (case-insensitive) and type, increments weight and keeps stored content', () => {
      const first = { object_type: 'unit', id: 1, name: { fi: 'First' } };
      saveSearchToHistory('Same', first);
      saveSearchToHistory('same', {
        object_type: 'unit',
        id: 2,
        name: { fi: 'Second' },
      });
      saveSearchToHistory('same', { object_type: 'service' });

      const stored = readStored();
      expect(stored).toHaveLength(2);
      expect(stored[0]).toMatchObject({
        ...first,
        searchText: 'Same',
        weight: 2,
        weightedLastSearch: now + halfDay,
      });
      expect(stored[1]).toMatchObject({ object_type: 'service', weight: 1 });
    });

    it('decays weights every 5 days and clamps at 0', () => {
      const entry = (searchText, weight) => ({
        ...validEntry,
        searchText,
        weight,
      });
      const seed = () => {
        store['history:new'] = JSON.stringify([entry('a', 3), entry('b', 0)]);
      };

      // First run only records the next update time
      delete store['history:updated'];
      seed();
      saveSearchToHistory('new', { object_type: 'unit' });
      expect(store['history:updated']).toBe(now);
      expect(readStored().map((e) => e.weight)).toEqual([3, 0, 1]);

      // Not yet due
      store['history:updated'] = String(now + 1000);
      seed();
      saveSearchToHistory('new', { object_type: 'unit' });
      expect(readStored().map((e) => e.weight)).toEqual([3, 0, 1]);

      // Due: decay applies and next update moves 5 days ahead
      store['history:updated'] = String(now - 1000);
      seed();
      saveSearchToHistory('new', { object_type: 'unit' });
      expect(readStored().map((e) => e.weight)).toEqual([2, 0, 0]);
      expect(store['history:updated']).toBe(now + halfDay * 10);
    });

    it('returns at most 5 deduplicated entries, newest weighted first', () => {
      store['history:new'] = JSON.stringify([
        ...Array.from({ length: 6 }, (_, i) => ({
          ...validEntry,
          searchText: `item${i}`,
          weightedLastSearch: 100 + i,
        })),
        { ...validEntry, searchText: 'ITEM5', weightedLastSearch: 1 },
        { ...validEntry, searchText: 'item5', object_type: 'unit' },
      ]);

      expect(getPreviousSearches().map((e) => e.searchText)).toEqual([
        'item5',
        'item5',
        'item4',
        'item3',
        'item2',
      ]);
      expect(getFullHistory()).toHaveLength(8);
    });

    it('removes only the exact matching entry and runs the callback', () => {
      const callback = vi.fn();
      store['history:new'] = JSON.stringify([
        validEntry,
        { ...validEntry, object_type: 'unit' },
        { ...validEntry, searchText: 'other' },
      ]);

      removeSearchFromHistory(validEntry, callback);

      expect(readStored().map((e) => [e.searchText, e.object_type])).toEqual([
        ['test', 'unit'],
        ['other', 'service'],
      ]);
      expect(callback).toHaveBeenCalledTimes(1);
    });
  });

  it('caps history at 50, evicting lowest weightedLastSearch but never the saved entry', () => {
    const makeEntries = (start) =>
      Array.from({ length: 50 }, (_, i) => ({
        ...validEntry,
        searchText: `item${i}`,
        weightedLastSearch: start + i,
      }));

    [1000, Date.now() + 1e9].forEach((start) => {
      store['history:new'] = JSON.stringify(makeEntries(start));
      saveSearchToHistory('fresh', { object_type: 'service' });

      const names = JSON.parse(store['history:new']).map((e) => e.searchText);
      expect(names).toHaveLength(50);
      expect(names).toContain('fresh');
      expect(names).not.toContain('item0');
    });
  });

  it('applies the cap to the whole array including newer-version entries', () => {
    const current = (i) => ({
      ...validEntry,
      searchText: `item${i}`,
      weightedLastSearch: 1000 + i,
    });
    const newerEntries = (count) =>
      Array.from({ length: count }, (_, i) => ({
        searchText: `newer${i}`,
        object_type: 'service',
        v: 2,
      }));
    const saveAndRead = (stored) => {
      store['history:new'] = JSON.stringify(stored);
      saveSearchToHistory('fresh', { object_type: 'service' });
      return JSON.parse(store['history:new']).map((e) => e.searchText);
    };

    const mixed = saveAndRead([
      ...Array.from({ length: 50 }, (_, i) => current(i)),
      ...newerEntries(3),
    ]);
    expect(mixed).toHaveLength(50);
    expect(mixed).toContain('fresh');
    expect(mixed).toEqual(expect.arrayContaining(['newer0', 'newer2']));
    expect(mixed).not.toContain('item0');

    const onlyNewer = saveAndRead(newerEntries(60));
    expect(onlyNewer).toHaveLength(50);
    expect(onlyNewer).toContain('fresh');
    expect(onlyNewer).toContain('newer59');
    expect(onlyNewer).not.toContain('newer10');
  });
});
