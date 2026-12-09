import { reactive } from "vue";

import type { LocalId } from "../../../core/id";
import { getShape } from "../../id";
import type { IShape } from "../../interfaces/shape";
import { floorSystem } from "../../systems/floors";
import { floorState } from "../../systems/floors/state";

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

function collectVideoShapes(): VideoMediaShape[] {
    const found: VideoMediaShape[] = [];
    const seen = new Set<LocalId>();

    for (const id of videoIds) {
        const shape = asVideoMediaShape(getShape(id));
        if (shape === undefined) continue;
        found.push(shape);
        seen.add(shape.id);
    }

    // Also scan floors in case tracking drifted after map reloads / media swaps.
    for (const floor of floorState.raw.floors) {
        for (const layer of floorSystem.getLayers(floor)) {
            for (const shape of layer.getShapes({ onlyInView: false })) {
                if (seen.has(shape.id)) continue;
                const video = asVideoMediaShape(shape);
                if (video === undefined) continue;
                found.push(video);
                seen.add(video.id);
                trackVideoShape(video.id);
            }
        }
    }

    return found;
}

function refreshUnmutedCount(): void {
    let unmuted = 0;
    for (const shape of collectVideoShapes()) {
        if (!shape.mediaMuted) unmuted++;
    }
    mapMediaAudioState.unmutedCount = unmuted;
    mapMediaAudioState.videoCount = videoIds.size;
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

/** Mute all videos if any are unmuted; otherwise unmute all. */
export function toggleAllMapMediaMuted(): void {
    const shapes = collectVideoShapes();
    const mute = shapes.some((shape) => !shape.mediaMuted);
    for (const shape of shapes) {
        shape.setMediaMuted(mute);
    }
    refreshUnmutedCount();
}

export function getFocusedVideoMediaShape(focus: LocalId | undefined): VideoMediaShape | undefined {
    if (focus === undefined) return undefined;
    return asVideoMediaShape(getShape(focus));
}
