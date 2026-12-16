// Keeps each flake's movement independent of Canvas, the viewport size, and the rendering thread.
interface FallingFlake {
  x: number;
  progress: number;
  radius: number;
  opacity: number;
  fallSpeed: number;
  sway: number;
  swaySpeed: number;
  swayDistance: number;
}

const FULL_TURN = 2 * Math.PI;

function randomBetween(minimum: number, maximum: number) {
  return minimum + Math.random() * (maximum - minimum);
}

export function createFallingFlake(progress = 0): FallingFlake {
  return {
    // Horizontal position and fall progress are fractions of the viewport.
    x: Math.random(),
    progress,
    // Keep the radius small in CSS pixels and the opacity below 1 so chat stays readable.
    radius: randomBetween(0.75, 4.25),
    opacity: randomBetween(0.18, 0.8),
    // A full fall takes 10–30 seconds. Store the fraction of a fall covered per second.
    fallSpeed: 1 / randomBetween(10, 30),
    // A random phase and an 8–22 second cycle keep nearby flakes from swaying together.
    sway: randomBetween(0, FULL_TURN),
    swaySpeed: FULL_TURN / randomBetween(8, 22),
    // This fraction lets some flakes stay near their lane while others drift farther.
    swayDistance: randomBetween(0.2, 1),
  };
}

export function advanceFallingFlake(flake: FallingFlake, seconds: number) {
  flake.progress += seconds * flake.fallSpeed;
  flake.sway += seconds * flake.swaySpeed;

  // A new flake enters from a different lane after this one has left the screen.
  if (flake.progress >= 1) Object.assign(flake, createFallingFlake());
}
