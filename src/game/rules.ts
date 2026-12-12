export type Side = 'player' | 'ai';
export type ShotStyle = 'volley' | 'throw' | 'bounce';
export type MatchMode = 'exhibition' | 'cup';
export type MatchPhase =
  | 'kickoff'
  | 'live'
  | 'penalty_setup'
  | 'penalty_live'
  | 'goal_celebration'
  | 'sudden_death_intro'
  | 'full_time';

export const FIELD_WIDTH = 16; // 14-18m normative
export const FIELD_LENGTH = 20; // 15-20m normative
export const HALF_WIDTH = FIELD_WIDTH / 2; // 8m
export const HALF_LENGTH = FIELD_LENGTH / 2; // 10m

// Zone boundaries along Z
// Player A defends +Z (+10m goal line), shoots toward -Z (-10m goal line)
export const PLAYER_DEFENSE_Z_MIN = 5;
export const PLAYER_DEFENSE_Z_MAX = 10;
export const PLAYER_REJECT_Z_MIN = 0;
export const PLAYER_REJECT_Z_MAX = 5;

// AI (Goalkeeper B) defends -Z (-10m goal line), shoots toward +Z (+10m goal line)
export const AI_DEFENSE_Z_MIN = -10;
export const AI_DEFENSE_Z_MAX = -5;
export const AI_REJECT_Z_MIN = -5;
export const AI_REJECT_Z_MAX = 0;

// 7-a-side Goal Dimensions (scaled cleanly to 16m pitch)
export const GOAL_WIDTH = 6.0;
export const GOAL_HALF_WIDTH = GOAL_WIDTH / 2; // 3.0m
export const GOAL_HEIGHT = 2.05;
export const GOAL_DEPTH = 1.65;
export const POST_RADIUS = 0.065;

// 11m Penalty Spot from defended goal line
export const PENALTY_DISTANCE_FROM_GOAL = 11.0;
export const PLAYER_PENALTY_SPOT_Z = -HALF_LENGTH + PENALTY_DISTANCE_FROM_GOAL; // +1.0m (shooting at AI goal z=-10)
export const AI_PENALTY_SPOT_Z = HALF_LENGTH - PENALTY_DISTANCE_FROM_GOAL; // -1.0m (shooting at Player goal z=+10)

// Ball & Official Timers
export const BALL_RADIUS = 0.145;
export const MATCH_DURATION_SEC = 120; // Official 2 minutes
export const SHOT_CLOCK_SEC = 6.0; // Official 6 seconds max possession
export const GRAVITY = 15.8;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BallState {
  pos: Vec3;
  vel: Vec3;
  spinX: number; // lateral Magnus spin (curve)
  lastTouch: Side;
  reboundActive: boolean;
  reboundShooter: Side | null;
  inPlay: boolean;
}

export interface KeeperState {
  side: Side;
  x: number;
  z: number;
  vx: number;
  vz: number;
  diveTimer: number;
  diveDuration: number;
  diveDir: number; // -1 left, +1 right, 0 none
  diveY: number;
  reachHalfWidth: number;
  reachHeight: number;
}

export interface ShotInput {
  shooter: Side;
  style: ShotStyle;
  targetX: number; // [-3.2, +3.2]
  targetY: number; // [0.15, 2.2]
  power: number; // [0.25, 1.0]
  curve: number; // [-1.0, 1.0]
  origin: Vec3;
}

export interface StepBallResult {
  event:
    | 'none'
    | 'turf_bounce'
    | 'post_hit'
    | 'goal_player'
    | 'goal_ai'
    | 'out_of_bounds';
  outAwardTo?: Side;
  postPoint?: Vec3;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function isInsideDefenseArea(side: Side, x: number, z: number): boolean {
  if (Math.abs(x) > HALF_WIDTH) return false;
  if (side === 'player') {
    return z >= PLAYER_DEFENSE_Z_MIN && z <= PLAYER_DEFENSE_Z_MAX;
  }
  return z >= AI_DEFENSE_Z_MIN && z <= AI_DEFENSE_Z_MAX;
}

export function isInsideOwnHalf(side: Side, x: number, z: number): boolean {
  if (Math.abs(x) > HALF_WIDTH) return false;
  if (side === 'player') {
    return z >= 0 && z <= HALF_LENGTH;
  }
  return z >= -HALF_LENGTH && z <= 0;
}

export function getAllowedZRange(
  side: Side,
  canEnterReject: boolean,
  isPenaltyDefending: boolean,
): [number, number] {
  if (isPenaltyDefending) {
    // Official rule: sanctioned goalkeeper must stay on the goal line
    return side === 'player'
      ? [HALF_LENGTH - 0.15, HALF_LENGTH - 0.15]
      : [-HALF_LENGTH + 0.15, -HALF_LENGTH + 0.15];
  }
  if (side === 'player') {
    return canEnterReject
      ? [PLAYER_REJECT_Z_MIN + 0.4, PLAYER_DEFENSE_Z_MAX - 0.35]
      : [PLAYER_DEFENSE_Z_MIN + 0.35, PLAYER_DEFENSE_Z_MAX - 0.35];
  }
  return canEnterReject
    ? [AI_DEFENSE_Z_MIN + 0.35, AI_REJECT_Z_MAX - 0.4]
    : [AI_DEFENSE_Z_MIN + 0.35, AI_DEFENSE_Z_MAX - 0.35];
}

export function getPenaltySpot(attacker: Side): Vec3 {
  return {
    x: 0,
    y: BALL_RADIUS,
    z: attacker === 'player' ? PLAYER_PENALTY_SPOT_Z : AI_PENALTY_SPOT_Z,
  };
}

export function computeShotVelocity(input: ShotInput): {
  vel: Vec3;
  spinX: number;
} {
  const goalZ = input.shooter === 'player' ? -HALF_LENGTH : HALF_LENGTH;
  const clampedTargetX = clamp(input.targetX, -GOAL_HALF_WIDTH - 0.8, GOAL_HALF_WIDTH + 0.8);
  const clampedTargetY = clamp(input.targetY, 0.18, GOAL_HEIGHT + 0.45);
  const pwr = clamp(input.power, 0.3, 1.0);

  const dx = clampedTargetX - input.origin.x;
  const dz = goalZ - input.origin.z;
  const horizDist = Math.hypot(dx, dz);

  let speed = 17.5;
  let targetHitY = clampedTargetY;
  let curveFactor = clamp(input.curve, -1, 1);

  if (input.style === 'volley') {
    speed = 18.5 + pwr * 9.5; // up to 28 m/s
    curveFactor *= 3.2;
  } else if (input.style === 'throw') {
    speed = 15.0 + pwr * 7.2; // accurate sling throw
    curveFactor *= 5.8;
  } else {
    // bounce shot: aims at turf ~65% across to skip off wet grass
    speed = 17.0 + pwr * 8.0;
    targetHitY = 0.12;
    curveFactor *= 2.4;
  }

  const flightTime = clamp(horizDist / speed, 0.32, 1.45);
  const dy = targetHitY - input.origin.y;

  // Compensate for gravity and Magnus curve so aim reticle matches landing spot
  const vxBase = dx / flightTime;
  const vz = dz / flightTime;
  const spinX = curveFactor;
  // Lateral displacement from constant acceleration a_x = spinX * (vzSign)
  // s_x = 0.5 * a_x * t^2 -> subtract 0.5 * a_x * t so ball curves INTO target
  const dirZSign = input.shooter === 'player' ? -1 : 1;
  const lateralAccel = spinX * -dirZSign;
  const vx = vxBase - 0.5 * lateralAccel * flightTime;

  let vy = (dy + 0.5 * GRAVITY * flightTime * flightTime) / flightTime;
  if (input.style === 'bounce') {
    // Drive downward/low to bounce roughly 62% of the way toward goal
    const bounceTime = flightTime * 0.62;
    vy = (-input.origin.y + 0.14 + 0.5 * GRAVITY * bounceTime * bounceTime) / bounceTime;
  }

  return {
    vel: { x: vx, y: vy, z: vz },
    spinX,
  };
}

export function stepBallPhysics(ball: BallState, dt: number): StepBallResult {
  if (!ball.inPlay || dt <= 0) return { event: 'none' };

  const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
  const steps = Math.max(1, Math.min(6, Math.ceil((speed * dt) / 0.08)));
  const subDt = dt / steps;

  let finalEvent: StepBallResult['event'] = 'none';
  let finalPostPoint: Vec3 | undefined;

  for (let s = 0; s < steps; s++) {
    const prevZ = ball.pos.z;

    // Air drag + Magnus lateral curve
    const drag = Math.exp(-0.18 * subDt);
    ball.vel.x *= drag;
    ball.vel.z *= drag;
    ball.vel.y -= GRAVITY * subDt;

    if (ball.pos.y > BALL_RADIUS + 0.05) {
      const dirZSign = ball.vel.z < 0 ? 1 : -1;
      ball.vel.x += ball.spinX * dirZSign * subDt;
    }

    ball.pos.x += ball.vel.x * subDt;
    ball.pos.y += ball.vel.y * subDt;
    ball.pos.z += ball.vel.z * subDt;

    // Ground bounce
    if (ball.pos.y <= BALL_RADIUS) {
      ball.pos.y = BALL_RADIUS;
      if (ball.vel.y < -1.1) {
        ball.vel.y = -ball.vel.y * 0.68;
        ball.vel.x *= 0.9;
        ball.vel.z *= 0.92;
        ball.spinX *= 0.5;
        if (finalEvent === 'none') finalEvent = 'turf_bounce';
      } else {
        ball.vel.y = 0;
        const groundFric = Math.exp(-2.6 * subDt);
        ball.vel.x *= groundFric;
        ball.vel.z *= groundFric;
      }
    }

    // Goalpost & Crossbar collisions at both ends
    const goalEnds = [-HALF_LENGTH, HALF_LENGTH];
    const postXs = [-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH];
    const hitR = BALL_RADIUS + POST_RADIUS;

    for (const gz of goalEnds) {
      for (const px of postXs) {
        if (ball.pos.y <= GOAL_HEIGHT + POST_RADIUS) {
          const dx = ball.pos.x - px;
          const dz = ball.pos.z - gz;
          const dist = Math.hypot(dx, dz);
          if (dist < hitR && dist > 1e-5) {
            const nx = dx / dist;
            const nz = dz / dist;
            ball.pos.x = px + nx * hitR;
            ball.pos.z = gz + nz * hitR;
            const vn = ball.vel.x * nx + ball.vel.z * nz;
            if (vn < 0) {
              ball.vel.x -= 1.78 * vn * nx;
              ball.vel.z -= 1.78 * vn * nz;
              ball.reboundActive = true;
              finalEvent = 'post_hit';
              finalPostPoint = { x: px, y: clamp(ball.pos.y, 0.1, GOAL_HEIGHT), z: gz };
            }
          }
        }
      }

      if (Math.abs(ball.pos.x) <= GOAL_HALF_WIDTH + POST_RADIUS) {
        const dy = ball.pos.y - GOAL_HEIGHT;
        const dz = ball.pos.z - gz;
        const dist = Math.hypot(dy, dz);
        if (dist < hitR && dist > 1e-5) {
          const ny = dy / dist;
          const nz = dz / dist;
          ball.pos.y = GOAL_HEIGHT + ny * hitR;
          ball.pos.z = gz + nz * hitR;
          const vn = ball.vel.y * ny + ball.vel.z * nz;
          if (vn < 0) {
            ball.vel.y -= 1.78 * vn * ny;
            ball.vel.z -= 1.78 * vn * nz;
            ball.reboundActive = true;
            finalEvent = 'post_hit';
            finalPostPoint = { x: ball.pos.x, y: GOAL_HEIGHT, z: gz };
          }
        }
      }
    }

    // Goal detection (full crossing of goal line inside frame)
    const inGoalMouthX = Math.abs(ball.pos.x) < GOAL_HALF_WIDTH - POST_RADIUS * 0.5;
    const inGoalMouthY = ball.pos.y < GOAL_HEIGHT - POST_RADIUS * 0.5;

    if (ball.pos.z < -HALF_LENGTH - BALL_RADIUS * 0.35 && prevZ >= -HALF_LENGTH - BALL_RADIUS * 0.35) {
      if (inGoalMouthX && inGoalMouthY) {
        ball.inPlay = false;
        return { event: 'goal_player' };
      }
    }

    if (ball.pos.z > HALF_LENGTH + BALL_RADIUS * 0.35 && prevZ <= HALF_LENGTH + BALL_RADIUS * 0.35) {
      if (inGoalMouthX && inGoalMouthY) {
        ball.inPlay = false;
        return { event: 'goal_ai' };
      }
    }

    // Out of bounds (sidelines or endlines outside goal mouth)
    if (Math.abs(ball.pos.x) > HALF_WIDTH + BALL_RADIUS) {
      ball.inPlay = false;
      const awardTo: Side = ball.lastTouch === 'player' ? 'ai' : 'player';
      return { event: 'out_of_bounds', outAwardTo: awardTo };
    }

    if (ball.pos.z < -HALF_LENGTH - 0.35 && !(inGoalMouthX && inGoalMouthY)) {
      ball.inPlay = false;
      return { event: 'out_of_bounds', outAwardTo: 'ai' };
    }

    if (ball.pos.z > HALF_LENGTH + 0.35 && !(inGoalMouthX && inGoalMouthY)) {
      ball.inPlay = false;
      return { event: 'out_of_bounds', outAwardTo: 'player' };
    }
  }

  return { event: finalEvent, postPoint: finalPostPoint };
}

export interface KeeperCollisionResult {
  outcome: 'none' | 'catch' | 'parry';
}

export function checkKeeperBallCollision(
  keeper: KeeperState,
  ball: BallState,
): KeeperCollisionResult {
  if (!ball.inPlay) return { outcome: 'none' };

  // Keeper only blocks balls moving toward their own goal or rebounding nearby
  const dz = ball.pos.z - keeper.z;
  if (Math.abs(dz) > 0.52) return { outcome: 'none' };

  const dx = ball.pos.x - keeper.x;
  const isDiving = keeper.diveTimer > 0;
  const reachX = isDiving ? keeper.reachHalfWidth * 1.65 : keeper.reachHalfWidth;
  const reachY = isDiving ? keeper.reachHeight * 0.85 : keeper.reachHeight;

  if (Math.abs(dx) <= reachX && ball.pos.y <= reachY + BALL_RADIUS) {
    const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
    // Catch if slower or centered on torso, parry/rebound if fast corner blast!
    const centered = Math.abs(dx) < keeper.reachHalfWidth * 0.65 && ball.pos.y < 1.55;
    if (!isDiving && centered && speed < 21.5) {
      ball.inPlay = false;
      ball.lastTouch = keeper.side;
      return { outcome: 'catch' };
    }

    // Parry rebound into Reject Area!
    const dirAway = keeper.side === 'player' ? -1 : 1;
    ball.vel.z = dirAway * clamp(speed * 0.42, 4.5, 9.5);
    ball.vel.x = ball.vel.x * 0.45 + (dx >= 0 ? 1 : -1) * 2.4;
    ball.vel.y = clamp(Math.abs(ball.vel.y) * 0.35 + 2.8, 2.2, 6.2);
    ball.pos.z = keeper.z + dirAway * 0.58;
    ball.lastTouch = keeper.side;
    ball.reboundActive = true;
    return { outcome: 'parry' };
  }

  return { outcome: 'none' };
}

export function advanceShotClock(
  currentClock: number,
  dt: number,
): { remaining: number; expired: boolean } {
  const next = currentClock - dt;
  if (next <= 0) {
    return { remaining: 0, expired: true };
  }
  return { remaining: next, expired: false };
}

export function advanceMatchClock(
  currentTime: number,
  dt: number,
  isClockRunning: boolean,
): { remaining: number; finished: boolean } {
  if (!isClockRunning) {
    return { remaining: currentTime, finished: false };
  }
  const next = currentTime - dt;
  if (next <= 0) {
    return { remaining: 0, finished: true };
  }
  return { remaining: next, finished: false };
}

export function computeMatchPoints(goalsFor: number, goalsAgainst: number): 0 | 1 | 3 {
  if (goalsFor > goalsAgainst) return 3;
  if (goalsFor === goalsAgainst) return 1;
  return 0;
}
