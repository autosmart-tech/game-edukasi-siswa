import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AvatarRig,
  createContactShadowTexture,
  createGateModel,
  createGuardianKiosk,
  createIslandBlock,
  createNameplateSprite,
  createSkyGradientTexture,
  createTrophyModel,
  createVoxelAvatar,
  createVoxelTree,
} from './voxelModels';
import { soundFx } from './soundEffects';
import type { RemotePlayerState } from '../services/mabarClient';

export interface PlatformBox {
  id: string;
  mesh: THREE.Object3D;
  x: number;
  y: number; // top surface Y
  z: number;
  width: number;
  height: number;
  depth: number;
  moving?: {
    axis: 'x' | 'z';
    origin: number;
    amplitude: number;
    speed: number;
    phase: number;
    prevPos: number;
    delta: number;
  };
  isCheckpoint?: boolean;
}

export interface CoinItem {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  baseY: number;
  phase: number;
}

export interface GateStation {
  index: number;
  kioskPos: THREE.Vector3;
  gateZ: number;
  gateY: number;
  gateGroup: THREE.Group;
  leftDoor: THREE.Mesh;
  rightDoor: THREE.Mesh;
  energyWall: THREE.Mesh;
  beaconGem: THREE.Mesh;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
  unlocked: boolean;
  openProgress: number; // 0 = closed, 1 = open
  cooldownUntil: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  rotSpeed: number;
}

export interface ObbyEngineCallbacks {
  onTriggerQuiz: (gateIndex: number) => void;
  onCollectCoin: (points: number) => void;
  onReachFinish: () => void;
  onFallRespawn: () => void;
  onStageProgress: (stageIndex: number) => void;
  onPlayerStateEmit?: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    anim: 'idle' | 'walk' | 'jump';
    stage: number;
  }) => void;
}

interface RemoteAvatarEntity {
  rig: AvatarRig;
  targetPos: THREE.Vector3;
  targetYaw: number;
  anim: 'idle' | 'walk' | 'jump';
  walkPhase: number;
}

const GRAVITY = -28;
const JUMP_VELOCITY = 11.6;
const MOVE_SPEED = 8.4;
const PLAYER_RADIUS = 0.44;
const PLAYER_HEIGHT = 2.25;

// Pre-allocated math helpers for zero GC in loop
const _moveDir = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _lookPoint = new THREE.Vector3();

export class ObbyEngine {
  private container: HTMLElement;
  private callbacks: ObbyEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private sunLight!: THREE.DirectionalLight;
  private clouds: THREE.Group[] = [];
  private oceanMesh!: THREE.Mesh;

  private avatar!: AvatarRig;
  private contactShadow!: THREE.Mesh;
  private playerPos = new THREE.Vector3(0, 0.2, 4.5);
  private playerVel = new THREE.Vector3(0, 0, 0);
  private playerYaw = 0; // 0 = facing -Z
  private onGround = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private knockbackTimer = 0;
  private wobbleTime = 0;
  private walkCycle = 0;
  private lastCheckpoint = new THREE.Vector3(0, 0.2, 4.5);
  private currentStage = 0;

  private platforms: PlatformBox[] = [];
  private coins: CoinItem[] = [];
  private gates: GateStation[] = [];
  private particles: Particle[] = [];
  private trophyGroup!: THREE.Group;
  private trophyPos = new THREE.Vector3(0, 4.0, -114.5);
  private finishTriggered = false;

  private worldGroup = new THREE.Group();
  private particleGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
  private maxAniso = 1;

  // Input state
  private keys: Record<string, boolean> = {};
  private virtualInput = { x: 0, y: 0 };
  private cameraYawOffset = 0;
  private isDraggingCam = false;
  private lastPointerX = 0;
  private camPosCurrent = new THREE.Vector3(0, 5.5, 13.5);
  private camLookCurrent = new THREE.Vector3(0, 1.4, 2.0);

  private active = false;
  private paused = false;
  private remoteGroup = new THREE.Group();
  private remoteAvatars = new Map<string, RemoteAvatarEntity>();
  private lastEmitTime = 0;

  constructor(container: HTMLElement, callbacks: ObbyEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = createSkyGradientTexture();
    this.scene.fog = new THREE.Fog(0xdbeafe, 42, 135);

    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.1, 220);
    this.camera.position.copy(this.camPosCurrent);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    this.setupLighting();
    this.setupEnvironmentScenery();
    this.scene.add(this.worldGroup);
    this.scene.add(this.remoteGroup);
    this.buildCourse(0x2563eb);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.clock.start();
    this.startLoop();
  }

  private setupLighting() {
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x86efac, 0.72);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    this.sunLight.position.set(18, 32, 16);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    rimLight.position.set(-16, 12, -30);
    this.scene.add(rimLight);
  }

  private setupEnvironmentScenery() {
    // Vast tropical sea far below the floating islands
    const oceanGeo = new THREE.PlaneGeometry(460, 460);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.25,
      metalness: 0.12,
    });
    this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    this.oceanMesh.rotation.x = -Math.PI / 2;
    this.oceanMesh.position.set(0, -12, -55);
    this.oceanMesh.receiveShadow = true;
    this.scene.add(this.oceanMesh);

    // Cheerful low-poly voxel clouds drifting in the sky
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
    const cloudPositions = [
      [-24, 15, -12],
      [28, 18, -26],
      [-30, 17, -52],
      [25, 20, -74],
      [-22, 19, -98],
      [26, 22, -118],
      [0, 21, -135],
    ];
    cloudPositions.forEach(([x, y, z], idx) => {
      const cGroup = new THREE.Group();
      const main = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.2, 4.2), cloudMat);
      const puffL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 3.4), cloudMat);
      puffL.position.set(-2.6, 0.7, 0.2);
      const puffR = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.6, 3.2), cloudMat);
      puffR.position.set(2.8, 0.5, -0.3);
      cGroup.add(main, puffL, puffR);
      cGroup.position.set(x, y, z);
      cGroup.userData.baseX = x;
      cGroup.userData.speed = 0.35 + (idx % 3) * 0.12;
      cGroup.userData.phase = idx * 1.3;
      this.clouds.push(cGroup);
      this.scene.add(cGroup);
    });
  }

  private clearCourse() {
    while (this.worldGroup.children.length > 0) {
      const child = this.worldGroup.children[0];
      this.worldGroup.remove(child);
    }
    this.platforms = [];
    this.coins = [];
    this.gates = [];
    this.particles = [];
  }

  private addStaticIsland(id: string, x: number, topY: number, z: number, w: number, h: number, d: number, isCheckpoint = false) {
    const island = createIslandBlock(w, h, d, this.maxAniso);
    island.position.set(x, topY, z);
    this.worldGroup.add(island);
    this.platforms.push({ id, mesh: island, x, y: topY, z, width: w, height: h, depth: d, isCheckpoint });
    return island;
  }

  private addBridgeOrPad(
    id: string,
    x: number,
    topY: number,
    z: number,
    w: number,
    h: number,
    d: number,
    colorHex: number,
    moving?: PlatformBox['moving']
  ) {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.6, metalness: 0.08 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    slab.position.y = -h / 2;
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    // Decorative side trim rail on static bridges
    if (!moving && d >= 6) {
      const postMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
      const railGeo = new THREE.BoxGeometry(0.16, 0.16, d - 0.3);
      const railL = new THREE.Mesh(railGeo, postMat);
      railL.position.set(-w / 2 + 0.14, 0.55, 0);
      const railR = new THREE.Mesh(railGeo, postMat);
      railR.position.set(w / 2 - 0.14, 0.55, 0);
      group.add(railL, railR);

      for (let pz = -d / 2 + 0.5; pz <= d / 2 - 0.5; pz += 2.2) {
        const postL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.65, 0.2), postMat);
        postL.position.set(-w / 2 + 0.14, 0.32, pz);
        const postR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.65, 0.2), postMat);
        postR.position.set(w / 2 - 0.14, 0.32, pz);
        group.add(postL, postR);
      }
    }

    group.position.set(x, topY, z);
    this.worldGroup.add(group);
    this.platforms.push({ id, mesh: group, x, y: topY, z, width: w, height: h, depth: d, moving });
    return group;
  }

  private addCoin(x: number, y: number, z: number, phase = 0) {
    const group = new THREE.Group();
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.85,
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16), coinMat);
    disc.rotation.x = Math.PI / 2;
    disc.castShadow = true;

    const innerStar = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.3, metalness: 0.7 })
    );
    group.add(disc, innerStar);
    group.position.set(x, y, z);
    this.worldGroup.add(group);

    this.coins.push({ mesh: group, x, y, z, collected: false, baseY: y, phase });
  }

  private addGateAndGuardian(
    index: number,
    gateX: number,
    topY: number,
    gateZ: number,
    kioskX: number,
    kioskZ: number,
    gateColor: number,
    isNpc: boolean
  ) {
    const gateModel = createGateModel(gateColor);
    gateModel.group.position.set(gateX, topY, gateZ);
    this.worldGroup.add(gateModel.group);

    const kiosk = createGuardianKiosk(gateColor, isNpc);
    kiosk.group.position.set(kioskX, topY, kioskZ);
    this.worldGroup.add(kiosk.group);

    this.gates.push({
      index,
      kioskPos: new THREE.Vector3(kioskX, topY, kioskZ),
      gateZ,
      gateY: topY,
      gateGroup: gateModel.group,
      leftDoor: gateModel.leftDoor,
      rightDoor: gateModel.rightDoor,
      energyWall: gateModel.energyWall,
      beaconGem: gateModel.beaconGem,
      crystal: kiosk.crystal,
      ring: kiosk.ring,
      unlocked: false,
      openProgress: 0,
      cooldownUntil: 0,
    });
  }

  private addDecorationsOnIsland(centerX: number, topY: number, centerZ: number, treeOffsets: [number, number, number][]) {
    const flowerColors = [0xf43f5e, 0xfbbf24, 0x38bdf8, 0xa855f7];
    treeOffsets.forEach(([ox, oz, scale], i) => {
      const tree = createVoxelTree(scale);
      tree.position.set(centerX + ox, topY, centerZ + oz);
      this.worldGroup.add(tree);

      // Small flower cluster near tree base
      const fMat = new THREE.MeshStandardMaterial({
        color: flowerColors[i % flowerColors.length],
        roughness: 0.6,
      });
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });
      for (let f = 0; f < 3; f++) {
        const fx = centerX + ox + (f - 1) * 0.65;
        const fz = centerZ + oz + (f % 2 === 0 ? 1.2 : -1.2);
        const stem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.08), stemMat);
        stem.position.set(fx, topY + 0.14, fz);
        const bloom = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.24), fMat);
        bloom.position.set(fx, topY + 0.32, fz);
        this.worldGroup.add(stem, bloom);
      }
    });
  }

  private buildCourse(gateColor: number) {
    this.clearCourse();

    // 1. Island 1 (Start & Gate 1)
    this.addStaticIsland('island-1', 0, 0, 0, 14, 1.8, 14, true);
    this.addDecorationsOnIsland(0, 0, 0, [
      [-5.2, 4.2, 1.05],
      [5.2, 3.8, 0.92],
      [-5.0, -2.2, 0.88],
    ]);
    this.addCoin(0, 1.05, 0.5, 0);
    this.addCoin(0, 1.05, -2.0, 0.6);
    this.addGateAndGuardian(0, 0, 0, -5.6, -2.2, -3.5, gateColor, false);

    // Bridge 1 -> Island 2
    this.addBridgeOrPad('bridge-1', 0, 0.1, -12.0, 3.8, 0.45, 10.2, 0xd97706);
    this.addCoin(0, 1.15, -9.5, 1.1);
    this.addCoin(0, 1.15, -12.0, 1.6);
    this.addCoin(0, 1.15, -14.5, 2.1);
    this.addBridgeOrPad('step-1b', 0, 0.35, -18.0, 4.2, 0.45, 2.4, 0xf59e0b);

    // 2. Island 2 (Pulau Jembatan & NPC 2)
    this.addStaticIsland('island-2', 0, 0.5, -25.5, 14, 1.8, 13, true);
    this.addDecorationsOnIsland(0, 0.5, -25.5, [
      [-5.3, 3.5, 1.0],
      [5.3, -2.5, 1.05],
    ]);
    this.addCoin(-2.2, 1.55, -23.5, 2.5);
    this.addGateAndGuardian(1, 0, 0.5, -30.5, 2.3, -28.2, gateColor, true);

    // Moving Obby Crossing 2 -> Island 3
    this.addBridgeOrPad('mov-1', 0, 0.8, -35.0, 4.4, 0.5, 3.6, 0x0ea5e9, {
      axis: 'x',
      origin: 0,
      amplitude: 2.3,
      speed: 1.45,
      phase: 0,
      prevPos: 0,
      delta: 0,
    });
    this.addCoin(0, 1.85, -35.0, 3.0);

    this.addBridgeOrPad('pad-mid-2', 0, 1.05, -40.0, 4.8, 0.5, 3.6, 0x10b981);
    this.addCoin(0, 2.1, -40.0, 3.5);

    this.addBridgeOrPad('mov-2', 0, 1.3, -45.0, 4.4, 0.5, 3.6, 0x0ea5e9, {
      axis: 'x',
      origin: 0,
      amplitude: 2.3,
      speed: 1.55,
      phase: Math.PI,
      prevPos: 0,
      delta: 0,
    });

    // 3. Island 3 (Pulau Taman Ilmu & Batu Kuis 3)
    this.addStaticIsland('island-3', 0, 1.5, -54.0, 15, 1.9, 14, true);
    this.addDecorationsOnIsland(0, 1.5, -54.0, [
      [-5.6, 4.0, 1.1],
      [5.5, 4.2, 0.95],
      [5.6, -3.5, 0.9],
    ]);
    this.addCoin(2.2, 2.55, -52.5, 4.0);
    this.addGateAndGuardian(2, 0, 1.5, -59.5, -2.3, -57.2, gateColor, false);

    // Rainbow Stepping Bridge 3 -> Island 4
    this.addBridgeOrPad('rainbow-1', -1.2, 1.8, -63.5, 4.2, 0.45, 3.0, 0xf43f5e);
    this.addCoin(-1.2, 2.85, -63.5, 4.3);

    this.addBridgeOrPad('rainbow-2', 1.2, 2.1, -67.5, 4.2, 0.45, 3.0, 0xfbbf24);
    this.addCoin(1.2, 3.15, -67.5, 4.7);

    this.addBridgeOrPad('rainbow-3', 0, 2.35, -71.5, 4.4, 0.45, 3.0, 0x22c55e);
    this.addCoin(0, 3.4, -71.5, 5.1);

    // 4. Island 4 (Pulau Tantangan & NPC 4)
    this.addStaticIsland('island-4', 0, 2.5, -80.0, 15, 1.9, 14, true);
    this.addDecorationsOnIsland(0, 2.5, -80.0, [
      [-5.6, 3.2, 1.05],
      [-5.4, -3.8, 0.95],
      [5.6, 3.5, 1.0],
    ]);
    this.addCoin(0, 3.55, -78.0, 5.5);
    this.addGateAndGuardian(3, 0, 2.5, -85.5, 2.3, -83.2, gateColor, true);

    // Bridge & Obby Pads 4 -> Island 5
    this.addBridgeOrPad('bridge-4', 0, 2.65, -91.5, 3.8, 0.45, 8.2, 0xd97706);
    this.addCoin(0, 3.7, -90.0, 5.9);
    this.addCoin(0, 3.7, -93.0, 6.2);

    this.addBridgeOrPad('step-5a', 0, 3.1, -97.2, 4.5, 0.45, 3.2, 0x6366f1);
    this.addCoin(0, 4.15, -97.2, 6.5);

    this.addBridgeOrPad('step-5b', 0, 3.55, -101.4, 4.5, 0.45, 3.2, 0x8b5cf6);

    // 5. Island 5 (Puncak Juara & Gate 5)
    this.addStaticIsland('island-5', 0, 4.0, -111.5, 17, 2.2, 17, true);
    this.addDecorationsOnIsland(0, 4.0, -111.5, [
      [-6.4, 5.2, 1.15],
      [6.4, 5.2, 1.15],
      [-6.4, -5.0, 1.05],
      [6.4, -5.0, 1.05],
    ]);
    this.addGateAndGuardian(4, 0, 4.0, -109.2, 0, -106.5, gateColor, false);

    // Finish Golden Trophy
    this.trophyGroup = createTrophyModel();
    this.trophyGroup.position.copy(this.trophyPos);
    this.worldGroup.add(this.trophyGroup);

    // Player Avatar + Contact Shadow
    this.avatar = createVoxelAvatar(gateColor);
    this.avatar.root.position.copy(this.playerPos);
    this.worldGroup.add(this.avatar.root);

    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      })
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.worldGroup.add(this.contactShadow);
  }

  public startCourse(accentColor: number) {
    this.buildCourse(accentColor);
    this.playerPos.set(0, 0.05, 4.5);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
    this.lastCheckpoint.set(0, 0.1, 4.5);
    this.currentStage = 0;
    this.onGround = true;
    this.knockbackTimer = 0;
    this.finishTriggered = false;
    this.paused = false;
    this.active = true;
    this.cameraYawOffset = 0;
    this.camPosCurrent.set(0, 5.5, 13.5);
    this.camLookCurrent.set(0, 1.5, 2.0);
    this.callbacks.onStageProgress(1);
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.keys = {};
      this.virtualInput.x = 0;
      this.virtualInput.y = 0;
    }
  }

  public resetToPreview() {
    this.active = false;
    this.paused = false;
    this.clearRemotePlayers();
    this.playerPos.set(0, 0.05, 4.5);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
  }

  public upsertRemotePlayer(peer: RemotePlayerState) {
    let entity = this.remoteAvatars.get(peer.id);
    if (!entity) {
      const rig = createVoxelAvatar(peer.color || 0x10b981);
      const badge = createNameplateSprite(`${peer.name}`);
      rig.root.add(badge);
      rig.root.position.set(peer.x, peer.y, peer.z);
      this.remoteGroup.add(rig.root);
      entity = {
        rig,
        targetPos: new THREE.Vector3(peer.x, peer.y, peer.z),
        targetYaw: peer.yaw,
        anim: peer.anim,
        walkPhase: 0,
      };
      this.remoteAvatars.set(peer.id, entity);
    } else {
      entity.targetPos.set(peer.x, peer.y, peer.z);
      entity.targetYaw = peer.yaw;
      entity.anim = peer.anim;
    }
  }

  public removeRemotePlayer(playerId: string) {
    const entity = this.remoteAvatars.get(playerId);
    if (!entity) return;
    this.remoteGroup.remove(entity.rig.root);
    this.remoteAvatars.delete(playerId);
  }

  public clearRemotePlayers() {
    for (const entity of this.remoteAvatars.values()) {
      this.remoteGroup.remove(entity.rig.root);
    }
    this.remoteAvatars.clear();
  }

  public setVirtualInput(x: number, y: number) {
    this.virtualInput.x = THREE.MathUtils.clamp(x, -1, 1);
    this.virtualInput.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public triggerJump() {
    if (!this.active || this.paused) return;
    this.jumpBufferTimer = 0.14;
  }

  public resolveGateQuiz(gateIndex: number, isCorrect: boolean) {
    const gate = this.gates[gateIndex];
    if (!gate) return;

    if (isCorrect) {
      gate.unlocked = true;
      soundFx.playCorrect();
      // Turn crystal emerald-gold & hide ring
      (gate.crystal.material as THREE.MeshStandardMaterial).color.setHex(0x22c55e);
      (gate.crystal.material as THREE.MeshStandardMaterial).emissive.setHex(0x16a34a);
      gate.ring.visible = false;

      // Update safe checkpoint right at the cleared gate
      this.lastCheckpoint.set(0, gate.gateY + 0.15, gate.gateZ - 0.8);
      this.currentStage = Math.max(this.currentStage, gateIndex + 1);
      this.callbacks.onStageProgress(Math.min(5, gateIndex + 2));

      // Spawn celebratory confetti particles!
      this.spawnParticles(
        new THREE.Vector3(0, gate.gateY + 2.2, gate.gateZ),
        [0x22c55e, 0xfacc15, 0x38bdf8, 0xf43f5e],
        28
      );
    } else {
      soundFx.playWrong();
      // Funny knockback backward (+Z) + cute hop & wobble
      this.knockbackTimer = 0.55;
      this.wobbleTime = 0.55;
      this.playerVel.set(0, 5.6, 7.2);
      this.onGround = false;
      gate.cooldownUntil = performance.now() + 900;

      this.spawnParticles(
        new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z),
        [0xef4444, 0xf97316, 0xfef08a],
        16
      );
    }
  }

  private spawnParticles(origin: THREE.Vector3, colors: number[], count: number) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        roughness: 0.4,
        metalness: 0.2,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(origin);
      this.worldGroup.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          3.5 + Math.random() * 6.5,
          (Math.random() - 0.5) * 9
        ),
        life: 0,
        maxLife: 0.9 + Math.random() * 0.5,
        rotSpeed: (Math.random() - 0.5) * 12,
      });
    }
  }

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    if (e.code === 'Space' && this.active && !this.paused) {
      e.preventDefault();
      this.triggerJump();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    if (!this.active || this.paused) return;
    this.isDraggingCam = true;
    this.lastPointerX = e.clientX;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCam) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.cameraYawOffset -= dx * 0.0055;
    this.cameraYawOffset = THREE.MathUtils.clamp(this.cameraYawOffset, -0.85, 0.85);
  };

  private onPointerUp = () => {
    this.isDraggingCam = false;
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private startLoop() {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const rawDelta = this.clock.getDelta();
      const dt = Math.min(rawDelta, 0.05);

      this.update(dt, this.clock.elapsedTime);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private update(dt: number, elapsed: number) {
    // Gently drift sky clouds
    for (const c of this.clouds) {
      const baseX = c.userData.baseX as number;
      const speed = c.userData.speed as number;
      const phase = c.userData.phase as number;
      c.position.x = baseX + Math.sin(elapsed * 0.15 * speed + phase) * 4.5;
    }

    // Animate spinning coins & beacons & trophy
    for (const coin of this.coins) {
      if (!coin.collected) {
        coin.mesh.rotation.y = elapsed * 2.6 + coin.phase;
        coin.mesh.position.y = coin.baseY + Math.sin(elapsed * 3.2 + coin.phase) * 0.16;
      }
    }

    if (this.trophyGroup) {
      this.trophyGroup.children[this.trophyGroup.children.length - 1].rotation.y = elapsed * 2.2;
      this.trophyGroup.children[this.trophyGroup.children.length - 1].position.y = 3.05 + Math.sin(elapsed * 3) * 0.14;
    }

    // Animate gate crystals and smooth door opening
    for (const gate of this.gates) {
      gate.crystal.rotation.y = elapsed * 2.1 + gate.index;
      gate.crystal.position.y = 2.65 + Math.sin(elapsed * 3 + gate.index) * 0.14;
      gate.beaconGem.rotation.y = -elapsed * 1.8;

      if (gate.unlocked && gate.openProgress < 1) {
        gate.openProgress = Math.min(1, gate.openProgress + dt * 2.6);
        const slide = THREE.MathUtils.smoothstep(gate.openProgress, 0, 1);
        gate.leftDoor.position.x = -1.32 - slide * 2.2;
        gate.rightDoor.position.x = 1.32 + slide * 2.2;
        gate.leftDoor.scale.x = Math.max(0.05, 1 - slide * 0.85);
        gate.rightDoor.scale.x = Math.max(0.05, 1 - slide * 0.85);
        const wallMat = gate.energyWall.material as THREE.MeshStandardMaterial;
        wallMat.opacity = 0.52 * (1 - slide);
        if (gate.openProgress >= 1) {
          gate.energyWall.visible = false;
          gate.leftDoor.visible = false;
          gate.rightDoor.visible = false;
        }
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.worldGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y += GRAVITY * 0.45 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotSpeed * dt;
      p.mesh.rotation.y += p.rotSpeed * dt;
      const s = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, s));
    }

    // Update moving platforms even when idle
    for (const plat of this.platforms) {
      if (plat.moving) {
        const m = plat.moving;
        const newPos = m.origin + Math.sin(elapsed * m.speed + m.phase) * m.amplitude;
        m.delta = newPos - m.prevPos;
        m.prevPos = newPos;
        if (m.axis === 'x') {
          plat.x = newPos;
          plat.mesh.position.x = newPos;
        } else {
          plat.z = newPos;
          plat.mesh.position.z = newPos;
        }
      }
    }

    if (!this.active) {
      // Gentle scenic orbit camera on Start Screen
      const previewAngle = elapsed * 0.22;
      this.camera.position.set(
        Math.sin(previewAngle) * 14,
        7.2 + Math.sin(elapsed * 0.4) * 0.6,
        2.5 + Math.cos(previewAngle) * 12
      );
      this.camera.lookAt(0, 1.5, -14);
      return;
    }

    if (!this.paused) {
      this.updatePlayerPhysics(dt);
      this.checkTriggersAndCollectibles();
    }

    this.updateRemotePlayers(dt, elapsed);
    this.updateAvatarVisuals(dt, elapsed);
    this.updateCameraAndSun(dt);

    if (this.callbacks.onPlayerStateEmit) {
      const now = performance.now();
      if (now - this.lastEmitTime >= 60) {
        this.lastEmitTime = now;
        const speed = Math.hypot(this.playerVel.x, this.playerVel.z);
        const anim: 'idle' | 'walk' | 'jump' = !this.onGround
          ? 'jump'
          : speed > 0.4
            ? 'walk'
            : 'idle';
        this.callbacks.onPlayerStateEmit({
          x: Number(this.playerPos.x.toFixed(2)),
          y: Number(this.playerPos.y.toFixed(2)),
          z: Number(this.playerPos.z.toFixed(2)),
          yaw: Number(this.playerYaw.toFixed(2)),
          anim,
          stage: Math.min(5, this.currentStage + 1),
        });
      }
    }
  }

  private updateRemotePlayers(dt: number, elapsed: number) {
    for (const entity of this.remoteAvatars.values()) {
      entity.rig.root.position.x = THREE.MathUtils.damp(entity.rig.root.position.x, entity.targetPos.x, 12, dt);
      entity.rig.root.position.y = THREE.MathUtils.damp(entity.rig.root.position.y, entity.targetPos.y, 12, dt);
      entity.rig.root.position.z = THREE.MathUtils.damp(entity.rig.root.position.z, entity.targetPos.z, 12, dt);

      let diff = entity.targetYaw - entity.rig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      entity.rig.root.rotation.y += diff * Math.min(1, dt * 12);

      if (entity.anim === 'jump') {
        entity.rig.leftArm.rotation.x = THREE.MathUtils.damp(entity.rig.leftArm.rotation.x, -2.0, 10, dt);
        entity.rig.rightArm.rotation.x = THREE.MathUtils.damp(entity.rig.rightArm.rotation.x, -2.0, 10, dt);
        entity.rig.leftLeg.rotation.x = THREE.MathUtils.damp(entity.rig.leftLeg.rotation.x, 0.4, 10, dt);
        entity.rig.rightLeg.rotation.x = THREE.MathUtils.damp(entity.rig.rightLeg.rotation.x, -0.35, 10, dt);
      } else if (entity.anim === 'walk') {
        entity.walkPhase += dt * 10;
        const swing = Math.sin(entity.walkPhase) * 0.7;
        entity.rig.leftLeg.rotation.x = swing;
        entity.rig.rightLeg.rotation.x = -swing;
        entity.rig.leftArm.rotation.x = -swing * 0.85;
        entity.rig.rightArm.rotation.x = swing * 0.85;
      } else {
        entity.rig.leftLeg.rotation.x = THREE.MathUtils.damp(entity.rig.leftLeg.rotation.x, 0, 10, dt);
        entity.rig.rightLeg.rotation.x = THREE.MathUtils.damp(entity.rig.rightLeg.rotation.x, 0, 10, dt);
        entity.rig.leftArm.rotation.x = THREE.MathUtils.damp(entity.rig.leftArm.rotation.x, Math.sin(elapsed * 2) * 0.06, 10, dt);
        entity.rig.rightArm.rotation.x = THREE.MathUtils.damp(entity.rig.rightArm.rotation.x, -Math.sin(elapsed * 2) * 0.06, 10, dt);
      }
    }
  }

  private updatePlayerPhysics(dt: number) {
    // Camera yaw adjustment keys Q / E
    if (this.keys['KeyQ']) this.cameraYawOffset = Math.min(0.85, this.cameraYawOffset + 1.5 * dt);
    if (this.keys['KeyE']) this.cameraYawOffset = Math.max(-0.85, this.cameraYawOffset - 1.5 * dt);

    // Input direction
    let ix = this.virtualInput.x;
    let iy = this.virtualInput.y;

    if (this.keys['KeyA'] || this.keys['ArrowLeft']) ix -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) ix += 1;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) iy -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) iy += 1;

    _moveDir.set(ix, 0, iy);
    if (_moveDir.lengthSq() > 1) _moveDir.normalize();

    // Rotate input by cameraYawOffset so controls feel aligned with third-person camera
    if (Math.abs(this.cameraYawOffset) > 0.001) {
      const cos = Math.cos(this.cameraYawOffset);
      const sin = Math.sin(this.cameraYawOffset);
      const rx = _moveDir.x * cos + _moveDir.z * sin;
      const rz = -_moveDir.x * sin + _moveDir.z * cos;
      _moveDir.set(rx, 0, rz);
    }

    if (this.knockbackTimer > 0) {
      this.knockbackTimer = Math.max(0, this.knockbackTimer - dt);
    } else {
      const targetVx = _moveDir.x * MOVE_SPEED;
      const targetVz = _moveDir.z * MOVE_SPEED;
      const accel = this.onGround ? 18 : 10;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, accel, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, accel, dt);

      if (_moveDir.lengthSq() > 0.02) {
        const targetYaw = Math.atan2(-_moveDir.x, -_moveDir.z);
        // Shortest angle interpolation
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * Math.min(1, dt * 14);
      }
    }

    // Coyote time & jump buffer
    if (this.onGround) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && this.knockbackTimer <= 0) {
      this.playerVel.y = JUMP_VELOCITY;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      soundFx.playJump();
    }

    // Gravity
    this.playerVel.y += GRAVITY * dt;

    // Proposed movement
    const prevY = this.playerPos.y;
    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    this.playerPos.y += this.playerVel.y * dt;

    // Locked gate barrier check (block moving past gateZ toward -Z)
    for (const gate of this.gates) {
      if (!gate.unlocked) {
        const nearGateX = Math.abs(this.playerPos.x) < 3.6;
        const nearGateY = this.playerPos.y >= gate.gateY - 0.5 && this.playerPos.y <= gate.gateY + 4.2;
        if (nearGateX && nearGateY && this.playerPos.z < gate.gateZ + 0.65 && this.playerPos.z > gate.gateZ - 1.0) {
          this.playerPos.z = gate.gateZ + 0.65;
          if (this.playerVel.z < 0) this.playerVel.z = 0;
          if (performance.now() > gate.cooldownUntil && this.knockbackTimer <= 0) {
            this.openQuizForGate(gate.index);
          }
        }
      }
    }

    // Platform collision & landing
    let landedPlatform: PlatformBox | null = null;
    let highestUnderFeet = -999;

    for (const plat of this.platforms) {
      const halfW = plat.width / 2 + PLAYER_RADIUS * 0.65;
      const halfD = plat.depth / 2 + PLAYER_RADIUS * 0.65;
      const withinXZ =
        this.playerPos.x >= plat.x - halfW &&
        this.playerPos.x <= plat.x + halfW &&
        this.playerPos.z >= plat.z - halfD &&
        this.playerPos.z <= plat.z + halfD;

      if (withinXZ) {
        if (prevY >= plat.y - 0.25 && this.playerPos.y <= plat.y + 0.08 && this.playerVel.y <= 0) {
          if (plat.y > highestUnderFeet) {
            highestUnderFeet = plat.y;
            landedPlatform = plat;
          }
        }
      }
    }

    if (landedPlatform) {
      this.playerPos.y = landedPlatform.y;
      this.playerVel.y = 0;
      this.onGround = true;

      if (landedPlatform.moving) {
        if (landedPlatform.moving.axis === 'x') {
          this.playerPos.x += landedPlatform.moving.delta;
        } else {
          this.playerPos.z += landedPlatform.moving.delta;
        }
      }

      if (landedPlatform.isCheckpoint) {
        // Save safe checkpoint near island center/entrance
        this.lastCheckpoint.set(landedPlatform.x, landedPlatform.y + 0.1, Math.min(landedPlatform.z + 3.2, this.lastCheckpoint.z));
      }
    } else {
      this.onGround = false;
    }

    // Fall into sea -> gentle respawn at lastCheckpoint
    if (this.playerPos.y < -8.5) {
      soundFx.playFall();
      this.playerPos.copy(this.lastCheckpoint);
      this.playerVel.set(0, 0, 0);
      this.onGround = true;
      this.callbacks.onFallRespawn();
    }
  }

  private openQuizForGate(gateIndex: number) {
    this.paused = true;
    this.keys = {};
    this.virtualInput.x = 0;
    this.virtualInput.y = 0;
    soundFx.playQuizOpen();
    this.callbacks.onTriggerQuiz(gateIndex);
  }

  private checkTriggersAndCollectibles() {
    // Coins
    for (const coin of this.coins) {
      if (coin.collected) continue;
      const dx = this.playerPos.x - coin.x;
      const dy = this.playerPos.y + 1.0 - coin.y;
      const dz = this.playerPos.z - coin.z;
      if (dx * dx + dy * dy + dz * dz < 1.35 * 1.35) {
        coin.collected = true;
        coin.mesh.visible = false;
        soundFx.playCoin();
        this.spawnParticles(new THREE.Vector3(coin.x, coin.y, coin.z), [0xfacc15, 0xfef08a], 10);
        this.callbacks.onCollectCoin(10);
      }
    }

    // Batu Kuis / NPC Penjaga proximity trigger
    const now = performance.now();
    for (const gate of this.gates) {
      if (gate.unlocked || now < gate.cooldownUntil || this.knockbackTimer > 0) continue;
      const dx = this.playerPos.x - gate.kioskPos.x;
      const dy = this.playerPos.y - gate.kioskPos.y;
      const dz = this.playerPos.z - gate.kioskPos.z;
      if (dx * dx + dz * dz < 1.85 * 1.85 && Math.abs(dy) < 2.2) {
        this.openQuizForGate(gate.index);
        break;
      }
    }

    // Golden Trophy Finish check (only after Gate 5 is unlocked)
    if (!this.finishTriggered && this.gates[4]?.unlocked) {
      const dx = this.playerPos.x - this.trophyPos.x;
      const dy = this.playerPos.y - this.trophyPos.y;
      const dz = this.playerPos.z - this.trophyPos.z;
      if (dx * dx + dz * dz < 2.4 * 2.4 && Math.abs(dy) < 2.5) {
        this.finishTriggered = true;
        soundFx.playVictory();
        this.spawnParticles(
          new THREE.Vector3(this.trophyPos.x, this.trophyPos.y + 2.4, this.trophyPos.z),
          [0xfacc15, 0x22c55e, 0x38bdf8, 0xf43f5e, 0xa855f7],
          48
        );
        this.callbacks.onReachFinish();
      }
    }
  }

  private updateAvatarVisuals(dt: number, elapsed: number) {
    this.avatar.root.position.copy(this.playerPos);
    this.avatar.root.rotation.y = this.playerYaw;

    // Funny wobble if recently knocked back
    if (this.wobbleTime > 0) {
      this.wobbleTime = Math.max(0, this.wobbleTime - dt);
      this.avatar.root.rotation.z = Math.sin(this.wobbleTime * 28) * 0.35;
      this.avatar.root.rotation.x = -0.25;
    } else {
      this.avatar.root.rotation.z = THREE.MathUtils.damp(this.avatar.root.rotation.z, 0, 12, dt);
      this.avatar.root.rotation.x = THREE.MathUtils.damp(this.avatar.root.rotation.x, 0, 12, dt);
    }

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (!this.onGround) {
      // Jump pose
      this.avatar.leftArm.rotation.x = THREE.MathUtils.damp(this.avatar.leftArm.rotation.x, -2.1, 12, dt);
      this.avatar.rightArm.rotation.x = THREE.MathUtils.damp(this.avatar.rightArm.rotation.x, -2.1, 12, dt);
      this.avatar.leftLeg.rotation.x = THREE.MathUtils.damp(this.avatar.leftLeg.rotation.x, 0.45, 12, dt);
      this.avatar.rightLeg.rotation.x = THREE.MathUtils.damp(this.avatar.rightLeg.rotation.x, -0.35, 12, dt);
    } else if (horizSpeed > 0.4) {
      this.walkCycle += dt * horizSpeed * 1.45;
      const swing = Math.sin(this.walkCycle) * 0.72;
      this.avatar.leftLeg.rotation.x = swing;
      this.avatar.rightLeg.rotation.x = -swing;
      this.avatar.leftArm.rotation.x = -swing * 0.85;
      this.avatar.rightArm.rotation.x = swing * 0.85;
      this.avatar.torso.position.y = 1.2 + Math.abs(Math.cos(this.walkCycle)) * 0.06;
    } else {
      // Idle breathing
      this.avatar.leftLeg.rotation.x = THREE.MathUtils.damp(this.avatar.leftLeg.rotation.x, 0, 10, dt);
      this.avatar.rightLeg.rotation.x = THREE.MathUtils.damp(this.avatar.rightLeg.rotation.x, 0, 10, dt);
      this.avatar.leftArm.rotation.x = THREE.MathUtils.damp(this.avatar.leftArm.rotation.x, Math.sin(elapsed * 2.2) * 0.06, 10, dt);
      this.avatar.rightArm.rotation.x = THREE.MathUtils.damp(this.avatar.rightArm.rotation.x, -Math.sin(elapsed * 2.2) * 0.06, 10, dt);
      this.avatar.torso.position.y = 1.2 + Math.sin(elapsed * 2.4) * 0.025;
    }

    // Contact shadow grounded directly on the highest platform directly beneath player
    let shadowY = -999;
    for (const plat of this.platforms) {
      const halfW = plat.width / 2;
      const halfD = plat.depth / 2;
      if (
        this.playerPos.x >= plat.x - halfW &&
        this.playerPos.x <= plat.x + halfW &&
        this.playerPos.z >= plat.z - halfD &&
        this.playerPos.z <= plat.z + halfD &&
        plat.y <= this.playerPos.y + 0.15
      ) {
        if (plat.y > shadowY) shadowY = plat.y;
      }
    }
    if (shadowY > -50) {
      this.contactShadow.visible = true;
      this.contactShadow.position.set(this.playerPos.x, shadowY + 0.02, this.playerPos.z);
      const heightDiff = Math.max(0, this.playerPos.y - shadowY);
      const scale = Math.max(0.45, 1 - heightDiff * 0.15);
      this.contactShadow.scale.setScalar(scale);
      (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.72 - heightDiff * 0.18);
    } else {
      this.contactShadow.visible = false;
    }

    // Keep player silhouette visually readable even if height is near PLAYER_HEIGHT
    void PLAYER_HEIGHT;
  }

  private updateCameraAndSun(dt: number) {
    const camDist = 8.4;
    const camHeight = 4.6;
    const sinY = Math.sin(this.cameraYawOffset);
    const cosY = Math.cos(this.cameraYawOffset);

    _camDesired.set(
      this.playerPos.x + sinY * camDist,
      this.playerPos.y + camHeight,
      this.playerPos.z + cosY * camDist
    );

    _lookPoint.set(
      this.playerPos.x - sinY * 1.5,
      this.playerPos.y + 1.45,
      this.playerPos.z - cosY * 1.5
    );

    this.camPosCurrent.x = THREE.MathUtils.damp(this.camPosCurrent.x, _camDesired.x, 7.5, dt);
    this.camPosCurrent.y = THREE.MathUtils.damp(this.camPosCurrent.y, _camDesired.y, 6.5, dt);
    this.camPosCurrent.z = THREE.MathUtils.damp(this.camPosCurrent.z, _camDesired.z, 7.5, dt);

    this.camLookCurrent.x = THREE.MathUtils.damp(this.camLookCurrent.x, _lookPoint.x, 10, dt);
    this.camLookCurrent.y = THREE.MathUtils.damp(this.camLookCurrent.y, _lookPoint.y, 10, dt);
    this.camLookCurrent.z = THREE.MathUtils.damp(this.camLookCurrent.z, _lookPoint.z, 10, dt);

    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);

    // Move directional shadow frustum with player so shadows stay crisp across all 5 islands
    this.sunLight.position.set(this.playerPos.x + 16, this.playerPos.y + 28, this.playerPos.z + 14);
    this.sunLight.target.position.copy(this.playerPos);
    this.sunLight.target.updateMatrixWorld();

    void _camTarget;
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
