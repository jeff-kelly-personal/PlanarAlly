/** Canvas-drawable asset media (still images or looping map videos). */
export type AssetMedia = HTMLImageElement | HTMLVideoElement;

const VIDEO_EXTENSIONS = new Set(["webm", "mp4", "mov", "m4v", "ogv"]);

export function isVideoMediaKind(kind: unknown): boolean {
    return kind === "video";
}

export function extensionLooksLikeVideo(extension: string | null | undefined): boolean {
    if (!extension) return false;
    return VIDEO_EXTENSIONS.has(extension.replace(/^\./, "").toLowerCase());
}

export function createImageMedia(src: string, width: number, height: number): HTMLImageElement {
    const img = new Image(width, height);
    img.src = src;
    return img;
}

export function createVideoMedia(src: string, width: number, height: number): HTMLVideoElement {
    const video = document.createElement("video");
    video.width = width;
    video.height = height;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.autoplay = true;
    video.preload = "auto";
    video.src = src;
    // Kick decoding; browsers often need an explicit play() after autoplay policies.
    void video.play().catch(() => {
        /* user gesture may be required; frames still decode once playing starts */
    });
    return video;
}

export function createAssetMedia(
    src: string,
    width: number,
    height: number,
    options?: { mediaKind?: unknown },
): AssetMedia {
    if (isVideoMediaKind(options?.mediaKind)) {
        return createVideoMedia(src, width, height);
    }
    return createImageMedia(src, width, height);
}

export function bindMediaLoad(media: AssetMedia, onReady: () => void): void {
    if (media instanceof HTMLVideoElement) {
        if (media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            onReady();
            return;
        }
        media.onloadeddata = () => onReady();
        return;
    }
    if (media.complete && media.naturalWidth > 0) {
        onReady();
        return;
    }
    media.onload = () => onReady();
}

/**
 * If an image asset fails to decode (common for extensionless video hashes),
 * swap to a looping video element pointed at the same URL.
 */
export function bindImageWithVideoFallback(
    img: HTMLImageElement,
    width: number,
    height: number,
    onReady: (media: AssetMedia) => void,
): void {
    const promote = (): void => {
        const video = createVideoMedia(img.src, width, height);
        bindMediaLoad(video, () => onReady(video));
    };

    img.onerror = () => promote();
    img.onload = () => {
        // Some browsers fire load for empty/broken image resources — treat zero size as failure.
        if (img.naturalWidth === 0) promote();
        else onReady(img);
    };
}
