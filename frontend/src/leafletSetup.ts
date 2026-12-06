import L from "leaflet";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

export const stopMarkerIcon = new L.Icon.Default();
export const busMarkerIcon = L.divIcon({
  className: "bus-map-icon",
  html: '<span aria-hidden="true">🚌</span>',
  iconSize: [42, 42],
  iconAnchor: [21, 21],
});
