export const PROJECT_GITHUB_URL = 'https://github.com/BanguDevClub/reactx';

/** Width of each discrete lane in world units. */
export const LANE_WIDTH = 2.4;

/**
 * Half-width in lanes around the player where barriers are spawned/evaluated.
 * Set to 110 (> 100) so barriers always extend at least 100 lanes to both sides.
 */
export const BARRIER_HALF_SPAN_LANES = 110;

/** Z coordinate where approaching barrier waves enter the scene. */
export const BARRIER_SPAWN_Z = -260;

/** Z coordinate behind the camera where passed waves are recycled. */
export const BARRIER_DESPAWN_Z = 18;

/** Z coordinate of the player ship. */
export const PLAYER_Z = 0;

/** Interval in seconds between automatic speed boosts during a run. */
export const SPEED_BOOST_INTERVAL_SECONDS = 30;

/** Input hold timings (in seconds) for continuous lane shifts. */
export const LANE_HOLD_INITIAL_DELAY = 0.145;
export const LANE_HOLD_REPEAT_INTERVAL = 0.075;

/** Forgiving AABB half-extents for ship vs barrier collision in world units. */
export const COLLISION_HALF_X = 0.92;
export const COLLISION_HALF_Z = 1.45;

/**
 * Duration (in seconds) of muted gameplay on Hard difficulty required
 * to trigger the hidden dark high-velocity easter egg.
 */
export const EASTER_EGG_TRIGGER_SECONDS = 60;

/** Black accent theme palette applied when the easter egg triggers. */
export const EASTER_EGG_ACCENT_HEX = '#000000';
export const EASTER_EGG_SECONDARY_HEX = '#a1a1aa';
export const EASTER_EGG_BG_HEX = '#121218';
