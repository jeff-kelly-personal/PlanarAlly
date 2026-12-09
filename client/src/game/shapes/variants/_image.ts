import { g2l, g2lz } from "../../../core/conversions";
import type { GlobalPoint } from "../../../core/geometry";
import type { GlobalId, LocalId } from "../../../core/id";
import { FOG_COLOUR } from "../../colour";
import { getGlobalId } from "../../id";
import { LayerName } from "../../models/floor";
import { accessSystem } from "../../systems/access";
import { floorSystem } from "../../systems/floors";
import type { ShapeProperties } from "../../systems/properties/types";

import { BaseRect } from "./baseRect";
import { type AssetMedia, bindMediaLoad, createAssetMedia, isVideoMediaKind } from "./media";
import { notifyVideoMuteChanged, trackVideoShape, untrackVideoShape } from "./mediaAudio";

export abstract class IImage extends BaseRect {
    img: AssetMedia;
    #loaded: boolean;
    #raf = 0;
    #trackingVideo = false;

    constructor(
        img: AssetMedia,
        topleft: GlobalPoint,
        w: number,
        h: number,
        options?: {
            id?: LocalId;
            uuid?: GlobalId;
            loaded?: boolean;
            isSnappable?: boolean;
            parentId?: LocalId;
        },
        properties?: Partial<ShapeProperties>,
    ) {
        super(topleft, w, h, { isSnappable: false, ...options }, { strokeColour: ["white"], ...properties });
        this.img = img;
        this.#loaded = options?.loaded ?? true;
        if (!this.#loaded) {
            bindMediaLoad(this.img, () => {
                this.setLoaded();
            });
        } else if (this.img instanceof HTMLVideoElement) {
            this.#startVideoLoop();
        }
    }

    readonly isClosed = true;

    get hasVideoMedia(): boolean {
        return this.img instanceof HTMLVideoElement;
    }

    get mediaMuted(): boolean {
        if (this.img instanceof HTMLVideoElement) return this.img.muted;
        return true;
    }

    /** Local-only mute toggle (not synced; browsers require a gesture to unmute). */
    setMediaMuted(muted: boolean): void {
        if (!(this.img instanceof HTMLVideoElement)) return;
        this.img.muted = muted;
        if (!muted) {
            void this.img.play().catch(() => {
                /* unmute may still need another gesture in strict browsers */
            });
        }
        notifyVideoMuteChanged();
    }

    setLoaded(): void {
        // Late image loading affects floor lighting
        this.layer?.invalidate(true);

        // invalidate token directions
        if (accessSystem.hasAccessTo(this.id, "vision")) {
            const floor = this.floor;
            if (floor !== undefined) floorSystem.getLayer(floor, LayerName.Draw)?.invalidate(true);
        }

        floorSystem.invalidateLightAllFloors();
        this.#loaded = true;
        this.#startVideoLoop();
    }

    resizeH(h: number, keepAspectratio: boolean): void {
        const ar = this.h / this.w;
        this.h = h;
        if (keepAspectratio) this.w = h / ar;
    }

    resizeW(w: number, keepAspectratio: boolean): void {
        const ar = this.h / this.w;
        this.w = w;
        if (keepAspectratio) this.h = w * ar;
    }

    draw(
        ctx: CanvasRenderingContext2D,
        lightRevealRender: boolean,
        customScale?: { center: GlobalPoint; width: number; height: number },
    ): void {
        super.draw(ctx, lightRevealRender, customScale);
        if (this.options?.mirrored ?? false) ctx.scale(-1, 1);

        const center = g2l(this.center);
        const ogH = this.ignoreZoomSize ? this.h : g2lz(this.h);
        const ogW = this.ignoreZoomSize ? this.w : g2lz(this.w);
        const h = customScale ? customScale.height : ogH;
        const w = customScale ? customScale.width : ogW;
        const deltaH = (ogH - h) / 2;
        const deltaW = (ogW - w) / 2;

        const ox = this.ignoreZoomSize ? -this.w / 2 : g2l(this.refPoint).x - center.x;
        const oy = this.ignoreZoomSize ? -this.h / 2 : g2l(this.refPoint).y - center.y;

        if (!this.#loaded || lightRevealRender) {
            if (!lightRevealRender) ctx.fillStyle = FOG_COLOUR;
            ctx.fillRect(ox, oy, w, h);
        } else {
            try {
                ctx.drawImage(this.img, ox + deltaW, oy + deltaH, w, h);
            } catch {
                console.warn(`Shape ${getGlobalId(this.id) ?? "unknown"} could not load the image ${this.img.src}`);
            }
        }

        super.drawPost(ctx, lightRevealRender);
    }

    /** Replace the backing media element (used when promoting a failed image to video). */
    replaceMedia(media: AssetMedia): void {
        this.#stopVideoLoop();
        this.img = media;
        this.#loaded = false;
        bindMediaLoad(media, () => {
            this.setLoaded();
        });
    }

    protected changeImage(src: string, mediaKind?: unknown): void {
        this.#stopVideoLoop();
        this.#loaded = false;
        const preferVideo = isVideoMediaKind(mediaKind) || isVideoMediaKind(this.options?.mediaKind);
        this.img = createAssetMedia(src, this.w, this.h, { mediaKind: preferVideo ? "video" : mediaKind });
        bindMediaLoad(this.img, () => {
            this.setLoaded();
        });
    }

    #startVideoLoop(): void {
        if (!(this.img instanceof HTMLVideoElement)) return;
        this.#stopVideoLoop();
        // Keep muted by default so autoplay works; unmute via UI after a gesture.
        this.img.muted = true;
        trackVideoShape(this.id);
        this.#trackingVideo = true;
        notifyVideoMuteChanged();
        const tick = (): void => {
            if (!(this.img instanceof HTMLVideoElement)) return;
            this.layer?.invalidate(true);
            this.#raf = requestAnimationFrame(tick);
        };
        this.#raf = requestAnimationFrame(tick);
        void this.img.play().catch(() => {
            /* ignore autoplay rejection; RAF still redraws once playback starts */
        });
    }

    #stopVideoLoop(): void {
        if (this.#raf) {
            cancelAnimationFrame(this.#raf);
            this.#raf = 0;
        }
        if (this.#trackingVideo) {
            untrackVideoShape(this.id);
            this.#trackingVideo = false;
        }
    }
}
