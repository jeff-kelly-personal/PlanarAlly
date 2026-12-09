# Animated map backgrounds (fork patch)

This fork adds HTMLVideoElement support for `assetrect` shapes so looping
`.webm` / `.mp4` battle maps can play on the canvas.

## What changed

- Client loads `assetrect` media as `<video>` when shape option `mediaKind` is
  `"video"`, and falls back from a failed `<img>` decode to video automatically.
- Map-layer video shapes request animation frames so frames keep redrawing.
- Local asset HTTP serving sets `Content-Type` from the asset extension or file
  magic (extensionless SHA-1 paths no longer force `application/octet-stream`).

Upstream PlanarAlly still treats assets as still images in the UI; this patch is
intentionally small and focused on playback of already-uploaded video files.

## Build & run (dev)

```powershell
cd C:\Users\jeff\git\PlanarAlly\client
npm install
npm run build

cd ..\server
# follow upstream self-host docs (uv/poetry + planarserver)
```

Point `Start-PlanarAlly.ps1` (or your usual launcher) at this build instead of
`C:\PlanarAlly\planarally.dist` once you package it.

## Load from dnd_auto_npcs

Set `PA_ANIMATED_MAPS=1` then use **Load into PlanarAlly** on a `.webm`/`.mp4`
(or a pack that contains one). The combat web app uploads the video, places an
`assetrect` with `options: [["mediaKind","video"]]`, and sizes it like a still.

Without this fork (or with `PA_ANIMATED_MAPS` unset), the app keeps substituting
the best static sibling image.

## Map audio

Videos start **muted** so the browser allows autoplay. Audio is local to each
client (not synced).

To unmute after a map loads:

1. Click **AUD** next to the tool-mode toggles (bottom-right). Active/green means
   unmuted.
2. Or right-click a selected video `assetrect` → **Unmute map audio**.
3. Or open shape Extra settings → **Mute video** checkbox.

Click **AUD** again (or Mute) to silence it.
