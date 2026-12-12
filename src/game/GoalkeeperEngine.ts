import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  buildHongKongArena,
  createGoalkeeperRig,
  type ArenaHandles,
  type KeeperRig,
} from './models';
import {
  AI_DEFENSE_Z_MAX,
  AI_DEFENSE_Z_MIN,
  BALL_RADIUS,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  HALF_LENGTH,
  HALF_WIDTH,
  MATCH_DURATION_SEC,
  PLAYER_DEFENSE_Z_MAX,
  PLAYER_DEFENSE_Z_MIN,
  SHOT_CLOCK_SEC,
  advanceMatchClock,
  advanceShotClock,
  checkKeeperBallCollision,
  clamp,
  computeShotVelocity,
  getAllowedZRange,
  getPenaltySpot,
  stepBallPhysics,
  type BallState,
  type KeeperState,
  type MatchMode,
  type MatchPhase,
  type ShotStyle,
  type Side,
} from './rules';
import { createSoccerBallTexture } from './textures';
import { HK_CUP_OPPONENTS, type OpponentProfile } from './tournament';

export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export interface HudSnapshot {
  screen: GameScreenState;
  mode: MatchMode;
  roundIdx: number;
  opponent: OpponentProfile;
  phase: MatchPhase;
  playerScore: number;
  aiScore: number;
  matchTimeSec: number;
  possessor: Side | null;
  shotClockSec: number;
  shotStyle: ShotStyle;
  reboundAvailable: boolean;
  isSuddenDeath: boolean;
  suddenDeathRound: number;
  bannerText: string | null;
  bannerTone: 'info' | 'goal' | 'save' | 'foul';
  playerSaves: number;
  playerShots: number;
  aiSaves: number;
  matchResult: 'win' | 'loss' | 'draw' | null;
  aimingActive: boolean;
}

const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

const PARTICLE_COUNT = 48;
const ARC_DOT_COUNT = 14;

export class GoalkeeperEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private arena: ArenaHandles;
  private sound = new SoundEngine();

  private playerRig: KeeperRig;
  private aiRig: KeeperRig;
  private ballMesh: THREE.Mesh;
  private ballShadow: THREE.Mesh;
  private aimRing: THREE.Mesh;
  private arcMesh: THREE.InstancedMesh;
  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private particleCursor = 0;

  private disposables: Array<{ dispose: () => void }> = [];
  private envRT: THREE.WebGLRenderTarget | null = null;
  private frameId = 0;
  private lastTime = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;

  // Callbacks to React
  private onSnapshot: (snap: HudSnapshot) => void;
  private onShotClockDom?: (fraction: number, seconds: number, visible: boolean, owner: Side | null) => void;
  private lastHudPush = 0;

  // Game State
  private screen: GameScreenState = 'title';
  private mode: MatchMode = 'cup';
  private roundIdx = 0;
  private opponent: OpponentProfile = HK_CUP_OPPONENTS[0];
  private phase: MatchPhase = 'kickoff';

  private playerScore = 0;
  private aiScore = 0;
  private playerSaves = 0;
  private playerShots = 0;
  private aiSaves = 0;
  private matchTimeSec = MATCH_DURATION_SEC;

  private possessor: Side | null = 'player';
  private shotClockSec = SHOT_CLOCK_SEC;
  private lastClockTickSec = 6;
  private shotStyle: ShotStyle = 'volley';

  private isSuddenDeath = false;
  private suddenDeathRound = 1;
  private suddenDeathTurn: Side = 'player';
  private suddenDeathPlayerScored: boolean | null = null;
  private suddenDeathAiScored: boolean | null = null;

  private penaltyTaker: Side | null = null;
  private phaseTimer = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private bannerText: string | null = null;
  private bannerTone: 'info' | 'goal' | 'save' | 'foul' = 'info';
  private bannerTimer = 0;
  private refereeArmTimer = 0;
  private matchResult: 'win' | 'loss' | 'draw' | null = null;

  // Physics Entities
  private ball: BallState = {
    pos: { x: 0, y: BALL_RADIUS, z: 7.5 },
    vel: { x: 0, y: 0, z: 0 },
    spinX: 0,
    lastTouch: 'player',
    reboundActive: false,
    reboundShooter: null,
    inPlay: false,
  };

  private playerKeeper: KeeperState = {
    side: 'player',
    x: 0,
    z: 8.6,
    vx: 0,
    vz: 0,
    diveTimer: 0,
    diveDuration: 0.44,
    diveDir: 0,
    diveY: 0,
    reachHalfWidth: 0.68,
    reachHeight: 2.02,
  };

  private aiKeeper: KeeperState = {
    side: 'ai',
    x: 0,
    z: -8.8,
    vx: 0,
    vz: 0,
    diveTimer: 0,
    diveDuration: 0.44,
    diveDir: 0,
    diveY: 0,
    reachHalfWidth: 0.66,
    reachHeight: 1.98,
  };

  // AI Brain
  private aiDecisionTimer = 1.6;
  private aiReactionTimer = 0;
  private aiTargetX = 0;
  private aiShotPlanned = false;

  // Input State
  private keysHeld = new Set<string>();
  private pointerDown = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private pointerCurrX = 0;
  private pointerCurrY = 0;
  private pointerLastX = 0;
  private pointerLastTime = 0;
  private pointerSwipeVx = 0;
  private aimTargetX = 0;
  private aimTargetY = 1.15;
  private aimPower = 0.84;
  private aimCurve = 0;
  private playerHitFlash = 0;
  private aiHitFlash = 0;

  // Camera
  private camPos = new THREE.Vector3(0, 6.2, 16.5);
  private camLook = new THREE.Vector3(0, 0.8, -2.5);
  private titleOrbitAngle = 0;

  // Title Demo Rally
  private demoCooldown = 1.2;

  constructor(
    container: HTMLElement,
    onSnapshot: (snap: HudSnapshot) => void,
    onShotClockDom?: (fraction: number, seconds: number, visible: boolean, owner: Side | null) => void,
  ) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.onShotClockDom = onShotClockDom;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    const aspect = w / h;
    this.camera = new THREE.PerspectiveCamera(aspect < 0.9 ? 58 : 45, aspect, 0.2, 160);
    this.renderer.setSize(w, h, false);

    // Mandatory studio environment map for crisp metallic posts & glove highlights
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    this.envRT = envTarget;
    this.scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.arena = buildHongKongArena(this.scene, maxAniso, this.isSoftwareGl);

    // Goalkeepers (Player in HK Crimson/White, AI in opponent district colors)
    this.playerRig = createGoalkeeperRig(0xdc2626, 0xffffff, this.arena.shadowTex, true);
    this.playerRig.root.position.set(0, 0, this.playerKeeper.z);
    this.scene.add(this.playerRig.root);

    this.aiRig = createGoalkeeperRig(
      this.opponent.jerseyHex,
      this.opponent.accentHex,
      this.arena.shadowTex,
      false,
    );
    this.aiRig.root.position.set(0, 0, this.aiKeeper.z);
    this.scene.add(this.aiRig.root);

    // Ball + dynamic ground shadow
    const ballTex = createSoccerBallTexture(maxAniso);
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 20, 16);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ballTex,
      roughness: 0.34,
      metalness: 0.05,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);
    this.disposables.push(ballTex, ballGeo, ballMat);

    const ballShadowGeo = new THREE.CircleGeometry(0.28, 16);
    const ballShadowMat = new THREE.MeshBasicMaterial({
      map: this.arena.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.ballShadow = new THREE.Mesh(ballShadowGeo, ballShadowMat);
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.015;
    this.scene.add(this.ballShadow);
    this.disposables.push(ballShadowGeo, ballShadowMat);

    // Aim Reticle Ring inside AI Goal
    const aimGeo = new THREE.RingGeometry(0.24, 0.34, 24);
    const aimMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.aimRing = new THREE.Mesh(aimGeo, aimMat);
    this.aimRing.position.set(0, 1.15, -HALF_LENGTH + 0.05);
    this.aimRing.visible = false;
    this.scene.add(this.aimRing);
    this.disposables.push(aimGeo, aimMat);

    // Pooled Aim Trajectory Arc (InstancedMesh)
    const arcGeo = new THREE.SphereGeometry(0.075, 8, 8);
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.92,
    });
    this.arcMesh = new THREE.InstancedMesh(arcGeo, arcMat, ARC_DOT_COUNT);
    this.arcMesh.frustumCulled = false;
    this.arcMesh.visible = false;
    this.scene.add(this.arcMesh);
    this.disposables.push(arcGeo, arcMat);

    // Pooled Particles (InstancedMesh)
    const partGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, PARTICLE_COUNT);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        size: 1,
        r: 1,
        g: 1,
        b: 1,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setRGB(1, 1, 1));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);
    this.disposables.push(partGeo, partMat);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.bindEvents();

    this.resetDemoRally();
    this.syncVisualMeshes(0.016, 0);
    this.updateCamera(1.0, 0);
    this.renderer.render(this.scene, this.camera);
    this.pushHud(true);

    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.9 ? 62 : 45;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, this.camera);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  private onBlur = (): void => {
    this.keysHeld.clear();
    this.pointerDown = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.pointerDown = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'KeyM') {
      return; // handled by React App shortcut or button
    }
    if (this.screen !== 'playing') return;

    const code = e.code;
    this.keysHeld.add(code);

    if (code === 'Space' && !e.repeat) {
      e.preventDefault();
      if (this.possessor === 'player') {
        this.launchPlayerShot();
      } else {
        let dir = 0;
        if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) dir = -1;
        else if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) dir = 1;
        else dir = this.ball.pos.x >= this.playerKeeper.x ? 1 : -1;
        this.triggerDive(this.playerKeeper, dir);
      }
    } else if (code === 'KeyQ' && !e.repeat) {
      if (this.possessor !== 'player') this.triggerDive(this.playerKeeper, -1);
    } else if (code === 'KeyE' && !e.repeat) {
      if (this.possessor !== 'player') this.triggerDive(this.playerKeeper, 1);
    } else if (code === 'Digit1') {
      this.setShotStyle('volley');
    } else if (code === 'Digit2') {
      this.setShotStyle('throw');
    } else if (code === 'Digit3') {
      this.setShotStyle('bounce');
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.screen !== 'playing') return;
    this.sound.unlock();
    this.pointerDown = true;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.pointerCurrX = e.clientX;
    this.pointerCurrY = e.clientY;
    this.pointerLastX = e.clientX;
    this.pointerLastTime = performance.now();
    this.pointerSwipeVx = 0;

    if (this.possessor === 'player') {
      this.updateAimFromPointer(e.clientX, e.clientY);
      this.pushHud(true);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown || this.screen !== 'playing') return;
    const now = performance.now();
    const dtMs = Math.max(8, now - this.pointerLastTime);
    const dx = e.clientX - this.pointerLastX;
    this.pointerSwipeVx = (dx / dtMs) * 1000;
    this.pointerLastX = e.clientX;
    this.pointerLastTime = now;
    this.pointerCurrX = e.clientX;
    this.pointerCurrY = e.clientY;

    if (this.possessor === 'player') {
      this.updateAimFromPointer(e.clientX, e.clientY);
    } else {
      // Defense: direct lateral glide following horizontal drag
      const rect = this.renderer.domElement.getBoundingClientRect();
      const normDx = dx / Math.max(1, rect.width);
      const canRush = this.canPlayerEnterReject();
      const maxX = canRush ? HALF_WIDTH - 0.8 : GOAL_HALF_WIDTH + 0.8;
      this.playerKeeper.x = clamp(this.playerKeeper.x + normDx * 11.5, -maxX, maxX);

      // Vertical drag adjusts Z depth inside allowed zone
      const dy = e.movementY || 0;
      const [zMin, zMax] = getAllowedZRange(
        'player',
        canRush,
        this.phase === 'penalty_live' && this.penaltyTaker === 'ai',
      );
      this.playerKeeper.z = clamp(this.playerKeeper.z + (dy / Math.max(1, rect.height)) * 9.0, zMin, zMax);

      // Explosive flick triggers dive!
      if (Math.abs(this.pointerSwipeVx) > 780 && this.playerKeeper.diveTimer <= 0) {
        this.triggerDive(this.playerKeeper, this.pointerSwipeVx > 0 ? 1 : -1);
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    if (this.screen !== 'playing') return;

    const totalDx = e.clientX - this.pointerStartX;
    const totalDy = e.clientY - this.pointerStartY;

    if (this.possessor === 'player') {
      // Swipe up OR drag-aim release fires shot
      if (totalDy < -24) {
        // Quick flick upward maps swipe angle to corner + power!
        const rect = this.renderer.domElement.getBoundingClientRect();
        const swipeFracX = clamp(totalDx / (rect.width * 0.42), -1, 1);
        const swipePower = clamp(Math.abs(totalDy) / (rect.height * 0.28), 0.55, 1.0);
        this.aimTargetX = clamp(swipeFracX * (GOAL_HALF_WIDTH - 0.25), -GOAL_HALF_WIDTH + 0.15, GOAL_HALF_WIDTH - 0.15);
        this.aimTargetY = clamp(0.45 + swipePower * 1.35, 0.25, GOAL_HEIGHT - 0.18);
        this.aimPower = swipePower;
        this.aimCurve = clamp(swipeFracX * 0.65, -0.9, 0.9);
      }
      this.launchPlayerShot();
    } else if (Math.abs(totalDx) > 36 && Math.abs(totalDx) > Math.abs(totalDy)) {
      this.triggerDive(this.playerKeeper, totalDx > 0 ? 1 : -1);
    }
  };

  private updateAimFromPointer(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = clamp(((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1, -1, 1);
    const ny = clamp(1 - (clientY - rect.top) / Math.max(1, rect.height), 0, 1);

    // Map horizontal screen pointer to goal width [-3.1, +3.1]
    this.aimTargetX = nx * (GOAL_HALF_WIDTH + 0.15);
    // Map vertical drag height into [0.22, 1.92]
    this.aimTargetY = clamp(0.22 + ny * 1.75, 0.22, GOAL_HEIGHT - 0.12);
    const dragDist = Math.hypot(clientX - this.pointerStartX, clientY - this.pointerStartY);
    this.aimPower = clamp(0.68 + dragDist / 380, 0.68, 1.0);
    this.aimCurve = clamp(nx * 0.55, -0.85, 0.85);
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
  }

  public setShotStyle(style: ShotStyle): void {
    this.shotStyle = style;
    this.pushHud(true);
  }

  public triggerDiveButton(dir: -1 | 1): void {
    if (this.screen !== 'playing' || this.possessor === 'player') return;
    this.sound.unlock();
    this.triggerDive(this.playerKeeper, dir);
  }

  public triggerQuickShotButton(): void {
    if (this.screen !== 'playing' || this.possessor !== 'player') return;
    this.sound.unlock();
    this.launchPlayerShot();
  }

  public startMatch(mode: MatchMode, roundIdx = 0): void {
    this.sound.unlock();
    this.mode = mode;
    this.roundIdx = clamp(roundIdx, 0, HK_CUP_OPPONENTS.length - 1);
    this.opponent = HK_CUP_OPPONENTS[this.roundIdx];

    // Update AI kit color for current district opponent
    this.aiRig.jerseyMat.color.setHex(this.opponent.jerseyHex);
    this.aiRig.gloveMat.color.setHex(0xffffff);

    this.screen = 'playing';
    this.keysHeld.clear();
    this.pointerDown = false;
    this.playerScore = 0;
    this.aiScore = 0;
    this.playerSaves = 0;
    this.playerShots = 0;
    this.aiSaves = 0;
    this.matchTimeSec = MATCH_DURATION_SEC;
    this.isSuddenDeath = false;
    this.suddenDeathRound = 1;
    this.suddenDeathTurn = 'player';
    this.suddenDeathPlayerScored = null;
    this.suddenDeathAiScored = null;
    this.matchResult = null;
    this.penaltyTaker = null;

    this.resetPositionsForPossession('player', 'KICKOFF · 6S SHOT CLOCK');
    this.phase = 'kickoff';
    this.phaseTimer = 0.45;
    this.sound.playWhistle('kickoff');
    this.pushHud(true);
  }

  public pauseMatch(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'paused';
    this.keysHeld.clear();
    this.pointerDown = false;
    this.pushHud(true);
  }

  public resumeMatch(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    this.keysHeld.clear();
    this.lastTime = performance.now();
    this.pushHud(true);
  }

  public returnToTitle(): void {
    this.screen = 'title';
    this.keysHeld.clear();
    this.pointerDown = false;
    this.resetDemoRally();
    this.pushHud(true);
  }

  private resetDemoRally(): void {
    this.playerKeeper.x = 0;
    this.playerKeeper.z = 8.8;
    this.playerKeeper.diveTimer = 0;
    this.aiKeeper.x = 0;
    this.aiKeeper.z = -8.8;
    this.aiKeeper.diveTimer = 0;
    this.possessor = 'player';
    this.ball.inPlay = false;
    this.ball.pos = { x: 0, y: 0.4, z: 8.2 };
    this.demoCooldown = 0.8;
    this.bannerText = null;
  }

  private resetPositionsForPossession(side: Side, banner?: string, tone: 'info' | 'goal' | 'save' | 'foul' = 'info'): void {
    this.playerKeeper.x = 0;
    this.playerKeeper.z = 8.6;
    this.playerKeeper.diveTimer = 0;
    this.aiKeeper.x = 0;
    this.aiKeeper.z = -8.8;
    this.aiKeeper.diveTimer = 0;

    this.possessor = side;
    this.shotClockSec = SHOT_CLOCK_SEC;
    this.lastClockTickSec = 6;
    this.ball.inPlay = false;
    this.ball.reboundActive = false;
    this.ball.reboundShooter = null;
    this.ball.vel = { x: 0, y: 0, z: 0 };
    this.ball.spinX = 0;
    this.ball.lastTouch = side;
    this.aiDecisionTimer = 1.45 + Math.random() * 1.1;
    this.aiShotPlanned = false;

    if (banner) {
      this.showBanner(banner, tone, 1.35);
    }
  }

  private setupPenalty(attacker: Side, reason: string): void {
    this.phase = 'penalty_setup';
    this.phaseTimer = 1.15;
    this.penaltyTaker = attacker;
    this.possessor = attacker;
    this.shotClockSec = SHOT_CLOCK_SEC;
    this.refereeArmTimer = 1.5;

    const spot = getPenaltySpot(attacker);
    this.ball.pos = { ...spot };
    this.ball.vel = { x: 0, y: 0, z: 0 };
    this.ball.inPlay = false;
    this.ball.reboundActive = false;
    this.ball.reboundShooter = attacker;

    // Sanctioned goalkeeper must stand on the goal line
    if (attacker === 'player') {
      this.playerKeeper.x = 0;
      this.playerKeeper.z = spot.z + 0.7;
      this.aiKeeper.x = 0;
      this.aiKeeper.z = -HALF_LENGTH + 0.15;
    } else {
      this.aiKeeper.x = 0;
      this.aiKeeper.z = spot.z - 0.7;
      this.playerKeeper.x = 0;
      this.playerKeeper.z = HALF_LENGTH - 0.15;
    }

    this.playerKeeper.diveTimer = 0;
    this.aiKeeper.diveTimer = 0;
    this.sound.playWhistle('foul');
    this.showBanner(reason, 'foul', 1.6);
    this.pushHud(true);
  }

  private showBanner(text: string, tone: 'info' | 'goal' | 'save' | 'foul', duration = 1.25): void {
    this.bannerText = text;
    this.bannerTone = tone;
    this.bannerTimer = duration;
    this.pushHud(true);
  }

  private canPlayerEnterReject(): boolean {
    return (
      this.ball.inPlay &&
      this.ball.reboundActive &&
      this.ball.pos.z >= 0 &&
      this.ball.pos.z <= PLAYER_DEFENSE_Z_MIN + 0.5
    );
  }

  private triggerDive(keeper: KeeperState, dir: number): void {
    if (keeper.diveTimer > 0) return;
    keeper.diveTimer = keeper.diveDuration;
    keeper.diveDir = dir >= 0 ? 1 : -1;
    keeper.diveY = 0.25;
    this.spawnParticles(keeper.x, 0.1, keeper.z, 8, 0.25, 0.85, 0.35);
    this.sound.playSave(false);
  }

  private launchPlayerShot(): void {
    if (this.possessor !== 'player') return;
    const isPenalty = this.phase === 'penalty_live' && this.penaltyTaker === 'player';
    const origin = isPenalty
      ? { ...this.ball.pos }
      : { x: this.playerKeeper.x, y: this.shotStyle === 'throw' ? 1.45 : 0.45, z: this.playerKeeper.z - 0.55 };

    const { vel, spinX } = computeShotVelocity({
      shooter: 'player',
      style: isPenalty ? 'volley' : this.shotStyle,
      targetX: this.aimTargetX,
      targetY: this.aimTargetY,
      power: this.aimPower,
      curve: this.aimCurve,
      origin,
    });

    this.ball.pos = origin;
    this.ball.vel = vel;
    this.ball.spinX = spinX;
    this.ball.lastTouch = 'player';
    this.ball.reboundActive = false;
    this.ball.reboundShooter = 'player';
    this.ball.inPlay = true;

    this.possessor = null;
    this.playerShots++;
    this.aiReactionTimer = this.opponent.reactionDelay;
    this.aiTargetX = clamp(this.aimTargetX * 0.72 + (Math.random() - 0.5) * 1.1, -GOAL_HALF_WIDTH, GOAL_HALF_WIDTH);

    this.sound.playKick(this.aimPower);
    this.spawnParticles(origin.x, 0.12, origin.z, 7, 0.9, 0.9, 0.85);
    this.pushHud(true);
  }

  private launchAIShot(): void {
    if (this.possessor !== 'ai') return;
    const isPenalty = this.phase === 'penalty_live' && this.penaltyTaker === 'ai';
    const styles: ShotStyle[] = ['volley', 'throw', 'bounce'];
    const style: ShotStyle = isPenalty
      ? 'volley'
      : styles[Math.floor(Math.random() * styles.length)];

    // Aim away from player's current position with difficulty-scaled accuracy
    const cornerSign = this.playerKeeper.x >= 0 ? -1 : 1;
    const spread = 1.4 + this.opponent.difficulty * 1.4;
    const targetX = clamp(cornerSign * (0.9 + Math.random() * spread), -GOAL_HALF_WIDTH + 0.25, GOAL_HALF_WIDTH - 0.25);
    const targetY = style === 'bounce' ? 0.35 : clamp(0.45 + Math.random() * 1.35, 0.3, GOAL_HEIGHT - 0.2);
    const curve = (Math.random() - 0.5) * 2 * this.opponent.shotCurveBias;

    const origin = isPenalty
      ? { ...this.ball.pos }
      : { x: this.aiKeeper.x, y: style === 'throw' ? 1.45 : 0.45, z: this.aiKeeper.z + 0.55 };

    const { vel, spinX } = computeShotVelocity({
      shooter: 'ai',
      style,
      targetX,
      targetY,
      power: this.opponent.shotPower * (0.85 + Math.random() * 0.15),
      curve,
      origin,
    });

    this.ball.pos = origin;
    this.ball.vel = vel;
    this.ball.spinX = spinX;
    this.ball.lastTouch = 'ai';
    this.ball.reboundActive = false;
    this.ball.reboundShooter = 'ai';
    this.ball.inPlay = true;
    this.possessor = null;

    this.sound.playKick(this.opponent.shotPower);
    this.spawnParticles(origin.x, 0.12, origin.z, 6, 0.9, 0.9, 0.85);
    this.pushHud(true);
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    r: number,
    g: number,
    b: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = (Math.random() - 0.5) * 6.5;
      p.vy = 1.5 + Math.random() * 4.5;
      p.vz = (Math.random() - 0.5) * 6.5;
      p.life = 0;
      p.maxLife = 0.32 + Math.random() * 0.35;
      p.size = 0.65 + Math.random() * 0.7;
      p.r = r;
      p.g = g;
      p.b = b;
    }
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        this.frameId = requestAnimationFrame(this.tick);
      });
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.update(dt, now / 1000);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  };

  private update(dt: number, elapsedSec: number): void {
    // Decay visual timers even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.playerHitFlash = Math.max(0, this.playerHitFlash - dt);
    this.aiHitFlash = Math.max(0, this.aiHitFlash - dt);
    if (this.refereeArmTimer > 0) this.refereeArmTimer = Math.max(0, this.refereeArmTimer - dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.pushHud(true);
      }
    }

    this.updateParticles(dt);
    this.updateGoalNets(dt);
    this.arena.updateStreetLife(dt, elapsedSec);

    if (this.screen === 'title') {
      this.updateTitleDemo(dt, elapsedSec);
      this.syncVisualMeshes(dt, elapsedSec);
      this.updateCamera(dt, elapsedSec);
      this.onShotClockDom?.(1, 6, false, null);
      return;
    }

    if (this.screen === 'paused' || this.screen === 'gameover') {
      this.syncVisualMeshes(dt, elapsedSec);
      this.updateCamera(dt, elapsedSec);
      this.onShotClockDom?.(1, 6, false, null);
      return;
    }

    // Active Playing Loop with Hitstop
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateCamera(dt, elapsedSec);
      return;
    }

    this.updatePlaying(dt);
    this.syncVisualMeshes(dt, elapsedSec);
    this.updateCamera(dt, elapsedSec);

    if (performance.now() - this.lastHudPush > 110) {
      this.pushHud(false);
    }
  }

  private updateTitleDemo(dt: number, elapsedSec: number): void {
    this.titleOrbitAngle += dt * 0.24;

    if (this.ball.inPlay) {
      const res = stepBallPhysics(this.ball, dt);
      const aiCol = checkKeeperBallCollision(this.aiKeeper, this.ball);
      const plCol = checkKeeperBallCollision(this.playerKeeper, this.ball);
      if (aiCol.outcome !== 'none') {
        this.possessor = 'ai';
        this.ball.inPlay = false;
        this.demoCooldown = 0.7;
      } else if (plCol.outcome !== 'none') {
        this.possessor = 'player';
        this.ball.inPlay = false;
        this.demoCooldown = 0.7;
      } else if (res.event === 'goal_player' || res.event === 'goal_ai' || res.event === 'out_of_bounds') {
        this.possessor = res.event === 'goal_player' ? 'ai' : 'player';
        this.ball.inPlay = false;
        this.demoCooldown = 0.8;
      }
    } else {
      this.demoCooldown -= dt;
      if (this.demoCooldown <= 0) {
        const shooter: Side = this.possessor ?? 'player';
        const origin =
          shooter === 'player'
            ? { x: this.playerKeeper.x, y: 0.45, z: this.playerKeeper.z - 0.5 }
            : { x: this.aiKeeper.x, y: 0.45, z: this.aiKeeper.z + 0.5 };
        const { vel, spinX } = computeShotVelocity({
          shooter,
          style: 'volley',
          targetX: (Math.sin(elapsedSec * 1.7) * 1.8),
          targetY: 1.0,
          power: 0.8,
          curve: Math.cos(elapsedSec) * 0.4,
          origin,
        });
        this.ball.pos = origin;
        this.ball.vel = vel;
        this.ball.spinX = spinX;
        this.ball.lastTouch = shooter;
        this.ball.inPlay = true;
        this.possessor = null;
      }
    }

    // Smooth idle demo tracking
    this.playerKeeper.x = THREE.MathUtils.damp(
      this.playerKeeper.x,
      this.ball.inPlay && this.ball.vel.z > 0 ? clamp(this.ball.pos.x, -2.5, 2.5) : Math.sin(elapsedSec) * 0.8,
      5,
      dt,
    );
    this.aiKeeper.x = THREE.MathUtils.damp(
      this.aiKeeper.x,
      this.ball.inPlay && this.ball.vel.z < 0 ? clamp(this.ball.pos.x, -2.5, 2.5) : -Math.sin(elapsedSec * 0.9) * 0.8,
      5,
      dt,
    );
  }

  private updatePlaying(dt: number): void {
    // Phase transition timers
    if (this.phase === 'kickoff' || this.phase === 'goal_celebration' || this.phase === 'sudden_death_intro') {
      if (this.possessor !== null) {
        this.onShotClockDom?.(
          this.shotClockSec / SHOT_CLOCK_SEC,
          this.shotClockSec,
          true,
          this.possessor,
        );
      }
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'live';
        this.pushHud(true);
      }
      return;
    }

    if (this.phase === 'penalty_setup') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'penalty_live';
        this.sound.playWhistle('kickoff');
        this.pushHud(true);
      }
      return;
    }

    // Match Clock (runs during live play, stops during penalties and sudden death!)
    if (this.phase === 'live' && !this.isSuddenDeath) {
      const clockRes = advanceMatchClock(this.matchTimeSec, dt, true);
      this.matchTimeSec = clockRes.remaining;
      if (clockRes.finished) {
        this.handleRegulationEnd();
        return;
      }
    }

    // Player Movement (Keyboard WASD / Arrows)
    this.updatePlayerMovement(dt);
    this.updateKeeperDive(this.playerKeeper, dt);
    this.updateKeeperDive(this.aiKeeper, dt);

    // Possession & 6-Second Shot Clock
    if (this.possessor !== null) {
      const sc = advanceShotClock(this.shotClockSec, dt);
      this.shotClockSec = sc.remaining;

      // Audible tick under 2 seconds
      const secCeil = Math.ceil(this.shotClockSec);
      if (secCeil <= 2 && secCeil > 0 && secCeil < this.lastClockTickSec) {
        this.lastClockTickSec = secCeil;
        this.sound.playTick();
      }

      if (sc.expired) {
        // Official 6-second rule foul -> 11m Penalty Kick!
        const beneficiary: Side = this.possessor === 'player' ? 'ai' : 'player';
        this.setupPenalty(beneficiary, '6s FOUL · 11m PENALTY!');
        return;
      }

      if (this.possessor === 'player') {
        const isPenalty = this.phase === 'penalty_live' && this.penaltyTaker === 'player';
        if (!isPenalty) {
          this.ball.pos = {
            x: this.playerKeeper.x + 0.34,
            y: this.shotStyle === 'throw' ? 1.25 : BALL_RADIUS,
            z: this.playerKeeper.z - 0.38,
          };
        }
        // Keyboard aim nudging
        if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
          this.aimTargetX = clamp(this.aimTargetX - 4.2 * dt, -GOAL_HALF_WIDTH, GOAL_HALF_WIDTH);
        }
        if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
          this.aimTargetX = clamp(this.aimTargetX + 4.2 * dt, -GOAL_HALF_WIDTH, GOAL_HALF_WIDTH);
        }
        if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
          this.aimTargetY = clamp(this.aimTargetY + 2.4 * dt, 0.25, GOAL_HEIGHT - 0.12);
        }
        if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
          this.aimTargetY = clamp(this.aimTargetY - 2.4 * dt, 0.25, GOAL_HEIGHT - 0.12);
        }
      } else {
        // AI holds the ball
        const isPenalty = this.phase === 'penalty_live' && this.penaltyTaker === 'ai';
        if (!isPenalty) {
          this.ball.pos = {
            x: this.aiKeeper.x - 0.32,
            y: BALL_RADIUS,
            z: this.aiKeeper.z + 0.38,
          };
        }
        this.aiDecisionTimer -= dt;
        if (this.aiDecisionTimer <= 0) {
          this.launchAIShot();
        }
      }

      this.onShotClockDom?.(
        this.shotClockSec / SHOT_CLOCK_SEC,
        this.shotClockSec,
        true,
        this.possessor,
      );
      return;
    }

    this.onShotClockDom?.(1, 6, false, null);

    // Ball is in flight!
    this.updateAIDefense(dt);
    const stepRes = stepBallPhysics(this.ball, dt);

    if (stepRes.event === 'turf_bounce') {
      this.spawnParticles(this.ball.pos.x, 0.08, this.ball.pos.z, 5, 0.25, 0.85, 0.35);
      this.sound.playSave(false);
    } else if (stepRes.event === 'post_hit' && stepRes.postPoint) {
      this.hitstopTimer = 0.045;
      this.trauma = Math.min(1, this.trauma + 0.55);
      this.sound.playPostClang();
      this.spawnParticles(stepRes.postPoint.x, stepRes.postPoint.y, stepRes.postPoint.z, 14, 1.0, 0.85, 0.25);
      this.showBanner('OFF THE POST · REBOUND!', 'info', 1.15);
    }

    // Check Goalkeeper Collisions
    if (this.ball.inPlay) {
      const playerCol = checkKeeperBallCollision(this.playerKeeper, this.ball);
      if (playerCol.outcome !== 'none') {
        this.playerSaves++;
        this.playerHitFlash = 0.08;
        this.hitstopTimer = 0.045;
        this.trauma = Math.min(1, this.trauma + 0.42);
        this.sound.playSave(true);
        this.spawnParticles(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z, 12, 1, 1, 1);

        if (playerCol.outcome === 'catch') {
          this.handleDeadBallOrCatch('player', 'GREAT SAVE!');
          return;
        } else {
          this.showBanner('PARRIED! PLAY REBOUND!', 'save', 1.1);
        }
      }

      const aiCol = checkKeeperBallCollision(this.aiKeeper, this.ball);
      if (aiCol.outcome !== 'none') {
        this.aiSaves++;
        this.aiHitFlash = 0.08;
        this.hitstopTimer = 0.04;
        this.trauma = Math.min(1, this.trauma + 0.32);
        this.sound.playSave(true);
        this.spawnParticles(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z, 10, 1, 1, 1);

        if (aiCol.outcome === 'catch') {
          this.handleDeadBallOrCatch('ai', `${this.opponent.clubName.toUpperCase()} SAVE`);
          return;
        } else {
          this.showBanner('REBOUND! RUSH & FINISH!', 'info', 1.15);
        }
      }

      // Check if player rushes onto a loose rebound ball to claim possession!
      if (
        this.ball.reboundActive &&
        this.ball.pos.y < 1.2 &&
        Math.hypot(this.ball.pos.x - this.playerKeeper.x, this.ball.pos.z - this.playerKeeper.z) < 0.85
      ) {
        this.handleDeadBallOrCatch('player', 'REBOUND CONTROL!');
        return;
      }
      if (
        this.ball.reboundActive &&
        this.ball.pos.y < 1.2 &&
        Math.hypot(this.ball.pos.x - this.aiKeeper.x, this.ball.pos.z - this.aiKeeper.z) < 0.85
      ) {
        this.handleDeadBallOrCatch('ai', 'AI COLLECTS REBOUND');
        return;
      }

      // If ball stops rolling on pitch, award to nearest half's keeper
      const speed = Math.hypot(this.ball.vel.x, this.ball.vel.y, this.ball.vel.z);
      if (speed < 0.45 && this.ball.pos.y <= BALL_RADIUS + 0.05) {
        const owner: Side = this.ball.pos.z >= 0 ? 'player' : 'ai';
        this.handleDeadBallOrCatch(owner, owner === 'player' ? 'YOUR BALL' : 'OPPONENT BALL');
        return;
      }
    }

    // Handle Goal or Out of Bounds
    if (stepRes.event === 'goal_player') {
      this.handleGoal('player');
    } else if (stepRes.event === 'goal_ai') {
      this.handleGoal('ai');
    } else if (stepRes.event === 'out_of_bounds' && stepRes.outAwardTo) {
      this.handleDeadBallOrCatch(
        stepRes.outAwardTo,
        stepRes.outAwardTo === 'player' ? 'OUT · YOUR BALL' : 'OUT · OPPONENT BALL',
      );
    }
  }

  private handleDeadBallOrCatch(awardTo: Side, banner: string): void {
    if (this.phase === 'penalty_live') {
      // Penalty saved or missed!
      if (this.isSuddenDeath) {
        this.recordSuddenDeathAttempt(this.penaltyTaker ?? 'player', false);
        return;
      }
      this.phase = 'live';
      this.penaltyTaker = null;
      this.resetPositionsForPossession(awardTo, banner, 'save');
      return;
    }

    if (this.isSuddenDeath) {
      const shooter = this.ball.reboundShooter ?? 'player';
      this.recordSuddenDeathAttempt(shooter, false);
      return;
    }

    this.resetPositionsForPossession(awardTo, banner, awardTo === 'player' ? 'save' : 'info');
  }

  private handleGoal(scorer: Side): void {
    this.hitstopTimer = 0.065;
    this.trauma = 0.9;
    this.refereeArmTimer = 1.6;
    this.sound.playGoalHorn(scorer === 'player');

    if (scorer === 'player') {
      this.playerScore++;
      this.arena.goalAI.rippleStrength = 1.0;
      this.spawnParticles(this.ball.pos.x, this.ball.pos.y, -HALF_LENGTH, 26, 1.0, 0.85, 0.2);
    } else {
      this.aiScore++;
      this.arena.goalPlayer.rippleStrength = 1.0;
      this.spawnParticles(this.ball.pos.x, this.ball.pos.y, HALF_LENGTH, 22, 0.95, 0.25, 0.25);
    }

    if (this.isSuddenDeath) {
      this.recordSuddenDeathAttempt(scorer, true);
      return;
    }

    this.phase = 'goal_celebration';
    this.phaseTimer = 1.5;
    const concessionKeeper: Side = scorer === 'player' ? 'ai' : 'player';
    this.penaltyTaker = null;
    this.resetPositionsForPossession(
      concessionKeeper,
      scorer === 'player' ? 'GOAL! HONG KONG!' : 'GOAL CONCEDED!',
      scorer === 'player' ? 'goal' : 'foul',
    );
    this.pushHud(true);
  }

  private handleRegulationEnd(): void {
    this.ball.inPlay = false;
    this.possessor = null;

    if (this.playerScore !== this.aiScore) {
      this.finishMatch(this.playerScore > this.aiScore ? 'win' : 'loss');
      return;
    }

    if (this.mode === 'cup') {
      // Official Knockout Tie-Breaker: Sudden Death Alternate Shots!
      this.isSuddenDeath = true;
      this.suddenDeathRound = 1;
      this.suddenDeathTurn = 'player';
      this.suddenDeathPlayerScored = null;
      this.suddenDeathAiScored = null;
      this.phase = 'sudden_death_intro';
      this.phaseTimer = 1.5;
      this.sound.playWhistle('kickoff');
      this.resetPositionsForPossession('player', 'DRAW · SUDDEN DEATH!', 'info');
      this.pushHud(true);
    } else {
      this.finishMatch('draw');
    }
  }

  private recordSuddenDeathAttempt(shooter: Side, scored: boolean): void {
    if (shooter === 'player') {
      this.suddenDeathPlayerScored = scored;
      this.suddenDeathTurn = 'ai';
      this.phase = 'goal_celebration';
      this.phaseTimer = 1.3;
      this.resetPositionsForPossession(
        'ai',
        scored ? 'SCORED! AI MUST ANSWER' : 'SAVED! AI CHANCE TO WIN',
        scored ? 'goal' : 'info',
      );
    } else {
      this.suddenDeathAiScored = scored;
      // Evaluate round result!
      if (this.suddenDeathPlayerScored && !this.suddenDeathAiScored) {
        this.finishMatch('win');
        return;
      }
      if (!this.suddenDeathPlayerScored && this.suddenDeathAiScored) {
        this.finishMatch('loss');
        return;
      }
      // Still tied -> next sudden death round
      this.suddenDeathRound++;
      this.suddenDeathPlayerScored = null;
      this.suddenDeathAiScored = null;
      this.suddenDeathTurn = 'player';
      this.phase = 'goal_celebration';
      this.phaseTimer = 1.25;
      this.resetPositionsForPossession(
        'player',
        `SUDDEN DEATH RD ${this.suddenDeathRound}`,
        'info',
      );
    }
    this.pushHud(true);
  }

  private finishMatch(result: 'win' | 'loss' | 'draw'): void {
    this.matchResult = result;
    this.phase = 'full_time';
    this.screen = 'gameover';
    this.sound.playWhistle('fulltime');
    this.keysHeld.clear();
    this.pointerDown = false;
    this.pushHud(true);
  }

  private updatePlayerMovement(dt: number): void {
    const canRush = this.canPlayerEnterReject();
    const isPenDef = this.phase === 'penalty_live' && this.penaltyTaker === 'ai';
    const [zMin, zMax] = getAllowedZRange('player', canRush, isPenDef);

    if (this.playerKeeper.diveTimer > 0) return;

    let mx = 0;
    let mz = 0;
    if (this.possessor !== 'player') {
      if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) mx -= 1;
      if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) mx += 1;
      if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) mz -= 1;
      if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) mz += 1;
    }

    const speed = 7.2;
    const maxX = canRush ? HALF_WIDTH - 0.8 : GOAL_HALF_WIDTH + 0.9;
    this.playerKeeper.vx = mx * speed;
    this.playerKeeper.vz = mz * speed;
    this.playerKeeper.x = clamp(this.playerKeeper.x + this.playerKeeper.vx * dt, -maxX, maxX);
    this.playerKeeper.z = clamp(this.playerKeeper.z + this.playerKeeper.vz * dt, zMin, zMax);
  }

  private updateAIDefense(dt: number): void {
    if (this.aiKeeper.diveTimer > 0) return;
    const isPenDef = this.phase === 'penalty_live' && this.penaltyTaker === 'player';
    const [zMin, zMax] = getAllowedZRange('ai', this.ball.reboundActive && this.ball.pos.z < 0, isPenDef);

    let desiredX = 0;
    if (this.ball.vel.z < -2.0) {
      if (this.aiReactionTimer > 0) {
        this.aiReactionTimer -= dt;
        desiredX = this.aiKeeper.x;
      } else {
        // Predict X crossing at AI goal line
        const distZ = this.aiKeeper.z - this.ball.pos.z;
        const tToGoal = clamp(distZ / this.ball.vel.z, 0, 1.2);
        const predX = this.ball.pos.x + this.ball.vel.x * tToGoal;
        desiredX = clamp(
          THREE.MathUtils.lerp(this.aiTargetX, predX, this.opponent.difficulty),
          -GOAL_HALF_WIDTH - 0.4,
          GOAL_HALF_WIDTH + 0.4,
        );

        // Dive if ball is fast and wide
        if (Math.abs(desiredX - this.aiKeeper.x) > 1.05 && tToGoal < 0.48 && this.ball.pos.z < 1.5) {
          this.triggerDive(this.aiKeeper, desiredX > this.aiKeeper.x ? 1 : -1);
          return;
        }
      }
    } else if (this.ball.reboundActive && this.ball.pos.z < 0) {
      desiredX = clamp(this.ball.pos.x, -HALF_WIDTH + 1, HALF_WIDTH - 1);
    }

    const diff = desiredX - this.aiKeeper.x;
    const maxStep = this.opponent.diveSpeed * dt;
    this.aiKeeper.x += clamp(diff, -maxStep, maxStep);
    const desiredZ = isPenDef ? zMin : clamp(AI_DEFENSE_Z_MIN + 1.2, zMin, zMax);
    this.aiKeeper.z = THREE.MathUtils.damp(this.aiKeeper.z, desiredZ, 6, dt);
  }

  private updateKeeperDive(keeper: KeeperState, dt: number): void {
    if (keeper.diveTimer <= 0) return;
    keeper.diveTimer = Math.max(0, keeper.diveTimer - dt);
    const t = 1 - keeper.diveTimer / keeper.diveDuration;
    const impulse = Math.sin(t * Math.PI) * 6.4;
    keeper.x = clamp(keeper.x + keeper.diveDir * impulse * dt, -GOAL_HALF_WIDTH - 1.2, GOAL_HALF_WIDTH + 1.2);
    keeper.diveY = Math.sin(t * Math.PI) * 0.55;
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 12.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const fade = 1 - p.life / p.maxLife;
      _vec3.set(p.x, p.y, p.z);
      _scale.setScalar(p.size * fade);
      _quat.identity();
      _mat4.compose(_vec3, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      _color.setRGB(p.r, p.g, p.b);
      this.particleMesh.setColorAt(i, _color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateGoalNets(dt: number): void {
    const updateRig = (rig: typeof this.arena.goalPlayer, dir: number) => {
      if (rig.rippleStrength <= 0.005) return;
      rig.rippleStrength = Math.max(0, rig.rippleStrength - dt * 1.4);
      const pos = rig.backNet.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const wave = Math.sin(x * 2.2 + y * 3.1 + rig.rippleStrength * 14) * 0.28 * rig.rippleStrength;
        pos.setZ(i, rig.netBaseZ[i] + wave * dir);
      }
      pos.needsUpdate = true;
    };
    updateRig(this.arena.goalAI, -1);
    updateRig(this.arena.goalPlayer, 1);
  }

  private syncVisualMeshes(dt: number, elapsedSec: number): void {
    // Sync Player Rig
    this.syncKeeperRig(this.playerRig, this.playerKeeper, 0, elapsedSec, this.playerHitFlash > 0);
    // Sync AI Rig (rotated 180° to face +Z toward Player)
    this.syncKeeperRig(this.aiRig, this.aiKeeper, Math.PI, elapsedSec, this.aiHitFlash > 0);

    // Sync Ball & Shadow
    this.ballMesh.position.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    if (this.ball.inPlay) {
      this.ballMesh.rotation.x += this.ball.vel.z * dt * 2.2;
      this.ballMesh.rotation.z -= this.ball.vel.x * dt * 2.2;
    }
    const shadowScale = clamp(1.15 - this.ball.pos.y * 0.2, 0.45, 1.15);
    this.ballShadow.position.set(this.ball.pos.x, 0.032, this.ball.pos.z);
    this.ballShadow.scale.setScalar(shadowScale);

    // Referee arm raised on whistle/foul/goal
    const targetRefArm = this.refereeArmTimer > 0 ? -2.4 : -0.15;
    this.arena.refereeArm.rotation.z = THREE.MathUtils.damp(this.arena.refereeArm.rotation.z, targetRefArm, 10, dt);

    // Aim Reticle & Trajectory Arc when Player possesses the ball
    const showAim = this.screen === 'playing' && this.possessor === 'player';
    this.aimRing.visible = showAim;
    this.arcMesh.visible = showAim;

    if (showAim) {
      this.aimRing.position.set(this.aimTargetX, this.aimTargetY, -HALF_LENGTH + 0.06);
      const pulse = 1 + Math.sin(elapsedSec * 7) * 0.08;
      this.aimRing.scale.setScalar(pulse);

      const isPenalty = this.phase === 'penalty_live' && this.penaltyTaker === 'player';
      const origin = isPenalty
        ? this.ball.pos
        : { x: this.playerKeeper.x, y: this.shotStyle === 'throw' ? 1.45 : 0.45, z: this.playerKeeper.z - 0.55 };

      const { vel, spinX } = computeShotVelocity({
        shooter: 'player',
        style: isPenalty ? 'volley' : this.shotStyle,
        targetX: this.aimTargetX,
        targetY: this.aimTargetY,
        power: this.aimPower,
        curve: this.aimCurve,
        origin,
      });

      const previewTotalT = 0.68;
      for (let i = 0; i < ARC_DOT_COUNT; i++) {
        const frac = (i + 1) / ARC_DOT_COUNT;
        const t = frac * previewTotalT;
        const px = origin.x + vel.x * t + 0.5 * spinX * t * t;
        const py = Math.max(0.12, origin.y + vel.y * t - 0.5 * 15.8 * t * t);
        const pz = origin.z + vel.z * t;
        _vec3.set(px, py, pz);
        _scale.setScalar(1.0 - frac * 0.45);
        _quat.identity();
        _mat4.compose(_vec3, _quat, _scale);
        this.arcMesh.setMatrixAt(i, _mat4);
      }
      this.arcMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private syncKeeperRig(
    rig: KeeperRig,
    state: KeeperState,
    baseYaw: number,
    elapsedSec: number,
    flash: boolean,
  ): void {
    rig.root.position.set(state.x, 0, state.z);
    rig.root.rotation.y = baseYaw;

    // Hit / Save emissive flash
    rig.gloveMat.emissive.setHex(flash ? 0xfacc15 : 0x000000);
    rig.gloveMat.emissiveIntensity = flash ? 1.4 : 0;

    if (state.diveTimer > 0) {
      const t = 1 - state.diveTimer / state.diveDuration;
      const arch = Math.sin(t * Math.PI);
      const rollDir = state.side === 'player' ? -state.diveDir : state.diveDir;
      rig.bodyGroup.position.y = 0.72 + state.diveY;
      rig.bodyGroup.rotation.z = rollDir * arch * 1.25;
      rig.leftArm.rotation.z = -2.4 * arch;
      rig.rightArm.rotation.z = 2.4 * arch;
      rig.leftLeg.rotation.x = 0.25 * arch;
      rig.rightLeg.rotation.x = -0.25 * arch;
      rig.shadowDisc.scale.setScalar(1.35);
    } else {
      const moveSpeed = Math.hypot(state.vx, state.vz);
      const bob = Math.sin(elapsedSec * (moveSpeed > 0.3 ? 12 : 4)) * (moveSpeed > 0.3 ? 0.045 : 0.018);
      rig.bodyGroup.position.y = 0.86 + bob;
      rig.bodyGroup.rotation.z = 0;
      // Ready goalkeeper crouch arms out!
      rig.leftArm.rotation.z = -0.55 - Math.sin(elapsedSec * 3.5) * 0.08;
      rig.rightArm.rotation.z = 0.55 + Math.sin(elapsedSec * 3.5) * 0.08;
      rig.leftLeg.rotation.x = moveSpeed > 0.3 ? Math.sin(elapsedSec * 12) * 0.35 : 0;
      rig.rightLeg.rotation.x = moveSpeed > 0.3 ? -Math.sin(elapsedSec * 12) * 0.35 : 0;
      rig.shadowDisc.scale.setScalar(1.0);
    }
  }

  private updateCamera(dt: number, elapsedSec: number): void {
    const isPortrait = this.camera.aspect < 0.9;

    if (this.screen === 'title') {
      // Live world orbital pan over HK 2027 floodlit arena, keeping center pitch open
      const ang = this.titleOrbitAngle;
      _vec3.set(
        Math.sin(ang) * (isPortrait ? 9.5 : 11.5),
        isPortrait ? 9.2 : 7.8,
        isPortrait ? 18.5 : 15.2,
      );
      _vec3b.set(0, 0.8, -1.5);
    } else {
      const followX = this.playerKeeper.x * 0.26;
      const targetY = isPortrait ? 5.65 : 4.25;
      const targetZ = isPortrait ? 17.6 : 14.7;
      _vec3.set(followX, targetY, targetZ);
      _vec3b.set(this.playerKeeper.x * 0.14, 0.85, -3.6);
    }

    const dampFactor = 1 - Math.exp(-6.5 * dt);
    this.camPos.lerp(_vec3, dampFactor);
    this.camLook.lerp(_vec3b, dampFactor);

    const shake = this.trauma * this.trauma * 0.24;
    const sx = shake > 0 ? Math.sin(elapsedSec * 47) * shake : 0;
    const sy = shake > 0 ? Math.cos(elapsedSec * 53) * shake : 0;

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  private pushHud(force: boolean): void {
    if (force) this.lastHudPush = performance.now();
    else this.lastHudPush = performance.now();

    this.onSnapshot({
      screen: this.screen,
      mode: this.mode,
      roundIdx: this.roundIdx,
      opponent: this.opponent,
      phase: this.phase,
      playerScore: this.playerScore,
      aiScore: this.aiScore,
      matchTimeSec: Math.ceil(this.matchTimeSec),
      possessor: this.possessor,
      shotClockSec: this.shotClockSec,
      shotStyle: this.shotStyle,
      reboundAvailable: this.canPlayerEnterReject(),
      isSuddenDeath: this.isSuddenDeath,
      suddenDeathRound: this.suddenDeathRound,
      bannerText: this.bannerText,
      bannerTone: this.bannerTone,
      playerSaves: this.playerSaves,
      playerShots: this.playerShots,
      aiSaves: this.aiSaves,
      matchResult: this.matchResult,
      aimingActive: this.pointerDown && this.possessor === 'player',
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);

    for (const d of this.disposables) d.dispose();
    for (const d of this.arena.disposables) d.dispose();
    if (this.envRT) this.envRT.dispose();

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
