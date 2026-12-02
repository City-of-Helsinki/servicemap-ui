import LocalStorageUtility from '../../utils/localStorage';

const key = 'history:new';
const historyCount = 5;
const maxStoredCount = 50;
const formatVersion = 1;
const nextUpdateKey = 'history:updated';
const halfDay = 43200000; // Half day in milliseconds

// Only these fields are persisted per object_type; others keep base fields only
const typeFields = {
  address: ['name', 'full_name', 'municipality', 'isExact'],
  unit: ['id', 'name'],
  service: ['id', 'name'],
  servicenode: ['ids', 'name'],
  searchHistory: ['text'],
};

const pickStoredFields = (searchItem) => {
  const stored = { object_type: searchItem.object_type };
  const fields = typeFields[searchItem.object_type] || [];

  fields.forEach((field) => {
    if (searchItem[field] !== undefined) {
      stored[field] = searchItem[field];
    }
  });

  const { municipality } = stored;

  if (municipality && typeof municipality === 'object') {
    stored.municipality = { id: municipality.id, name: municipality.name };
  }
  return stored;
};

const isObject = (value) =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const isId = (value) =>
  (typeof value === 'number' && Number.isFinite(value)) ||
  (typeof value === 'string' && value !== '');

// Fields the consumers dereference for display and navigation, per object_type
const typeValidators = {
  address: (entry) => isObject(entry.name),
  unit: (entry) => isObject(entry.name) && isId(entry.id),
  service: (entry) => isObject(entry.name) && isId(entry.id),
  servicenode: (entry) =>
    isObject(entry.name) &&
    Array.isArray(entry.ids) &&
    entry.ids.length > 0 &&
    entry.ids.every(isId),
  searchHistory: (entry) => typeof entry.text === 'string' && entry.text !== '',
};

const isValidEntry = (entry) =>
  !!entry &&
  typeof entry === 'object' &&
  entry.v === formatVersion &&
  typeof entry.searchText === 'string' &&
  typeof entry.object_type === 'string' &&
  Number.isFinite(entry.weight) &&
  Number.isFinite(entry.weightedLastSearch) &&
  // SuggestionBox reads municipality.name for exact addresses
  (!entry.isExact ||
    (!!entry.municipality && typeof entry.municipality === 'object')) &&
  (typeValidators[entry.object_type]?.(entry) ?? true);

// Entries written by a newer format: not used by this version, but preserved
const isNewerVersionEntry = (entry) =>
  !!entry &&
  typeof entry === 'object' &&
  Number.isInteger(entry.v) &&
  entry.v > formatVersion;

// Storage failures (e.g. quota exceeded) must never break the caller
const safeSave = (storageKey, value) => {
  try {
    LocalStorageUtility.saveItem(storageKey, value);
  } catch (e) {
    console.warn(`Error while saving previous searches: ${e.message}`);
  }
};

// Reads stored history. Invalid and legacy (unversioned) entries are removed,
// reported and persisted; newer-version entries are returned separately so
// writers can keep them untouched.
const readStoredHistory = () => {
  const raw = LocalStorageUtility.getItem(key);

  if (!raw) {
    return { entries: [], newer: [] };
  }

  let parsed = null;

  try {
    parsed = JSON.parse(raw);
  } catch {
    // Handled below as non-array data
  }

  const isArray = Array.isArray(parsed);
  const entries = isArray ? parsed.filter(isValidEntry) : [];
  const newer = isArray ? parsed.filter(isNewerVersionEntry) : [];

  if (!isArray || entries.length + newer.length !== parsed.length) {
    console.warn('Invalid previous searches data found, repairing');
    safeSave(key, JSON.stringify([...entries, ...newer]));
  }
  return { entries, newer };
};

const readHistory = () => readStoredHistory().entries;

const writeHistory = (entries, newer) =>
  safeSave(key, JSON.stringify([...entries, ...newer]));

// Keeps at most maxStoredCount entries in total, newer-version ones included.
// Newer-version entries are preserved first, but room for the saved entry is
// guaranteed: if they alone fill the budget, only the last maxStoredCount - 1
// of them are kept. Current-version entries are evicted lowest
// weightedLastSearch first and the just-saved entry is never evicted.
const capHistory = (entries, saved, newer) => {
  const keptNewer = newer.slice(-(maxStoredCount - 1));
  const excess = entries.length + keptNewer.length - maxStoredCount;

  if (excess <= 0) {
    return { entries, newer: keptNewer };
  }

  const evicted = new Set(
    entries
      .filter((entry) => entry !== saved)
      .sort((a, b) => a.weightedLastSearch - b.weightedLastSearch)
      .slice(0, excess)
  );
  return {
    entries: entries.filter((entry) => !evicted.has(entry)),
    newer: keptNewer,
  };
};

// Update weights every 5 days
const updateWeights = (jsonData) => {
  const today = new Date();
  const nextUpdate = LocalStorageUtility.getItem(nextUpdateKey) || false;
  const nextUpdateDate = nextUpdate
    ? new Date(Number.parseInt(nextUpdate, 10))
    : null;

  if (!nextUpdateDate) {
    safeSave(nextUpdateKey, today.getTime());
    return;
  }

  // if 5 days has passed since last update
  const shouldUpdate = nextUpdateDate.getTime() < today.getTime();

  if (shouldUpdate) {
    try {
      jsonData.forEach((item) => {
        item.weight -= 1;
        if (item.weight < 0) {
          item.weight = 0;
        }
      });
    } catch (e) {
      console.warn(
        `Error while updating previous search weights: ${e.message}`
      );
    }

    safeSave(nextUpdateKey, today.getTime() + halfDay * 10);
  }
};

export const getPreviousSearches = () => {
  // Remove possible duplicates
  const filteredHistory = readHistory().filter(
    (obj, index, array) =>
      index ===
      array.findIndex(
        (item) =>
          item.object_type === obj.object_type &&
          item.searchText.toLowerCase() === obj.searchText.toLowerCase()
      )
  );

  // Sort history
  const sortedHistory = filteredHistory.sort(
    (a, b) => b.weightedLastSearch - a.weightedLastSearch
  );
  return sortedHistory.slice(0, historyCount);
};

export const getFullHistory = () => readHistory();

export const saveSearchToHistory = (searchText, searchItem) => {
  if (!searchText || searchText === '' || !searchItem) return;
  const today = new Date();

  const { entries: jsonData, newer } = readStoredHistory();

  let saved = jsonData.find(
    (item) =>
      item.searchText.toLowerCase() === searchText.toLowerCase() &&
      item.object_type === searchItem.object_type
  );

  if (!saved) {
    // Add new item to search history
    saved = {
      searchText,
      ...pickStoredFields(searchItem),
      weight: 1,
      weightedLastSearch: today.getTime(),
      v: formatVersion,
    };
    jsonData.push(saved);
  } else {
    const current = saved;
    // Update previously searched item weights
    const searchWeight =
      current.weight > 0
        ? today.getTime() + current.weight * halfDay
        : today.getTime();
    current.weightedLastSearch = searchWeight;
    current.weight =
      typeof current.weight === 'number' ? current.weight + 1 : 1;
  }

  updateWeights(jsonData);

  const capped = capHistory(jsonData, saved, newer);

  writeHistory(capped.entries, capped.newer);
};

export const removeSearchFromHistory = (suggestion, callback) => {
  // Remove matching item from history
  const { entries, newer } = readStoredHistory();
  const jsonData = entries.filter(
    (item) =>
      !(
        item.searchText === suggestion.searchText &&
        item.object_type === suggestion.object_type
      )
  );

  writeHistory(jsonData, newer);

  callback();
};
