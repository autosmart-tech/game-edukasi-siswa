import * as THREE from 'three';

function createStudCanvasTexture(baseHex: string, studHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle voxel brick grid + circular Roblox/Lego-style studs
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  ctx.lineWidth = 2;
  for (let x = 0; x < 128; x += 64) {
    for (let y = 0; y < 128; y += 64) {
      ctx.strokeRect(x, y, 64, 64);
      ctx.fillStyle = studHex;
      ctx.beginPath();
      ctx.arc(x + 32, y + 32, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(x + 30, y + 30, 12, Math.PI * 0.9, Math.PI * 1.8);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.18)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyGradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#38BDF8');
  grad.addColorStop(0.45, '#BAE6FD');
  grad.addColorStop(1, '#F0F9FF');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface AvatarRig {
  root: THREE.Group;
  head: THREE.Group;
  torso: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
}

export function createVoxelAvatar(accentColor = 0x2563eb): AvatarRig {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfcd34d, roughness: 0.65, metalness: 0.05 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55, metalness: 0.05 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6, metalness: 0.08 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.72, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.1 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.1 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5, metalness: 0.08 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75, metalness: 0.05 });

  // Legs (pivot at hip y = 0.75)
  const makeLeg = (xOffset: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xOffset, 0.75, 0);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.58, 0.38), pantsMat);
    upper.position.y = -0.29;
    upper.castShadow = true;
    legGroup.add(upper);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.46), shoeMat);
    shoe.position.set(0, -0.66, 0.04);
    shoe.castShadow = true;
    legGroup.add(shoe);

    return legGroup;
  };

  const leftLeg = makeLeg(-0.21);
  const rightLeg = makeLeg(0.21);
  root.add(leftLeg, rightLeg);

  // Torso + Adventure Backpack
  const torso = new THREE.Group();
  torso.position.set(0, 1.2, 0);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.9, 0.46), shirtMat);
  chest.castShadow = true;
  chest.receiveShadow = true;
  torso.add(chest);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.56, 0.48), vestMat);
  vest.position.y = 0.06;
  vest.castShadow = true;
  torso.add(vest);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.62, 0.24), packMat);
  backpack.position.set(0, 0.04, 0.33);
  backpack.castShadow = true;
  torso.add(backpack);

  const packLatch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.04), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.7 }));
  packLatch.position.set(0, 0.14, 0.46);
  torso.add(packLatch);

  root.add(torso);

  // Arms (pivot at shoulder y = 1.56)
  const makeArm = (xOffset: number) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(xOffset, 1.56, 0);

    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.32), shirtMat);
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;
    armGroup.add(sleeve);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), skinMat);
    hand.position.y = -0.54;
    hand.castShadow = true;
    armGroup.add(hand);

    return armGroup;
  };

  const leftArm = makeArm(-0.6);
  const rightArm = makeArm(0.6);
  root.add(leftArm, rightArm);

  // Head + Explorer Cap
  const head = new THREE.Group();
  head.position.set(0, 1.98, 0);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.72), skinMat);
  skull.castShadow = true;
  head.add(skull);

  // Eyes facing -Z (forward direction)
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.06), eyeMat);
  eyeL.position.set(-0.16, 0.04, -0.36);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.06), eyeMat);
  eyeR.position.set(0.16, 0.04, -0.36);
  const smile = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.05), eyeMat);
  smile.position.set(0, -0.15, -0.36);
  head.add(eyeL, eyeR, smile);

  // Cap dome & visor facing -Z
  const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 0.78), capMat);
  capCrown.position.y = 0.34;
  capCrown.castShadow = true;
  const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.08, 0.34), capMat);
  capVisor.position.set(0, 0.24, -0.44);
  capVisor.castShadow = true;
  const capBadge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.05), new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4, metalness: 0.3 }));
  capBadge.position.set(0, 0.35, -0.4);
  head.add(capCrown, capVisor, capBadge);

  root.add(head);

  return { root, head, torso, leftArm, rightArm, leftLeg, rightLeg };
}

export function createVoxelTree(scale = 1): THREE.Group {
  const group = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85, metalness: 0.02 });
  const leafDarkMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75, metalness: 0.02 });
  const leafBrightMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65, metalness: 0.02 });

  const rootBase = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.35, 0.85), trunkMat);
  rootBase.position.y = 0.175;
  rootBase.castShadow = true;
  rootBase.receiveShadow = true;

  const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.0, 0.55), trunkMat);
  trunk.position.y = 1.25;
  trunk.castShadow = true;
  trunk.receiveShadow = true;

  const canopy1 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 2.4), leafDarkMat);
  canopy1.position.y = 2.6;
  canopy1.castShadow = true;
  canopy1.receiveShadow = true;

  const canopy2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.0, 1.8), leafBrightMat);
  canopy2.position.y = 3.45;
  canopy2.castShadow = true;

  const canopy3 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 1.0), leafBrightMat);
  canopy3.position.y = 4.15;
  canopy3.castShadow = true;

  group.add(rootBase, trunk, canopy1, canopy2, canopy3);
  group.scale.setScalar(scale);
  return group;
}

export function createIslandBlock(width: number, height: number, depth: number, maxAniso: number): THREE.Group {
  const group = new THREE.Group();

  const grassTex = createStudCanvasTexture('#4ADE80', '#22C55E');
  grassTex.repeat.set(Math.max(1, Math.round(width / 2)), Math.max(1, Math.round(depth / 2)));
  grassTex.anisotropy = maxAniso;

  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.72,
    metalness: 0.02,
  });

  const dirtMat = new THREE.MeshStandardMaterial({
    color: 0xa16207,
    roughness: 0.9,
    metalness: 0.02,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.88,
    metalness: 0.05,
  });

  const turfHeight = 0.42;
  const dirtHeight = Math.max(0.6, height - turfHeight);

  // Top turf sits flush at y = 0 in local space (pivot at top surface!)
  const turf = new THREE.Mesh(new THREE.BoxGeometry(width, turfHeight, depth), grassMat);
  turf.position.y = -turfHeight / 2;
  turf.receiveShadow = true;
  turf.castShadow = true;

  const dirt = new THREE.Mesh(new THREE.BoxGeometry(width - 0.35, dirtHeight, depth - 0.35), dirtMat);
  dirt.position.y = -turfHeight - dirtHeight / 2;
  dirt.receiveShadow = true;

  const underRock = new THREE.Mesh(new THREE.BoxGeometry(width * 0.65, 0.85, depth * 0.65), rockMat);
  underRock.position.y = -turfHeight - dirtHeight - 0.42;

  group.add(turf, dirt, underRock);
  return group;
}

export function createGateModel(gateColor: number): {
  group: THREE.Group;
  leftDoor: THREE.Mesh;
  rightDoor: THREE.Mesh;
  energyWall: THREE.Mesh;
  beaconGem: THREE.Mesh;
} {
  const group = new THREE.Group();

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.15 });
  const trimMat = new THREE.MeshStandardMaterial({ color: gateColor, roughness: 0.3, metalness: 0.55 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.4 });
  const energyMat = new THREE.MeshStandardMaterial({
    color: gateColor,
    emissive: gateColor,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.52,
    roughness: 0.2,
    metalness: 0.2,
  });

  const pillarGeo = new THREE.BoxGeometry(0.9, 4.4, 0.9);
  const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
  leftPillar.position.set(-3.1, 2.2, 0);
  leftPillar.castShadow = true;
  leftPillar.receiveShadow = true;

  const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
  rightPillar.position.set(3.1, 2.2, 0);
  rightPillar.castShadow = true;
  rightPillar.receiveShadow = true;

  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.85, 1.1), trimMat);
  archBeam.position.set(0, 4.65, 0);
  archBeam.castShadow = true;

  const archCap = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 0.85), pillarMat);
  archCap.position.set(0, 5.25, 0);

  const beaconGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.4,
      roughness: 0.2,
      metalness: 0.8,
    })
  );
  beaconGem.position.set(0, 6.05, 0);

  const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.8, 0.36), doorMat);
  leftDoor.position.set(-1.32, 1.9, 0);
  leftDoor.castShadow = true;

  const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.8, 0.36), doorMat);
  rightDoor.position.set(1.32, 1.9, 0);
  rightDoor.castShadow = true;

  const energyWall = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.8, 0.16), energyMat);
  energyWall.position.set(0, 1.9, 0);

  group.add(leftPillar, rightPillar, archBeam, archCap, beaconGem, leftDoor, rightDoor, energyWall);

  return { group, leftDoor, rightDoor, energyWall, beaconGem };
}

export function createGuardianKiosk(accentColor: number, isNpc: boolean): {
  group: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
} {
  const group = new THREE.Group();

  const baseMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.15 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.35, metalness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.75 });

  // Ground halo ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.25, 24),
    new THREE.MeshBasicMaterial({ color: accentColor, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  group.add(ring);

  // Pedestal base
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.32, 1.4), baseMat);
  plinth.position.y = 0.16;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  if (isNpc) {
    // Friendly Voxel Guardian NPC Robot/Owl Scholar
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.9, 0.65), accentMat);
    body.position.y = 0.77;
    body.castShadow = true;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.62, 0.65), baseMat);
    head.position.y = 1.54;
    head.castShadow = true;

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.22, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.6, roughness: 0.2 })
    );
    visor.position.set(0, 1.56, 0.32);

    const gradCap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.92), goldMat);
    gradCap.position.y = 1.92;
    gradCap.castShadow = true;

    group.add(body, head, visor, gradCap);
  } else {
    // Carved Batu Kuis Runestone Totem
    const column = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.35, 0.9), baseMat);
    column.position.y = 1.0;
    column.castShadow = true;

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.24, 0.98), accentMat);
    band.position.y = 1.15;

    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 1.05), goldMat);
    cap.position.y = 1.76;
    cap.castShadow = true;

    group.add(column, band, cap);
  }

  // Floating rotating Quiz Crystal above
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.5,
      roughness: 0.2,
      metalness: 0.7,
    })
  );
  crystal.position.y = 2.65;
  crystal.castShadow = true;
  group.add(crystal);

  return { group, crystal, ring };
}

export function createTrophyModel(): THREE.Group {
  const group = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.1 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.25,
    roughness: 0.2,
    metalness: 0.88,
  });

  const podium1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 3.2), marbleMat);
  podium1.position.y = 0.225;
  podium1.receiveShadow = true;
  podium1.castShadow = true;

  const podium2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 2.1), goldMat);
  podium2.position.y = 0.675;
  podium2.receiveShadow = true;

  const cupStem = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.85, 0.45), goldMat);
  cupStem.position.y = 1.32;
  cupStem.castShadow = true;

  const cupBowl = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.95, 1.25), goldMat);
  cupBowl.position.y = 2.15;
  cupBowl.castShadow = true;

  const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 0.28), goldMat);
  handleL.position.set(-0.78, 2.18, 0);
  const handleR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 0.28), goldMat);
  handleR.position.set(0.78, 2.18, 0);

  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), goldMat);
  star.position.y = 3.05;

  group.add(podium1, podium2, cupStem, cupBowl, handleL, handleR, star);
  return group;
}

export function createNameplateSprite(label: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.beginPath();
  ctx.roundRect(12, 10, 296, 52, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 20), 160, 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, 0.54, 1);
  sprite.position.set(0, 2.85, 0);
  return sprite;
}

