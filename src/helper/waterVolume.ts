/**
 * Water volume tags with their unit (issue #138). Pure: tag in, text out.
 *
 * A plain number means m³ in OSM (wiki: Key:water_tank:volume), but the unit
 * should always be given, as `m3` or `l`. Mappers spell units in many ways, so
 * known spellings are unified and anything else is returned unchanged rather
 * than guessed at. Tags are written with `m3`; the app shows `m³`.
 */
export const TANK_VOLUME_KEY = 'water_tank:volume';

const VOLUME_KEYS = new Set(['capacity', 'volume', TANK_VOLUME_KEY, 'water_volume']);

const CUBIC_METRE = 'm3';
const LITRE = 'l';

const UNIT_SPELLINGS: [RegExp, string][] = [
	[/^(m³|m\^?3|cbm|kubikmeter|cubic met(er|re)s?)$/i, CUBIC_METRE],
	[/^(l|lt|ltr|lit(er|re)s?)\.?$/i, LITRE]
];

/**
 * Many plain volumes are really litres (the wiki warns about it, and FireYak up
 * to 2.21 saved tank volumes that way), so they are read as litres from here on:
 * as m³ they would promise 1000 times the water that is there. The other keys
 * are also used for ponds, which can hold a few thousand m³.
 */
const TANK_LITRES_FROM = 1000;
const OTHER_LITRES_FROM = 10000;

export const isVolumeKey = (key: string): boolean => VOLUME_KEYS.has(key);

/** The value to write to OSM, with the wiki's unit symbols, e.g. `50cbm` → `50 m3`. */
export function normalizeVolume(key: string, value: string): string {
	const match = /^(\d+(?:[.,\s]\d+)*)\s*(\D.*)?$/.exec(value.trim());
	if (!match) return value;
	const [, amount, unit] = match;

	if (unit) {
		const known = UNIT_SPELLINGS.find(([spelling]) => spelling.test(unit.trim()));
		return known ? `${amount} ${known[1]}` : value;
	}

	// `capacity` is a generic key without a volume default, so no unit is made up.
	if (key === 'capacity') return value;

	// Several separators ("1.000.000") can't be read reliably.
	const number = Number(amount.replace(',', '.'));
	if (Number.isNaN(number)) return value;
	const litresFrom = key === TANK_VOLUME_KEY ? TANK_LITRES_FROM : OTHER_LITRES_FROM;
	return `${number} ${number >= litresFrom ? LITRE : CUBIC_METRE}`;
}

/** The value to show in the app, e.g. `50m3` → `50 m³`. */
export const formatVolume = (key: string, value: string): string =>
	normalizeVolume(key, value).replace(/^([\d.,\s]+ )m3$/, '$1m³');
