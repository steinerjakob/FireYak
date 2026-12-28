<script setup lang="ts">
import {
	IonButton,
	IonButtons,
	IonIcon,
	IonItem,
	IonLabel,
	IonList,
	IonInput,
	IonSelect,
	IonSelectOption,
	IonNote,
	IonItemGroup,
	IonItemDivider,
	IonTextarea,
	IonDatetime,
	IonDatetimeButton,
	IonModal,
	IonChip
} from '@ionic/vue';
import { saveOutline, closeOutline, logInOutline, waterOutline } from 'ionicons/icons';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMarkerEditStore } from '@/store/markerEditStore';
import { useOsmAuthStore } from '@/store/osmAuthStore';
import PondAreaCandidates from '@/components/PondAreaCandidates.vue';
import {
	DISUSED_EMERGENCY_KEY,
	EDITABLE_STATUS_VALUES,
	OPERATIONAL_STATUS_KEY,
	OUT_OF_SERVICE_VALUE
} from '@/helper/operationalStatus';
import { normalizeVolume, TANK_VOLUME_KEY } from '@/helper/waterVolume';

const markerEditStore = useMarkerEditStore();
const osmAuthStore = useOsmAuthStore();
const { t, te } = useI18n();

const hydrantTypes = ['pillar', 'underground', 'wall', 'pipe' /*, 'pond'*/];
// Keep the date in the device's local timezone (not UTC).
const localToday = (): string => {
	const date = new Date();
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
};

const surveyDatePicker = ref<InstanceType<typeof IonDatetime> | null>(null);

const setSurveyDateToday = async () => {
	const picker = surveyDatePicker.value?.$el as HTMLIonDatetimeElement | undefined;
	if (!picker) return;
	const today = localToday();
	picker.max = today;
	await picker.reset(today);
	await picker.confirm(true);
};

const hydrantPositions = ['sidewalk', 'lane', 'parking_lot', 'green', 'street'];
const waterSources = [
	'main',
	'pond',
	'stream',
	'river',
	'lake',
	'well',
	'tank',
	'reservoir',
	'cistern',
	'water_works'
];
const locationOptions = ['overground', 'underground'];
/** `water=*` values offered for fire water ponds (wiki: "typically water=pond"). */
const pondWaterTypes = ['pond', 'reservoir', 'basin'];
const intermittentOptions = ['yes', 'no'];
const accessOptions = ['yes', 'private', 'permissive', 'no'];

const commonDiameters = ['80', '100', '150', '200', '300'];
const commonPressures = ['yes', 'suction', '3', '4', '6', '8'];
const awwaClasses = [
	{ value: 'AA', color: '#73B2FF' },
	{ value: 'A', color: '#4CAF50' },
	{ value: 'B', color: '#FFEB3B' },
	{ value: 'C', color: '#F44336' }
];
const commonFlowRates = ['600 l/min', '800 l/min', '1200 l/min'];
const commonTankVolumes = ['30 m3', '50 m3', '100 m3'];
const commonCouplingsCounts = ['1', '2', '3'];
const commonCouplingTypes = [
	'Storz',
	'Perrot',
	'Bayonet',
	'Barcelona',
	'Guillemin',
	'Klaue',
	'Sprawny',
	'UNI',
	'NH'
];
const commonCouplingDiameters = ['B;B', 'B;B;A', 'B;C;C', '75 mm', '55 mm', '65 mm;65 mm;100 mm'];

const applySuggestion = (tag: string, value: string) => {
	markerEditStore.editableTags[tag] = value;
};

/** Once the volume is entered, spell out its unit so the user sees what will be saved. */
const completeTankVolume = () => {
	const value = markerEditStore.editableTags[TANK_VOLUME_KEY];
	if (value) {
		markerEditStore.editableTags[TANK_VOLUME_KEY] = normalizeVolume(TANK_VOLUME_KEY, value);
	}
};

const emergencyType = computed(() => markerEditStore.editableTags['emergency'] || 'fire_hydrant');
const hydrantType = computed(() => markerEditStore.editableTags['fire_hydrant:type']);

const pillarTypeValue = computed({
	get: () => markerEditStore.editableTags['pillar:type'] || 'unknown',
	set: (val: string) => {
		if (val === 'unknown') {
			delete markerEditStore.editableTags['pillar:type'];
		} else {
			markerEditStore.editableTags['pillar:type'] = val;
		}
	}
});

const onTypeChange = () => {
	const type = markerEditStore.editableTags['emergency'];
	if (type !== 'fire_hydrant') {
		delete markerEditStore.editableTags['fire_hydrant:type'];
		delete markerEditStore.editableTags['fire_hydrant:diameter'];
		delete markerEditStore.editableTags['fire_hydrant:pressure'];
		delete markerEditStore.editableTags['fire_hydrant:flow_capacity'];
		delete markerEditStore.editableTags['flow_rate'];
		delete markerEditStore.editableTags['fire_hydrant:position'];
		delete markerEditStore.editableTags['couplings'];
		delete markerEditStore.editableTags['couplings:type'];
		delete markerEditStore.editableTags['couplings:diameters'];
		delete markerEditStore.editableTags['pillar:type'];
		delete markerEditStore.editableTags['fire_hydrant:awwa_class'];
	}
	if (type !== 'water_tank') {
		delete markerEditStore.editableTags['water_tank:volume'];
		delete markerEditStore.editableTags['location'];
		delete markerEditStore.editableTags['capacity'];
	}
	if (type !== 'suction_point') {
		delete markerEditStore.editableTags['water_source'];
	}
	if (type === 'fire_water_pond') {
		// The wiki requires the physical water feature next to the flag.
		markerEditStore.addTagIfMissing('natural', 'water');
		markerEditStore.addTagIfMissing('water', 'pond');
	} else {
		// Only drops physical tags this form added — never pre-existing ones.
		markerEditStore.removeAutoAddedTags();
		delete markerEditStore.editableTags['intermittent'];
	}
	if (type === 'fire_hydrant' && !markerEditStore.editableTags['fire_hydrant:type']) {
		markerEditStore.editableTags['fire_hydrant:type'] = 'pillar';
	}
};

/**
 * Choosing a water body type on a pond that lacks `natural=water` (older node
 * data) adds it, so the save-time "physical tag" check is satisfied.
 */
const onPondWaterTypeChange = () => {
	if (markerEditStore.editableTags['water']) {
		markerEditStore.addTagIfMissing('natural', 'water');
	}
};

/** Switches the add form to another type, with the same clean-up as the select. */
const switchType = (type: string) => {
	markerEditStore.editableTags['emergency'] = type;
	onTypeChange();
};

/** Protomaps sees a pond-sized water body under the pin (plan §B2). */
const suggestPond = computed(
	() =>
		markerEditStore.isAdding &&
		emergencyType.value !== 'fire_water_pond' &&
		markerEditStore.detectedWater?.pondLike === true
);

const onHydrantTypeChange = () => {
	if (markerEditStore.editableTags['fire_hydrant:type'] !== 'pillar') {
		delete markerEditStore.editableTags['pillar:type'];
	}
};

// Operational status (issue #118). "Out of order" is saved the way the OSM
// wiki asks, as `disused:emergency=<type>` (the store's `outOfService` flag);
// "Needs maintenance" as `operational_status`; "Working" removes both. Any
// other `operational_status` already on the object (`broken`, `closed`, …) is
// offered as-is so it is kept unless the user changes it.
const statusValue = computed(() =>
	markerEditStore.outOfService
		? OUT_OF_SERVICE_VALUE
		: (markerEditStore.editableTags[OPERATIONAL_STATUS_KEY] ?? '')
);

const statusOptions = computed(() => {
	const current = markerEditStore.editableTags[OPERATIONAL_STATUS_KEY];
	const values: string[] = [...EDITABLE_STATUS_VALUES];
	if (current && !values.includes(current)) values.push(current);
	return values;
});

const onStatusChange = (value: string) => {
	if (value === statusValue.value) return;
	markerEditStore.outOfService = value === OUT_OF_SERVICE_VALUE;
	// One status at a time: the lifecycle prefix replaces `operational_status`.
	markerEditStore.updateTag(OPERATIONAL_STATUS_KEY, markerEditStore.outOfService ? '' : value);
};

const statusLabel = (value: string) => {
	const key = `markerInfo.values.operational_status.${value}`;
	return te(key) ? t(key) : value;
};

const relevantTags = [
	'emergency',
	DISUSED_EMERGENCY_KEY,
	OPERATIONAL_STATUS_KEY,
	'fire_hydrant:type',
	'pillar:type',
	'fire_hydrant:diameter',
	'fire_hydrant:pressure',
	'fire_hydrant:flow_capacity',
	'fire_hydrant:position',
	'fire_hydrant:awwa_class',
	'flow_rate',
	'couplings',
	'couplings:type',
	'couplings:diameters',
	'water_source',
	'capacity',
	'volume',
	'water_tank:volume',
	'water_volume',
	'location',
	'natural',
	'water',
	'intermittent',
	'access',
	'ref',
	'operator',
	'name',
	'amenity',
	'description',
	'note',
	'survey:date'
];

const getOtherTags = () => {
	return Object.entries(markerEditStore.editableTags)
		.filter(([key]) => !relevantTags.includes(key))
		.map(([key, value]) => ({ key, value }));
};

const save = async () => {
	await markerEditStore.saveMarker();
};

const cancel = () => {
	markerEditStore.cancelEdit();
};

const login = () => {
	osmAuthStore.login();
};
</script>

<template>
	<ion-list class="edit-list">
		<!-- Marker Type Selector (add mode only) -->
		<ion-item-group v-if="markerEditStore.isAdding">
			<ion-item-divider>
				<ion-label>{{ t('markerEdit.labels.markerType') }}</ion-label>
			</ion-item-divider>
			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerEdit.labels.markerType')"
					v-model="markerEditStore.editableTags['emergency']"
					@ionChange="onTypeChange"
					:helper-text="t('markerEdit.hints.markerType')"
				>
					<ion-select-option value="fire_hydrant">{{
						t('markerInfo.title.fireHydrant')
					}}</ion-select-option>
					<ion-select-option value="suction_point">{{
						t('markerInfo.title.suctionPoint')
					}}</ion-select-option>
					<ion-select-option value="water_tank">{{
						t('markerInfo.title.waterTank')
					}}</ion-select-option>
					<ion-select-option value="fire_water_pond">{{
						t('markerInfo.title.fireWaterPond')
					}}</ion-select-option>
				</ion-select>
			</ion-item>
			<!-- Water under the pin: suggest the pond type, never switch silently -->
			<div v-if="suggestPond" class="suggestion-chips">
				<ion-chip @click="switchType('fire_water_pond')">
					<ion-icon :icon="waterOutline" />
					<ion-label>{{ t('markerEdit.pondAreas.waterDetected') }}</ion-label>
				</ion-chip>
			</div>
			<!-- Existing water areas at the pin (mark instead of adding a point) -->
			<pond-area-candidates v-if="emergencyType === 'fire_water_pond'" @switch-type="switchType" />
		</ion-item-group>

		<!-- ==================== FIRE HYDRANT FIELDS ==================== -->
		<ion-item-group v-if="emergencyType === 'fire_hydrant'">
			<ion-item-divider>
				<ion-label>{{ t('markerInfo.title.fireHydrant') }}</ion-label>
			</ion-item-divider>

			<!-- Type -->
			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.hydrantType')"
					v-model="markerEditStore.editableTags['fire_hydrant:type']"
					:placeholder="t('markerInfo.tags.hydrantType')"
					:helper-text="t('markerEdit.hints.type')"
					@ionChange="onHydrantTypeChange"
				>
					<ion-select-option value="">—</ion-select-option>
					<ion-select-option v-for="type in hydrantTypes" :key="type" :value="type">
						{{ t(`markerInfo.values.fire_hydrant:type.${type}`) }}
					</ion-select-option>
				</ion-select>
			</ion-item>

			<!-- Pillar Type (only for pillar hydrants) -->
			<ion-item v-if="hydrantType === 'pillar'" lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.pillarType')"
					v-model="pillarTypeValue"
					:helper-text="t('markerEdit.hints.pillarType')"
				>
					<ion-select-option value="">—</ion-select-option>
					<ion-select-option value="dry_barrel">{{
						t('markerInfo.values.pillar:type.dry_barrel')
					}}</ion-select-option>
					<ion-select-option value="wet_barrel">{{
						t('markerInfo.values.pillar:type.wet_barrel')
					}}</ion-select-option>
				</ion-select>
			</ion-item>

			<!-- Water Source -->
			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.waterSource')"
					v-model="markerEditStore.editableTags['water_source']"
					:placeholder="t('markerInfo.tags.waterSource')"
					:helper-text="t('markerEdit.hints.waterSource')"
				>
					<ion-select-option value="">—</ion-select-option>
					<ion-select-option v-for="ws in waterSources" :key="ws" :value="ws">
						{{ t(`markerInfo.values.water_source.${ws}`) }}
					</ion-select-option>
				</ion-select>
			</ion-item>

			<!-- Diameter -->
			<ion-item lines="none">
				<ion-input
					type="number"
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.diameter') + `(mm)`"
					v-model="markerEditStore.editableTags['fire_hydrant:diameter']"
					placeholder="80, 100, 150..."
					:helper-text="t('markerEdit.hints.diameter')"
				></ion-input>
			</ion-item>
			<div class="suggestion-chips">
				<ion-chip
					v-for="d in commonDiameters"
					:key="d"
					:outline="markerEditStore.editableTags['fire_hydrant:diameter'] !== d"
					@click="applySuggestion('fire_hydrant:diameter', d)"
					>{{ d }}</ion-chip
				>
			</div>

			<!-- Pressure -->
			<ion-item lines="none">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.pressure')"
					v-model="markerEditStore.editableTags['fire_hydrant:pressure']"
					placeholder="6, yes, suction..."
					:helper-text="t('markerEdit.hints.pressure')"
				></ion-input>
			</ion-item>
			<div class="suggestion-chips">
				<ion-chip
					v-for="p in commonPressures"
					:key="p"
					:outline="markerEditStore.editableTags['fire_hydrant:pressure'] !== p"
					@click="applySuggestion('fire_hydrant:pressure', p)"
					>{{ p }}</ion-chip
				>
			</div>

			<!-- Flow Capacity -->
			<ion-item lines="none">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.flowCapacity') + ` (l/min)`"
					v-model="markerEditStore.editableTags['flow_rate']"
					placeholder="800 l/min, 1200 l/min..."
					:helper-text="t('markerEdit.hints.flowCapacity')"
				></ion-input>
			</ion-item>
			<div class="suggestion-chips">
				<ion-chip
					v-for="f in commonFlowRates"
					:key="f"
					:outline="markerEditStore.editableTags['flow_rate'] !== f"
					@click="applySuggestion('flow_rate', f)"
					>{{ f }}</ion-chip
				>
			</div>

			<!-- Position -->
			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.position')"
					v-model="markerEditStore.editableTags['fire_hydrant:position']"
					:placeholder="t('markerInfo.tags.position')"
					:helper-text="t('markerEdit.hints.position')"
				>
					<ion-select-option value="">—</ion-select-option>
					<ion-select-option v-for="pos in hydrantPositions" :key="pos" :value="pos">
						{{ t(`markerInfo.values.fire_hydrant:position.${pos}`) }}
					</ion-select-option>
				</ion-select>
			</ion-item>

			<!-- AWWA Class -->
			<ion-item lines="none">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.awwaClass')"
					v-model="markerEditStore.editableTags['fire_hydrant:awwa_class']"
					placeholder="AA, A, B, C"
					:helper-text="t('markerEdit.hints.awwaClass')"
				></ion-input>
			</ion-item>
			<div class="suggestion-chips">
				<ion-chip
					v-for="ac in awwaClasses"
					:key="ac.value"
					:outline="markerEditStore.editableTags['fire_hydrant:awwa_class'] !== ac.value"
					:style="{
						'--background':
							markerEditStore.editableTags['fire_hydrant:awwa_class'] === ac.value
								? ac.color
								: undefined,
						'--color':
							markerEditStore.editableTags['fire_hydrant:awwa_class'] === ac.value &&
							ac.value === 'B'
								? '#000'
								: undefined,
						borderColor: ac.color
					}"
					@click="applySuggestion('fire_hydrant:awwa_class', ac.value)"
					>{{ ac.value }}</ion-chip
				>
			</div>
		</ion-item-group>

		<!-- Couplings (fire hydrant only) -->
		<ion-item-group v-if="emergencyType === 'fire_hydrant'">
			<ion-item-divider>
				<ion-label>{{ t('markerInfo.tags.couplings') }}</ion-label>
			</ion-item-divider>

			<!-- Couplings Count -->
			<ion-item lines="none">
				<ion-input
					type="number"
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.couplings')"
					v-model="markerEditStore.editableTags['couplings']"
					placeholder="1, 2, 3..."
					:helper-text="t('markerEdit.hints.couplings')"
				></ion-input>
			</ion-item>
			<div class="suggestion-chips">
				<ion-chip
					v-for="c in commonCouplingsCounts"
					:key="c"
					:outline="markerEditStore.editableTags['couplings'] !== c"
					@click="applySuggestion('couplings', c)"
					>{{ c }}</ion-chip
				>
			</div>

			<!-- Coupling Type -->
			<ion-item lines="none">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.couplingType')"
					v-model="markerEditStore.editableTags['couplings:type']"
					placeholder="Storz, NH..."
					:helper-text="t('markerEdit.hints.couplingType')"
				></ion-input>
			</ion-item>
			<div class="suggestion-chips">
				<ion-chip
					v-for="ct in commonCouplingTypes"
					:key="ct"
					:outline="markerEditStore.editableTags['couplings:type'] !== ct"
					@click="applySuggestion('couplings:type', ct)"
					>{{ ct }}</ion-chip
				>
			</div>

			<!-- Coupling Diameters -->
			<ion-item lines="none">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.couplingDiameters')"
					v-model="markerEditStore.editableTags['couplings:diameters']"
					placeholder="B;B;A or 65 mm;65 mm;100 mm"
					:helper-text="t('markerEdit.hints.couplingDiameters')"
				></ion-input>
			</ion-item>
			<div class="suggestion-chips">
				<ion-chip
					v-for="cd in commonCouplingDiameters"
					:key="cd"
					:outline="markerEditStore.editableTags['couplings:diameters'] !== cd"
					@click="applySuggestion('couplings:diameters', cd)"
					>{{ cd }}</ion-chip
				>
			</div>
		</ion-item-group>

		<!-- ==================== SUCTION POINT FIELDS ==================== -->
		<ion-item-group v-if="emergencyType === 'suction_point'">
			<ion-item-divider>
				<ion-label>{{ t('markerInfo.title.suctionPoint') }}</ion-label>
			</ion-item-divider>

			<!-- Water Source -->
			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.waterSource')"
					v-model="markerEditStore.editableTags['water_source']"
					:placeholder="t('markerInfo.tags.waterSource')"
					:helper-text="t('markerEdit.hints.waterSource')"
				>
					<ion-select-option value="">—</ion-select-option>
					<ion-select-option v-for="ws in waterSources" :key="ws" :value="ws">
						{{ t(`markerInfo.values.water_source.${ws}`) }}
					</ion-select-option>
				</ion-select>
			</ion-item>

			<!-- Access -->
			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.access')"
					v-model="markerEditStore.editableTags['access']"
					:placeholder="t('markerInfo.tags.access')"
					:helper-text="t('markerEdit.hints.access')"
				>
					<ion-select-option value="">—</ion-select-option>
					<ion-select-option v-for="a in accessOptions" :key="a" :value="a">
						{{ t(`markerInfo.values.access.${a}`) }}
					</ion-select-option>
				</ion-select>
			</ion-item>

			<!-- Name -->
			<ion-item lines="none">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.name')"
					v-model="markerEditStore.editableTags['name']"
					:helper-text="t('markerEdit.hints.name')"
				></ion-input>
			</ion-item>
		</ion-item-group>

		<!-- ==================== FIRE WATER POND FIELDS ==================== -->
		<ion-item-group v-if="emergencyType === 'fire_water_pond'">
			<ion-item-divider>
				<ion-label>{{ t('markerInfo.title.fireWaterPond') }}</ion-label>
			</ion-item-divider>

			<!-- Pond mapped as a water area: only tags change -->
			<ion-item v-if="markerEditStore.isArea" lines="none">
				<ion-note class="area-hint">{{ t('markerEdit.hints.pondArea') }}</ion-note>
			</ion-item>

			<!-- Water body type (describes the existing area → read-only there) -->
			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.waterType')"
					v-model="markerEditStore.editableTags['water']"
					:disabled="markerEditStore.isArea"
					:placeholder="t('markerInfo.tags.waterType')"
					:helper-text="t('markerEdit.hints.waterType')"
					@ionChange="onPondWaterTypeChange"
				>
					<ion-select-option v-for="w in pondWaterTypes" :key="w" :value="w">
						{{ t(`markerInfo.values.water.${w}`) }}
					</ion-select-option>
					<ion-select-option
						v-if="
							markerEditStore.editableTags['water'] &&
							!pondWaterTypes.includes(markerEditStore.editableTags['water'])
						"
						:value="markerEditStore.editableTags['water']"
					>
						{{ markerEditStore.editableTags['water'] }}
					</ion-select-option>
				</ion-select>
			</ion-item>

			<!-- A pond point with a conflicting natural=* (e.g. natural=scrub) can't be
			     saved (the wiki requires natural=water or similar). Let the user fix
			     it explicitly instead of rewriting it silently. -->
			<ion-item
				v-if="
					!markerEditStore.isArea &&
					markerEditStore.editableTags['natural'] &&
					markerEditStore.editableTags['natural'] !== 'water'
				"
				lines="none"
			>
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerEdit.labels.natural')"
					v-model="markerEditStore.editableTags['natural']"
					:helper-text="
						t('markerEdit.hints.naturalConflict', {
							value: markerEditStore.editableTags['natural']
						})
					"
				>
					<ion-select-option value="water">natural=water</ion-select-option>
					<ion-select-option :value="markerEditStore.editableTags['natural']"
						>natural={{ markerEditStore.editableTags['natural'] }}</ion-select-option
					>
				</ion-select>
			</ion-item>

			<!-- Intermittent -->
			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.intermittent')"
					v-model="markerEditStore.editableTags['intermittent']"
					:placeholder="t('markerInfo.tags.intermittent')"
					:helper-text="t('markerEdit.hints.intermittent')"
				>
					<ion-select-option value="">—</ion-select-option>
					<ion-select-option v-for="i in intermittentOptions" :key="i" :value="i">
						{{ t(`markerInfo.values.intermittent.${i}`) }}
					</ion-select-option>
				</ion-select>
			</ion-item>

			<!-- Access -->
			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.access')"
					v-model="markerEditStore.editableTags['access']"
					:placeholder="t('markerInfo.tags.access')"
					:helper-text="t('markerEdit.hints.access')"
				>
					<ion-select-option value="">—</ion-select-option>
					<ion-select-option v-for="a in accessOptions" :key="a" :value="a">
						{{ t(`markerInfo.values.access.${a}`) }}
					</ion-select-option>
				</ion-select>
			</ion-item>

			<!-- Name -->
			<ion-item lines="none">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.name')"
					v-model="markerEditStore.editableTags['name']"
					:helper-text="t('markerEdit.hints.name')"
				></ion-input>
			</ion-item>
		</ion-item-group>

		<!-- ==================== WATER TANK FIELDS ==================== -->
		<ion-item-group v-if="emergencyType === 'water_tank'">
			<ion-item-divider>
				<ion-label>{{ t('markerInfo.title.waterTank') }}</ion-label>
			</ion-item-divider>

			<!-- Volume -->
			<ion-item lines="none">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.volume')"
					v-model="markerEditStore.editableTags[TANK_VOLUME_KEY]"
					placeholder="50 m3, 10000 l..."
					:helper-text="t('markerEdit.hints.volume')"
					@ionChange="completeTankVolume"
				></ion-input>
			</ion-item>
			<div class="suggestion-chips">
				<ion-chip
					v-for="v in commonTankVolumes"
					:key="v"
					:outline="markerEditStore.editableTags[TANK_VOLUME_KEY] !== v"
					@click="applySuggestion(TANK_VOLUME_KEY, v)"
					>{{ v }}</ion-chip
				>
			</div>

			<!-- Location -->
			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.location')"
					v-model="markerEditStore.editableTags['location']"
					:placeholder="t('markerInfo.tags.location')"
					:helper-text="t('markerEdit.hints.tankLocation')"
				>
					<ion-select-option value="">—</ion-select-option>
					<ion-select-option v-for="loc in locationOptions" :key="loc" :value="loc">
						{{ t(`markerInfo.values.location.${loc}`) }}
					</ion-select-option>
				</ion-select>
			</ion-item>

			<!-- Access -->
			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.access')"
					v-model="markerEditStore.editableTags['access']"
					:placeholder="t('markerInfo.tags.access')"
					:helper-text="t('markerEdit.hints.access')"
				>
					<ion-select-option value="">—</ion-select-option>
					<ion-select-option v-for="a in accessOptions" :key="a" :value="a">
						{{ t(`markerInfo.values.access.${a}`) }}
					</ion-select-option>
				</ion-select>
			</ion-item>

			<!-- Name -->
			<ion-item lines="none">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.name')"
					v-model="markerEditStore.editableTags['name']"
					:helper-text="t('markerEdit.hints.name')"
				></ion-input>
			</ion-item>
		</ion-item-group>

		<!-- ==================== SHARED: OPERATOR & REF ==================== -->
		<ion-item-group>
			<ion-item-divider>
				<ion-label
					>{{ t('markerInfo.tags.operator') }} &
					{{ t('markerInfo.tags.referenceNumber') }}</ion-label
				>
			</ion-item-divider>

			<!-- Operator -->
			<ion-item lines="none">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.operator')"
					v-model="markerEditStore.editableTags['operator']"
					:helper-text="t('markerEdit.hints.operator')"
				></ion-input>
			</ion-item>

			<!-- Ref -->
			<ion-item lines="none">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="t('markerInfo.tags.referenceNumber')"
					v-model="markerEditStore.editableTags['ref']"
					:helper-text="t('markerEdit.hints.ref')"
				></ion-input>
			</ion-item>
		</ion-item-group>
		<!-- ==================== OPERATIONAL STATUS (issue #118) ==================== -->
		<ion-item-group>
			<ion-item-divider>
				<ion-label>{{ t('markerInfo.tags.operationalStatus') }}</ion-label>
			</ion-item-divider>

			<ion-item lines="none">
				<ion-select
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.operationalStatus')"
					:value="statusValue"
					@ionChange="(e: CustomEvent) => onStatusChange(e.detail.value)"
					:helper-text="t('markerEdit.hints.operationalStatus')"
				>
					<ion-select-option value="">{{
						t('markerInfo.values.operational_status.operational')
					}}</ion-select-option>
					<ion-select-option v-for="value in statusOptions" :key="value" :value="value">
						{{ statusLabel(value) }}
					</ion-select-option>
				</ion-select>
			</ion-item>
		</ion-item-group>

		<ion-item-group>
			<ion-item-divider>
				<ion-label>{{ t('markerInfo.tags.description') }}</ion-label>
			</ion-item-divider>

			<ion-item lines="none">
				<ion-textarea
					fill="outline"
					label-placement="stacked"
					:label="t('markerInfo.tags.description')"
					v-model="markerEditStore.editableTags['description']"
					auto-grow
				></ion-textarea>
			</ion-item>
		</ion-item-group>

		<!-- ==================== SURVEY DATE ==================== -->
		<ion-item-group>
			<ion-item-divider>
				<ion-label>{{ t('markerInfo.tags.surveyDate') }}</ion-label>
			</ion-item-divider>

			<ion-item lines="none">
				<ion-label>
					<p>{{ t('markerEdit.hints.surveyDate') }}</p>
				</ion-label>
				<ion-datetime-button datetime="survey-date" slot="end"></ion-datetime-button>
				<ion-modal :keep-contents-mounted="true">
					<ion-datetime
						id="survey-date"
						ref="surveyDatePicker"
						presentation="date"
						:value="markerEditStore.editableTags['survey:date']"
						@ionChange="
							(e: CustomEvent) =>
								(markerEditStore.editableTags['survey:date'] = e.detail.value?.split('T')[0])
						"
						:max="localToday()"
					>
						<ion-buttons slot="buttons">
							<ion-button @click="setSurveyDateToday">{{
								t('markerEdit.buttons.today')
							}}</ion-button>
							<ion-button @click="surveyDatePicker?.$el.cancel(true)">{{
								t('markerEdit.buttons.cancel')
							}}</ion-button>
							<ion-button @click="surveyDatePicker?.$el.confirm(true)">{{
								t('markerEdit.buttons.done')
							}}</ion-button>
						</ion-buttons>
					</ion-datetime>
				</ion-modal>
			</ion-item>
		</ion-item-group>

		<!-- Unknown / Other Tags -->
		<ion-item-group v-if="getOtherTags().length > 0">
			<ion-item-divider>
				<ion-label>{{ t('markerInfo.messages.noAdditionalInfo') }}</ion-label>
			</ion-item-divider>

			<ion-item lines="none" v-for="tag in getOtherTags()" :key="tag.key">
				<ion-input
					fill="outline"
					label-placement="stacked"
					:clear-input="true"
					:label="tag.key"
					v-model="markerEditStore.editableTags[tag.key]"
				></ion-input>
			</ion-item>
		</ion-item-group>

		<!-- Auth & Action Buttons -->
		<div class="ion-padding action-buttons">
			<template v-if="!osmAuthStore.isAuthenticated">
				<ion-button expand="block" color="secondary" @click="login">
					<ion-icon slot="start" :icon="logInOutline"></ion-icon>
					{{ t('markerEdit.buttons.login') }}
				</ion-button>
				<ion-note class="ion-text-center ion-margin-top" style="display: block">
					{{ t('markerEdit.hints.loginRequired') }}
				</ion-note>
			</template>
			<template v-else>
				<ion-button expand="block" color="primary" @click="save">
					<ion-icon slot="start" :icon="saveOutline"></ion-icon>
					{{ t('markerEdit.buttons.save') }}
				</ion-button>
			</template>
			<ion-button expand="block" fill="outline" @click="cancel">
				<ion-icon slot="start" :icon="closeOutline"></ion-icon>
				{{ t('markerEdit.buttons.cancel') }}
			</ion-button>
		</div>
	</ion-list>
</template>

<style scoped>
.edit-list {
	background: transparent;
}

.area-hint {
	display: block;
	padding: 4px 0 8px;
	font-size: 0.875rem;
	line-height: 1.4;
}

.edit-list ion-input,
.edit-list ion-select,
.edit-list ion-textarea {
	width: 100%;
	padding-top: 10px !important;
}

ion-item-divider {
	--background: transparent;
	--padding-top: 16px;
	--padding-bottom: 8px;
	font-weight: bold;
}

.suggestion-chips {
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
	padding: 0 16px 8px;
}

.suggestion-chips ion-chip {
	height: 28px;
	font-size: 13px;
	cursor: pointer;
}

.action-buttons {
	display: flex;
	flex-direction: column;
	gap: 8px;
}
</style>
