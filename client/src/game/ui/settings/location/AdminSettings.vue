<script setup lang="ts">
import { computed, toRef } from "vue";
import { useI18n } from "vue-i18n";

import { http } from "../../../../core/http";
import { useModal } from "../../../../core/plugins/modals/plugin";
import type { RoomInfo } from "../../../../dashboard/games/types";
import { locationStore } from "../../../../store/location";
import { playerSystem } from "../../../systems/players";
import { playerState } from "../../../systems/players/state";
import { uiState } from "../../../systems/ui/state";

const emit = defineEmits(["close"]);

const { t } = useI18n();
const modals = useModal();

const location = toRef(uiState.reactive, "openedLocationSettings");

// Match the location bar: the DM viewing the room does not block archive/delete.
const hasPlayers = computed(() =>
    [...playerState.reactive.players.values()].some(
        (p) => p.location === location.value && p.name !== playerSystem.getCurrentPlayer()?.name,
    ),
);

const name = computed({
    get() {
        return locationStore.activeLocations.value.find((l) => l.id === location.value)?.name ?? "";
    },
    set(name: string) {
        locationStore.renameLocation(location.value, name, true);
    },
});

function archiveLocation(): void {
    if (hasPlayers.value) return;
    locationStore.archiveLocation(location.value, true);
    emit("close");
}

async function deleteLocation(): Promise<void> {
    if (hasPlayers.value) return;
    const remove = await modals.confirm(
        t("common.warning"),
        t("game.ui.settings.LocationBar.LocationAdminSettings.remove_location_msg_NAME", {
            name: name.value,
        }),
        {
            yes: t("game.ui.settings.LocationBar.LocationAdminSettings.remove_location_yes"),
            no: t("game.ui.settings.LocationBar.LocationAdminSettings.remove_location_no"),
        },
    );
    if (remove !== true) return;
    locationStore.removeLocation(location.value, true);
    emit("close");
}

async function onCloneClick(): Promise<void> {
    const response = await http.get("/api/rooms");
    if (response.ok) {
        const data = (await response.json()) as { owned: RoomInfo[] };
        const owned = data.owned;

        const choices = await modals.selectionBox(
            t("game.ui.settings.LocationBar.LocationAdminSettings.choose_room"),
            owned.map((room: RoomInfo) => room.name),
        );
        const chosenRoom = owned.find((room) => room.name === choices?.[0]);
        if (!chosenRoom) return;

        const roomName = chosenRoom.name;

        locationStore.cloneLocation(location.value, roomName, true);

        emit("close");
    } else {
        console.log("Recieved a non-ok status code while fetching rooms.");
    }
}
</script>

<template>
    <div class="panel">
        <div class="row">
            <div>
                <label :for="'rename-' + location">{{ t("common.name") }}</label>
            </div>
            <div>
                <input :id="'rename-' + location" v-model="name" type="text" />
            </div>
        </div>
        <div class="row danger-actions">
            <div>
                <button @click="onCloneClick">
                    {{ t("game.ui.settings.LocationBar.LocationAdminSettings.clone_this_location") }}
                </button>
            </div>
            <div>
                <button
                    class="danger-action"
                    :class="{ 'is-disabled': hasPlayers }"
                    :disabled="hasPlayers"
                    :aria-disabled="hasPlayers"
                    :title="
                        hasPlayers
                            ? t('game.ui.settings.LocationBar.LocationAdminSettings.move_existing_pl')
                            : t('game.ui.settings.LocationBar.LocationAdminSettings.archive_this_location')
                    "
                    @click="archiveLocation"
                >
                    {{ t("game.ui.settings.LocationBar.LocationAdminSettings.archive_this_location") }}
                    <span v-if="hasPlayers" class="unavailable-tag">(unavailable — move players first)</span>
                </button>
            </div>
            <div>
                <button
                    class="danger-action danger-action-delete"
                    :class="{ 'is-disabled': hasPlayers }"
                    :disabled="hasPlayers"
                    :aria-disabled="hasPlayers"
                    :title="
                        hasPlayers
                            ? t('game.ui.settings.LocationBar.LocationAdminSettings.move_existing_pl')
                            : t('game.ui.settings.LocationBar.LocationAdminSettings.delete_this_location')
                    "
                    @click="deleteLocation"
                >
                    {{ t("game.ui.settings.LocationBar.LocationAdminSettings.delete_this_location") }}
                    <span v-if="hasPlayers" class="unavailable-tag">(unavailable — move players first)</span>
                </button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.danger-actions {
    align-items: stretch;
}

.danger-action {
    /* High-contrast affordance: do not rely on red alone (color-vision friendly). */
    color: #111;
    background: repeating-linear-gradient(
        -45deg,
        #fff7e6,
        #fff7e6 6px,
        #ffe0a3 6px,
        #ffe0a3 12px
    );
    border: 2px solid #111;
    border-radius: 4px;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 2px;
    padding: 0.35rem 0.6rem;
    cursor: pointer;
}

.danger-action-delete {
    background: repeating-linear-gradient(
        -45deg,
        #f0f0f0,
        #f0f0f0 6px,
        #d0d0d0 6px,
        #d0d0d0 12px
    );
    border-width: 3px;
    border-style: double;
}

.danger-action:hover:not(:disabled) {
    filter: contrast(1.05);
}

.danger-action.is-disabled,
.danger-action:disabled {
    color: #666;
    background: #eee;
    border-style: dashed;
    border-width: 2px;
    text-decoration: line-through;
    cursor: not-allowed;
    opacity: 1;
}

.unavailable-tag {
    display: block;
    margin-top: 0.2rem;
    font-size: 0.75rem;
    font-weight: 600;
    text-decoration: none;
    color: #444;
}
</style>
