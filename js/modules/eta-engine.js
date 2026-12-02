export const SUAPE = { latitude: -8.394, longitude: -34.963 };
export function distanceKm(a, b) {
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude),
    dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
export function estimateArrival(
  location,
  { destination = SUAPE, speed = 50, now = new Date() } = {},
) {
  const distance = distanceKm(location, destination);
  return {
    distance,
    eta: new Date(
      +now + (distance / Math.max(speed, 1)) * 3600000,
    ).toISOString(),
    near: distance <= 5,
  };
}
