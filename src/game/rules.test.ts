import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_PENALTY_SPOT_Z,
  BALL_RADIUS,
  GOAL_HEIGHT,
  HALF_LENGTH,
  MATCH_DURATION_SEC,
  PLAYER_PENALTY_SPOT_Z,
  SHOT_CLOCK_SEC,
  advanceMatchClock,
  advanceShotClock,
  checkKeeperBallCollision,
  computeMatchPoints,
  computeShotVelocity,
  getAllowedZRange,
  getPenaltySpot,
  isInsideDefenseArea,
  stepBallPhysics,
  type BallState,
  type KeeperState,
} from './rules';

test('official pitch and 11m penalty spot geometry', () => {
  assert.equal(HALF_LENGTH * 2, 20);
  assert.equal(MATCH_DURATION_SEC, 120);
  assert.equal(SHOT_CLOCK_SEC, 6.0);
  // 11m from AI goal (-10) is +1m
  assert.equal(PLAYER_PENALTY_SPOT_Z, 1);
  // 11m from Player goal (+10) is -1m
  assert.equal(AI_PENALTY_SPOT_Z, -1);

  const playerSpot = getPenaltySpot('player');
  assert.equal(playerSpot.z, 1);
  assert.equal(playerSpot.y, BALL_RADIUS);
});

test('zone legality restricts keepers to defense area unless rebound rush or penalty', () => {
  assert.equal(isInsideDefenseArea('player', 0, 7.5), true);
  assert.equal(isInsideDefenseArea('player', 0, 3.0), false);
  assert.equal(isInsideDefenseArea('ai', 0, -7.5), true);

  const normalRange = getAllowedZRange('player', false, false);
  assert.ok(normalRange[0] >= 5 && normalRange[1] <= 10);

  const reboundRange = getAllowedZRange('player', true, false);
  assert.ok(reboundRange[0] < 5);

  const penaltyRange = getAllowedZRange('player', false, true);
  assert.equal(penaltyRange[0], penaltyRange[1]);
});

test('6-second shot clock expires and match clock pauses during interruptions', () => {
  const c1 = advanceShotClock(6.0, 2.5);
  assert.equal(c1.expired, false);
  assert.equal(c1.remaining, 3.5);

  const c2 = advanceShotClock(0.2, 0.3);
  assert.equal(c2.expired, true);
  assert.equal(c2.remaining, 0);

  const pausedClock = advanceMatchClock(95, 2.0, false);
  assert.equal(pausedClock.remaining, 95);
  assert.equal(pausedClock.finished, false);

  const endClock = advanceMatchClock(0.5, 0.6, true);
  assert.equal(endClock.remaining, 0);
  assert.equal(endClock.finished, true);
});

test('shot velocity aims toward opposing goal and scores when unopposed', () => {
  const origin = { x: 0, y: 0.5, z: 7.5 };
  const { vel, spinX } = computeShotVelocity({
    shooter: 'player',
    style: 'volley',
    targetX: 1.4,
    targetY: 1.1,
    power: 0.9,
    curve: 0,
    origin,
  });

  assert.ok(vel.z < -10, 'player shot must travel toward -Z AI goal');

  const ball: BallState = {
    pos: { ...origin },
    vel,
    spinX,
    lastTouch: 'player',
    reboundActive: false,
    reboundShooter: 'player',
    inPlay: true,
  };

  let scored = false;
  for (let i = 0; i < 200; i++) {
    const res = stepBallPhysics(ball, 0.016);
    if (res.event === 'goal_player') {
      scored = true;
      break;
    }
  }
  assert.equal(scored, true, 'unopposed volley should enter the AI goal');
});

test('keeper parry triggers rebound into Reject Area', () => {
  const keeper: KeeperState = {
    side: 'ai',
    x: 0.8,
    z: -9.0,
    vx: 0,
    vz: 0,
    diveTimer: 0.25,
    diveDuration: 0.45,
    diveDir: 1,
    diveY: 0.4,
    reachHalfWidth: 0.65,
    reachHeight: 2.0,
  };

  const ball: BallState = {
    pos: { x: 1.2, y: 1.0, z: -8.9 },
    vel: { x: 2.0, y: 0.5, z: -20.0 },
    spinX: 0,
    lastTouch: 'player',
    reboundActive: false,
    reboundShooter: 'player',
    inPlay: true,
  };

  const result = checkKeeperBallCollision(keeper, ball);
  assert.equal(result.outcome, 'parry');
  assert.equal(ball.reboundActive, true);
  assert.ok(ball.vel.z > 0, 'AI parry rebounds back toward +Z Reject Area');
});

test('goalpost collision reflects ball and flags rebound', () => {
  const ball: BallState = {
    pos: { x: -3.0, y: 1.2, z: -9.9 },
    vel: { x: 0, y: 0, z: -18 },
    spinX: 0,
    lastTouch: 'player',
    reboundActive: false,
    reboundShooter: 'player',
    inPlay: true,
  };

  const res = stepBallPhysics(ball, 0.016);
  assert.equal(res.event, 'post_hit');
  assert.equal(ball.reboundActive, true);
  assert.ok(ball.vel.z > 0, 'post hit bounces ball back into field');
});

test('points table awards 3 for win, 1 for draw, 0 for loss', () => {
  assert.equal(computeMatchPoints(4, 2), 3);
  assert.equal(computeMatchPoints(3, 3), 1);
  assert.equal(computeMatchPoints(1, 5), 0);
  assert.ok(GOAL_HEIGHT > 1.8);
});
