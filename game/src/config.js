// Lantern Derby — configuration: pitch, teams, match rules, tuning.
// Every number the game uses lives here so the other files stay readable.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The pitch sits inside the stands. Goals open on the left and right ends.
export const PITCH = { x: 80, y: 118, w: 1120, h: 512 };
export const PITCH_CX = PITCH.x + PITCH.w / 2;
export const PITCH_CY = PITCH.y + PITCH.h / 2;
export const GOAL_MOUTH = 150; // goal mouth height (vertical, top-down view)
export const GOAL_DEPTH = 30; // how far the net sticks out past the goal line
export const CROSSBAR_Z = 34; // a shot higher than this at the line sails over

export const MATCH_SECONDS = 120; // a 2:00 match
export const GOAL_CELEBRATION_SECONDS = 3.0;
export const KICKOFF_COUNTDOWN_SECONDS = 1.4;

export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 7;
export const PLAYER_MAX_SPEED = 235;
export const PLAYER_SPRINT_SPEED = 305;
export const PLAYER_ACCEL = 1500;
export const BALL_FRICTION = 0.55; // per second, exponential damping
export const BALL_MAX_SPEED = 900;
export const PASS_SPEED = 470;
export const SHOT_SPEED = 660;
export const SHOT_RISE = 150; // initial upward velocity of a shot (z axis)
export const GRAVITY_Z = 520;
export const POSSESSION_RADIUS = 24;
export const TACKLE_RADIUS = 20;
export const SPRINT_DRAIN = 26; // stamina per second while sprinting
export const SPRINT_REGEN = 15; // stamina per second otherwise
export const AI_DECISION_SECONDS = 0.25;

// Teams. Foxes (ember orange) are the player's team and attack right (+x).
// Herons (harbour teal) attack left. Names, kits and chants are original.
export const TEAMS = [
  {
    name: 'Ember Foxes',
    short: 'FOX',
    kit: '#ff6b35',
    kitDark: '#c24a1d',
    trim: '#ffd166',
    attackDir: 1,
  },
  {
    name: 'Harbour Herons',
    short: 'HER',
    kit: '#0e9594',
    kitDark: '#086b6a',
    trim: '#e8f6f3',
    attackDir: -1,
  },
];

// Formation spots, as fractions of the pitch (u = across, v = down),
// measured from the team's own goal: [u, v] with u 0 at own goal line.
export const FORMATION = [
  { role: 'GK', num: 1, u: 0.045, v: 0.5 },
  { role: 'DF', num: 2, u: 0.26, v: 0.24 },
  { role: 'DF', num: 3, u: 0.26, v: 0.76 },
  { role: 'FW', num: 7, u: 0.58, v: 0.32 },
  { role: 'FW', num: 9, u: 0.6, v: 0.66 },
];

export const SHOT_STATES = ['start', 'play', 'goal', 'end'];
