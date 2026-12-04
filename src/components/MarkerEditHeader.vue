<script setup lang="ts">
import { IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonIcon } from '@ionic/vue';
import { close, trashOutline, removeCircleOutline } from 'ionicons/icons';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMarkerEditStore } from '@/store/markerEditStore';

const { t } = useI18n();
const markerEditStore = useMarkerEditStore();

const typeMap: Record<string, string> = {
	fire_hydrant: 'FireHydrant',
	suction_point: 'SuctionPoint',
	water_tank: 'WaterTank',
	fire_water_pond: 'FireWaterPond'
};

const titleKey = computed(() => {
	if (markerEditStore.isFlagging) return 'markerEdit.title.flagFireWaterPond';
	const type = markerEditStore.editableTags['emergency'] || 'fire_hydrant';
	const mode = markerEditStore.isAdding ? 'add' : 'edit';
	const suffix = typeMap[type] ?? 'FireHydrant';
	return `markerEdit.title.${mode}${suffix}`;
});

const closePanel = () => {
	markerEditStore.cancelEdit();
};
</script>

<template>
	<!-- ios26-disabled: keep a plain sheet toolbar; the iOS 26 floating
	     button pills are page-header chrome and look broken inside sheets -->
	<ion-header class="ion-no-border ios26-disabled">
		<ion-toolbar class="ios26-disabled">
			<ion-buttons class="ios26-disabled glass-pill" slot="start">
				<!-- Pond areas are never deleted: the button only removes the
				     fire-pond information and keeps the water body. -->
				<ion-button
					v-if="markerEditStore.canDelete"
					@click="markerEditStore.requestDeleteMarker()"
					color="danger"
					:aria-label="
						markerEditStore.isArea
							? t('markerEdit.unflagDialog.title')
							: t('markerEdit.deleteDialog.title')
					"
				>
					<ion-icon :icon="markerEditStore.isArea ? removeCircleOutline : trashOutline" />
				</ion-button>
			</ion-buttons>

			<ion-title>
				{{ t(titleKey) }}
			</ion-title>

			<ion-buttons class="ios26-disabled glass-pill" slot="end">
				<ion-button @click="closePanel">
					<ion-icon :icon="close" />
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
</style>
