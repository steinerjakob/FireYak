<script setup lang="ts">
import {
	IonButton,
	IonIcon,
	IonHeader,
	IonToolbar,
	IonTitle,
	IonButtons,
	isPlatform
} from '@ionic/vue';
import { navigate, shareSocial, createOutline } from 'ionicons/icons';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMapMarkerStore } from '@/store/mapMarkerStore';
import { useMarkerEditStore } from '@/store/markerEditStore';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';
import { markerTitleKey } from '@/helper/markerTitle';
import { emergencyOf } from '@/helper/operationalStatus';

const markerStore = useMapMarkerStore();
const markerEditStore = useMarkerEditStore();

const { t } = useI18n();
const markerData = computed(() => markerStore.selectedMarker);
const editAllowed = computed(() =>
	['fire_hydrant', 'suction_point', 'water_tank', 'fire_water_pond'].includes(
		emergencyOf(markerData.value?.tags) || ''
	)
);

const startEdit = () => {
	if (markerData.value) {
		markerEditStore.requestStartEditing(markerData.value);
	}
};

const getTitle = () => {
	if (!markerData.value) return t('markerInfo.title.locationInfo');

	const name = markerData.value.tags?.name;
	if (name) return name;
	return t(markerTitleKey(markerData.value.tags));
};

const openNavigation = () => {
	if (!markerData.value) return;

	const lat = markerData.value.lat || markerData.value.center?.lat;
	const lon = markerData.value.lon || markerData.value.center?.lon;

	if (lat && lon) {
		if (isPlatform('mobile')) {
			if (isPlatform('ios')) {
				// For iOS - use Apple Maps URL scheme
				const appleMapsUrl = `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=d`;
				window.open(appleMapsUrl, '_system');
			} else {
				// For Android - use geo scheme (works with Google Maps)
				const geoUrl = `geo:${lat},${lon}?q=${lat},${lon}`;
				window.open(geoUrl, '_system');
			}
		} else {
			// For web/desktop - use Google Maps web URL
			const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
			window.open(googleMapsUrl, '_system');
		}
	}
};

const shareMarker = async () => {
	if (!markerData.value) return;

	const markerRef = markerData.value.ref;
	const url = `https://app.fireyak.org/#/markers/${markerRef}`;
	const title = getTitle();

	try {
		if (await Share.canShare()) {
			const text = t('markerInfo.share.text', { title });
			if (Capacitor.getPlatform() === 'ios') {
				// iOS hands text and url to the share sheet as separate items, and
				// many targets (WhatsApp, Mail, …) keep only the text — so put the
				// link into the message itself. Android already appends it natively.
				await Share.share({ title, text: `${text} ${url}` });
			} else {
				await Share.share({ title, text, url });
			}
		} else {
			// Fallback: copy to clipboard
			await navigator.clipboard.writeText(url);
			alert(t('markerInfo.share.copiedToClipboard'));
		}
	} catch (error) {
		// User cancelled share or error occurred
		console.error('Error sharing:', error);
	}
};
</script>

<template>
	<ion-header class="ion-no-border">
		<ion-toolbar>
			<ion-title>{{ getTitle() }}</ion-title>
			<ion-buttons slot="end">
				<ion-button v-if="editAllowed" @click="startEdit" :title="t('markerEdit.title.edit')">
					<ion-icon slot="icon-only" :icon="createOutline" />
				</ion-button>
				<ion-button @click="shareMarker" :title="t('markerInfo.share.title')">
					<ion-icon slot="icon-only" :icon="shareSocial" />
				</ion-button>
				<ion-button @click="openNavigation" :title="t('markerInfo.navigation.title')">
					<ion-icon slot="icon-only" :icon="navigate" />
				</ion-button>
			</ion-buttons>
		</ion-toolbar>
	</ion-header>
</template>

<style scoped>
ion-header {
	border-bottom: 1px solid var(--md-sys-outline-variant);
	--ion-safe-area-top: 0;
	--ion-safe-area-bottom: 0;
	--ion-safe-area-left: 0;
	--ion-safe-area-right: 0;

	ion-toolbar {
		border-top-left-radius: var(--border-radius);

		border-top-right-radius: var(--border-radius);
	}

	/* ios mode inherits --border-radius from the sheet (the iOS 26 theme's
	   30px): the sheet doesn't clip its content (overflow: visible for the
	   floating thumbnail), so the toolbar has to round itself to match. */
	.md {
		--border-radius: 28px;
	}
}

/* ios mode centers titles, but three separate round buttons reach past the
   middle of a phone-wide sheet. Start-align it and reserve their width. */
:root[mode='ios'] ion-title {
	text-align: start;
	padding-inline: 20px 176px;
}
</style>
