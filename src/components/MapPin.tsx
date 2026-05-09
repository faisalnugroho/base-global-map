import L from "leaflet";

// WhatsApp-style location pin: pulsing dot
const waDotHtml = (color: string) => `
<div class="wa-pin-wrap">
  <div class="wa-pin-pulse" style="background:${color}"></div>
  <div class="wa-pin-dot" style="background:${color}"></div>
</div>`;

// Classic teardrop pin (for picked location confirmation)
const teardropSvg = (color: string) => `
<svg xmlns="http://www.w3.org/2000/svg" width="36" height="46" viewBox="0 0 36 46">
  <path fill="${color}" stroke="white" stroke-width="2" d="M18 1C9.7 1 3 7.7 3 16c0 11 15 29 15 29s15-18 15-29C33 7.7 26.3 1 18 1z"/>
  <circle cx="18" cy="16" r="5.5" fill="white"/>
</svg>`;

export const makeIcon = (color = "#1da1f2") =>
  L.divIcon({
    html: waDotHtml(color),
    className: "custom-marker",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -16],
  });

export const makePinIcon = (color = "#1da1f2") =>
  L.divIcon({
    html: teardropSvg(color),
    className: "custom-marker",
    iconSize: [36, 46],
    iconAnchor: [18, 46],
    popupAnchor: [0, -42],
  });

export const blueIcon = makeIcon("#1da1f2");
export const purpleIcon = makeIcon("#8b5cf6");
export const yellowIcon = makeIcon("#f59e0b");
export const pickedIcon = makePinIcon("#1da1f2");
