import { describe, expect, it } from 'vitest';
import { formatVolume, isVolumeKey, normalizeVolume, TANK_VOLUME_KEY } from './waterVolume';

describe('formatVolume', () => {
	it.each(['50 m³', '50m³', '50 m3', '50m3', '50 m^3', '50 cbm', '50 M3', ' 50 Kubikmeter '])(
		'reads %j as cubic metres',
		(value) => expect(formatVolume(TANK_VOLUME_KEY, value)).toBe('50 m³')
	);

	it.each(['50000 l', '50000l', '50000 L', '50000 Liter', '50000 litres', '50000 ltr.'])(
		'reads %j as litres',
		(value) => expect(formatVolume(TANK_VOLUME_KEY, value)).toBe('50000 l')
	);

	it('keeps the number as written when there is a unit', () => {
		expect(formatVolume(TANK_VOLUME_KEY, '50.000 l')).toBe('50.000 l');
		expect(formatVolume(TANK_VOLUME_KEY, '50 000 l')).toBe('50 000 l');
		expect(formatVolume(TANK_VOLUME_KEY, '1,5 m3')).toBe('1,5 m³');
	});

	it('reads a plain number as cubic metres', () => {
		expect(formatVolume(TANK_VOLUME_KEY, '50')).toBe('50 m³');
		expect(formatVolume(TANK_VOLUME_KEY, '12.5')).toBe('12.5 m³');
		expect(formatVolume('volume', '100')).toBe('100 m³');
		expect(formatVolume('water_volume', '2000')).toBe('2000 m³');
	});

	it('reads implausibly large plain numbers as litres', () => {
		expect(formatVolume(TANK_VOLUME_KEY, '999')).toBe('999 m³');
		expect(formatVolume(TANK_VOLUME_KEY, '1000')).toBe('1000 l');
		expect(formatVolume(TANK_VOLUME_KEY, '50000')).toBe('50000 l');
		expect(formatVolume('water_volume', '50000')).toBe('50000 l');
		expect(formatVolume('volume', '10000')).toBe('10000 l');
	});

	it('adds no unit to a plain capacity', () => {
		expect(formatVolume('capacity', '50')).toBe('50');
		expect(formatVolume('capacity', '50 m3')).toBe('50 m³');
	});

	it.each([
		'',
		'ca. 50 m3',
		'50-60 m³',
		'50 qm',
		'50 m2',
		'10000 gal',
		'10000 usgal',
		'500 hl',
		'2 ft³',
		'1.000.000',
		'yes'
	])('leaves %j unchanged', (value) => expect(formatVolume(TANK_VOLUME_KEY, value)).toBe(value));

	it('is stable when applied twice', () => {
		for (const value of ['50', '50000', '50m3', '12,5']) {
			const once = normalizeVolume(TANK_VOLUME_KEY, value);
			expect(normalizeVolume(TANK_VOLUME_KEY, once)).toBe(once);
		}
	});
});

describe('normalizeVolume', () => {
	it.each([
		['50', '50 m3'],
		['50 m³', '50 m3'],
		['50 cbm', '50 m3'],
		['50000', '50000 l'],
		['50000 Liter', '50000 l'],
		['ca. 50 m³', 'ca. 50 m³']
	])('writes %j as %j', (value, expected) =>
		expect(normalizeVolume(TANK_VOLUME_KEY, value)).toBe(expected)
	);
});

describe('isVolumeKey', () => {
	it('matches only volume tags', () => {
		expect(isVolumeKey(TANK_VOLUME_KEY)).toBe(true);
		expect(isVolumeKey('flow_rate')).toBe(false);
	});
});
