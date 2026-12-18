export const US_STATE_ABBREVIATIONS = {
  Alabama: 'AL',
  Alaska: 'AK',
  Arizona: 'AZ',
  Arkansas: 'AR',
  California: 'CA',
  Colorado: 'CO',
  Connecticut: 'CT',
  Delaware: 'DE',
  Florida: 'FL',
  Georgia: 'GA',
  Hawaii: 'HI',
  Idaho: 'ID',
  Illinois: 'IL',
  Indiana: 'IN',
  Iowa: 'IA',
  Kansas: 'KS',
  Kentucky: 'KY',
  Louisiana: 'LA',
  Maine: 'ME',
  Maryland: 'MD',
  Massachusetts: 'MA',
  Michigan: 'MI',
  Minnesota: 'MN',
  Mississippi: 'MS',
  Missouri: 'MO',
  Montana: 'MT',
  Nebraska: 'NE',
  Nevada: 'NV',
  'New Hampshire': 'NH',
  'New Jersey': 'NJ',
  'New Mexico': 'NM',
  'New York': 'NY',
  'North Carolina': 'NC',
  'North Dakota': 'ND',
  Ohio: 'OH',
  Oklahoma: 'OK',
  Oregon: 'OR',
  Pennsylvania: 'PA',
  'Rhode Island': 'RI',
  'South Carolina': 'SC',
  'South Dakota': 'SD',
  Tennessee: 'TN',
  Texas: 'TX',
  Utah: 'UT',
  Vermont: 'VT',
  Virginia: 'VA',
  Washington: 'WA',
  'West Virginia': 'WV',
  Wisconsin: 'WI',
  Wyoming: 'WY',
  'District of Columbia': 'DC',
};

export const normalizeState = (token) => {
  if (!token) {
    return null;
  }

  const trimmed = String(token).trim();
  const upper = trimmed.toUpperCase();

  if (Object.values(US_STATE_ABBREVIATIONS).includes(upper)) {
    return upper;
  }

  const fullName = Object.keys(US_STATE_ABBREVIATIONS).find(
    (name) => name.toUpperCase() === upper,
  );

  return fullName ? US_STATE_ABBREVIATIONS[fullName] : null;
};

const splitParts = (raw) =>
  String(raw || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

export const buildCityQuery = (raw) => {
  const parts = splitParts(raw);

  if (parts.length === 0) {
    return '';
  }

  if (parts.length === 1) {
    return parts[0];
  }

  if (parts.length === 2) {
    const code = normalizeState(parts[1]);
    if (code) {
      return `${parts[0]},${code},US`;
    }
    if (/^[A-Za-z]{2,3}$/.test(parts[1])) {
      return `${parts[0]},${parts[1].toUpperCase()}`;
    }
    return `${parts[0]},${parts[1]}`;
  }

  const rebuilt = [
    parts[0],
    normalizeState(parts[1]) || parts[1].toUpperCase(),
    parts[2].toUpperCase(),
  ];
  if (parts.length > 3) {
    rebuilt.push(...parts.slice(3));
  }
  return rebuilt.join(',');
};

export const formatLocationDisplay = (raw) => {
  const parts = splitParts(raw);

  if (parts.length === 0) {
    return '';
  }

  if (parts.length === 1) {
    return parts[0];
  }

  const second = normalizeState(parts[1]) || parts[1];
  return `${parts[0]}, ${second}`;
};

export const formatReverseGeocodeEntry = (entry) => {
  const name = entry?.name;
  if (!name) {
    return '';
  }

  if (entry.state) {
    const stateLabel = normalizeState(entry.state) || entry.state;
    return `${name}, ${stateLabel}`;
  }

  if (entry.country) {
    return `${name}, ${entry.country}`;
  }

  return name;
};
