import * as THREE from 'three';
import { CarSpec } from './types';
import { createContactShadowTexture, createShipLiveryTexture } from './textures';

export interface RaceCarMesh {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  airBrakeFlaps: [THREE.Mesh, THREE.Mesh];
  thrusterCones: [THREE.Mesh, THREE.Mesh];
  thrusterCoreMat: THREE.MeshBasicMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  glowStripMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
  dispose: () => void;
}

export function buildRaceCar(spec: CarSpec, _unusedShadowTexture?: THREE.Texture): RaceCarMesh {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const accentHex = spec.accentColor;
  const glowHex = spec.glowColor;

  const liveryTex = track(createShipLiveryTexture(spec.bodyColor, accentHex, spec.number));
  const hoverShadowTex = track(createContactShadowTexture(glowHex));

  // Sleek anodized metallic armor & clearcoat hull materials
  const hullMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.bodyColor),
      metalness: 0.72,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );

  const liveryMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: liveryTex,
      metalness: 0.55,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x10141f,
      metalness: 0.48,
      roughness: 0.46,
    }),
  );

  const metalFrameMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.wheelColor),
      metalness: 0.9,
      roughness: 0.2,
    }),
  );

  const canopyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x06101e,
      metalness: 0.25,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.9,
    }),
  );

  const glowStripMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentHex),
      emissive: new THREE.Color(glowHex),
      emissiveIntensity: 2.0,
      roughness: 0.18,
    }),
  );

  const brakeLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c1124,
      emissive: 0xff2a5f,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    }),
  );

  // Ship faces -Z (classic twin-prong anti-gravity racer silhouette!)
  // 1. Main central fuselage core (beveled side profile)
  const coreShape = new THREE.Shape();
  coreShape.moveTo(-1.3, 0.08);
  coreShape.lineTo(-0.5, 0.42);
  coreShape.lineTo(0.85, 0.52);
  coreShape.lineTo(2.15, 0.44);
  coreShape.lineTo(2.4, 0.18);
  coreShape.lineTo(2.15, -0.14);
  coreShape.lineTo(-0.7, -0.14);
  coreShape.closePath();

  const coreGeo = track(
    new THREE.ExtrudeGeometry(coreShape, {
      depth: 1.18,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.07,
      bevelSegments: 2,
    }),
  );
  coreGeo.rotateY(-Math.PI / 2);
  coreGeo.translate(0.59, 0.26, 0);
  const coreMesh = new THREE.Mesh(coreGeo, hullMat);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  bodyGroup.add(coreMesh);

  // 2. Top deck livery plate with ship number
  const deckGeo = track(new THREE.PlaneGeometry(1.12, 2.5));
  const deckMesh = new THREE.Mesh(deckGeo, liveryMat);
  deckMesh.rotation.x = -Math.PI / 2;
  deckMesh.position.set(0, 0.85, 0.35);
  bodyGroup.add(deckMesh);

  // 3. Twin split forward nose prongs (signature anti-gravity fighter silhouette)
  const prongShape = new THREE.Shape();
  prongShape.moveTo(0, 0);
  prongShape.lineTo(0.46, 0);
  prongShape.lineTo(0.28, -2.55);
  prongShape.lineTo(0.08, -2.75);
  prongShape.lineTo(-0.02, -2.2);
  prongShape.closePath();

  const prongGeo = track(
    new THREE.ExtrudeGeometry(prongShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
    }),
  );
  prongGeo.rotateX(Math.PI / 2);

  [-1, 1].forEach((side) => {
    const prong = new THREE.Mesh(prongGeo, hullMat);
    prong.position.set(side * 0.42, 0.52, -0.35);
    prong.scale.x = side;
    prong.castShadow = true;
    bodyGroup.add(prong);

    // Glowing leading-edge laser strip along each prong
    const edgeGeo = track(new THREE.BoxGeometry(0.06, 0.06, 2.05));
    const edge = new THREE.Mesh(edgeGeo, glowStripMat);
    edge.position.set(side * 0.64, 0.42, -1.68);
    edge.rotation.y = side * 0.08;
    bodyGroup.add(edge);
  });

  // Forward recessed intake stabilizer bridge connecting prongs
  const noseBridgeGeo = track(new THREE.BoxGeometry(0.95, 0.1, 0.36));
  const noseBridge = new THREE.Mesh(noseBridgeGeo, metalFrameMat);
  noseBridge.position.set(0, 0.36, -1.6);
  bodyGroup.add(noseBridge);

  // 4. Swept delta side wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -0.95);
  wingShape.lineTo(1.72, 0.72);
  wingShape.lineTo(1.78, 1.55);
  wingShape.lineTo(0.0, 1.48);
  wingShape.closePath();

  const wingGeo = track(
    new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 1,
    }),
  );
  wingGeo.rotateX(Math.PI / 2);

  const flapGeo = track(new THREE.BoxGeometry(0.75, 0.07, 0.46));
  const airBrakeFlaps: THREE.Mesh[] = [];

  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(wingGeo, hullMat);
    wing.position.set(side * 0.58, 0.46, 0.3);
    wing.scale.x = side;
    wing.rotation.z = side * -0.09;
    wing.castShadow = true;
    wing.receiveShadow = true;
    bodyGroup.add(wing);

    // Wing leading neon trim
    const trimGeo = track(new THREE.BoxGeometry(1.75, 0.055, 0.08));
    const trim = new THREE.Mesh(trimGeo, glowStripMat);
    trim.position.set(side * 1.42, 0.41, 0.25);
    trim.rotation.y = side * -0.75;
    trim.rotation.z = side * -0.09;
    bodyGroup.add(trim);

    // Upturned vertical stabilizer winglet
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.95, 0);
    finShape.lineTo(1.3, 0.72);
    finShape.lineTo(0.85, 0.78);
    finShape.closePath();
    const finGeo = track(
      new THREE.ExtrudeGeometry(finShape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 1,
      }),
    );
    finGeo.rotateY(-Math.PI / 2);
    const fin = new THREE.Mesh(finGeo, darkTrimMat);
    fin.position.set(side * 2.26, 0.26, 0.78);
    fin.rotation.z = side * -0.22;
    fin.castShadow = true;
    bodyGroup.add(fin);

    // Vertical wingtip neon stripe
    const finGlowGeo = track(new THREE.BoxGeometry(0.08, 0.56, 0.08));
    const finGlow = new THREE.Mesh(finGlowGeo, glowStripMat);
    finGlow.position.set(side * 2.34, 0.56, 1.88);
    finGlow.rotation.z = side * -0.22;
    bodyGroup.add(finGlow);

    // Articulated air-brake flap at rear of wing (pops up when drifting/braking!)
    const flap = new THREE.Mesh(flapGeo, brakeLightMat);
    flap.position.set(side * 1.32, 0.48, 1.72);
    flap.rotation.z = side * -0.08;
    bodyGroup.add(flap);
    airBrakeFlaps.push(flap);
  });

  // 5. Armored tinted cockpit canopy
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.12, 0.0);
  canopyShape.quadraticCurveTo(-0.48, 0.52, 0.22, 0.54);
  canopyShape.quadraticCurveTo(0.85, 0.48, 1.24, 0.0);
  canopyShape.closePath();

  const canopyGeo = track(
    new THREE.ExtrudeGeometry(canopyShape, {
      depth: 0.78,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.05,
      bevelSegments: 2,
    }),
  );
  canopyGeo.rotateY(-Math.PI / 2);
  canopyGeo.translate(0.39, 0.72, -0.05);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.castShadow = true;
  bodyGroup.add(canopy);

  // Subtle cockpit HUD frame rib
  const ribGeo = track(new THREE.BoxGeometry(0.07, 0.28, 0.5));
  const rib = new THREE.Mesh(ribGeo, metalFrameMat);
  rib.position.set(0, 1.12, -0.4);
  rib.rotation.x = 0.55;
  bodyGroup.add(rib);

  // 6. Dual Rear Ion Turbine Nacelles & Glowing Plasma Cores
  const nacelleGeo = track(new THREE.CylinderGeometry(0.34, 0.42, 1.85, 16));
  nacelleGeo.rotateX(Math.PI / 2);
  const ringGeo = track(new THREE.TorusGeometry(0.28, 0.05, 10, 20));
  const thrusterConeGeo = track(new THREE.ConeGeometry(0.25, 2.2, 14));
  thrusterConeGeo.rotateX(Math.PI / 2);
  thrusterConeGeo.translate(0, 0, 1.1);

  const thrusterCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(glowHex),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const innerCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    }),
  );

  const thrusterCones: THREE.Mesh[] = [];
  [-0.56, 0.56].forEach((x) => {
    const nacelle = new THREE.Mesh(nacelleGeo, darkTrimMat);
    nacelle.position.set(x, 0.46, 1.62);
    nacelle.castShadow = true;
    bodyGroup.add(nacelle);

    const ring = new THREE.Mesh(ringGeo, glowStripMat);
    ring.position.set(x, 0.46, 2.52);
    bodyGroup.add(ring);

    const core = new THREE.Mesh(track(new THREE.CircleGeometry(0.22, 14)), innerCoreMat);
    core.position.set(x, 0.46, 2.51);
    bodyGroup.add(core);

    const cone = new THREE.Mesh(thrusterConeGeo, thrusterCoreMat);
    cone.position.set(x, 0.46, 2.48);
    bodyGroup.add(cone);
    thrusterCones.push(cone);
  });

  // 7. Rear center brake pulse bar
  const rearBarGeo = track(new THREE.BoxGeometry(1.18, 0.08, 0.1));
  const rearBar = new THREE.Mesh(rearBarGeo, brakeLightMat);
  rearBar.position.set(0, 0.82, 2.15);
  bodyGroup.add(rearBar);

  // 8. Under-hull glowing anti-gravity repulsor pads (2 front, 1 wide rear)
  const padGeo = track(new THREE.RingGeometry(0.18, 0.34, 16));
  padGeo.rotateX(Math.PI / 2);
  const padMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  [
    [-0.55, 0.1, -1.2],
    [0.55, 0.1, -1.2],
    [0, 0.1, 1.35],
  ].forEach(([px, py, pz]) => {
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(px, py, pz);
    bodyGroup.add(pad);
  });

  // 9. Soft neon-rimmed hover shadow projected directly onto the deck below
  const shadowGeo = track(new THREE.PlaneGeometry(4.4, 6.2));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: hoverShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    }),
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.06, 0.1);
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    airBrakeFlaps: [airBrakeFlaps[0], airBrakeFlaps[1]],
    thrusterCones: [thrusterCones[0], thrusterCones[1]],
    thrusterCoreMat,
    brakeLightMat,
    glowStripMat,
    contactShadow,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
