import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import {
  FIELD_LENGTH,
  FIELD_WIDTH,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  POST_RADIUS,
} from './rules';
import {
  createCrosswalkTexture,
  createDaylightFacadeTexture,
  createHKStreetSignTexture,
  createPerimeterBoardTexture,
  createPitchBumpTexture,
  createPitchTexture,
  createRoadTexture,
  createShadowDiscTexture,
} from './textures';

export interface KeeperRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  shadowDisc: THREE.Mesh;
  jerseyMat: THREE.MeshStandardMaterial;
  gloveMat: THREE.MeshStandardMaterial;
}

export interface GoalRig {
  group: THREE.Group;
  backNet: THREE.Mesh;
  netBaseZ: Float32Array;
  rippleStrength: number;
}

export function createGoalGroup(facingSign: 1 | -1): GoalRig {
  const group = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
    metalness: 0.72,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.42,
    metalness: 0.62,
  });

  // 1. Left & right vertical goalposts
  const postGeo = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_HEIGHT, 16);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-GOAL_HALF_WIDTH, GOAL_HEIGHT / 2, 0);
  leftPost.castShadow = true;

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(GOAL_HALF_WIDTH, GOAL_HEIGHT / 2, 0);
  rightPost.castShadow = true;

  // 2. Crossbar
  const barGeo = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_WIDTH + POST_RADIUS * 2, 16);
  barGeo.rotateZ(Math.PI / 2);
  const crossbar = new THREE.Mesh(barGeo, postMat);
  crossbar.position.set(0, GOAL_HEIGHT, 0);
  crossbar.castShadow = true;

  // 3. Curved back stanchions extending OUTWARD behind the goal line
  const depthZ = facingSign * -GOAL_DEPTH;
  const leftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-GOAL_HALF_WIDTH, GOAL_HEIGHT, 0),
    new THREE.Vector3(-GOAL_HALF_WIDTH, GOAL_HEIGHT * 0.94, depthZ * 0.72),
    new THREE.Vector3(-GOAL_HALF_WIDTH, 0.04, depthZ),
  ]);
  const rightCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(GOAL_HALF_WIDTH, GOAL_HEIGHT, 0),
    new THREE.Vector3(GOAL_HALF_WIDTH, GOAL_HEIGHT * 0.94, depthZ * 0.72),
    new THREE.Vector3(GOAL_HALF_WIDTH, 0.04, depthZ),
  ]);
  const stanchionGeoL = new THREE.TubeGeometry(leftCurve, 12, 0.036, 8, false);
  const stanchionGeoR = new THREE.TubeGeometry(rightCurve, 12, 0.036, 8, false);
  const stanchionL = new THREE.Mesh(stanchionGeoL, baseMat);
  const stanchionR = new THREE.Mesh(stanchionGeoR, baseMat);

  // 4. Rear ground frame bar
  const backGroundGeo = new THREE.CylinderGeometry(0.038, 0.038, GOAL_WIDTH, 10);
  backGroundGeo.rotateZ(Math.PI / 2);
  const backGroundBar = new THREE.Mesh(backGroundGeo, baseMat);
  backGroundBar.position.set(0, 0.04, depthZ);

  // 5. Netting (back + sides + roof)
  const netMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.0,
    wireframe: true,
    transparent: true,
    opacity: 0.46,
  });

  const backNetGeo = new THREE.PlaneGeometry(GOAL_WIDTH, GOAL_HEIGHT, 16, 8);
  const backNet = new THREE.Mesh(backNetGeo, netMat);
  backNet.position.set(0, GOAL_HEIGHT / 2, depthZ * 0.9);
  const posAttr = backNetGeo.attributes.position;
  const netBaseZ = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    netBaseZ[i] = posAttr.getZ(i);
  }

  const sideNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH * 0.9, GOAL_HEIGHT, 6, 8);
  const leftNet = new THREE.Mesh(sideNetGeo, netMat);
  leftNet.rotation.y = Math.PI / 2;
  leftNet.position.set(-GOAL_HALF_WIDTH, GOAL_HEIGHT / 2, depthZ * 0.45);

  const rightNet = new THREE.Mesh(sideNetGeo, netMat);
  rightNet.rotation.y = Math.PI / 2;
  rightNet.position.set(GOAL_HALF_WIDTH, GOAL_HEIGHT / 2, depthZ * 0.45);

  const topNetGeo = new THREE.PlaneGeometry(GOAL_WIDTH, GOAL_DEPTH * 0.9, 16, 5);
  topNetGeo.rotateX(Math.PI / 2);
  const topNet = new THREE.Mesh(topNetGeo, netMat);
  topNet.position.set(0, GOAL_HEIGHT, depthZ * 0.45);

  group.add(
    leftPost,
    rightPost,
    crossbar,
    stanchionL,
    stanchionR,
    backGroundBar,
    backNet,
    leftNet,
    rightNet,
    topNet,
  );

  return { group, backNet, netBaseZ, rippleStrength: 0 };
}

export function createGoalkeeperRig(
  jerseyHex: number,
  accentHex: number,
  shadowTex: THREE.Texture,
  isPlayer: boolean,
): KeeperRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.86;
  root.add(bodyGroup);

  const jerseyMat = new THREE.MeshStandardMaterial({
    color: jerseyHex,
    roughness: 0.65,
    metalness: 0.05,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.5,
    metalness: 0.15,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? 0x111827 : 0x0f172a,
    roughness: 0.82,
    metalness: 0.0,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe6b89c,
    roughness: 0.62,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.88,
    metalness: 0.0,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.32,
    metalness: 0.08,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.36,
    metalness: 0.25,
  });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.25), jerseyMat);
  torso.position.y = 0.28;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const chestTrim = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.11, 0.26), accentMat);
  chestTrim.position.y = 0.34;
  bodyGroup.add(chestTrim);

  const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.24), shortsMat);
  shorts.position.y = -0.04;
  shorts.castShadow = true;
  bodyGroup.add(shorts);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), skinMat);
  head.position.y = 0.72;
  head.castShadow = true;
  bodyGroup.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat,
  );
  hair.position.y = 0.73;
  bodyGroup.add(hair);

  const makeArm = (sideSign: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(sideSign * 0.29, 0.48, 0);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.22, 6, 10), jerseyMat);
    upperArm.position.y = -0.15;
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.2, 6, 10), skinMat);
    forearm.position.y = -0.39;
    armPivot.add(forearm);

    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.06, 0.08, 10), accentMat);
    wrist.position.y = -0.5;
    armPivot.add(wrist);

    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.17, 0.09), gloveMat);
    glove.position.y = -0.61;
    glove.castShadow = true;
    armPivot.add(glove);

    bodyGroup.add(armPivot);
    return armPivot;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const makeLeg = (sideSign: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(sideSign * 0.13, -0.12, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.24, 6, 10), shortsMat);
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.26, 6, 10), jerseyMat);
    shin.position.y = -0.45;
    shin.castShadow = true;
    legPivot.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.24), bootMat);
    boot.position.set(0, -0.67, isPlayer ? -0.04 : 0.04);
    boot.castShadow = true;
    legPivot.add(boot);

    bodyGroup.add(legPivot);
    return legPivot;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 24),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    shadowDisc,
    jerseyMat,
    gloveMat,
  };
}

export function createRefereeModel(shadowTex: THREE.Texture): {
  root: THREE.Group;
  rightArm: THREE.Group;
} {
  const root = new THREE.Group();
  const kitMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0ac8d, roughness: 0.6 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.52, 0.22), kitMat);
  torso.position.y = 1.15;
  torso.castShadow = true;

  const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.25, 0.21), darkMat);
  shorts.position.y = 0.8;

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.7, 10), darkMat);
  legs.position.set(-0.1, 0.35, 0);
  const legs2 = legs.clone();
  legs2.position.x = 0.1;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), skinMat);
  head.position.y = 1.56;

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.36, 5, 8), kitMat);
  leftArm.position.set(-0.26, 1.15, 0);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.26, 1.34, 0);
  const rMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.36, 5, 8), kitMat);
  rMesh.position.y = -0.18;
  rightArm.add(rMesh);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 20),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.5 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;

  root.add(torso, shorts, legs, legs2, head, leftArm, rightArm, shadow);
  return { root, rightArm };
}

interface StreetMover {
  group: THREE.Group;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  minBound: number;
  maxBound: number;
}

export interface ArenaHandles {
  goalPlayer: GoalRig;
  goalAI: GoalRig;
  refereeArm: THREE.Group;
  shadowTex: THREE.Texture;
  updateStreetLife: (dt: number, elapsedSec: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

function createHKVehicle(
  kind: 'taxi' | 'bus' | 'minibus',
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.18, metalness: 0.45 });
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  disposables.push(wheelMat, glassMat, wheelGeo);

  if (kind === 'taxi') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.25 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28, metalness: 0.4 });
    const signMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.6 });
    const bodyGeo = new THREE.BoxGeometry(1.75, 0.68, 3.8);
    const cabinGeo = new THREE.BoxGeometry(1.56, 0.52, 2.0);
    const roofSignGeo = new THREE.BoxGeometry(0.45, 0.16, 0.22);

    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.54;
    const cabin = new THREE.Mesh(cabinGeo, roofMat);
    cabin.position.set(0, 1.1, -0.1);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.38, 2.04), glassMat);
    wind.position.set(0, 1.06, -0.1);
    const sign = new THREE.Mesh(roofSignGeo, signMat);
    sign.position.set(0, 1.42, 0.2);
    g.add(body, cabin, wind, sign);

    for (const [wx, wz] of [[-0.88, 1.15], [0.88, 1.15], [-0.88, -1.15], [0.88, -1.15]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.28, wz);
      g.add(w);
    }
    disposables.push(bodyMat, roofMat, signMat, bodyGeo, cabinGeo, roofSignGeo);
  } else if (kind === 'bus') {
    // Classic Hong Kong Double-Decker Bus
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35, metalness: 0.2 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, metalness: 0.25 });
    const lowerGeo = new THREE.BoxGeometry(2.35, 1.7, 7.6);
    const upperGeo = new THREE.BoxGeometry(2.3, 1.55, 7.45);
    const stripeGeo = new THREE.BoxGeometry(2.38, 0.22, 7.62);
    const winGeo = new THREE.BoxGeometry(2.36, 0.65, 6.8);

    const lower = new THREE.Mesh(lowerGeo, bodyMat);
    lower.position.y = 1.15;
    const stripe = new THREE.Mesh(stripeGeo, goldMat);
    stripe.position.y = 1.98;
    const upper = new THREE.Mesh(upperGeo, goldMat);
    upper.position.y = 2.82;
    const winLow = new THREE.Mesh(winGeo, glassMat);
    winLow.position.y = 1.38;
    const winHigh = new THREE.Mesh(winGeo, glassMat);
    winHigh.position.y = 2.88;

    g.add(lower, stripe, upper, winLow, winHigh);
    for (const [wx, wz] of [[-1.16, 2.3], [1.16, 2.3], [-1.16, -2.2], [1.16, -2.2]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.32, wz);
      g.add(w);
    }
    disposables.push(bodyMat, goldMat, lowerGeo, upperGeo, stripeGeo, winGeo);
  } else {
    // Hong Kong Green-Roof Cream Minibus
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45 });
    const greenRoofMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 });
    const bodyGeo = new THREE.BoxGeometry(1.9, 1.25, 4.7);
    const roofGeo = new THREE.BoxGeometry(1.82, 0.32, 4.5);
    const winGeo = new THREE.BoxGeometry(1.93, 0.52, 4.1);

    const body = new THREE.Mesh(bodyGeo, creamMat);
    body.position.y = 0.88;
    const roof = new THREE.Mesh(roofGeo, greenRoofMat);
    roof.position.y = 1.66;
    const win = new THREE.Mesh(winGeo, glassMat);
    win.position.y = 1.15;
    g.add(body, roof, win);

    for (const [wx, wz] of [[-0.95, 1.45], [0.95, 1.45], [-0.95, -1.45], [0.95, -1.45]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.28, wz);
      g.add(w);
    }
    disposables.push(creamMat, greenRoofMat, bodyGeo, roofGeo, winGeo);
  }

  return g;
}

function createPedestrian(shirtHex: number, disposables: Array<{ dispose: () => void }>): THREE.Group {
  const g = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b49a, roughness: 0.65 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.18), pantsMat);
  legs.position.y = 0.36;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.52, 0.2), shirtMat);
  torso.position.y = 0.98;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), skinMat);
  head.position.y = 1.38;

  g.add(legs, torso, head);
  disposables.push(shirtMat, pantsMat, skinMat);
  return g;
}

export function buildHongKongArena(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): ArenaHandles {
  const disposables: Array<{ dispose: () => void }> = [];

  // Bright Hong Kong Daylight Sky & Matching Atmosphere
  const sky = new Sky();
  sky.scale.setScalar(4500);
  scene.add(sky);
  const skyUniforms = sky.material.uniforms;
  skyUniforms['turbidity'].value = 4.5;
  skyUniforms['rayleigh'].value = 1.65;
  skyUniforms['mieCoefficient'].value = 0.004;
  skyUniforms['mieDirectionalG'].value = 0.78;
  const sunVec = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 38); // 38° afternoon Hong Kong sun
  const theta = THREE.MathUtils.degToRad(152);
  sunVec.setFromSphericalCoords(1, phi, theta);
  skyUniforms['sunPosition'].value.copy(sunVec);

  scene.fog = new THREE.FogExp2(0xc4ddf0, 0.0052);

  // Daylight Warm Sunlight + Cool Sky/Street Hemisphere Fill
  const hemi = new THREE.HemisphereLight(0xc8e8ff, 0x4b5563, 1.15);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff7e6, 2.55);
  keyLight.position.set(16, 28, 14);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.72);
  fillLight.position.set(-16, 15, -18);
  scene.add(fillLight);

  // Surrounding Urban Sidewalk Base Plane
  const pavementGeo = new THREE.PlaneGeometry(180, 180);
  pavementGeo.rotateX(-Math.PI / 2);
  const pavementMat = new THREE.MeshStandardMaterial({
    color: 0xb6c2cf,
    roughness: 0.88,
    metalness: 0.04,
  });
  const pavement = new THREE.Mesh(pavementGeo, pavementMat);
  pavement.position.y = -0.04;
  pavement.receiveShadow = true;
  scene.add(pavement);
  disposables.push(pavementGeo, pavementMat);

  // Raised Pitch Compound Island (Granite Curb + Turf Apron)
  const curbGeo = new THREE.BoxGeometry(FIELD_WIDTH + 6.8, 0.14, FIELD_LENGTH + 7.2);
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });
  const curb = new THREE.Mesh(curbGeo, curbMat);
  curb.position.y = -0.06;
  curb.receiveShadow = true;
  scene.add(curb);
  disposables.push(curbGeo, curbMat);

  const trackGeo = new THREE.PlaneGeometry(FIELD_WIDTH + 6.0, FIELD_LENGTH + 6.4);
  trackGeo.rotateX(-Math.PI / 2);
  const trackMat = new THREE.MeshStandardMaterial({
    color: 0x166534,
    roughness: 0.88,
    metalness: 0.0,
  });
  const track = new THREE.Mesh(trackGeo, trackMat);
  track.position.y = 0.002;
  track.receiveShadow = true;
  scene.add(track);
  disposables.push(trackGeo, trackMat);

  // Official 16m x 20m Battle Pitch
  const pitchTex = createPitchTexture(maxAnisotropy);
  const pitchBump = createPitchBumpTexture();
  const pitchGeo = new THREE.PlaneGeometry(FIELD_WIDTH, FIELD_LENGTH);
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pitchTex,
    bumpMap: pitchBump,
    bumpScale: 0.015,
    roughness: 0.82,
    metalness: 0.0,
  });
  const pitch = new THREE.Mesh(pitchGeo, pitchMat);
  pitch.position.y = 0.022;
  pitch.receiveShadow = true;
  scene.add(pitch);
  disposables.push(pitchTex, pitchBump, pitchGeo, pitchMat);

  // REVERSED GOAL ORIENTATION: Both goal nets now extend OUTWARD behind their goal lines!
  // AI Goal at z = -10 extends back to z = -11.65 (facingSign = +1)
  const goalAI = createGoalGroup(1);
  goalAI.group.position.set(0, 0.02, -HALF_LENGTH);
  scene.add(goalAI.group);

  // Player Goal at z = +10 extends back to z = +11.65 (facingSign = -1)
  const goalPlayer = createGoalGroup(-1);
  goalPlayer.group.position.set(0, 0.02, HALF_LENGTH);
  scene.add(goalPlayer.group);

  // Perimeter Tournament Advertising Boards
  const boardTex = createPerimeterBoardTexture(maxAnisotropy);
  const boardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: boardTex,
    roughness: 0.55,
    metalness: 0.1,
  });
  const sideBoardGeo = new THREE.BoxGeometry(0.18, 0.72, FIELD_LENGTH + 4.4);
  const leftBoard = new THREE.Mesh(sideBoardGeo, boardMat);
  leftBoard.position.set(-HALF_WIDTH - 2.3, 0.36, 0);
  const rightBoard = new THREE.Mesh(sideBoardGeo, boardMat);
  rightBoard.position.set(HALF_WIDTH + 2.3, 0.36, 0);

  const endBoardGeo = new THREE.BoxGeometry(FIELD_WIDTH + 4.4, 0.72, 0.18);
  const farBoard = new THREE.Mesh(endBoardGeo, boardMat);
  farBoard.position.set(0, 0.36, -HALF_LENGTH - 2.6);
  scene.add(leftBoard, rightBoard, farBoard);
  disposables.push(boardTex, boardMat, sideBoardGeo, endBoardGeo);

  // Busy Hong Kong Surrounding Streets (Far Avenue + Left & Right Cross Streets)
  const roadTexH = createRoadTexture(maxAnisotropy);
  roadTexH.repeat.set(1, 10);
  const roadMatH = new THREE.MeshStandardMaterial({ color: 0xffffff, map: roadTexH, roughness: 0.85 });

  const farRoadGeo = new THREE.PlaneGeometry(7.2, 120);
  farRoadGeo.rotateX(-Math.PI / 2);
  farRoadGeo.rotateY(Math.PI / 2);
  const farRoad = new THREE.Mesh(farRoadGeo, roadMatH);
  farRoad.position.set(0, -0.02, -18.2);
  farRoad.receiveShadow = true;
  scene.add(farRoad);

  const roadTexV = createRoadTexture(maxAnisotropy);
  roadTexV.repeat.set(1, 8);
  const roadMatV = new THREE.MeshStandardMaterial({ color: 0xffffff, map: roadTexV, roughness: 0.85 });
  const sideRoadGeo = new THREE.PlaneGeometry(6.8, 110);
  sideRoadGeo.rotateX(-Math.PI / 2);

  const leftRoad = new THREE.Mesh(sideRoadGeo, roadMatV);
  leftRoad.position.set(-16.2, -0.022, 0);
  leftRoad.receiveShadow = true;

  const rightRoad = new THREE.Mesh(sideRoadGeo, roadMatV);
  rightRoad.position.set(16.2, -0.022, 0);
  rightRoad.receiveShadow = true;
  scene.add(leftRoad, rightRoad);

  // Zebra Crosswalks at corners
  const crossTex = createCrosswalkTexture(maxAnisotropy);
  const crossMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: crossTex, roughness: 0.82 });
  const crossGeo = new THREE.PlaneGeometry(3.2, 6.2);
  crossGeo.rotateX(-Math.PI / 2);
  for (const cx of [-9.5, 9.5]) {
    const cw = new THREE.Mesh(crossGeo, crossMat);
    cw.position.set(cx, -0.008, -18.2);
    scene.add(cw);
  }
  disposables.push(roadTexH, roadMatH, farRoadGeo, roadTexV, roadMatV, sideRoadGeo, crossTex, crossMat, crossGeo);

  // Hong Kong Green Pedestrian Street Railings along the pitch-sidewalk edge
  const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 });
  const railBarGeo = new THREE.BoxGeometry(20, 0.08, 0.08);
  const farRail = new THREE.Mesh(railBarGeo, railMat);
  farRail.position.set(0, 0.92, -14.1);
  scene.add(farRail);
  disposables.push(railMat, railBarGeo);

  // Hong Kong Daylight Tong Lau & Commercial High-Rises + Iconic Protruding Street Signboards
  const facades = [
    createDaylightFacadeTexture('#e2d9c8', '#b91c1c'),
    createDaylightFacadeTexture('#cbd5e1', '#0369a1'),
    createDaylightFacadeTexture('#d6d3d1', '#15803d'),
    createDaylightFacadeTexture('#fde68a', '#0f172a'),
  ];
  const facadeMats = facades.map((t) => new THREE.MeshStandardMaterial({ color: 0xffffff, map: t, roughness: 0.72 }));
  disposables.push(...facades, ...facadeMats);

  const signs = [
    createHKStreetSignTexture('波鞋街', 'SNEAKER ST', '#dc2626', '#fef08a', '#ffffff'),
    createHKStreetSignTexture('香港守門', 'HK 2027 CUP', '#0f172a', '#38bdf8', '#facc15'),
    createHKStreetSignTexture('茶餐廳', 'HK CAFE', '#15803d', '#ffffff', '#fde047'),
    createHKStreetSignTexture('旺角道', 'MONG KOK', '#1d4ed8', '#ffffff', '#f8fafc'),
  ];
  const signMats = signs.map((t) => new THREE.MeshStandardMaterial({ color: 0xffffff, map: t, roughness: 0.4 }));
  disposables.push(...signs, ...signMats);

  const awningColors = [0xdc2626, 0x0284c7, 0x16a34a, 0xd97706];
  const awningMats = awningColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }));
  disposables.push(...awningMats);

  const buildingSpecs: Array<{ x: number; z: number; w: number; d: number; h: number; face: number; sign?: number }> = [
    // Far Avenue Shopfront Row (across the busy street at z = -26)
    { x: -25, z: -26.5, w: 8.5, d: 8, h: 17, face: 0, sign: 0 },
    { x: -15, z: -26.5, w: 8.5, d: 8, h: 21, face: 1, sign: 1 },
    { x: -5, z: -26.8, w: 9.0, d: 8, h: 18, face: 2, sign: 2 },
    { x: 5.5, z: -26.5, w: 8.8, d: 8, h: 24, face: 3, sign: 3 },
    { x: 16, z: -26.5, w: 8.5, d: 8, h: 19, face: 0, sign: 0 },
    { x: 26, z: -26.5, w: 8.5, d: 8, h: 22, face: 1 },

    // Left Sidewalk Row (x = -24.5)
    { x: -24.5, z: -10, w: 8, d: 9, h: 18, face: 2, sign: 2 },
    { x: -24.5, z: 1, w: 8, d: 9, h: 22, face: 0, sign: 3 },
    { x: -24.5, z: 12, w: 8, d: 9, h: 16, face: 1 },

    // Right Sidewalk Row (x = +24.5)
    { x: 24.5, z: -10, w: 8, d: 9, h: 20, face: 3, sign: 1 },
    { x: 24.5, z: 1, w: 8, d: 9, h: 17, face: 1, sign: 0 },
    { x: 24.5, z: 12, w: 8, d: 9, h: 21, face: 2 },

    // Distant Kowloon / Central High-Rise Towers behind avenue
    { x: -20, z: -42, w: 10, d: 10, h: 36, face: 1 },
    { x: -6, z: -44, w: 11, d: 10, h: 42, face: 3 },
    { x: 9, z: -43, w: 10, d: 10, h: 39, face: 1 },
    { x: 24, z: -41, w: 10, d: 10, h: 33, face: 2 },
  ];

  const signGeo = new THREE.BoxGeometry(3.2, 1.5, 0.22);
  disposables.push(signGeo);

  for (let idx = 0; idx < buildingSpecs.length; idx++) {
    const b = buildingSpecs[idx];
    const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
    const mesh = new THREE.Mesh(geo, facadeMats[b.face % facadeMats.length]);
    mesh.position.set(b.x, b.h / 2 - 0.04, b.z);
    scene.add(mesh);
    disposables.push(geo);

    // Ground-floor colourful Hong Kong shop awning on front-row buildings
    if (b.z > -32) {
      const awningGeo = new THREE.BoxGeometry(b.w * 0.92, 0.25, 1.4);
      const awning = new THREE.Mesh(awningGeo, awningMats[idx % awningMats.length]);
      if (b.z < -22) {
        awning.position.set(b.x, 3.2, b.z + b.d / 2 + 0.65);
      } else if (b.x < -20) {
        awning.rotation.y = Math.PI / 2;
        awning.position.set(b.x + b.w / 2 + 0.65, 3.2, b.z);
      } else {
        awning.rotation.y = Math.PI / 2;
        awning.position.set(b.x - b.w / 2 - 0.65, 3.2, b.z);
      }
      scene.add(awning);
      disposables.push(awningGeo);
    }

    // Protruding Hong Kong street signboard
    if (typeof b.sign === 'number') {
      const sMesh = new THREE.Mesh(signGeo, signMats[b.sign % signMats.length]);
      if (b.z < -22) {
        sMesh.position.set(b.x, 5.4, b.z + b.d / 2 + 1.4);
      } else if (b.x < -20) {
        sMesh.rotation.y = Math.PI / 2;
        sMesh.position.set(b.x + b.w / 2 + 1.4, 5.4, b.z);
      } else {
        sMesh.rotation.y = Math.PI / 2;
        sMesh.position.set(b.x - b.w / 2 - 1.4, 5.4, b.z);
      }
      scene.add(sMesh);
    }
  }

  // Sunlit Green Hong Kong Hills (Lion Rock / Victoria Peak ridge in distant background)
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x3b6e4c, roughness: 0.95 });
  const hillSpecs: Array<[number, number, number, number]> = [
    [-35, -62, 28, 22],
    [0, -68, 36, 28],
    [36, -60, 30, 24],
  ];
  for (const [hx, hz, hr, hh] of hillSpecs) {
    const hGeo = new THREE.ConeGeometry(hr, hh, 7);
    const hill = new THREE.Mesh(hGeo, hillMat);
    hill.position.set(hx, hh / 2 - 2, hz);
    scene.add(hill);
    disposables.push(hGeo);
  }
  disposables.push(hillMat);

  // Street Banyan Trees lining the sidewalk
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.8 });
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 2.2, 8);
  const leafGeo = new THREE.SphereGeometry(1.35, 10, 8);
  for (const [tx, tz] of [[-12, -14.1], [12, -14.1], [-12.2, 6], [12.2, 6]]) {
    const t = new THREE.Mesh(trunkGeo, trunkMat);
    t.position.set(tx, 1.1, tz);
    const l = new THREE.Mesh(leafGeo, leafMat);
    l.position.set(tx, 2.8, tz);
    l.scale.set(1.15, 0.85, 1.15);
    scene.add(t, l);
  }
  disposables.push(trunkMat, leafMat, trunkGeo, leafGeo);

  // Busy Moving Hong Kong Street Traffic (Double-Decker Buses, Red Taxis, Minibuses, Pedestrians)
  const movers: StreetMover[] = [];

  const spawnVehicle = (
    kind: 'taxi' | 'bus' | 'minibus',
    axis: 'x' | 'z',
    dir: 1 | -1,
    laneCoord: number,
    startPos: number,
    speed: number,
  ) => {
    const v = createHKVehicle(kind, disposables);
    if (axis === 'x') {
      v.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      v.position.set(startPos, 0, laneCoord);
      movers.push({ group: v, axis: 'x', dir, speed, minBound: -44, maxBound: 44 });
    } else {
      v.rotation.y = dir === 1 ? 0 : Math.PI;
      v.position.set(laneCoord, 0, startPos);
      movers.push({ group: v, axis: 'z', dir, speed, minBound: -44, maxBound: 34 });
    }
    scene.add(v);
  };

  // Far Avenue two-way traffic (clearly visible across top of pitch!)
  spawnVehicle('bus', 'x', 1, -16.6, -18, 5.2);
  spawnVehicle('taxi', 'x', 1, -16.6, 8, 7.8);
  spawnVehicle('taxi', 'x', -1, -19.8, 22, 8.2);
  spawnVehicle('minibus', 'x', -1, -19.8, -6, 6.4);

  // Left & Right Street traffic
  spawnVehicle('taxi', 'z', 1, -14.6, -12, 7.2);
  spawnVehicle('minibus', 'z', -1, -17.8, 12, 6.2);
  spawnVehicle('bus', 'z', -1, 14.6, 8, 5.0);
  spawnVehicle('taxi', 'z', 1, 17.8, -14, 7.5);

  // Strolling Pedestrians on sidewalks & cheering spectators along far railing
  const pedColors = [0xf8fafc, 0xef4444, 0x3b82f6, 0xfacc15, 0x10b981, 0xf97316];
  for (let i = 0; i < 8; i++) {
    const ped = createPedestrian(pedColors[i % pedColors.length], disposables);
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    ped.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    ped.position.set(-18 + i * 5.2, 0, i < 4 ? -14.2 : -22.2);
    scene.add(ped);
    movers.push({
      group: ped,
      axis: 'x',
      dir,
      speed: 1.35 + (i % 3) * 0.25,
      minBound: -28,
      maxBound: 28,
    });
  }

  // Static Spectators watching from behind the far pitch rail
  for (const sx of [-5.2, -3.8, 3.4, 5.0, 6.4]) {
    const spec = createPedestrian(pedColors[Math.abs(Math.round(sx)) % pedColors.length], disposables);
    spec.position.set(sx, 0, -13.6);
    scene.add(spec);
  }

  // Referee at foot of the field (sideline z = 0)
  const shadowTex = createShadowDiscTexture();
  disposables.push(shadowTex);
  const ref = createRefereeModel(shadowTex);
  ref.root.position.set(-HALF_WIDTH - 0.85, 0.02, 0);
  ref.root.rotation.y = Math.PI / 2;
  scene.add(ref.root);

  const updateStreetLife = (dt: number, elapsedSec: number) => {
    for (let i = 0; i < movers.length; i++) {
      const m = movers[i];
      if (m.axis === 'x') {
        m.group.position.x += m.dir * m.speed * dt;
        if (m.dir === 1 && m.group.position.x > m.maxBound) m.group.position.x = m.minBound;
        if (m.dir === -1 && m.group.position.x < m.minBound) m.group.position.x = m.maxBound;
      } else {
        m.group.position.z += m.dir * m.speed * dt;
        if (m.dir === 1 && m.group.position.z > m.maxBound) m.group.position.z = m.minBound;
        if (m.dir === -1 && m.group.position.z < m.minBound) m.group.position.z = m.maxBound;
      }
      // Subtle pedestrian stride bob
      if (m.speed < 2.5) {
        m.group.position.y = Math.abs(Math.sin(elapsedSec * 7 + i)) * 0.04;
      }
    }
  };

  return {
    goalPlayer,
    goalAI,
    refereeArm: ref.rightArm,
    shadowTex,
    updateStreetLife,
    disposables,
  };
}
