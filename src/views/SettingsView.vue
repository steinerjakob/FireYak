<template>
	<ion-page class="grouped-page">
		<ion-header :translucent="true">
			<ion-toolbar>
				<ion-buttons slot="start">
					<ion-back-button default-href="/"></ion-back-button>
				</ion-buttons>
				<ion-title>{{ $t('settings.title') }}</ion-title>
			</ion-toolbar>
		</ion-header>
		<ion-content :fullscreen="true">
			<div class="grouped-layout two-columns">
				<div>
					<!-- Appearance Section -->
					<ion-list inset>
						<ion-list-header>
							<ion-label>{{ $t('settings.appearance.title') }}</ion-label>
						</ion-list-header>
						<ion-item-group>
							<ion-item>
								<ion-segment
									ref="themeSegment"
									:value="theme"
									@ion-change="onThemeChange($event)"
									style="padding-left: 8px; padding-right: 8px"
								>
									<ion-segment-button value="light">
										<ion-label>{{ $t('settings.appearance.theme.light') }}</ion-label>
									</ion-segment-button>
									<ion-segment-button value="dark">
										<ion-label>{{ $t('settings.appearance.theme.dark') }}</ion-label>
									</ion-segment-button>
									<ion-segment-button value="auto">
										<ion-label>{{ $t('settings.appearance.theme.auto') }}</ion-label>
									</ion-segment-button>
								</ion-segment>
							</ion-item>
						</ion-item-group>
					</ion-list>

					<!-- Map Section -->
					<ion-list inset>
						<ion-list-header>
							<ion-label>{{ $t('settings.map.title') }}</ion-label>
						</ion-list-header>
						<ion-item-group>
							<ion-item>
								<ion-label>{{ $t('settings.map.showZoomButtons') }}</ion-label>
								<ion-toggle
									slot="end"
									:checked="showZoomButtons"
									@ion-change="onShowZoomButtonsChange($event)"
								></ion-toggle>
							</ion-item>

							<ion-item>
								<ion-label>
									<h2>{{ $t('settings.map.showPathToMarker.label') }}</h2>
									<p>{{ $t('settings.map.showPathToMarker.description') }}</p>
								</ion-label>
								<ion-toggle
									slot="end"
									:checked="showPathToMarker"
									@ion-change="onShowPathToMarkerChange($event)"
								></ion-toggle>
							</ion-item>

							<ion-item>
								<ion-label>
									<h2>{{ $t('settings.map.clampToRoads.label') }}</h2>
									<p>{{ $t('settings.map.clampToRoads.description') }}</p>
								</ion-label>
								<ion-toggle
									slot="end"
									:checked="clampHosesToRoads"
									@ion-change="onClampToRoadsChange($event)"
								></ion-toggle>
							</ion-item>
						</ion-item-group>
					</ion-list>

					<!-- Pump calculation Section -->
					<ion-list inset>
						<ion-list-header>
							<ion-label>{{ $t('settings.pumpCalculation.title') }}</ion-label>
						</ion-list-header>
						<ion-item-group>
							<ion-item>
								<ion-input
									:label="$t('settings.pumpCalculation.hoseLength')"
									label-placement="stacked"
									type="number"
									inputmode="decimal"
									:value="pumpCalculationStore.tubeLength"
									@ion-change="onHoseLengthChange($event)"
								></ion-input>
							</ion-item>

							<ion-item>
								<ion-input
									:label="$t('settings.pumpCalculation.hoseDiameter')"
									label-placement="stacked"
									type="number"
									inputmode="decimal"
									:value="pumpCalculationStore.tubeDiameter"
									@ion-change="onHoseDiameterChange($event)"
								></ion-input>
							</ion-item>

							<ion-item>
								<ion-input
									:label="$t('settings.pumpCalculation.hoseName')"
									label-placement="stacked"
									type="text"
									:maxlength="8"
									:value="pumpCalculationStore.hoseName"
									@ion-change="onHoseNameChange($event)"
								></ion-input>
							</ion-item>

							<ion-item>
								<ion-input
									:label="$t('settings.pumpCalculation.maxHosePressure')"
									:helper-text="$t('settings.pumpCalculation.maxHosePressureHelp')"
									label-placement="stacked"
									type="number"
									inputmode="decimal"
									:value="pumpCalculationStore.maxHosePressure"
									@ion-change="onMaxHosePressureChange($event)"
								></ion-input>
							</ion-item>
						</ion-item-group>
					</ion-list>
				</div>
				<div>
					<!-- Offline Section -->
					<ion-list inset>
						<ion-list-header>
							<ion-label>{{ $t('settings.offline.title') }}</ion-label>
						</ion-list-header>
						<ion-item-group>
							<ion-item button detail router-link="/settings/offline-areas">
								<ion-icon slot="start" :icon="cloudDownloadOutline"></ion-icon>
								<ion-label>{{ $t('settings.offline.offlineAreas') }}</ion-label>
							</ion-item>

							<ion-item>
								<ion-select
									:label="$t('settings.offline.routingCache.label')"
									label-placement="stacked"
									interface="popover"
									:value="routingCacheMb"
									@ion-change="onRoutingCacheMbChange($event)"
								>
									<ion-select-option v-for="mb in ROUTING_CACHE_MB_CHOICES" :key="mb" :value="mb">
										{{ mb }} MB
									</ion-select-option>
								</ion-select>
							</ion-item>
							<ion-item>
								<ion-label class="ion-text-wrap">
									<p>
										{{
											$t('settings.offline.routingCache.description', {
												used: routingCacheUsedMb
											})
										}}
									</p>
								</ion-label>
								<ion-button
									slot="end"
									fill="clear"
									:disabled="routingCacheUsedMb === '0'"
									@click="clearRoutingCache"
								>
									{{ $t('settings.offline.routingCache.clear') }}
								</ion-button>
							</ion-item>

							<ion-item button detail router-link="/settings/pending-edits">
								<ion-icon slot="start" :icon="cloudUploadOutline"></ion-icon>
								<ion-label>{{ $t('settings.offline.pendingEdits') }}</ion-label>
								<ion-badge v-if="pendingCount > 0" slot="end" color="warning">
									{{ pendingCount }}
								</ion-badge>
							</ion-item>
						</ion-item-group>
					</ion-list>

					<!-- Account Section -->
					<ion-list inset>
						<ion-list-header>
							<ion-label>{{ $t('settings.account.title') }}</ion-label>
						</ion-list-header>
						<ion-item-group>
							<ion-item v-if="osmAuthStore.isAuthenticated">
								<ion-label>
									<h2>{{ $t('settings.account.osmAccount') }}</h2>
									<p>
										{{
											$t('settings.account.loggedInAs', { name: osmAuthStore.user?.display_name })
										}}
									</p>
								</ion-label>
							</ion-item>

							<ion-item
								v-if="osmAuthStore.isAuthenticated"
								button
								:detail="false"
								@click="openOsmProfile()"
							>
								<ion-icon slot="start" :icon="openOutline"></ion-icon>
								<ion-label>{{ $t('settings.account.manageAccount') }}</ion-label>
							</ion-item>
							<ion-item
								v-if="osmAuthStore.isAuthenticated"
								button
								:detail="false"
								@click="osmAuthStore.logout()"
							>
								<ion-icon slot="start" :icon="logOutOutline" color="danger"></ion-icon>
								<ion-label color="danger">{{ $t('markerEdit.buttons.logout') }}</ion-label>
							</ion-item>

							<ion-item v-if="!osmAuthStore.isAuthenticated" lines="none">
								<ion-label>
									<p>{{ $t('settings.account.loginDescription') }}</p>
								</ion-label>
							</ion-item>
							<ion-item v-if="!osmAuthStore.isAuthenticated" lines="none">
								<ion-button expand="block" @click="osmAuthStore.login()">
									<ion-icon slot="start" :icon="logInOutline"></ion-icon>
									{{ $t('markerEdit.buttons.login') }}
								</ion-button>
							</ion-item>
						</ion-item-group>
					</ion-list>
				</div>
			</div>
		</ion-content>
	</ion-page>
</template>

<script setup lang="ts">
import {
	IonPage,
	IonHeader,
	IonToolbar,
	IonButtons,
	IonBackButton,
	IonTitle,
	IonContent,
	IonList,
	IonListHeader,
	IonItemGroup,
	IonItem,
	IonLabel,
	IonSegment,
	IonSegmentButton,
	IonToggle,
	IonButton,
	IonIcon,
	IonBadge,
	IonInput,
	IonSelect,
	IonSelectOption,
	SegmentCustomEvent,
	SelectCustomEvent,
	ToggleCustomEvent,
	InputCustomEvent
} from '@ionic/vue';
import {
	logInOutline,
	logOutOutline,
	openOutline,
	cloudDownloadOutline,
	cloudUploadOutline
} from 'ionicons/icons';
import { useSettingsStore, type ThemeSetting } from '@/store/settingsStore';
import { usePumpCalculationStore } from '@/store/pumpCalculationSettings';
import { useSettings } from '@/composable/settings';
import { modeFromToggle } from '@/helper/hoseRoutingSetting';
import { useOsmAuthStore } from '@/store/osmAuthStore';
import { OSM_WEB_URL } from '@/services/osmConfig';
import { usePendingEditsStore } from '@/store/pendingEditsStore';
import { storeToRefs } from 'pinia';
import { Capacitor } from '@capacitor/core';
import { onMounted, onBeforeUnmount, ref } from 'vue';
import { registerSegmentEffect } from '@rdlabo/ionic-theme-ios26';
import { routingCache } from '@/offline/routingCache';
import { MB, ROUTING_CACHE_MB_CHOICES } from '@/offline/routingCacheIndex';
import { OsmProfileWebViewOptions } from '@/services/OAuthService';

// Liquid-glass knob animation for the theme segment (iOS 26 theme, ios mode
// only — Ionic reflects the active mode on the <html> element).
const themeSegment = ref<InstanceType<typeof IonSegment> | null>(null);
let segmentEffect: ReturnType<typeof registerSegmentEffect>;

onMounted(async () => {
	if (document.documentElement.getAttribute('mode') !== 'ios') {
		return;
	}
	const el = themeSegment.value?.$el as HTMLElement | undefined;
	if (!el) {
		return;
	}
	// registerSegmentEffect silently no-ops unless the element already carries
	// its "ios" mode class, which Stencil only applies on its first async
	// render after mount — wait for it (bounded, ~1s worst case).
	for (let i = 0; i < 60 && !el.classList.contains('ios'); i++) {
		await new Promise((resolve) => requestAnimationFrame(resolve));
	}
	segmentEffect = registerSegmentEffect(el);
});

onBeforeUnmount(() => {
	segmentEffect?.destroy();
});

const settingsStore = useSettingsStore();
const {
	saveTheme,
	saveShowZoomButtons,
	saveHoseRouting,
	saveShowPathToMarker,
	saveRoutingCacheMb
} = useSettings();
const { theme, showZoomButtons, clampHosesToRoads, showPathToMarker, routingCacheMb } =
	storeToRefs(settingsStore);

// Routing cache (plan §6.9): budget setting, bytes in use, clear.
const routingCacheUsedMb = ref('0');
async function refreshRoutingCacheUsage() {
	await routingCache.whenReady();
	const mb = routingCache.sizeBytes() / MB;
	routingCacheUsedMb.value = mb === 0 ? '0' : mb < 1 ? '<1' : mb.toFixed(0);
}
onMounted(() => void refreshRoutingCacheUsage());

const onRoutingCacheMbChange = async (event: SelectCustomEvent) => {
	const mb = Number(event.detail.value);
	if (!Number.isFinite(mb) || mb <= 0) return;
	await saveRoutingCacheMb(mb);
	// App.vue applies the budget; the eviction may take a moment.
	setTimeout(() => void refreshRoutingCacheUsage(), 300);
};

const clearRoutingCache = async () => {
	await routingCache.clear();
	await refreshRoutingCacheUsage();
};
const osmAuthStore = useOsmAuthStore();
const pendingEditsStore = usePendingEditsStore();
const { pendingCount } = storeToRefs(pendingEditsStore);

const onThemeChange = (event: SegmentCustomEvent) => {
	saveTheme(event.detail.value as ThemeSetting);
};

const onShowZoomButtonsChange = (event: ToggleCustomEvent) => {
	saveShowZoomButtons(event.detail.checked);
};

// On = roads only, off = optimized (plan §6.7).
const onClampToRoadsChange = (event: ToggleCustomEvent) => {
	saveHoseRouting(modeFromToggle(event.detail.checked));
};

const onShowPathToMarkerChange = (event: ToggleCustomEvent) => {
	saveShowPathToMarker(event.detail.checked);
};

// Hose settings write straight into the pump store — it persists itself.
const pumpCalculationStore = usePumpCalculationStore();

const onHoseLengthChange = (event: InputCustomEvent) => {
	const value = Number(event.detail.value);
	if (Number.isFinite(value) && value > 0) {
		pumpCalculationStore.tubeLength = value;
	}
};

const onHoseDiameterChange = (event: InputCustomEvent) => {
	const value = Number(event.detail.value);
	if (Number.isFinite(value) && value > 0) {
		pumpCalculationStore.tubeDiameter = value;
	}
};

const onMaxHosePressureChange = (event: InputCustomEvent) => {
	const value = Number(event.detail.value);
	if (Number.isFinite(value) && value > 0) {
		pumpCalculationStore.maxHosePressure = value;
	}
};

const onHoseNameChange = (event: InputCustomEvent) => {
	const value = (event.detail.value ?? '').trim();
	if (value) {
		pumpCalculationStore.hoseName = value;
	}
};

const OSM_ACCOUNT_URL = `${OSM_WEB_URL}/account/edit`;

/**
 * Opens the OpenStreetMap account profile page.
 * On native platforms, uses InAppBrowser (WebView) so session cookies from the
 * OAuth login flow may auto-login the user. On web, opens a new browser tab.
 */
const openOsmProfile = async () => {
	if (Capacitor.isNativePlatform()) {
		const { InAppBrowser } = await import('@capacitor/inappbrowser');
		await InAppBrowser.openInWebView({
			url: OSM_ACCOUNT_URL,
			options: OsmProfileWebViewOptions
		});
	} else {
		window.open(OSM_ACCOUNT_URL, '_blank');
	}
};
</script>
