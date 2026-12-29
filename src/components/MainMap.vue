<template>
	<div :class="{ darkMap: isDarkMode && !isSatellite }" style="height: 100%; width: 100%">
		<div id="map" style="height: 100%; width: 100%"></div>
		<AddressSearchBar
			:map-center="mapCenterForSearch"
			@select-result="onSearchResultSelected"
			@about-click="router.push('/about')"
			@settings-click="router.push('/settings')"
			@clear-search="onSearchCleared"
		/>
		<!-- About FAB Button -->
		<ion-fab v-if="!isMobile" vertical="top" horizontal="start" slot="fixed">
			<ion-fab-button
				class="md-small"
				color="light"
				size="small"
				@click="router.push('/about')"
				:title="$t('about.openInfo')"
			>
				<ion-icon :icon="informationCircle"></ion-icon>
			</ion-fab-button>
		</ion-fab>
		<ion-fab
			class="layers-fab"
			:class="{ 'layers-fab-offline': !isOnline }"
			vertical="top"
			horizontal="start"
			slot="fixed"
		>
			<ion-fab-button
				class="md-small"
				color="light"
				size="small"
				@click="openLayerSelector($event)"
				:title="$t('map.layers.openSelector')"
			>
				<ion-icon :icon="layers"></ion-icon>
			</ion-fab-button>
		</ion-fab>
		<!-- Settings FAB Button -->
		<ion-fab v-if="!isMobile" vertical="top" horizontal="end" slot="fixed">
			<ion-fab-button
				class="md-small"
				color="light"
				size="small"
				@click="router.push('/settings')"
				:title="$t('settings.title')"
			>
				<ion-icon :icon="settings"></ion-icon>
			</ion-fab-button>
		</ion-fab>
		<!-- Reset View / Compass FAB (only visible when pitch or bearing changed) -->
		<ion-fab v-if="showResetView" vertical="top" horizontal="end" slot="fixed" class="compass-fab">
			<ion-fab-button
				class="md-small"
				color="light"
				size="small"
				@click="resetView"
				:title="$t('map.resetView')"
			>
				<ion-icon
					:icon="compass"
					:style="{ transform: `rotate(${compassRotation}deg)` }"
				></ion-icon>
			</ion-fab-button>
		</ion-fab>
		<!-- Zoom FAB Buttons -->
		<ion-fab
			v-if="showZoomButtons"
			vertical="center"
			horizontal="end"
			slot="fixed"
			class="zoom-fab"
		>
			<ion-fab-button
				color="light"
				@click="zoomIn"
				size="small"
				:title="$t('map.zoomIn')"
				class="md-small"
			>
				<ion-icon :icon="add"></ion-icon>
			</ion-fab-button>
			<ion-fab-button
				color="light"
				@click="zoomOut"
				size="small"
				:title="$t('map.zoomOut')"
				class="md-small"
			>
				<ion-icon :icon="remove"></ion-icon>
			</ion-fab-button>
		</ion-fab>
		<ion-fab vertical="bottom" horizontal="start" slot="fixed">
			<ion-fab-button
				color="light"
				@click="router.push('/supplypipe')"
				:title="$t('pumpCalculation.openInfo')"
			>
				<ion-icon :icon="analyticsOutline"></ion-icon>
			</ion-fab-button>
		</ion-fab>
		<!-- Marker fetch indicator — visible for background refreshes too, so the
		     user sees activity while Overpass data loads for the current view -->
		<div v-if="isFetchingMarkers" class="marker-loading-indicator">
			<ion-spinner name="crescent" color="primary"></ion-spinner>
		</div>
		<ion-fab class="location-fab" vertical="bottom" horizontal="end" slot="fixed">
			<ion-fab-button color="light" @click="showUserLocation" title="Location">
				<ion-spinner v-show="waitingForLocation" color="primary"></ion-spinner>
				<ion-icon
					v-show="!waitingForLocation"
					:icon="watchId ? navigate : navigateOutline"
				></ion-icon>
			</ion-fab-button>
		</ion-fab>
		<ion-fab vertical="bottom" horizontal="end" slot="fixed">
			<ion-fab-button color="light" @click="router.push('/nearbysources')" title="Nearby">
				<ion-icon :icon="nearbyMarker" size="large"></ion-icon>
			</ion-fab-button>
		</ion-fab>
		<!-- Add Hydrant FAB -->
		<ion-fab class="add-hydrant-fab" vertical="bottom" horizontal="end" slot="fixed">
			<ion-fab-button color="primary" @click="startAdding" :title="$t('markerEdit.title.add')">
				<ion-icon :icon="addOutline"></ion-icon>
			</ion-fab-button>
		</ion-fab>
		<!-- Side-panel layout only; on phones the details are in the bottom sheet. -->
		<RouteDetailsCard v-if="!isMobile" />
		<LayerSelectorModal
			:is-open="layerModalOpen"
			:event="layerSelectorEvent"
			@update:is-open="layerModalOpen = $event"
		/>
	</div>
</template>
<script lang="ts" setup>
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { layers as protomapsLayers } from '@protomaps/basemaps';
import selectedMarkerIconUrl from '../assets/markers/selectedmarker.png';
import { nextTick, onMounted, watch, ref, onUnmounted } from 'vue';
import { debounce } from '@/helper/helper';
import {
	getMarkersForView,
	getNearbyMarkers,
	nearbyOutlinesPending,
	markerIconUrls,
	isFetchingMarkers,
	markerFetchFailed,
	markerCacheVersion
} from '@/mapHandler/markerHandler';
import { useNetworkStatus } from '@/composable/networkStatus';
import {
	STATUS_BADGE_IMAGE,
	STATUS_BADGE_PIXEL_RATIO,
	SURVEY_BADGE_IMAGE,
	statusBadgeImageData,
	surveyBadgeImageData,
	type BadgeStatus
} from '@/mapHandler/statusBadges';
import { SURVEY_AGE_BADGES } from '@/helper/surveyAge';
import { surveyToday, trackSurveyDay } from '@/composable/surveyDay';
import { useRoute, useRouter } from 'vue-router';
import { useMapMarkerStore } from '@/store/mapMarkerStore';
import { useDarkMode } from '@/composable/darkModeDetection';
import { IonFab, IonFabButton, IonIcon, IonSpinner, toastController } from '@ionic/vue';
import LayerSelectorModal from '@/components/LayerSelectorModal.vue';
import AddressSearchBar from '@/components/AddressSearchBar.vue';
import RouteDetailsCard from '@/components/RouteDetailsCard.vue';
import { useScreenDetection } from '@/composable/screenDetection';
import { usePhotonSearch, type PhotonFeature } from '@/composable/photonSearch';
import {
	informationCircle,
	analyticsOutline,
	navigate,
	navigateOutline,
	add,
	remove,
	settings,
	addOutline,
	layers,
	compass
} from 'ionicons/icons';
import { PUMP_LINE_LAYER_PREFIX, usePumpCalculation } from '@/composable/pumpCalculation';
import nearbyMarker from '@/assets/icons/nearbyMarker.svg';
import { useNearbyWaterSource } from '@/composable/nearbyWaterSource';
import { useDefaultStore } from '@/store/defaultStore';
import { Geolocation } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';
import { type MapLayerSetting, useSettingsStore } from '@/store/settingsStore';
import { useMarkerEditStore } from '@/store/markerEditStore';
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import { GeoPoint, GeoBounds, distanceTo } from '@/types/geo';
import {
	getRoutedPath,
	isRoutingCancelled,
	type HoseRoute,
	type RouteTargetInput
} from '@/mapHandler/nearbyRouting';
import { accessTargetPoint, resolveAccessPoint } from '@/mapHandler/waterSourceAccess';
import {
	addRouteBadgeLayer,
	addRouteLayers,
	pulseRouteLayers,
	routeHitLayerId,
	routeLayerIds,
	routeRunFeatures,
	setRouteHighlight
} from '@/mapHandler/routeLayers';
import {
	RouteFreshness,
	isRouteDataComplete,
	onRoutingDataArrived
} from '@/mapHandler/routingData';
import { prefetchMapView, prefetchRouteWindow, updateGpsRing } from '@/offline/routingPrefetch';
import { MAP_MOVE_IDLE_MS } from '@/offline/precachePolicy';
import { badgeTone, routeBadge } from '@/helper/routeDetails';
import { useCrossCountryNote } from '@/composable/crossCountryNote';
import { useRouteDetails, type TappedRun } from '@/composable/routeDetails';
import { parseHydrantPressure } from '@/helper/hosePressure';
import { detectWaterAt } from '@/mapHandler/waterDetection';
import { getAreaOutline, cachedOutline, getContainingWaterOutline } from '@/mapHandler/areaOutline';
import { toRef } from '@/helper/osmRef';
import { isAreaType } from '@/helper/osmElement';
import { usePumpCalculationStore } from '@/store/pumpCalculationSettings';
import { outdoorsFlavor } from '@/map/outdoorsFlavor';
import { nightFlavor } from '@/map/nightFlavor';
import { satelliteFlavor } from '@/map/satelliteFlavor';
import { coerceRef } from '@/helper/osmRef';
import { emergencyOf } from '@/helper/operationalStatus';

const MAP_ELEMENT_ID = 'map';
const MOVE_DEBOUNCE_MS = 300;
const DISABLE_CLUSTERING_ZOOM = 14;
const CLUSTER_RADIUS = 50;
const MARKER_SOURCE_ID = 'markers';
const MARKER_STATUS_BADGE_LAYER = 'marker-status-badge';
const MARKER_SURVEY_BADGE_LAYER = 'marker-survey-badge';
const SELECTED_PATH_SOURCE = 'selected-path';
// Route runs (on-road, off-road dashed, steep ticks) share this prefix.
const SELECTED_PATH_LAYER_PREFIX = 'selected-path';
// The short badge ("ca. 156 m · 8 B") on the line; the details are in the card.
const SELECTED_PATH_LABEL_LAYER = 'selected-path-label-layer';
const MAP_VIEW_STORAGE_KEY = 'mapView';
// Fallback center used only until the device location resolves on a fresh
// install (no saved view yet). Kept at a low zoom so handleMapMovement's
// `zoom <= 9` guard skips the Overpass fetch for this placeholder view — this
// avoids the wasted Overpass call (and rate-limit contention) that used to
// fire for the default region before jumping to the user's real location.
const FALLBACK_CENTER: [number, number] = [15.274102, 48.135314];
const FALLBACK_ZOOM = 3;
const LONG_PRESS_MS = 500;
const LONG_PRESS_MAX_MOVEMENT_PX = 10;
const USER_ACCURACY_SOURCE = 'user-accuracy';
const USER_ACCURACY_FILL_LAYER = 'user-accuracy-fill';
// Outline highlight for pond areas (selected, being edited, or candidates).
const AREA_OUTLINE_SOURCE = 'area-outline';
const AREA_OUTLINE_FILL_LAYER = 'area-outline-fill';
const AREA_OUTLINE_LINE_LAYER = 'area-outline-line';
const AREA_OUTLINE_CANDIDATE_LAYER = 'area-outline-candidates';
const EMPTY_FC: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
/** Last outline data, re-applied when a style reload recreates the source. */
let areaOutlineData: GeoJSON.FeatureCollection = EMPTY_FC;
const ACCURACY_CIRCLE_POINTS = 64;

const router = useRouter();
const route = useRoute();
const markerStore = useMapMarkerStore();
const markerEditStore = useMarkerEditStore();
const { isDarkMode } = useDarkMode();
const pumpCalculation = usePumpCalculation();
const nearbyWaterSource = useNearbyWaterSource();
const defaultStore = useDefaultStore();
const settingsStore = useSettingsStore();
const { showZoomButtons, mapLayer, terrain3d, markerFilters, showSurveyAge } =
	storeToRefs(settingsStore);
const { t, locale } = useI18n();

const { isMobile } = useScreenDetection();
const { formatAddress, getFeatureName } = usePhotonSearch();
const { isOnline } = useNetworkStatus();

const isSatellite = ref(false);
const layerModalOpen = ref(false);
const layerSelectorEvent = ref<Event | undefined>(undefined);

let rootMap: maplibregl.Map | null = null;
let mapReady = false;
let styleReloadVersion = 0;
let pendingStyleLoadCallback: (() => void) | null = null;

// Markers (DOM-based MapLibre markers)
let selectedMarker: maplibregl.Marker | null = null;
let ghostMarker: maplibregl.Marker | null = null;
let userLocationMarker: maplibregl.Marker | null = null;

// Custom external location marker
let customLocationMarker: maplibregl.Marker | null = null;

// Search result marker
let searchMarker: maplibregl.Marker | null = null;

const mapCenterForSearch = ref<{ lat: number; lng: number } | undefined>(undefined);

function updateMapCenterForSearch() {
	if (!rootMap) return;
	try {
		const center = rootMap.getCenter();
		mapCenterForSearch.value = { lat: center.lat, lng: center.lng };
	} catch {
		// ignore
	}
}

function onSearchResultSelected(feature: PhotonFeature) {
	if (!rootMap) return;
	const [lng, lat] = feature.geometry.coordinates;

	// Remove previous search marker if exists
	if (searchMarker) {
		searchMarker.remove();
		searchMarker = null;
	}

	// Create new marker with popup
	searchMarker = new maplibregl.Marker()
		.setLngLat([lng, lat])
		.setPopup(
			new maplibregl.Popup({ offset: 35 }).setHTML(
				`<strong>${getFeatureName(feature)}</strong><br>${formatAddress(feature)}`
			)
		)
		.addTo(rootMap);

	// Open popup
	searchMarker.togglePopup();

	// Fly to location
	rootMap.flyTo({ center: [lng, lat], zoom: 16 });
}

function onSearchCleared() {
	if (searchMarker) {
		searchMarker.remove();
		searchMarker = null;
	}
}

function createSelectedMarker(): maplibregl.Marker {
	const el = document.createElement('img');
	el.src = selectedMarkerIconUrl;
	el.style.width = '56px';
	el.style.height = '56px';
	return new maplibregl.Marker({ element: el, anchor: 'center' });
}

function createGhostMarker(): maplibregl.Marker {
	const marker = new maplibregl.Marker({ draggable: true });
	marker.on('dragend', () => {
		const lngLat = marker.getLngLat();
		markerEditStore.pendingLocation = { lat: lngLat.lat, lng: lngLat.lng };
	});
	return marker;
}

function createUserLocationMarker(): maplibregl.Marker {
	const el = document.createElement('div');
	el.style.width = '16px';
	el.style.height = '16px';
	el.style.borderRadius = '50%';
	el.style.backgroundColor = '#136AEC';
	el.style.border = '3px solid #fff';
	el.style.boxSizing = 'content-box';
	return new maplibregl.Marker({ element: el, anchor: 'center' });
}

const MAPLIBRE_ATTRIBUTION = '<a href="https://maplibre.org/" target="_blank">MapLibre</a>';
const MAPTERHORN_ATTRIBUTION = "<a href='https://mapterhorn.com/attribution'>© Mapterhorn</a>";

function getProtomapsStyle(): maplibregl.StyleSpecification {
	const lang = locale.value || 'en';
	const flavor = isSatellite.value
		? satelliteFlavor
		: isDarkMode.value
			? nightFlavor
			: outdoorsFlavor;

	const spriteFlavor = isSatellite.value ? 'light' : isDarkMode.value ? 'dark' : 'light';

	// All sources route through the `offline://` protocol (registered in main.ts)
	// so they are served cache-first from the offline tile store and fall back to
	// the network online. The TileJSON `url:` form can't work offline (its
	// metadata isn't fetchable), so every source inlines an explicit tile
	// template plus the metadata (minzoom/maxzoom/encoding/tileSize) instead.
	const sources: Record<string, maplibregl.SourceSpecification> = {
		protomaps: {
			type: 'vector',
			tiles: ['offline://protomaps/{z}/{x}/{y}'],
			minzoom: 0,
			maxzoom: 15,
			attribution:
				'&copy; <a href="https://protomaps.com">Protomaps</a> &copy; <a href="https://openstreetmap.org">OpenStreetMap</a>'
		}
	};

	if (terrain3d.value) {
		// Mapterhorn DEM: terrarium-encoded, 512 px, `.webp` tiles (values inlined
		// from tiles.mapterhorn.com/tilejson.json). maxzoom 12 matches the download
		// cap; MapLibre overzooms the DEM for hillshade/terrain above that.
		const terrainSource: maplibregl.SourceSpecification = {
			type: 'raster-dem',
			tiles: ['offline://terrain/{z}/{x}/{y}'],
			encoding: 'terrarium',
			tileSize: 512,
			maxzoom: 12,
			attribution: MAPTERHORN_ATTRIBUTION
		};
		sources['terrainSource'] = terrainSource;
		sources['hillshadeSource'] = terrainSource;
	}

	const baseLayers: maplibregl.LayerSpecification[] = [];

	if (isSatellite.value) {
		sources['satellite'] = {
			type: 'raster',
			tiles: ['offline://satellite/{z}/{x}/{y}'],
			tileSize: 256,
			// Display up to z19; downloads cap at z17, so 18–19 render as overzoomed
			// z17 tiles offline.
			maxzoom: 19,
			attribution: '&copy; Esri'
		};
		baseLayers.push({
			id: 'satellite-layer',
			type: 'raster',
			source: 'satellite'
		} as maplibregl.LayerSpecification);
	}

	const style: maplibregl.StyleSpecification = {
		version: 8,
		// Glyphs & sprites also go through the protocol; the assets handler resolves
		// the requested path (MapLibre appends .json/.png/@2x and encodes the
		// fontstack) against the upstream basemaps-assets host.
		glyphs: 'offline://assets/fonts/{fontstack}/{range}.pbf',
		sprite: `offline://assets/sprites/v4/${spriteFlavor}`,
		sources,
		layers: [
			...baseLayers,
			...protomapsLayers('protomaps', flavor, { lang }).map((layer) => {
				if (
					layer.type === 'symbol' &&
					(layer.id === 'roads_labels_minor' || layer.id === 'roads_labels_major')
				) {
					return { ...layer, layout: { ...layer.layout, 'text-size': 16 } };
				}
				if (layer.type === 'symbol' && layer.id === 'address_label') {
					return {
						...layer,
						minzoom: 16,
						layout: { ...layer.layout, 'text-size': 14 }
					};
				}
				return layer;
			}),
			...(terrain3d.value
				? [
						{
							id: 'hills',
							type: 'hillshade' as const,
							source: 'hillshadeSource',
							paint: { 'hillshade-shadow-color': '#473B24' }
						}
					]
				: [])
		]
	};

	if (terrain3d.value) {
		style.terrain = {
			source: 'terrainSource',
			exaggeration: 1
		};
	}

	return style;
}

function applyMapLayerSelection(selection: MapLayerSetting) {
	isSatellite.value = selection === 'satellite';
}

function syncMapStyleWithPreferences() {
	applyMapLayerSelection(mapLayer.value);

	if (rootMap && mapReady) {
		reloadMapStyle();
	}
}

const showResetView = ref(false);
const compassRotation = ref(0);

function applyTerrainSettings() {
	if (!rootMap) return;

	if (terrain3d.value) {
		rootMap.touchPitch.enable();
		rootMap.touchZoomRotate.enableRotation();
		rootMap.dragRotate.enable();
	} else {
		rootMap.touchPitch.disable();
		rootMap.touchZoomRotate.disableRotation();
		rootMap.dragRotate.disable();
		rootMap.setPitch(0);
		rootMap.setBearing(0);
	}
	updateResetViewVisibility();
}

function updateResetViewVisibility() {
	if (!rootMap) {
		showResetView.value = false;
		compassRotation.value = 0;
		return;
	}
	const pitch = rootMap.getPitch();
	const bearing = rootMap.getBearing();
	showResetView.value = pitch !== 0 || Math.abs(bearing) > 0.5;
	compassRotation.value = -bearing;
}

function resetView() {
	if (!rootMap) return;
	rootMap.easeTo({ pitch: 0, bearing: 0, duration: 300 });
}

function openLayerSelector(event: Event) {
	layerSelectorEvent.value = event;
	layerModalOpen.value = true;
}

// Save/restore map view via localStorage
function saveMapView() {
	if (!rootMap) return;
	try {
		const center = rootMap.getCenter();
		const view = { lat: center.lat, lng: center.lng, zoom: rootMap.getZoom() };
		localStorage.setItem(MAP_VIEW_STORAGE_KEY, JSON.stringify(view));
	} catch {
		// localStorage might be unavailable
	}
}

function restoreMapView(): { center: [number, number]; zoom: number } | null {
	try {
		const stored = localStorage.getItem(MAP_VIEW_STORAGE_KEY);
		if (stored) {
			const view = JSON.parse(stored);
			return { center: [view.lng, view.lat], zoom: view.zoom };
		}
	} catch {
		// ignore
	}
	return null;
}

// Ensure MapLibre recalculates the map size once layout is settled
async function ensureMapSize() {
	await nextTick();
	await new Promise((r) => requestAnimationFrame(() => r(undefined)));
	rootMap?.resize();
}

function getMapBounds(): GeoBounds | null {
	if (!rootMap) return null;
	const bounds = rootMap.getBounds();
	return {
		south: bounds.getSouth(),
		west: bounds.getWest(),
		north: bounds.getNorth(),
		east: bounds.getEast()
	};
}

/** Monotonic id per {@link handleMapMovement} call, used to order renders. */
let moveSequence = 0;
/** Sequence of the most recent render that actually reached `setData`. */
let lastRenderedSequence = 0;
/**
 * Aborts the fetch belonging to the view the *next* map movement replaces. Only
 * movement-driven renders arm it — a re-render triggered by a filter change or
 * a finished background refresh must never cancel a load that is still on its
 * way, or the map would be left empty until the user pans again.
 */
let pendingMoveFetch: AbortController | null = null;

async function handleMapMovement(options: { supersedes?: boolean } = {}) {
	// do not fetch data for big zoom areas!
	if (!rootMap || rootMap.getZoom() <= 9) return;

	const bounds = getMapBounds();
	if (!bounds) {
		return;
	}

	const controller = new AbortController();
	if (options.supersedes) {
		pendingMoveFetch?.abort();
		pendingMoveFetch = controller;
	}
	const sequence = ++moveSequence;

	const geojson = await getMarkersForView(bounds, controller.signal);

	// Superseded by a newer movement, or overtaken by a render that started
	// later and already landed — either way this frame is stale.
	if (controller.signal.aborted || sequence < lastRenderedSequence) return;
	if (pendingMoveFetch === controller) pendingMoveFetch = null;
	lastRenderedSequence = sequence;

	const source = rootMap?.getSource(MARKER_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
	if (source) {
		source.setData(geojson);
	}
	scheduleMapViewPrefetch(bounds);
}

// Map-move precache (priority 3, Wi-Fi only, plan §6.9): after the marker
// fetch, once the view stayed put for MAP_MOVE_IDLE_MS.
let mapViewPrefetchTimer: ReturnType<typeof setTimeout> | null = null;
let lastMoveStartAt = 0;
function scheduleMapViewPrefetch(bounds: GeoBounds) {
	if (mapViewPrefetchTimer) clearTimeout(mapViewPrefetchTimer);
	const scheduledAt = Date.now();
	mapViewPrefetchTimer = setTimeout(() => {
		mapViewPrefetchTimer = null;
		if (!rootMap || lastMoveStartAt > scheduledAt) return;
		prefetchMapView(bounds, {
			zoom: rootMap.getZoom(),
			idleMs: Date.now() - scheduledAt,
			markersFetched: true
		});
	}, MAP_MOVE_IDLE_MS);
}

// A background cache refresh finished storing fresh markers — re-render the
// current view from cache so they appear without waiting for the next pan.
// (Cache is now marked fresh, so this re-render won't trigger another fetch.)
watch(markerCacheVersion, () => {
	void handleMapMovement();
});

//http://localhost:5173/#/?lat=48.1292912&lng=15.2728629&zoom=15&external=true

function startAdding() {
	if (rootMap) {
		const center = rootMap.getCenter();
		markerEditStore.requestStartAdding({ lat: center.lat, lng: center.lng });
	}
}

watch(
	() => markerEditStore.isActive,
	(active) => {
		if (!active && ghostMarker) {
			ghostMarker.remove();
		}
	}
);

// --- Pond-area outline highlight (plan Phase 3) ------------------------------
// Shows which water area a pond marker stands for: the area being edited or
// marked, the selected pond, or (dashed) the candidates while adding a pond.

function setAreaOutline(features: GeoJSON.Feature[]) {
	areaOutlineData = { type: 'FeatureCollection', features };
	(rootMap?.getSource(AREA_OUTLINE_SOURCE) as maplibregl.GeoJSONSource | undefined)?.setData(
		areaOutlineData
	);
}

let outlineSequence = 0;

async function updateAreaOutline() {
	const sequence = ++outlineSequence;

	// Adding: outline every candidate (dashed), straight from the search.
	if (markerEditStore.isAdding) {
		const features: GeoJSON.Feature[] = markerEditStore.areaCandidates
			.map((c) => cachedOutline(toRef(c.element.type, c.element.id)))
			.filter((g): g is GeoJSON.Geometry => g != null)
			.map((geometry) => ({ type: 'Feature', geometry, properties: { primary: false } }));
		setAreaOutline(features);
		return;
	}

	// The element being edited/marked, else the selected marker.
	const target = markerEditStore.isEditing
		? markerEditStore.originalMarker
		: !markerEditStore.isActive
			? markerStore.selectedMarker
			: null;
	const isPond = emergencyOf(target?.tags) === 'fire_water_pond';
	// Marking a water area is a pond-to-be, so it is outlined too.
	if (!target || (!isPond && !(markerEditStore.isEditing && markerEditStore.isArea))) {
		setAreaOutline([]);
		return;
	}

	if (isAreaType(target.type)) {
		// Pond mapped as an area: its own outline, solid.
		const geometry = await getAreaOutline(target);
		if (sequence !== outlineSequence) return; // superseded meanwhile
		setAreaOutline(geometry ? [{ type: 'Feature', geometry, properties: { primary: true } }] : []);
		return;
	}

	// Pond mapped as a point: dashed outline of the water area it lies in, if
	// any — "the water this point probably stands for".
	setAreaOutline([]);
	const geometry = await getContainingWaterOutline(target);
	if (sequence !== outlineSequence) return;
	setAreaOutline(geometry ? [{ type: 'Feature', geometry, properties: { primary: false } }] : []);
}

watch(
	() => [
		markerEditStore.isAdding,
		markerEditStore.isEditing,
		markerEditStore.originalMarker,
		markerEditStore.areaCandidates,
		markerStore.selectedMarker?.ref
	],
	() => void updateAreaOutline()
);

// Protomaps "water under the pin?" pre-check for the pond flow (plan §B2). The
// map lives here, so this component feeds the result to the edit store; the
// store decides whether the Overpass water-area lookup is worth running.
watch(
	() => [markerEditStore.pendingLocation, markerEditStore.isAdding] as const,
	([loc, adding]) => {
		if (!adding || !loc || !rootMap) {
			markerEditStore.detectedWater = null;
			return;
		}
		const map = rootMap;
		const detect = () => {
			// A deferred check can fire after the pin moved or the edit ended —
			// only the current pin may write its result.
			if (markerEditStore.pendingLocation !== loc || !markerEditStore.isAdding) return;
			markerEditStore.detectedWater = detectWaterAt(map, loc);
		};
		// The pin may have just been placed by a pan/ease — query once the
		// tiles under it are rendered.
		if (map.loaded()) detect();
		else map.once('idle', detect);
	},
	{ immediate: true }
);

watch(
	() => markerEditStore.pendingLocation,
	(loc) => {
		// Pond areas keep their geometry: no draggable pin, nothing to move.
		if (markerEditStore.isArea) {
			ghostMarker?.remove();
			return;
		}
		if (loc && rootMap && markerEditStore.isActive) {
			if (!ghostMarker) {
				ghostMarker = createGhostMarker();
			}
			ghostMarker.setLngLat([loc.lng, loc.lat]);
			ghostMarker.addTo(rootMap);
		}
	}
);

const FIT_DEFAULT_PADDING = 16;
// Extra clearance for the floating UI so fitted geometry (path endpoints, the
// user dot, markers) isn't hidden under it: the address search bar spans the
// top of the screen, and FAB columns sit along the left and right edges.
const FIT_SEARCH_BAR_CLEARANCE = 56;
const FIT_FAB_CLEARANCE = 72;
// Smallest map strip (per axis) the padding may shrink the viewport to.
const FIT_MIN_VISIBLE_PX = 80;

function getFitPadding() {
	const visibleMapView = defaultStore.visibleMapView;
	const padding = {
		top: visibleMapView.top + FIT_SEARCH_BAR_CLEARANCE + FIT_DEFAULT_PADDING,
		left: visibleMapView.x + FIT_FAB_CLEARANCE,
		bottom: visibleMapView.yMax - visibleMapView.y + FIT_DEFAULT_PADDING,
		right: FIT_FAB_CLEARANCE
	};

	// fitBounds throws when the padding exceeds the canvas (e.g. the sheet is
	// dragged to a high breakpoint on a small screen) — scale the padding down
	// so a usable map strip always remains.
	const container = rootMap?.getContainer();
	if (container) {
		const maxVertical = container.clientHeight - FIT_MIN_VISIBLE_PX;
		const vertical = padding.top + padding.bottom;
		if (vertical > maxVertical && vertical > 0) {
			const scale = Math.max(0, maxVertical) / vertical;
			padding.top *= scale;
			padding.bottom *= scale;
		}
		const maxHorizontal = container.clientWidth - FIT_MIN_VISIBLE_PX;
		const horizontal = padding.left + padding.right;
		if (horizontal > maxHorizontal && horizontal > 0) {
			const scale = Math.max(0, maxHorizontal) / horizontal;
			padding.left *= scale;
			padding.right *= scale;
		}
	}

	return padding;
}

function fitMapToLayer() {
	if (!rootMap) return;

	const padding = getFitPadding();

	if (pumpCalculation.isActive.value && pumpCalculation.hasPolyline()) {
		const bounds = pumpCalculation.getPolylineBounds();
		if (bounds) {
			rootMap.fitBounds(bounds, { padding });
		}
	} else if (
		// Only the nearby view frames the whole path; a selected map marker
		// stays marker-centered (see the else branch) so dragging its sheet
		// doesn't yank the camera out to fit the line.
		nearbyWaterSource.isActive.value &&
		selectedPathVisible.value &&
		selectedPathCoords.value.length >= 2
	) {
		const bounds = new maplibregl.LngLatBounds();
		selectedPathCoords.value.forEach((coord) => bounds.extend(coord as [number, number]));
		// maxZoom keeps very short paths from zooming in to house-number level.
		rootMap.fitBounds(bounds, { padding, maxZoom: 17 });
	} else {
		// Center on the ghost marker (editing) or the selected marker. Area edits
		// have no ghost marker (or a stale one from an earlier node edit), so
		// they center on the area's own position.
		const areaTarget =
			markerEditStore.isActive && markerEditStore.isArea && markerEditStore.pendingLocation
				? new maplibregl.LngLat(
						markerEditStore.pendingLocation.lng,
						markerEditStore.pendingLocation.lat
					)
				: null;
		const marker = markerEditStore.isActive ? ghostMarker : selectedMarker;
		if (areaTarget || marker) {
			const centerOffsetX = (padding.left - padding.right) / 2;
			const centerOffsetY = (padding.top - padding.bottom) / 2;

			const markerLngLat = areaTarget ?? marker!.getLngLat();
			const markerPoint = rootMap.project(markerLngLat);

			const adjustedPoint = new maplibregl.Point(
				markerPoint.x - centerOffsetX,
				markerPoint.y - centerOffsetY
			);

			const adjustedLngLat = rootMap.unproject(adjustedPoint);
			rootMap.panTo(adjustedLngLat);
		}
	}
}

// Selected path state
const selectedPathCoords = ref<[number, number][]>([]);
const selectedPathVisible = ref(false);
/** The displayed route: runs, steep classes and warnings for the badge and the card. */
let selectedRoute: HoseRoute | null = null;
const pumpCalculationStore = usePumpCalculationStore();
const { maybeShowCrossCountryNote } = useCrossCountryNote();
const routeDetails = useRouteDetails();

/** Badge text on the line: the same metres as the list and the card. */
function routeBadgeText(hoseRoute: HoseRoute): string {
	return routeBadge(hoseRoute.meters, {
		t,
		locale: locale.value,
		tubeLength: pumpCalculationStore.tubeLength,
		hoseName: pumpCalculationStore.hoseName
	});
}

/** Point halfway along the polyline (by length) — anchors the badge. */
function pathMidpoint(coords: [number, number][]): [number, number] {
	let total = 0;
	const segment: number[] = [];
	for (let i = 0; i < coords.length - 1; i++) {
		const len = distanceTo(
			{ lng: coords[i][0], lat: coords[i][1] },
			{ lng: coords[i + 1][0], lat: coords[i + 1][1] }
		);
		segment.push(len);
		total += len;
	}
	let remaining = total / 2;
	for (let i = 0; i < segment.length; i++) {
		if (remaining <= segment[i]) {
			const f = segment[i] === 0 ? 0 : remaining / segment[i];
			return [
				coords[i][0] + (coords[i + 1][0] - coords[i][0]) * f,
				coords[i][1] + (coords[i + 1][1] - coords[i][1]) * f
			];
		}
		remaining -= segment[i];
	}
	return coords[coords.length - 1];
}

/**
 * The path line plus a midpoint anchor for the badge. The badge sits on a
 * point symbol (not line-center placement): line-center labels are dropped
 * whenever the text doesn't fit along the rendered line, so short or sharply
 * bent paths would intermittently lose it.
 */
function selectedPathFeatures(): GeoJSON.FeatureCollection {
	const features: GeoJSON.Feature[] = selectedRoute
		? routeRunFeatures(selectedRoute.points, selectedRoute.segments)
		: [];
	if (selectedRoute && selectedPathCoords.value.length >= 2) {
		features.push({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: pathMidpoint(selectedPathCoords.value) },
			properties: { badge: routeBadgeText(selectedRoute), tone: badgeTone(selectedRoute) }
		});
	}
	return { type: 'FeatureCollection', features };
}

function setSelectedPathVisibility(visible: boolean) {
	if (!rootMap) return;
	const visibility = visible ? 'visible' : 'none';
	for (const layer of [...routeLayerIds(SELECTED_PATH_LAYER_PREFIX), SELECTED_PATH_LABEL_LAYER]) {
		if (rootMap.getLayer(layer)) {
			rootMap.setLayoutProperty(layer, 'visibility', visibility);
		}
	}
}

/** OSM ref of the selected marker: which nearby row the selected route belongs to. */
function selectedMarkerRef(): string | null {
	const element = markerStore.selectedMarker;
	return element ? toRef(element.type, element.id) : null;
}

function updateSelectedPath(hoseRoute: HoseRoute, forRef: string | null) {
	selectedRoute = hoseRoute;
	selectedPathCoords.value = hoseRoute.points.map((p) => [p.lng, p.lat] as [number, number]);
	selectedPathVisible.value = true;
	routeDetails.setSelectedRoute(hoseRoute, forRef);
	if (hoseRoute.routed) void maybeShowCrossCountryNote(hoseRoute.offRoadMeters);

	if (rootMap && mapReady) {
		const source = rootMap.getSource(SELECTED_PATH_SOURCE) as maplibregl.GeoJSONSource;
		if (source) {
			source.setData(selectedPathFeatures());
		}
		setSelectedPathVisibility(true);
	}
}

/** True when a recomputed route differs visibly from the drawn one. */
function routeChanged(before: HoseRoute, after: HoseRoute): boolean {
	return (
		Math.round(before.meters) !== Math.round(after.meters) ||
		before.points.length !== after.points.length ||
		before.notRecommended !== after.notRecommended
	);
}

/** Hides the line; `forRef` is the marker the attempt was for (its nearby row says "no line"). */
function hideSelectedPath(forRef: string | null = selectedMarkerRef()) {
	lineFreshness.reset();
	selectedPathVisible.value = false;
	selectedRoute = null;
	selectedPathCoords.value = [];
	routeDetails.setSelectedRoute(null, forRef);
	if (rootMap && mapReady) {
		setSelectedPathVisibility(false);
	}
}

function restoreSelectedPath() {
	if (!rootMap || !selectedPathVisible.value || selectedPathCoords.value.length < 2) return;

	const source = rootMap.getSource(SELECTED_PATH_SOURCE) as maplibregl.GeoJSONSource;
	if (source) {
		source.setData(selectedPathFeatures());
	}
	setSelectedPathVisibility(true);
}

function restoreDomMarkers() {
	if (!rootMap) return;

	// Re-add selected marker
	if (selectedMarker && markerStore.selectedMarker) {
		selectedMarker.addTo(rootMap);
	}

	// Re-add ghost marker (editing mode) — never during area edits, whose
	// geometry is fixed (a restored pin could move the cached position).
	if (ghostMarker && markerEditStore.isActive && !markerEditStore.isArea) {
		ghostMarker.addTo(rootMap);
	}

	// Re-add user location marker
	if (userLocationMarker && currentUserLocation.value) {
		userLocationMarker.addTo(rootMap);
	}

	// Re-add custom location marker
	if (customLocationMarker) {
		customLocationMarker.addTo(rootMap);
	}
}

watch(defaultStore.visibleMapView, fitMapToLayer);
watch(pumpCalculation.calculationResult, (val) => {
	if (val) {
		fitMapToLayer();
	}
});

// Only the movement path supersedes: a new viewport makes any load still
// running for the previous one dead weight.
const debouncedMapMove = debounce(() => handleMapMovement({ supersedes: true }), MOVE_DEBOUNCE_MS);

// ---------------------------------------------------------------------------
// Fetch-error toast (§1.5)
// Show once when a foreground fetch fails; include a Retry button.
// A module-level ref prevents duplicate toasts from stacking.
// ---------------------------------------------------------------------------

let activeFetchErrorToast: HTMLIonToastElement | null = null;

async function showFetchErrorToast() {
	if (activeFetchErrorToast) return; // already showing — don't stack
	activeFetchErrorToast = await toastController.create({
		message: t('network.fetchFailed'),
		duration: 6000,
		buttons: [
			{
				text: t('network.retry'),
				handler: () => {
					handleMapMovement();
				}
			}
		]
	});
	activeFetchErrorToast.onDidDismiss().then(() => {
		activeFetchErrorToast = null;
	});
	await activeFetchErrorToast.present();
}

watch(markerFetchFailed, (failed) => {
	if (failed) {
		showFetchErrorToast();
	}
});

// Beyond this direct (as-the-crow-flies) distance the path to a selected map
// marker is not drawn at all.
const MAX_PATH_DIRECT_DISTANCE_M = 2500;

// Guards against stale async results: the function is fired from a watcher
// without await, and only the newest selection may draw its path.
let pathRequestSeq = 0;

// Late routing data (plan §6.9): the list and the line remember whether their
// last result was complete, and recompute silently when data landed since.
const listFreshness = new RouteFreshness();
const lineFreshness = new RouteFreshness();

const showPathToSelectedMarker = async (options: { silent?: boolean } = {}) => {
	if (!selectedMarker) {
		lineFreshness.reset();
		return;
	}
	const inNearbyMode = nearbyWaterSource.isActive.value;
	// The user can turn the marker line off; the nearby view always shows it
	// since the routed path is the point of that view.
	if (!inNearbyMode && !settingsStore.showPathToMarker) {
		hideSelectedPath();
		return;
	}
	const requestId = ++pathRequestSeq;
	// The nearby list's expanded row shows the route as computing (or updating).
	const forRef = selectedMarkerRef();
	routeDetails.beginSelectedRoute(forRef);
	// Outside the nearby view the map-center fallback would draw a confusing
	// line out of the screen center, so a real user location is required there.
	const currentLocation = inNearbyMode ? await getCurrentLocation() : currentUserLocation.value;
	if (!currentLocation) {
		hideSelectedPath();
		return;
	}
	const markerLngLat = selectedMarker.getLngLat();
	let target: RouteTargetInput = { lat: markerLngLat.lat, lng: markerLngLat.lng };
	// A pond area is reached at its shore (routing picks the best reachable
	// shore point) or at its mapped suction point, not at the center the
	// marker sits on. A pond outline that only arrives later (Overpass, in the
	// background) redraws the line silently.
	const element = markerStore.selectedMarker;
	if (element) {
		const access = await resolveAccessPoint(element, currentLocation, {
			onOutlineArrived: () => {
				if (requestId === pathRequestSeq) void showPathToSelectedMarker({ silent: true });
			}
		});
		if (requestId !== pathRequestSeq) return;
		if (access) target = access;
	}
	const targetPoint = 'kind' in target ? accessTargetPoint(target) : target;
	// A marker far from the user would draw a long, useless line across the
	// map (and cost a routing request) — skip it. The nearby view is exempt:
	// its results are distance-ordered and the line is its core feature.
	if (!inNearbyMode && distanceTo(currentLocation, targetPoint) > MAX_PATH_DIRECT_DISTANCE_M) {
		hideSelectedPath();
		return;
	}
	// Precache the route's window (priority 1, plan §6.9); the routing request
	// below joins the same tile requests.
	prefetchRouteWindow([currentLocation, targetPoint]);
	// The routed path, or the straight line with the reason when unroutable. A newer
	// request for the selected line cancels this one in the routing worker.
	let hoseRoute: HoseRoute;
	const startedAt = lineFreshness.begin();
	try {
		hoseRoute = await getRoutedPath(
			currentLocation,
			target,
			{
				mode: settingsStore.hoseRouting,
				maxHosePressureBar: pumpCalculationStore.maxHosePressure,
				// A pressurised hydrant feeds the line; otherwise a pump at the source.
				sourcePressureBar:
					parseHydrantPressure(element?.tags) ?? pumpCalculationStore.outputPressure
			},
			{ channel: 'selected-path' }
		);
	} catch (e) {
		if (isRoutingCancelled(e)) return;
		// A failed new line hides the previous marker's; a failed silent
		// recompute keeps the drawn one. Either way the request is over.
		if (requestId === pathRequestSeq) {
			if (options.silent) routeDetails.setSelectedRoute(selectedRoute, forRef);
			else hideSelectedPath(forRef);
		}
		throw e;
	}
	if (requestId !== pathRequestSeq) return;
	lineFreshness.finish(startedAt, isRouteDataComplete(hoseRoute));
	const previous = selectedRoute;
	updateSelectedPath(hoseRoute, forRef);
	// A silent recompute that changed the line: a short width pulse, no refit.
	if (options.silent && previous && rootMap && mapReady && routeChanged(previous, hoseRoute)) {
		pulseRouteLayers(rootMap, SELECTED_PATH_LAYER_PREFIX);
	}
	// A newly drawn route opens its details card; a silent recompute only
	// updates an open one.
	if (!options.silent) routeDetails.openDetails('selected');
	// Only the nearby view refits the camera to the path; a plain marker tap
	// keeps its usual fly-to/centering behavior and just shows the line. A
	// silent recompute (late data) never moves the camera.
	if (inNearbyMode && !options.silent) {
		fitMapToLayer();
	}
};

// Toggling the setting while a marker is selected redraws or hides the
// line immediately (the function no-ops when nothing is selected); so does a
// change of the hose routing mode.
watch(
	() => [settingsStore.showPathToMarker, settingsStore.hoseRouting],
	() => {
		void showPathToSelectedMarker();
	}
);

let isFirstWatch = true;
// Watch store's selectedMarker and update map display
watch(
	() => markerStore.selectedMarker,
	(marker) => {
		if (!marker) {
			// Remove marker from map if no selection
			if (selectedMarker) {
				selectedMarker.remove();
				selectedMarker = null;
			}
			hideSelectedPath();
			return;
		}

		try {
			const lat = marker.lat || marker.center?.lat || 0;
			const lng = marker.lon || marker.center?.lon || 0;

			if (!selectedMarker) {
				selectedMarker = createSelectedMarker();
			}
			selectedMarker.setLngLat([lng, lat]);
			if (rootMap) {
				selectedMarker.addTo(rootMap);
			}

			showPathToSelectedMarker();
			if (!nearbyWaterSource.isActive.value) {
				if (isFirstWatch && rootMap) {
					rootMap.flyTo({ center: [lng, lat], zoom: DISABLE_CLUSTERING_ZOOM });
				} else {
					fitMapToLayer();
				}
			}
		} catch (e) {
			console.error(e);
		} finally {
			isFirstWatch = false;
		}
	}
);

// Location tracking
const watchId = ref<string | null>(null);
const currentUserLocation = ref<GeoPoint | null>(null);
const currentUserAccuracy = ref<number | null>(null);
const waitingForLocation = ref(false);

/** Build an approximate circle polygon (lon/lat degrees) for a given accuracy radius in metres. */
function generateAccuracyCircle(
	lat: number,
	lng: number,
	accuracyMeters: number
): GeoJSON.Feature<GeoJSON.Polygon> {
	// Same lat/lng-delta math as getNearbyMapNodes in databaseHandler.ts
	const latDelta = accuracyMeters / 111320;
	const lngDelta = accuracyMeters / (111320 * Math.cos((lat * Math.PI) / 180));
	const coords: [number, number][] = [];
	for (let i = 0; i <= ACCURACY_CIRCLE_POINTS; i++) {
		const angle = (i * 2 * Math.PI) / ACCURACY_CIRCLE_POINTS;
		coords.push([lng + lngDelta * Math.cos(angle), lat + latDelta * Math.sin(angle)]);
	}
	return {
		type: 'Feature',
		geometry: { type: 'Polygon', coordinates: [coords] },
		properties: {}
	};
}

/** Push the current accuracy circle geometry to the map source (or clear it when unavailable). */
function updateAccuracyCircle() {
	if (!rootMap) return;
	const source = rootMap.getSource(USER_ACCURACY_SOURCE) as maplibregl.GeoJSONSource | undefined;
	if (!source) return;
	if (currentUserLocation.value !== null && currentUserAccuracy.value !== null) {
		source.setData(
			generateAccuracyCircle(
				currentUserLocation.value.lat,
				currentUserLocation.value.lng,
				currentUserAccuracy.value
			)
		);
	} else {
		source.setData({ type: 'FeatureCollection', features: [] });
	}
}

/** True when location permission is already granted (never prompts). */
async function hasLocationPermission(): Promise<boolean> {
	try {
		const status = await Geolocation.checkPermissions();
		return status.location === 'granted' || status.coarseLocation === 'granted';
	} catch {
		// Permissions API unsupported (some web browsers) → treat as not granted.
		return false;
	}
}

/**
 * Fetches the current fix, updates the location marker, and starts watching it.
 *
 * @param promptIfNeeded When `true` (default, the location-FAB path) requests
 *   permission if not yet granted. When `false` (silent startup path) it only
 *   proceeds if permission is already granted, so app launch never triggers an
 *   uninvited permission prompt. Returns `null` when permission is unavailable.
 */
async function acquireCurrentLocation(promptIfNeeded = true): Promise<GeoPoint | null> {
	if (Capacitor.isNativePlatform()) {
		// Check if we have permission
		const permission = await Geolocation.checkPermissions();

		if (permission.location !== 'granted') {
			if (!promptIfNeeded) return null;
			const requestResult = await Geolocation.requestPermissions();
			if (requestResult.location !== 'granted') {
				console.warn('Location permission not granted');
				return null;
			}
		}
	} else if (!promptIfNeeded && !(await hasLocationPermission())) {
		// Web silent path: only proceed on an existing grant so page load never
		// pops the browser's geolocation prompt.
		return null;
	}

	// Get current position
	const position = await Geolocation.getCurrentPosition({
		enableHighAccuracy: true,
		timeout: 10000,
		maximumAge: 0
	});

	const point: GeoPoint = {
		lat: position.coords.latitude,
		lng: position.coords.longitude
	};
	currentUserLocation.value = point;
	currentUserAccuracy.value = position.coords.accuracy ?? null;

	// Update or create location marker
	updateLocationMarker(point);

	startWatchingLocation();

	return point;
}

async function showUserLocation() {
	try {
		if (!watchId.value) {
			waitingForLocation.value = true;
			const point = await acquireCurrentLocation();
			waitingForLocation.value = false;
			if (!point) return;
		}

		// Fly to user location
		if (rootMap && userLocationMarker) {
			const lngLat = userLocationMarker.getLngLat();
			rootMap.flyTo({
				center: lngLat,
				zoom: Math.max(rootMap.getZoom(), DISABLE_CLUSTERING_ZOOM)
			});
		}
	} catch (error) {
		console.error('Error getting location:', error);
		waitingForLocation.value = false;
	}
}

/**
 * Startup location handling. If permission is already granted, silently
 * activate the user location (dot + tracking) without prompting. On a fresh
 * install (no saved view — map sits at the low-zoom placeholder so no Overpass
 * fetch fires) jump straight to the resolved location.
 *
 * When the location is unavailable (permission not granted, denied, or timed
 * out) nothing happens: the map stays at the low-zoom placeholder (fresh
 * install) or the restored saved view (returning user). We deliberately do NOT
 * zoom into the hardcoded default region — the user can zoom in themselves.
 *
 * @param recenterOnFreshInstall When `false` (a deep link / external location
 *   is driving the camera) the location is still activated but the camera is
 *   left alone.
 */
async function activateLocationOnStartup(recenterOnFreshInstall: boolean) {
	let point: GeoPoint | null = null;
	try {
		point = await acquireCurrentLocation(false);
	} catch (error) {
		console.warn('Could not determine initial device location:', error);
	}

	if (!point || !recenterOnFreshInstall || !rootMap) return;
	// A marker deep-link or a user interaction during the (up to 10s) async
	// geolocation wait takes precedence — don't yank the camera away from it.
	if (markerStore.selectedMarker || rootMap.getZoom() > FALLBACK_ZOOM) return;

	rootMap.jumpTo({ center: [point.lng, point.lat], zoom: DISABLE_CLUSTERING_ZOOM });
}

function updateLocationMarker(point: GeoPoint) {
	if (!rootMap) return;

	// Update or create location marker
	if (!userLocationMarker) {
		userLocationMarker = createUserLocationMarker();
	}
	userLocationMarker.setLngLat([point.lng, point.lat]);
	userLocationMarker.addTo(rootMap);

	// Keep the accuracy circle in sync with the new position/accuracy
	updateAccuracyCircle();

	// Precache the routing tiles around the position (priority 2, plan §6.9).
	updateGpsRing(point);

	// Trigger nearby search if active
	searchNearbyMarkers();
}

function startWatchingLocation() {
	Geolocation.watchPosition(
		{
			enableHighAccuracy: true,
			timeout: 10000,
			maximumAge: 0
		},
		(position, err) => {
			if (err) {
				console.error('Error watching location:', err);
				return;
			}

			if (position) {
				const point: GeoPoint = {
					lat: position.coords.latitude,
					lng: position.coords.longitude
				};
				currentUserLocation.value = point;
				currentUserAccuracy.value = position.coords.accuracy ?? null;
				updateLocationMarker(point);
			}
		}
	).then((id) => {
		watchId.value = id;
	});
}

function stopWatchingLocation() {
	if (watchId.value) {
		Geolocation.clearWatch({ id: watchId.value });
		watchId.value = null;
		waitingForLocation.value = false;
	}
}

/**
 * The location the nearby search measures from: a custom (deep-link) location,
 * else the user's location (acquired now if needed), else the map center.
 * `null` when none is available — no location and no map (MapLibre could not
 * be created on this device).
 */
async function getCurrentLocation(): Promise<GeoPoint | null> {
	// if a custom location is active, use it to find the nearest water source
	if (customLocationMarker) {
		const lngLat = customLocationMarker.getLngLat();
		return { lat: lngLat.lat, lng: lngLat.lng };
	}

	if (currentUserLocation.value) {
		return currentUserLocation.value;
	}
	await showUserLocation();
	// Acquired during the wait: use it, not the center the map is flying from.
	if (currentUserLocation.value) return currentUserLocation.value;

	// Fallback to map center
	if (!rootMap) return null;
	const center = rootMap.getCenter();
	return { lat: center.lat, lng: center.lng };
}

/**
 * Searches the nearby list. `silent`: a recompute after late routing data
 * (plan §6.9): the metres update in place (the order follows when the list is
 * not in use) and the line redraws without moving the camera.
 */
async function searchNearbyMarkers(options: { silent?: boolean } = {}) {
	if (!nearbyWaterSource.isActive.value) {
		return;
	}
	const location = await getCurrentLocation();
	if (!location) {
		return;
	}
	const startedAt = listFreshness.begin();
	try {
		const fresh = await getNearbyMarkers(location);
		listFreshness.finish(
			startedAt,
			!nearbyOutlinesPending() && fresh.every((marker) => isRouteDataComplete(marker.route))
		);
		if (options.silent) nearbyWaterSource.applySilentUpdate(fresh);
		else nearbyWaterSource.setList(fresh);
	} catch (e) {
		// A newer search (location update) superseded this one: it updates the list.
		if (isRoutingCancelled(e)) return;
		throw e;
	}
	await showPathToSelectedMarker({ silent: options.silent });
}

// Late basemap/DEM tiles or pond outlines: recompute what was solved without
// them. The list search redraws the selected line too, so list, label and
// pump panel converge on one number.
let recomputing = false;
let arrivedWhileRecomputing = false;
function recomputeAfterLateData(): void {
	if (recomputing) {
		arrivedWhileRecomputing = true;
		return;
	}
	let task: Promise<void> | null = null;
	if (nearbyWaterSource.isActive.value && listFreshness.needsRecompute()) {
		task = searchNearbyMarkers({ silent: true });
	} else if (selectedPathVisible.value && lineFreshness.needsRecompute()) {
		task = showPathToSelectedMarker({ silent: true });
	}
	if (!task) return;
	recomputing = true;
	void task
		.catch((e) => console.warn('Silent route recompute failed:', e))
		.finally(() => {
			recomputing = false;
			if (arrivedWhileRecomputing) {
				arrivedWhileRecomputing = false;
				recomputeAfterLateData();
			}
		});
}
const stopRoutingDataWatch = onRoutingDataArrived(recomputeAfterLateData);

/**
 * The decoded marker icons, shared by every style (re)load. Decoded by the
 * browser directly, in parallel, rather than through `map.loadImage`: that
 * queue is shared with the raster and DEM tiles of the first view, so the
 * icons — and with them the first marker render — waited behind the tiles.
 * Started in {@link initMap} before the map is built, so the decode overlaps
 * the style and tile loading.
 */
let markerIconsPromise: Promise<Array<[string, HTMLImageElement] | null>> | null = null;

function decodeMarkerIcons(): Promise<Array<[string, HTMLImageElement] | null>> {
	markerIconsPromise ??= Promise.all(
		Object.entries(markerIconUrls).map(async ([name, url]) => {
			try {
				const image = new Image();
				image.src = url;
				await image.decode();
				return [name, image] as [string, HTMLImageElement];
			} catch (e) {
				console.warn(`Failed to load marker image "${name}":`, e);
				return null;
			}
		})
	).then((icons) => {
		// Let the next style load retry an icon that failed (e.g. offline
		// before the service worker cached it).
		if (icons.includes(null)) markerIconsPromise = null;
		return icons;
	});
	return markerIconsPromise;
}

async function loadMarkerImages(map: maplibregl.Map) {
	for (const icon of await decodeMarkerIcons()) {
		if (!icon) continue;
		const [name, image] = icon;
		// Image may have been added by a concurrent style reload
		if (!map.hasImage(name)) map.addImage(name, image);
	}
	// Status badges (issue #118) are drawn on a canvas, not loaded from a file.
	for (const [status, name] of Object.entries(STATUS_BADGE_IMAGE)) {
		if (map.hasImage(name)) continue;
		map.addImage(name, statusBadgeImageData(status as BadgeStatus), {
			pixelRatio: STATUS_BADGE_PIXEL_RATIO
		});
	}
	// Survey-age clocks (issue #120), same canvas pipeline.
	for (const age of SURVEY_AGE_BADGES) {
		const name = SURVEY_BADGE_IMAGE[age];
		if (map.hasImage(name)) continue;
		map.addImage(name, surveyBadgeImageData(age), { pixelRatio: STATUS_BADGE_PIXEL_RATIO });
	}
}

function addMapLayers(map: maplibregl.Map) {
	// GPS accuracy circle — added first so it renders below all marker layers.
	// DOM markers (the location dot) are always above GL layers automatically.
	// The fill layer is not included in interactiveLayers, so it never captures clicks.
	map.addSource(USER_ACCURACY_SOURCE, {
		type: 'geojson',
		data: { type: 'FeatureCollection', features: [] }
	});
	map.addLayer({
		id: USER_ACCURACY_FILL_LAYER,
		type: 'fill',
		source: USER_ACCURACY_SOURCE,
		paint: {
			'fill-color': 'rgba(19, 106, 236, 0.15)',
			'fill-outline-color': 'rgba(19, 106, 236, 0.4)'
		}
	});

	// Pond-area outline — below the markers so the pond icon stays on top.
	map.addSource(AREA_OUTLINE_SOURCE, { type: 'geojson', data: areaOutlineData });
	map.addLayer({
		id: AREA_OUTLINE_FILL_LAYER,
		type: 'fill',
		source: AREA_OUTLINE_SOURCE,
		filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
		paint: { 'fill-color': '#d32f2f', 'fill-opacity': 0.12 }
	});
	// Solid line for the pond in focus, dashed for candidates while adding.
	// (Two layers: `line-dasharray` is not reliably data-driven.)
	map.addLayer({
		id: AREA_OUTLINE_LINE_LAYER,
		type: 'line',
		source: AREA_OUTLINE_SOURCE,
		filter: ['==', ['get', 'primary'], true],
		layout: { 'line-join': 'round', 'line-cap': 'round' },
		paint: { 'line-color': '#d32f2f', 'line-width': 3 }
	});
	map.addLayer({
		id: AREA_OUTLINE_CANDIDATE_LAYER,
		type: 'line',
		source: AREA_OUTLINE_SOURCE,
		filter: ['!=', ['get', 'primary'], true],
		paint: { 'line-color': '#d32f2f', 'line-width': 2, 'line-dasharray': [2, 2] }
	});

	// Marker source with clustering
	map.addSource(MARKER_SOURCE_ID, {
		type: 'geojson',
		data: { type: 'FeatureCollection', features: [] },
		cluster: true,
		clusterMaxZoom: DISABLE_CLUSTERING_ZOOM - 1,
		clusterRadius: CLUSTER_RADIUS
	});

	// Cluster circles
	map.addLayer({
		id: 'clusters',
		type: 'circle',
		source: MARKER_SOURCE_ID,
		filter: ['has', 'point_count'],
		paint: {
			'circle-color': ['step', ['get', 'point_count'], '#51bbd6', 100, '#f1f075', 750, '#f28cb1'],
			'circle-radius': ['step', ['get', 'point_count'], 20, 100, 30, 750, 40]
		}
	});

	// Cluster count labels
	map.addLayer({
		id: 'cluster-count',
		type: 'symbol',
		source: MARKER_SOURCE_ID,
		filter: ['has', 'point_count'],
		layout: {
			'text-field': '{point_count_abbreviated}',
			'text-font': ['Noto Sans Medium'],
			'text-size': 12
		}
	});

	// Individual markers (unclustered)
	map.addLayer({
		id: 'unclustered-point',
		type: 'symbol',
		source: MARKER_SOURCE_ID,
		filter: ['!', ['has', 'point_count']],
		layout: {
			'icon-image': ['get', 'icon'],
			'icon-size': 0.25,
			'icon-allow-overlap': true
		},
		paint: {
			// Out-of-service sources stay visible but faded (issue #118).
			'icon-opacity': ['match', ['get', 'status'], 'outOfService', 0.5, 1]
		}
	});

	// Status badge in the icon's top-right corner: red ✕ out of service,
	// amber ! caution (issue #118).
	map.addLayer({
		id: MARKER_STATUS_BADGE_LAYER,
		type: 'symbol',
		source: MARKER_SOURCE_ID,
		filter: [
			'all',
			['!', ['has', 'point_count']],
			['in', ['get', 'status'], ['literal', ['outOfService', 'caution']]]
		],
		layout: {
			'icon-image': [
				'match',
				['get', 'status'],
				'outOfService',
				STATUS_BADGE_IMAGE.outOfService,
				STATUS_BADGE_IMAGE.caution
			],
			'icon-offset': [11, -11],
			'icon-allow-overlap': true,
			'icon-ignore-placement': true
		}
	});

	// Survey-age clock (issue #120): top-right like the status badge, or
	// top-left when the status badge already takes the top-right corner. The
	// `survey` property is only set while the setting is on.
	map.addLayer({
		id: MARKER_SURVEY_BADGE_LAYER,
		type: 'symbol',
		source: MARKER_SOURCE_ID,
		filter: [
			'all',
			['!', ['has', 'point_count']],
			['in', ['get', 'survey'], ['literal', [...SURVEY_AGE_BADGES]]]
		],
		layout: {
			// Also hidden through visibility, so turning the setting off clears the
			// badges at once, even below the zoom where markers are re-fetched.
			visibility: showSurveyAge.value ? 'visible' : 'none',
			'icon-image': [
				'match',
				['get', 'survey'],
				'recent',
				SURVEY_BADGE_IMAGE.recent,
				'older',
				SURVEY_BADGE_IMAGE.older,
				SURVEY_BADGE_IMAGE.stale
			],
			'icon-offset': [
				'case',
				['in', ['get', 'status'], ['literal', ['outOfService', 'caution']]],
				['literal', [-11, -11]],
				['literal', [11, -11]]
			],
			'icon-allow-overlap': true,
			'icon-ignore-placement': true
		}
	});

	// Selected path line source and layer
	map.addSource(SELECTED_PATH_SOURCE, {
		type: 'geojson',
		// Holds the path LineString plus a midpoint Point anchoring the label.
		data: { type: 'FeatureCollection', features: [] }
	});

	// Route runs: solid on roads, dashed off-road, coloured by steepness,
	// ticks across very steep runs (plan section 6.8).
	addRouteLayers(map, SELECTED_PATH_SOURCE, SELECTED_PATH_LAYER_PREFIX, false);

	// The short badge on the line, anchored to the midpoint Point feature: a
	// point symbol always renders, while 'line-center' placement drops it
	// whenever the text doesn't fit along the rendered line.
	addRouteBadgeLayer(
		map,
		SELECTED_PATH_SOURCE,
		SELECTED_PATH_LABEL_LAYER,
		isDarkMode.value && !isSatellite.value ? 'dark' : 'light',
		false
	);

	pumpCalculation.setMap(map);
}

/** Layers a tap opens the route details card from: the lines and the badge. */
function routeTapLayers(): string[] {
	return [
		SELECTED_PATH_LABEL_LAYER,
		routeHitLayerId(SELECTED_PATH_LAYER_PREFIX),
		routeHitLayerId(PUMP_LINE_LAYER_PREFIX)
	];
}

/**
 * Opens the details for a route line or badge under `point` (the card on
 * desktop, the expanded sheet section on phones); true when one was hit. Of
 * overlapping runs the coloured one wins, so a tap on an amber stretch
 * focuses it. Without a sheet showing that line (phone) only the map
 * highlight of the stretch remains.
 */
function openRouteDetailsAt(map: maplibregl.Map, point: maplibregl.Point): boolean {
	const layers = routeTapLayers().filter((layer) => map.getLayer(layer));
	if (layers.length === 0) return false;
	const features = map.queryRenderedFeatures(point, { layers });
	if (features.length === 0) return false;
	const which = features.some((f) => f.layer.id === routeHitLayerId(PUMP_LINE_LAYER_PREFIX))
		? 'pump'
		: 'selected';
	const runs = features
		.filter((f) => f.geometry.type === 'LineString' && f.properties?.from !== undefined)
		.map((f) => f.properties as TappedRun)
		.sort((a, b) => Number(b.steep) - Number(a.steep) || Number(b.offRoad) - Number(a.offRoad));
	routeDetails.openDetails(which, runs[0] ?? null, { reveal: true });
	return true;
}

/** Highlights the focused stretch on its line and clears the other line's highlight. */
function applyRouteHighlight() {
	if (!rootMap || !mapReady) return;
	const stretch = routeDetails.focusedStretch.value;
	const which = routeDetails.source.value;
	setRouteHighlight(rootMap, SELECTED_PATH_LAYER_PREFIX, which === 'selected' ? stretch : null);
	setRouteHighlight(rootMap, PUMP_LINE_LAYER_PREFIX, which === 'pump' ? stretch : null);
}
watch([routeDetails.focusedStretch, routeDetails.source], applyRouteHighlight);

function setupMapEventListeners(map: maplibregl.Map) {
	// Opens the supply-pipe marker chooser (fire object / suction point /
	// waypoint). Reached from desktop right-click AND touch long-press; the
	// timestamp guard keeps devices that deliver both events for one press
	// from opening the alert twice.
	let lastContextActionAt = 0;
	const openMapContextAction = (lngLat: { lat: number; lng: number }) => {
		if (!route.path.includes('supplypipe')) return;
		if (Date.now() - lastContextActionAt < 800) return;
		lastContextActionAt = Date.now();
		pumpCalculation.markerSetAlert(lngLat);
	};

	// -----------------------------------------------------------------------
	// Touch long-press → add marker at the pressed location (§3.4), or — on
	// the supply-pipe route — open the fire/suction/waypoint chooser (mobile
	// browsers don't synthesize `contextmenu` from a long-press on the map
	// canvas, so this is the only touch path to it).
	// Uses MapLibre touch events so we can read the lngLat directly.
	// Guards:
	//   • Only single-finger touch (multi-touch = pinch/zoom → ignore)
	//   • Not while edit is already active
	//   • On the supply-pipe route only when the press starts on the canvas
	//     itself — holding a draggable calculation marker must not pop the
	//     chooser
	// -----------------------------------------------------------------------
	let longPressTimer: ReturnType<typeof setTimeout> | null = null;
	let longPressLngLat: maplibregl.LngLat | null = null;
	let longPressStartPixel: { x: number; y: number } | null = null;

	function cancelLongPress() {
		if (longPressTimer !== null) {
			clearTimeout(longPressTimer);
			longPressTimer = null;
		}
		longPressLngLat = null;
		longPressStartPixel = null;
	}

	map.on('touchstart', (e: maplibregl.MapTouchEvent) => {
		cancelLongPress(); // clear any previous timer
		if (markerEditStore.isActive) return;
		if (e.originalEvent.touches.length !== 1) return;

		const isSupplyPipe = route.path.includes('supplypipe');
		if (isSupplyPipe && e.originalEvent.target !== map.getCanvas()) return;

		const touch = e.originalEvent.touches[0];
		longPressStartPixel = { x: touch.clientX, y: touch.clientY };
		longPressLngLat = e.lngLat;

		longPressTimer = setTimeout(() => {
			if (longPressLngLat) {
				const lngLat = { lat: longPressLngLat.lat, lng: longPressLngLat.lng };
				if (isSupplyPipe) {
					openMapContextAction(lngLat);
				} else {
					markerEditStore.requestStartAdding(lngLat);
				}
			}
			cancelLongPress();
		}, LONG_PRESS_MS);
	});

	map.on('touchmove', (e: maplibregl.MapTouchEvent) => {
		if (longPressTimer === null || !longPressStartPixel) return;
		const touch = e.originalEvent.changedTouches[0] ?? e.originalEvent.touches[0];
		if (!touch) {
			cancelLongPress();
			return;
		}
		const dx = touch.clientX - longPressStartPixel.x;
		const dy = touch.clientY - longPressStartPixel.y;
		if (Math.hypot(dx, dy) > LONG_PRESS_MAX_MOVEMENT_PX) {
			cancelLongPress();
		}
	});

	map.on('touchend', cancelLongPress);
	map.on('touchcancel', cancelLongPress);

	// Cancel on any map-driven movement (drag pan or zoom animation)
	map.on('move', () => {
		if (longPressTimer !== null) {
			cancelLongPress();
		}
	});

	// General map click handler
	map.on('click', async (e) => {
		// Check if click was on a marker or cluster
		const interactiveLayers = [
			'clusters',
			'unclustered-point',
			MARKER_STATUS_BADGE_LAYER,
			MARKER_SURVEY_BADGE_LAYER
		];
		const features = map.queryRenderedFeatures(e.point, { layers: interactiveLayers });

		if (features.length > 0) {
			const feature = features[0];

			// Cluster click → zoom in
			if (feature.properties?.cluster_id !== undefined) {
				const source = map.getSource(MARKER_SOURCE_ID) as maplibregl.GeoJSONSource;
				const coords = (feature.geometry as GeoJSON.Point).coordinates as [number, number];
				try {
					const expansionZoom = await source.getClusterExpansionZoom(feature.properties.cluster_id);
					const zoom = Math.max(expansionZoom, map.getZoom() + 1);
					map.easeTo({ center: coords, zoom });
				} catch {
					map.easeTo({ center: coords, zoom: (map.getZoom() || 10) + 2 });
				}
				return;
			}

			// Individual marker click
			if (markerEditStore.isActive) {
				if (markerEditStore.isArea) return;
				// In edit mode, clicking a marker updates pending location
				markerEditStore.pendingLocation = { lat: e.lngLat.lat, lng: e.lngLat.lng };
				return;
			}

			// While the supply pipe calculation is active, tapping a water
			// source offers it as the suction point (hydrant pressure and all)
			// instead of navigating to the marker.
			if (route.path.includes('supplypipe')) {
				const tappedRef = feature.properties?.ref;
				if (tappedRef) {
					const coords = (feature.geometry as GeoJSON.Point).coordinates as [number, number];
					pumpCalculation.useMarkerAsWaterSource(tappedRef, {
						lat: coords[1],
						lng: coords[0]
					});
				}
				return;
			}

			const markerRef = feature.properties?.ref;
			if (markerRef) {
				router.push(`/markers/${markerRef}`);
			}
			return;
		}

		// A tap on a route line or its badge opens the details card, focused on
		// a tapped coloured or dashed stretch.
		if (!markerEditStore.isActive && openRouteDetailsAt(map, e.point)) return;

		// With the card open, a tap on the map only closes it (the badge stays).
		// Phones have no card (the details are in the sheet), nor has the
		// nearby list (its selected row expands): the tap clears a focused
		// stretch and then behaves as before.
		if (routeDetails.isOpen.value) {
			routeDetails.closeDetails();
			if (!isMobile.value && !nearbyWaterSource.isActive.value) return;
		}

		// Click on empty map area
		if (markerEditStore.isActive) {
			if (markerEditStore.isArea) return;
			markerEditStore.pendingLocation = { lat: e.lngLat.lat, lng: e.lngLat.lng };
			return;
		}

		// do not close if the supply pipe is open
		if (route.path.includes('supplypipe')) {
			return;
		}

		const hideLocationMarker =
			!route.path.includes('/markers/') && !route.path.includes('/nearbysources');

		// The marker should only be hidden after tapping on the map and no marker info panel is open.
		if (hideLocationMarker && customLocationMarker) {
			customLocationMarker.remove();
			customLocationMarker = null;
		}

		router.replace('/');
	});

	// Context menu (desktop right-click) — the touch equivalent is the
	// long-press handler above; openMapContextAction guards against devices
	// that deliver both events for one press.
	map.on('contextmenu', (e) => {
		openMapContextAction({ lat: e.lngLat.lat, lng: e.lngLat.lng });
	});

	// Cursor changes for interactive layers
	for (const layer of routeTapLayers()) {
		map.on('mouseenter', layer, () => {
			map.getCanvas().style.cursor = 'pointer';
		});
		map.on('mouseleave', layer, () => {
			map.getCanvas().style.cursor = '';
		});
	}
	for (const layer of ['unclustered-point', MARKER_STATUS_BADGE_LAYER, MARKER_SURVEY_BADGE_LAYER]) {
		map.on('mouseenter', layer, () => {
			map.getCanvas().style.cursor = 'pointer';
		});
		map.on('mouseleave', layer, () => {
			map.getCanvas().style.cursor = '';
		});
	}
	map.on('mouseenter', 'clusters', () => {
		map.getCanvas().style.cursor = 'pointer';
	});
	map.on('mouseleave', 'clusters', () => {
		map.getCanvas().style.cursor = '';
	});

	// Save view on movement
	map.on('moveend', saveMapView);
}

async function initMap() {
	await nextTick();

	// Check if map already exists and remove it
	if (rootMap) {
		rootMap.remove();
		rootMap = null;
	}

	mapReady = false;

	void decodeMarkerIcons();
	const savedView = restoreMapView();
	applyMapLayerSelection(mapLayer.value);

	try {
		rootMap = new maplibregl.Map({
			container: MAP_ELEMENT_ID,
			style: getProtomapsStyle(),
			center: savedView?.center || FALLBACK_CENTER,
			zoom: savedView?.zoom ?? FALLBACK_ZOOM,
			maxZoom: 19,
			dragRotate: true,
			touchZoomRotate: true,
			pitchWithRotate: true,
			pitch: 0,
			maxPitch: 75,
			// Mapterhorn elevation feeds hose routing and the pump calculation even
			// when the 3D terrain/hillshade layers (and their source) are off, so it
			// is always credited. MapLibre drops the duplicate when the terrain
			// source adds the same string.
			attributionControl: {
				compact: true,
				customAttribution: [MAPLIBRE_ATTRIBUTION, MAPTERHORN_ATTRIBUTION]
			}
		});
	} catch (error) {
		// MapLibre 6 needs WebGL2 and throws when the device (or a GPU the
		// browser blocks) can't provide it — the usual, not the only, cause.
		// Keep the rest of the screen working and say the map is missing,
		// without claiming a specific reason.
		console.error('Map could not be created:', error);
		void toastController
			.create({ message: t('map.unsupported'), duration: 10000 })
			.then((toast) => toast.present());
		return;
	}

	// Set the marker layers up as soon as the style is parsed, not on `load`:
	// `load` only fires once every basemap, terrain and satellite tile of the
	// first view has arrived, and the markers (served from the local cache)
	// would otherwise wait for the slowest of them. Registered before the first
	// `await` below, because the style can finish loading during that frame.
	// `once`, because a later `setStyle` re-adds the layers in `reloadMapStyle`.
	rootMap.once('style.load', async () => {
		if (!rootMap) return;
		mapReady = true;

		await loadMarkerImages(rootMap);
		addMapLayers(rootMap);
		setupMapEventListeners(rootMap);
		applyTerrainSettings();
		handleMapMovement();

		// Set initial map center for search bias and keep it updated on movement
		updateMapCenterForSearch();
		rootMap.on('moveend', updateMapCenterForSearch);

		// moveend already fires after dragend, zoomend, flyTo, easeTo, etc.
		// Using only moveend avoids duplicate handler invocations per interaction.
		rootMap.on('moveend', debouncedMapMove);
		rootMap.on('movestart', () => {
			lastMoveStartAt = Date.now();
			if (mapViewPrefetchTimer) clearTimeout(mapViewPrefetchTimer);
			mapViewPrefetchTimer = null;
		});

		rootMap.on('pitchend', updateResetViewVisibility);
		rootMap.on('rotateend', updateResetViewVisibility);
		rootMap.on('moveend', updateResetViewVisibility);

		watchExternalLocationQuery();

		// Activate the user location on startup when permission is already
		// granted. Recenter to it only on a fresh install (no saved view) that
		// isn't being driven to a specific marker or external location — so the
		// startup jump never fights that camera move. A returning user keeps
		// their restored view; if location is unavailable the map stays at the
		// low-zoom placeholder (no fetch, no jump to the hardcoded default).
		const hasExternalLocation =
			route.query.external === 'true' && route.query.lat && route.query.lng;
		const recenterOnFreshInstall = !savedView && !hasExternalLocation && !route.params.markerId;
		activateLocationOnStartup(recenterOnFreshInstall);
	});

	// Important: force MapLibre to recalc size after layout is ready
	await ensureMapSize();
}

function watchExternalLocationQuery() {
	watch(
		() => route.query,
		(query) => {
			if (query.external === 'true' && query.lat && query.lng && query.zoom && rootMap) {
				const lat = parseFloat(query.lat as string);
				const lng = parseFloat(query.lng as string);
				const zoom = parseFloat(query.zoom as string);

				if (customLocationMarker) {
					customLocationMarker.setLngLat([lng, lat]);
				} else {
					customLocationMarker = new maplibregl.Marker().setLngLat([lng, lat]).addTo(rootMap);
				}
				rootMap.setCenter([lng, lat]);
				rootMap.setZoom(zoom);
			}
		},
		{ immediate: true }
	);
}

function reloadMapStyle() {
	if (!rootMap || !mapReady) return;
	const currentVersion = ++styleReloadVersion;

	// Remove any previously registered style.load handler to prevent stale callbacks
	if (pendingStyleLoadCallback) {
		rootMap.off('style.load', pendingStyleLoadCallback);
		pendingStyleLoadCallback = null;
	}

	const onStyleLoad = async () => {
		pendingStyleLoadCallback = null;
		if (!rootMap || currentVersion !== styleReloadVersion) return;

		await loadMarkerImages(rootMap);
		addMapLayers(rootMap);
		handleMapMovement();
		applyTerrainSettings();

		// Restore selected path if it was visible
		restoreSelectedPath();
		applyRouteHighlight();

		// Re-add DOM markers that may have been detached
		restoreDomMarkers();

		// Restore accuracy circle data (addMapLayers seeded the source with empty data)
		updateAccuracyCircle();

		// Restore pump calculation markers and polyline
		pumpCalculation.restoreMapState(rootMap);
	};

	pendingStyleLoadCallback = onStyleLoad;
	rootMap.once('style.load', onStyleLoad);
	rootMap.setStyle(getProtomapsStyle());
}
function zoomIn() {
	rootMap?.zoomIn();
}

function zoomOut() {
	rootMap?.zoomOut();
}

// Survey badges are aged against "today" when the markers are drawn; on a new
// day (midnight, or back in the foreground) they are drawn again.
const stopSurveyDay = trackSurveyDay();

onMounted(async () => {
	await nextTick();
	await initMap();

	// Watch route params and update store
	watch(
		() => route.params.markerId,
		async (markerId) => {
			const param = Array.isArray(markerId) ? markerId[0] : markerId;
			const ref = param ? coerceRef(param) : null;
			await markerStore.selectMarker(ref);
		},
		{ immediate: true }
	);

	watch(
		() => route.path,
		async (path, prevPath) => {
			if (path.includes('nearbysources') && !prevPath?.includes('nearbysources')) {
				await searchNearbyMarkers();
			} else if (!path.includes('nearbysources')) {
				nearbyWaterSource.setList([]);
				listFreshness.reset();
			}
			// The pump line's card goes with the pump calculation.
			if (!path.includes('supplypipe') && routeDetails.source.value === 'pump') {
				routeDetails.closeDetails();
			}
		},
		{ immediate: true }
	);

	watch(
		() => mapLayer.value,
		() => {
			syncMapStyleWithPreferences();
			// If map isn't ready yet, queue the style sync for once the style has loaded
			if (rootMap && !mapReady) {
				rootMap.once('style.load', () => {
					syncMapStyleWithPreferences();
				});
			}
		}
	);

	watch(isDarkMode, () => {
		if (!isSatellite.value) {
			syncMapStyleWithPreferences();
		}
	});

	watch(locale, () => {
		reloadMapStyle();
	});

	watch(terrain3d, () => {
		syncMapStyleWithPreferences();
	});

	watch(
		markerFilters,
		() => {
			if (mapReady) handleMapMovement();
		},
		{ deep: true }
	);

	// Toggling shows/hides the badge layer directly (handleMapMovement does
	// nothing at low zoom) and redraws the features; a new day only matters
	// while badges show.
	watch([showSurveyAge, surveyToday], ([on], [wasOn]) => {
		if (on !== wasOn && rootMap?.getLayer(MARKER_SURVEY_BADGE_LAYER)) {
			rootMap.setLayoutProperty(MARKER_SURVEY_BADGE_LAYER, 'visibility', on ? 'visible' : 'none');
		}
		if (mapReady && (on || wasOn)) handleMapMovement();
	});
});

onUnmounted(() => {
	stopSurveyDay();
	stopRoutingDataWatch();
	stopWatchingLocation();
	if (rootMap) {
		rootMap.remove();
		rootMap = null;
	}
});
</script>
<style scoped>
ion-fab {
	z-index: 1000;
}

.marker-loading-indicator {
	position: absolute;
	bottom: calc(var(--ion-safe-area-bottom, env(safe-area-inset-bottom, 0px)) + 8px);
	left: 24px;
	z-index: 1000;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 28px;
	height: 28px;
	border-radius: 50%;
	background: var(--md-sys-surface-container);
	box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
}

.marker-loading-indicator ion-spinner {
	width: 20px;
	height: 20px;
}

.fab-vertical-top {
	margin-top: var(--ion-safe-area-top, env(safe-area-inset-top, 0px));
}

.fab-vertical-bottom {
	margin-bottom: calc(var(--ion-safe-area-bottom, env(safe-area-inset-bottom, 0px)) + 30px);
}

.zoom-fab {
	/* Move the FAB up to not overlap with the bottom FABs if the screen is small */
	transform: translateY(-50%);
	/* Centered, but on short screens moved up to stay clear of the three
	   stacked FABs at the bottom right */
	top: min(50%, calc(100% - var(--ion-safe-area-bottom, 0px) - 310px));
	right: 0;
	/* Reset margins for center-positioned FAB */
	margin-top: 0;
	margin-bottom: 0;
}

/* Phones in landscape: the right-hand column has no room left for the zoom
   buttons, so they go beside it. */
@media (height < 500px) {
	.zoom-fab {
		top: 50%;
		transform: translate(-76px, -50%);
	}
}

.location-fab {
	/* Position above the other bottom FAB (56px FAB height + 16px spacing) */
	margin-bottom: calc(var(--ion-safe-area-bottom, env(safe-area-inset-bottom, 0px)) + 30px + 72px);
}

.add-hydrant-fab {
	margin-bottom: calc(var(--ion-safe-area-bottom, 0px) + 30px + 72px * 2);
}

.layers-fab {
	margin-top: calc(var(--ion-safe-area-top, 0) + (40px + 16px));
	transition: margin-top 0.2s ease;
}

/* AddressSearchBar's offline hint attaches below the search bar and can
   wrap to two lines — push the layers FAB further down so it doesn't sit
   under it. */
.layers-fab-offline {
	margin-top: calc(var(--ion-safe-area-top, 0) + (40px + 16px) + 64px);
}

:deep(.maplibregl-ctrl-bottom-left),
:deep(.maplibregl-ctrl-bottom-right) {
	margin-bottom: var(--ion-safe-area-bottom, env(safe-area-inset-bottom, 0px));
}

.compass-fab {
	margin-top: calc(var(--ion-safe-area-top, 0) + (40px + 16px));
}

/* MapLibre popup styling aligned with the search UI theme */
:deep(.maplibregl-popup) {
	max-width: min(320px, calc(100vw - 32px));
}

:deep(.maplibregl-popup-content) {
	background: var(--md-sys-surface-container-lowest);
	color: var(--md-sys-on-surface);
	border-radius: var(--md-sys-corner-medium);
	box-shadow: 0 4px 12px rgba(0, 0, 0, 0.24);
	padding: 12px 14px;
	font-size: 14px;
	line-height: 1.4;
}

:deep(.maplibregl-popup-tip) {
	border-top-color: var(--md-sys-surface-container-lowest);
	border-bottom-color: var(--md-sys-surface-container-lowest);
}

:deep(.maplibregl-popup-close-button) {
	color: var(--md-sys-on-surface);
	font-size: 20px;
	width: 28px;
	height: 28px;
	line-height: 28px;
	border-radius: 50%;
	top: 4px;
	right: 4px;
}

:deep(.maplibregl-popup-close-button:hover) {
	background: rgba(0, 0, 0, 0.08);
}

:deep(.maplibregl-popup-content strong) {
	font-weight: 600;
	color: var(--md-sys-on-surface);
}

:deep(.maplibregl-popup-content a) {
	color: var(--md-sys-primary);
}

:deep(.darkMap .maplibregl-popup-content),
.darkMap :deep(.maplibregl-popup-content) {
	background: var(--md-sys-surface-container-lowest);
	color: var(--md-sys-on-surface);
}

:deep(.darkMap .maplibregl-popup-tip),
.darkMap :deep(.maplibregl-popup-tip) {
	border-top-color: var(--md-sys-surface-container-lowest);
	border-bottom-color: var(--md-sys-surface-container-lowest);
}

:deep(.darkMap .maplibregl-popup-close-button:hover),
.darkMap :deep(.maplibregl-popup-close-button:hover) {
	background: rgba(255, 255, 255, 0.08);
}
</style>

<style>
.darkMap {
	#map {
		background: #424d5c;
	}
}
</style>
