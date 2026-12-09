import { reactive } from "vue";

import type { LocalId } from "../../../core/id";
import { getShape } from "../../id";
import type { IShape } from "../../interfaces/shape";

/** Local-only map video audio tracking (not synced to other clients). */
export const mapMediaAudioState = reactive({
    videoCount: 0,
    unmutedCount: 0,
});

const videoIds = new Set<LocalId>();

type VideoMediaShape = IShape & {
    hasVideoMedia: boolean;
    mediaMuted: boolean;
    setMediaMuted: (muted: boolean) => void;
};

function asVideoMediaShape(shape: IShape | undefined): VideoMediaShape | undefined {
    if (shape === undefined) return undefined;
    if (!("hasVideoMedia" in shape) || !("setMediaMuted" in shape)) return undefined;
    const candidate = shape as VideoMediaShape;
    if (!candidate.hasVideoMedia) return undefined;
    return candidate;
}

function refreshUnmutedCount(): void {
    let unmuted = 0;
    for (const id of videoIds) {
        const shape = asVideoMediaShape(getShape(id));
        if (shape !== undefined && !shape.mediaMuted) unmuted++;
    }
    mapMediaAudioState.unmutedCount = unmuted;
}

export function trackVideoShape(id: LocalId): void {
    if (videoIds.has(id)) {
        refreshUnmutedCount();
        return;
    }
    videoIds.add(id);
    mapMediaAudioState.videoCount = videoIds.size;
    refreshUnmutedCount();
}

export function untrackVideoShape(id: LocalId): void {
    if (!videoIds.delete(id)) return;
    mapMediaAudioState.videoCount = videoIds.size;
    refreshUnmutedCount();
}

export function notifyVideoMuteChanged(): void {
    refreshUnmutedCount();
}

/** Mute all tracked videos if any are unmuted; otherwise unmute all. */
export function toggleAllMapMediaMuted(): void {
    const mute = mapMediaAudioState.unmutedCount > 0;
    for (const id of [...videoIds]) {
        const shape = asVideoMediaShape(getShape(id));
        shape?.setMediaMuted(mute);
    }
    refreshUnmutedCount();
}

export function getFocusedVideoMediaShape(focus: LocalId | undefined): VideoMediaShape | undefined {
    if (focus === undefined) return undefined;
    return asVideoMediaShape(getShape(focus));
}
