import {
  DEPOT_CONTAINERS,
  DEPOT_DEPENDENCIES,
  DEPOT_SIZES,
  DEPOT_TONES,
} from './depotData.js';

const DOOR_ANGLE_LANDSCAPE = (122 * Math.PI) / 180;
const DOOR_ANGLE_PORTRAIT = (98 * Math.PI) / 180;
const CABLE_REST = 118;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function computeWordMetrics(vw, baseGap, measureCtx) {
  const refSize = 200;
  let measuredWidth = vw * 0.72;
  let fA = refSize * 0.85;
  let fD = refSize * 0.2;
  let aA = refSize * 0.72;

  if (measureCtx && typeof measureCtx.measureText === 'function') {
    measureCtx.font = `400 ${refSize}px "Akaya Kanadaka", system-ui, sans-serif`;
    const m = measureCtx.measureText('STOW DEPOT');
    if (m?.width > 0) measuredWidth = m.width;
    if (Number.isFinite(m?.fontBoundingBoxAscent)) fA = m.fontBoundingBoxAscent;
    if (Number.isFinite(m?.fontBoundingBoxDescent)) fD = m.fontBoundingBoxDescent;
    if (Number.isFinite(m?.actualBoundingBoxAscent)) aA = m.actualBoundingBoxAscent;
  }

  const fs = clamp(Math.round((vw * 0.94) * (refSize / Math.max(1, measuredWidth))), 28, 260);
  const scale = fs / refSize;
  const scaledFA = fA * scale;
  const scaledFD = fD * scale;
  const scaledAA = aA * scale;
  const wordBottom = Math.round(baseGap - ((fs - (scaledFA + scaledFD)) / 2 + scaledFD));

  return {
    fs,
    wordX: 0,
    wordBottom,
    capsHeight: Math.round(scaledAA),
  };
}
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
const easeInQuad = (t) => t * t;
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);

function makeCorrugationNormalMap(THREE) {
  const w = 64;
  const h = 4;
  const data = new Uint8Array(w * h * 4);
  for (let x = 0; x < w; x++) {
    const u = x / w;
    const nx = Math.cos(Math.PI * 2 * u) * 0.62;
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx));
    const r = Math.round((nx * 0.5 + 0.5) * 255);
    const g = 128;
    const b = Math.round((nz * 0.5 + 0.5) * 255);
    for (let y = 0; y < h; y++) {
      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeLabelTexture(THREE, lines, inkHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = inkHex;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const maxW = canvas.width * 0.82;
    const startX = canvas.width * 0.075;
    const lineRatio = lines.length === 1 ? 0.3 : 0.27;
    let fontSize = Math.round(canvas.height * lineRatio);

    while (fontSize > 32) {
      ctx.font = `400 ${fontSize}px "Akaya Kanadaka", system-ui, sans-serif`;
      const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
      if (widest <= maxW) break;
      fontSize -= 6;
    }

    const lineStep = fontSize * 0.9;
    const totalH = lineStep * (lines.length - 1);
    const startY = canvas.height / 2 - totalH / 2;

    lines.forEach((line, idx) => {
      ctx.fillText(line, startX, startY + idx * lineStep);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Mounts the Three.js container-crane shipping depot inside a bounded footer canvas.
 * Returns a controller handle or null when WebGL is unsupported.
 */
export async function mountDepotScene({
  stageEl,
  canvasEl,
  wordEl,
  getReducedMotion,
  onCardLayout,
  onSelectStart,
  onSelectComplete,
  onCloseComplete,
  onPillHiddenChange,
  onContextLost,
}) {
  let glCtx = null;
  try {
    glCtx =
      canvasEl.getContext('webgl2', { antialias: true, alpha: true }) ||
      canvasEl.getContext('webgl', { antialias: true, alpha: true });
  } catch {
    glCtx = null;
  }
  if (!glCtx) return null;

  const [THREE, { RoundedBoxGeometry }] = await Promise.all([
    import('three'),
    import('three/examples/jsm/geometries/RoundedBoxGeometry.js'),
  ]);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      context: glCtx,
      antialias: true,
      alpha: true,
    });
  } catch {
    return null;
  }

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');

  const isCompactDevice =
    stageEl.clientWidth < 768 ||
    Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const dpr = Math.min(window.devicePixelRatio || 1, isCompactDevice ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1440 / 900, 100, 16000);

  const ambient = new THREE.AmbientLight(0xffffff, 2.2);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd27a5e, 0.22);
  const keyLight = new THREE.DirectionalLight(0xfffaf4, 0.78);
  keyLight.castShadow = true;
  const shadowSize = isCompactDevice ? 1024 : 2048;
  keyLight.shadow.mapSize.set(shadowSize, shadowSize);
  keyLight.shadow.radius = 6;
  keyLight.shadow.bias = -0.0006;
  keyLight.shadow.normalBias = 0.6;

  const fillLight = new THREE.DirectionalLight(0xffe6d8, 0.35);
  scene.add(ambient, hemi, keyLight, keyLight.target, fillLight);

  const shadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(6000, 3000),
    new THREE.ShadowMaterial({ opacity: 0.22 })
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.set(720, -742, 0);
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  const baseNormalMap = makeCorrugationNormalMap(THREE);
  const insideMat = new THREE.MeshStandardMaterial({
    color: DEPOT_TONES.inside,
    roughness: 0.78,
    metalness: 0.04,
  });

  const cachedWallMats = new Map();
  const getWallMat = (colorHex, span, rotated = false) => {
    const key = `${colorHex}-${span}-${rotated ? 1 : 0}`;
    if (cachedWallMats.has(key)) return cachedWallMats.get(key);
    const nMap = baseNormalMap.clone();
    nMap.repeat.set(Math.max(1, Math.round(span / 10)), 1);
    if (rotated) nMap.rotation = Math.PI / 2;
    nMap.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.6,
      metalness: 0,
      normalMap: nMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
    });
    cachedWallMats.set(key, mat);
    return mat;
  };

  const lockRodMat = new THREE.MeshStandardMaterial({
    color: DEPOT_TONES.lockRods,
    roughness: 0.35,
    metalness: 0.2,
  });

  const containerObjects = new Map();
  const hitMeshes = [];

  for (const cfg of DEPOT_CONTAINERS) {
    const [L, H, D] = DEPOT_SIZES[cfg.size];
    const T = 4;
    const F = 7;
    const colorHex = DEPOT_TONES[cfg.tone];
    const inkHex = DEPOT_TONES[cfg.ink];
    const frameColor = new THREE.Color(colorHex).multiplyScalar(0.9);
    const frameMat = new THREE.MeshStandardMaterial({
      color: frameColor,
      roughness: 0.45,
      metalness: 0.05,
    });

    const group = new THREE.Group();
    const homePos = new THREE.Vector3(cfg.pos[0], -cfg.pos[1], cfg.pos[2]);
    const homeQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(cfg.rot[0], cfg.rot[1], cfg.rot[2], 'XYZ')
    );
    group.position.copy(homePos);
    group.quaternion.copy(homeQuat);

    const wallBack = new THREE.Mesh(
      new THREE.BoxGeometry(L, H, T),
      [insideMat, insideMat, insideMat, insideMat, insideMat, getWallMat(colorHex, L)]
    );
    wallBack.position.z = -D / 2 + T / 2;

    const wallRoof = new THREE.Mesh(
      new THREE.BoxGeometry(L, T, D),
      [insideMat, insideMat, getWallMat(colorHex, L, true), insideMat, insideMat, insideMat]
    );
    wallRoof.position.y = H / 2 - T / 2;

    const wallFloor = new THREE.Mesh(
      new THREE.BoxGeometry(L, T, D),
      [insideMat, insideMat, insideMat, getWallMat(colorHex, L, true), insideMat, insideMat]
    );
    wallFloor.position.y = -H / 2 + T / 2;

    const wallLeft = new THREE.Mesh(
      new THREE.BoxGeometry(T, H, D),
      [insideMat, getWallMat(colorHex, D), insideMat, insideMat, insideMat, insideMat]
    );
    wallLeft.position.x = -L / 2 + T / 2;

    const wallRight = new THREE.Mesh(
      new THREE.BoxGeometry(T, H, D),
      [getWallMat(colorHex, D), insideMat, insideMat, insideMat, insideMat, insideMat]
    );
    wallRight.position.x = L / 2 - T / 2;

    group.add(wallBack, wallRoof, wallFloor, wallLeft, wallRight);

    const addBar = (bw, bh, bd, px, py, pz) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), frameMat);
      bar.position.set(px, py, pz);
      group.add(bar);
    };

    const ox = L / 2 - F / 2 + 0.5;
    const oy = H / 2 - F / 2 + 0.5;
    const oz = D / 2 - F / 2 + 0.5;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) addBar(F, H + 1, F, sx * ox, 0, sz * oz);
      for (const sy of [-1, 1]) addBar(F, F, D + 1, sx * ox, sy * oy, 0);
    }
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) addBar(L + 1, F, F, 0, sy * oy, sz * oz);
    }

    const doorW = L / 2 - F;
    const doorH = H - 2 * F;
    const leftPivot = new THREE.Group();
    leftPivot.position.set(-(L / 2 - F), 0, D / 2 - F / 2);
    const rightPivot = new THREE.Group();
    rightPivot.position.set(L / 2 - F, 0, D / 2 - F / 2);

    const doorMatFront = getWallMat(colorHex, doorW);
    const leftDoor = new THREE.Mesh(
      new THREE.BoxGeometry(doorW, doorH, T),
      [insideMat, insideMat, insideMat, insideMat, doorMatFront, insideMat]
    );
    leftDoor.position.x = doorW / 2;

    const rightDoor = new THREE.Mesh(
      new THREE.BoxGeometry(doorW, doorH, T),
      [insideMat, insideMat, insideMat, insideMat, doorMatFront, insideMat]
    );
    rightDoor.position.x = -doorW / 2;

    const addLockRods = (doorMesh, dir) => {
      for (const frac of [0.32, 0.72]) {
        const rod = new THREE.Mesh(
          new THREE.CylinderGeometry(1.4, 1.4, doorH * 0.92, 8),
          lockRodMat
        );
        rod.position.set(dir * (doorW * (frac - 0.5)), 0, -T / 2 - 1.5);
        doorMesh.add(rod);
      }
    };
    addLockRods(leftDoor, 1);
    addLockRods(rightDoor, -1);

    leftPivot.add(leftDoor);
    rightPivot.add(rightDoor);
    group.add(leftPivot, rightPivot);

    const labelTex = makeLabelTexture(THREE, cfg.boxLines, inkHex);
    const labelMat = new THREE.MeshBasicMaterial({
      map: labelTex,
      transparent: true,
      opacity: 1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const labelMesh = new THREE.Mesh(new THREE.PlaneGeometry(L - 2 * F, H - 2 * F), labelMat);
    labelMesh.position.set(0, 0, D / 2 - F / 2 + T / 2 + 2.2);
    group.add(labelMesh);

    group.traverse((obj) => {
      if (obj.isMesh && obj !== labelMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      if (obj.isMesh) {
        obj.userData.containerId = cfg.id;
        hitMeshes.push(obj);
      }
    });

    scene.add(group);
    containerObjects.set(cfg.id, {
      cfg,
      L,
      H,
      D,
      T,
      F,
      group,
      homePos,
      homeQuat,
      basePos: homePos.clone(),
      baseQuat: homeQuat.clone(),
      leftPivot,
      rightPivot,
      labelMesh,
      labelMat,
    });
  }

  // Overhead gantry crane
  const steelMat = new THREE.MeshStandardMaterial({
    color: DEPOT_TONES.steel,
    roughness: 0.38,
    metalness: 0.1,
  });
  const boltMat = new THREE.MeshStandardMaterial({
    color: DEPOT_TONES.bolts,
    roughness: 0.45,
    metalness: 0.25,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: DEPOT_TONES.cable,
    roughness: 0.4,
    metalness: 0.2,
  });

  const rail = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 9000, 12), steelMat);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(720, 0, -10);
  scene.add(rail);

  const bolts = new THREE.InstancedMesh(new THREE.SphereGeometry(2.2, 8, 8), boltMat, 140);
  const boltDummy = new THREE.Object3D();
  for (let i = 0; i < 140; i++) {
    boltDummy.position.set(720 - 69.5 * 72 + i * 72, 0, -3.5);
    boltDummy.updateMatrix();
    bolts.setMatrixAt(i, boltDummy.matrix);
  }
  bolts.instanceMatrix.needsUpdate = true;
  scene.add(bolts);

  const trolley = new THREE.Group();
  const trolleyBody = new THREE.Mesh(new RoundedBoxGeometry(62, 30, 30, 3, 7), steelMat);
  const wheelGeo = new THREE.CylinderGeometry(6, 6, 8, 12);
  const wheelL = new THREE.Mesh(wheelGeo, steelMat);
  wheelL.rotation.x = Math.PI / 2;
  wheelL.position.set(-17, 6, -4);
  const wheelR = wheelL.clone();
  wheelR.position.x = 17;
  const trolleyHub = new THREE.Mesh(new RoundedBoxGeometry(22, 16, 20, 2, 4), steelMat);
  trolleyHub.position.y = -22;
  trolley.add(trolleyBody, wheelL, wheelR, trolleyHub);
  scene.add(trolley);

  const cable = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 1, 8), cableMat);
  scene.add(cable);

  const spreader = new THREE.Group();
  const spreaderPlate = new THREE.Mesh(new RoundedBoxGeometry(58, 22, 30, 3, 6), steelMat);
  const spreaderKnob = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 10, 12), steelMat);
  spreaderKnob.position.y = 14;
  const spreaderBar = new THREE.Mesh(new THREE.BoxGeometry(90, 6, 10), steelMat);
  spreaderBar.position.y = -11;
  spreader.add(spreaderPlate, spreaderKnob, spreaderBar);
  scene.add(spreader);

  const layoutState = {
    vw: 1440,
    vh: 900,
    k: 1,
    n: 1,
    tx: 0,
    ty: 0,
    railY: -73,
    isPortrait: false,
    worldCenter: new THREE.Vector3(720, -450, 0),
    trolleyX: 720,
    cableLen: CABLE_REST,
  };

  const toWorld = (sx, sy) =>
    new THREE.Vector3((sx - layoutState.tx) / layoutState.k, -(sy - layoutState.ty) / layoutState.k, 0);

  const updateCameraAndRail = () => {
    const rect = stageEl.getBoundingClientRect();
    const vw = Math.max(320, rect.width || stageEl.clientWidth || 1440);
    const vh = Math.max(480, rect.height || stageEl.clientHeight || 900);
    layoutState.vw = vw;
    layoutState.vh = vh;
    layoutState.isPortrait = vw / vh < 1.05;

    let k;
    let n;
    let tx;
    let ty;

    const baseGap = layoutState.isPortrait ? 34 * Math.min(1, Math.max(0.62, vw / 560)) : 35;
    const wordMetrics = computeWordMetrics(vw, baseGap, measureCtx);
    if (wordEl) {
      wordEl.style.setProperty('--wordFS', `${wordMetrics.fs}px`);
      wordEl.style.setProperty('--wordX', `${wordMetrics.wordX}px`);
      wordEl.style.setProperty('--wordB', `${wordMetrics.wordBottom}px`);
      stageEl.style.setProperty('--wordFS', `${wordMetrics.fs}px`);
      stageEl.style.setProperty('--wordX', `${wordMetrics.wordX}px`);
      stageEl.style.setProperty('--wordB', `${wordMetrics.wordBottom}px`);
    }

    if (!layoutState.isPortrait) {
      k = Math.min(vw / 1440, vh / 900);
      tx = (vw - 1440 * k) / 2;
      ty = vh - 900 * k;
      n = Math.max(0.62, k);
    } else {
      n = Math.min(1, Math.max(0.62, vw / 560));
      k = vw / 1130;
      tx = vw / 2 - 768 * k;
      const wordTop = vh - baseGap - wordMetrics.capsHeight;
      ty = wordTop - 716 * k;
    }

    layoutState.k = k;
    layoutState.n = n;
    layoutState.tx = tx;
    layoutState.ty = ty;

    const railScreenY = Math.max(73 * k, 73 * n);
    stageEl.style.setProperty('--k', String(k));
    stageEl.style.setProperty('--n', `${n}px`);
    stageEl.style.setProperty('--rail', `${railScreenY}px`);

    const c = toWorld(vw / 2, vh / 2);
    layoutState.worldCenter.copy(c);
    const D = vh / k / 2 / Math.tan((10 * Math.PI) / 180);
    const pitch = (8 * Math.PI) / 180;
    camera.aspect = vw / vh;
    camera.near = 0.3 * D;
    camera.far = 3 * D;
    camera.position.set(c.x, c.y + Math.sin(pitch) * D, Math.cos(pitch) * D);
    camera.lookAt(c.x, c.y, 0);
    camera.updateProjectionMatrix();

    layoutState.railY = toWorld(vw / 2, railScreenY).y;
    rail.position.set(c.x, layoutState.railY, -10);
    bolts.position.y = layoutState.railY;

    const span = Math.max(vw, vh) / k * 0.75;
    keyLight.position.set(c.x - 500, c.y + 1500, 1100);
    keyLight.target.position.copy(c);
    keyLight.shadow.camera.left = -span;
    keyLight.shadow.camera.right = span;
    keyLight.shadow.camera.top = span;
    keyLight.shadow.camera.bottom = -span;
    keyLight.shadow.camera.near = 200;
    keyLight.shadow.camera.far = 4500;
    keyLight.shadow.camera.updateProjectionMatrix();

    fillLight.position.set(c.x + 900, c.y + 200, 900);
    renderer.setSize(vw, vh, false);
  };

  const getHangTarget = (obj) => {
    const { vw, vh, k, isPortrait, railY, worldCenter } = layoutState;
    let fitW;
    let fitH;
    let hx;
    let hy;

    if (!isPortrait) {
      const bodyH = Math.max(218 * k, Math.min(170, vh * 0.42)) / k;
      fitH = bodyH;
      fitW = 2.5 * bodyH;
      hx = worldCenter.x;
      hy = railY - 48 * Math.min(1, bodyH / 218) - bodyH / 2;
    } else {
      const pileTopY = -360;
      const gap = Math.max(180, railY - 40 - (pileTopY + 30));
      fitW = (vw * (vw < 360 ? 0.93 : 0.86)) / k;
      fitH = Math.min(0.62 * fitW, gap * 0.8);
      hx = worldCenter.x;
      hy = (railY - 40 + (pileTopY + 40)) / 2;
    }

    const scale = Math.min(fitW / obj.L, fitH / obj.H);
    return { pos: new THREE.Vector3(hx, hy, 70), scale };
  };

  const getAttachWorld = (obj) => {
    const localTop = new THREE.Vector3(0, obj.H / 2 + 10, 0);
    return localTop.multiplyScalar(obj.group.scale.x).applyQuaternion(obj.group.quaternion).add(obj.group.position);
  };

  const projectOpenCard = (obj, target) => {
    const { vw, vh } = layoutState;
    const hw = obj.L / 2 - obj.F;
    const hh = obj.H / 2 - obj.F;
    const bz = -obj.D / 2 + obj.T;
    const corners = [
      new THREE.Vector3(-hw, -hh, bz),
      new THREE.Vector3(hw, -hh, bz),
      new THREE.Vector3(-hw, hh, bz),
      new THREE.Vector3(hw, hh, bz),
    ];

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const pt of corners) {
      pt.multiplyScalar(target.scale).add(target.pos).project(camera);
      const sx = (pt.x * 0.5 + 0.5) * vw;
      const sy = (-pt.y * 0.5 + 0.5) * vh;
      minX = Math.min(minX, sx);
      maxX = Math.max(maxX, sx);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy);
    }

    const width = Math.max(180, maxX - minX);
    const height = Math.max(100, maxY - minY);
    onCardLayout?.({
      left: minX,
      top: minY,
      width,
      height,
      c: Math.min(height / 200, width / 480),
      tight: height < 112,
    });
    onPillHiddenChange?.(minY < 160 && maxX > vw - 260);
  };

  const setShadows = (obj, enabled) => {
    obj.group.traverse((child) => {
      if (child.isMesh && child !== obj.labelMesh) {
        child.castShadow = enabled;
      }
    });
  };

  const applyDependencies = (id, progress) => {
    const deps = DEPOT_DEPENDENCIES[id];
    if (!deps) return;
    for (const dep of deps) {
      const target = containerObjects.get(dep.id);
      if (!target) continue;
      target.group.position.copy(target.homePos);
      target.group.position.y += dep.dy * progress;
      const targetEuler = new THREE.Euler(
        target.cfg.rot[0] + dep.rx * progress,
        target.cfg.rot[1],
        target.cfg.rot[2] + dep.rz * progress,
        'XYZ'
      );
      target.group.quaternion.setFromEuler(targetEuler);
    }
  };

  const syncCraneMeshes = () => {
    const yTop = layoutState.railY - 31;
    trolley.position.set(layoutState.trolleyX, layoutState.railY - 6, 6);
    cable.scale.set(1, Math.max(4, layoutState.cableLen), 1);
    cable.position.set(layoutState.trolleyX, yTop - layoutState.cableLen / 2, 6);
    spreader.position.set(layoutState.trolleyX, yTop - layoutState.cableLen - 12, 6);
  };

  // Animation state
  let activeId = null;
  let queuedId = null;
  let phase = 'idle';
  let phaseElapsed = 0;
  let phaseDuration = 0;
  let travelStartX = 720;
  let travelEndX = 720;
  let cableStartLen = CABLE_REST;
  let cableEndLen = CABLE_REST;
  let currentHang = null;
  let depBounced = false;

  let lastTime = performance.now();
  let rafId = 0;
  let alive = true;
  let isSceneVisible = true;

  const wakeRender = () => {
    if (!alive) return;
    lastTime = performance.now();
    if (!rafId && isSceneVisible) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  const startPhase = (nextPhase, durationSec) => {
    phase = nextPhase;
    phaseElapsed = 0;
    phaseDuration = getReducedMotion?.() ? 0 : durationSec;
    if (nextPhase !== 'idle') {
      wakeRender();
    }
  };

  const beginPick = (id) => {
    const obj = containerObjects.get(id);
    if (!obj) return;
    activeId = id;
    onSelectStart?.(id);
    currentHang = getHangTarget(obj);
    depBounced = false;
    travelStartX = layoutState.trolleyX;
    travelEndX = getAttachWorld(obj).x;
    const dist = Math.abs(travelEndX - travelStartX);
    startPhase('travel', 0.22 + dist / 2600);
  };

  const beginClose = () => {
    if (!activeId) return;
    onCardLayout?.(null);
    onPillHiddenChange?.(false);
    startPhase('closeDoors', 0.17);
  };

  const selectContainer = (id) => {
    if (phase === 'idle') {
      if (activeId === id) {
        beginClose();
      } else if (activeId) {
        queuedId = id;
        beginClose();
      } else {
        beginPick(id);
      }
      return;
    }

    if (activeId === id && (phase === 'openDoors' || phase === 'swing')) {
      queuedId = null;
      beginClose();
    } else {
      queuedId = id;
      if (phase === 'travel' || phase === 'lowerCable') {
        activeId = null;
        cableStartLen = layoutState.cableLen;
        startPhase('retract', 0.22);
      }
    }
  };

  const stepAnimation = (dt) => {
    if (phase === 'idle') return;
    const obj = activeId ? containerObjects.get(activeId) : null;
    phaseElapsed += dt;
    const t = phaseDuration <= 0 ? 1 : clamp(phaseElapsed / phaseDuration, 0, 1);

    if (phase === 'travel' && obj) {
      layoutState.trolleyX =
        travelStartX + (travelEndX - travelStartX) * easeInOutCubic(t);
      if (t >= 1) {
        const attach = getAttachWorld(obj);
        cableStartLen = layoutState.cableLen;
        cableEndLen = Math.max(20, layoutState.railY - 31 - attach.y - 12);
        startPhase('lowerCable', 0.36);
      }
    } else if (phase === 'lowerCable') {
      layoutState.cableLen =
        cableStartLen + (cableEndLen - cableStartLen) * easeOutQuad(t);
      if (t >= 1) startPhase('grabPause', 0.08);
    } else if (phase === 'grabPause' && obj) {
      if (t >= 1) {
        setShadows(obj, false);
        currentHang = getHangTarget(obj);
        startPhase('hoist', 0.55);
      }
    } else if (phase === 'hoist' && obj) {
      const e = easeOutQuad(t);
      obj.group.position.lerpVectors(obj.homePos, currentHang.pos, e);
      obj.group.quaternion.slerpQuaternions(obj.homeQuat, new THREE.Quaternion(), e);
      const s = 1 + (currentHang.scale - 1) * e;
      obj.group.scale.setScalar(s);

      const attach = getAttachWorld(obj);
      layoutState.trolleyX = attach.x;
      layoutState.cableLen = Math.max(16, layoutState.railY - 31 - attach.y - 12);

      if (phaseElapsed > 0.12) {
        const depT = phaseDuration <= 0 ? 1 : clamp((phaseElapsed - 0.12) / 0.38, 0, 1);
        const bounceT = phaseElapsed > 0.5 ? clamp((phaseElapsed - 0.5) / 0.18, 0, 1) : 0;
        const bounceOffset = Math.sin(Math.PI * bounceT) * (1 - bounceT) * 0.03;
        applyDependencies(obj.cfg.id, easeInQuad(depT) + bounceOffset);
      }

      if (t >= 1) {
        applyDependencies(obj.cfg.id, 1);
        projectOpenCard(obj, currentHang);
        onSelectComplete?.(obj.cfg.id);
        startPhase('openDoors', 0.42);
      }
    } else if (phase === 'openDoors' && obj) {
      const e = easeOutCubic(t);
      const angle = layoutState.isPortrait ? DOOR_ANGLE_PORTRAIT : DOOR_ANGLE_LANDSCAPE;
      obj.leftPivot.rotation.y = angle * e;
      obj.rightPivot.rotation.y = -angle * e;
      obj.labelMat.opacity = clamp(1 - 8 * e, 0, 1);
      obj.group.rotation.z = 0.03 * Math.sin(3 * Math.PI * e) * (1 - e);
      if (t >= 1) startPhase('idle', 0);
    } else if (phase === 'closeDoors' && obj) {
      const e = easeInQuad(t);
      const angle = layoutState.isPortrait ? DOOR_ANGLE_PORTRAIT : DOOR_ANGLE_LANDSCAPE;
      obj.leftPivot.rotation.y = angle * (1 - e);
      obj.rightPivot.rotation.y = -angle * (1 - e);
      obj.labelMat.opacity = clamp(e * 4, 0, 1);
      if (t >= 1) startPhase('closePause', 0.06);
    } else if (phase === 'closePause') {
      if (t >= 1) startPhase('lowerHome', 0.42);
    } else if (phase === 'lowerHome' && obj) {
      const e = easeInOutQuad(t);
      obj.group.position.lerpVectors(currentHang.pos, obj.homePos, e);
      obj.group.quaternion.slerpQuaternions(new THREE.Quaternion(), obj.homeQuat, e);
      const s = currentHang.scale + (1 - currentHang.scale) * e;
      obj.group.scale.setScalar(s);

      const attach = getAttachWorld(obj);
      layoutState.trolleyX = attach.x;
      layoutState.cableLen = Math.max(16, layoutState.railY - 31 - attach.y - 12);

      if (phaseElapsed > 0.24) {
        const upT = phaseDuration <= 0 ? 1 : clamp((phaseElapsed - 0.24) / 0.3, 0, 1);
        applyDependencies(obj.cfg.id, 1 - easeOutQuad(upT));
      }

      if (t >= 1) {
        applyDependencies(obj.cfg.id, 0);
        setShadows(obj, true);
        startPhase('landBounce', 0.2);
      }
    } else if (phase === 'landBounce' && obj) {
      const bounce = Math.sin(Math.PI * t) * (1 - t) * 5;
      obj.group.position.y = obj.homePos.y + bounce;
      if (t >= 1) {
        obj.group.position.copy(obj.homePos);
        cableStartLen = layoutState.cableLen;
        cableEndLen = CABLE_REST;
        activeId = null;
        startPhase('retract', 0.3);
      }
    } else if (phase === 'retract') {
      layoutState.cableLen = cableStartLen + (CABLE_REST - cableStartLen) * easeOutQuad(t);
      if (t >= 1) {
        layoutState.cableLen = CABLE_REST;
        phase = 'idle';
        if (queuedId) {
          const next = queuedId;
          queuedId = null;
          beginPick(next);
        } else {
          onCloseComplete?.();
        }
      }
    }
  };

  const renderFrame = (now) => {
    rafId = 0;
    if (!alive || !isSceneVisible) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    stepAnimation(dt);
    if (isSceneVisible) {
      syncCraneMeshes();
      renderer.render(scene, camera);
    }
    if (phase !== 'idle') {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  const pickHitId = (event) => {
    const rect = canvasEl.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    return hits[0]?.object?.userData?.containerId || null;
  };

  let wasOverWord = false;
  const onPointerMove = (event) => {
    const id = pickHitId(event);
    canvasEl.style.cursor = id ? 'pointer' : 'default';

    if (!id && !activeId && wordEl) {
      const rect = wordEl.getBoundingClientRect();
      const insideWord =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (insideWord && !wasOverWord) {
        wordEl
          .querySelector('.shuffle-parent')
          ?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
      }
      wasOverWord = insideWord;
    } else {
      wasOverWord = false;
    }
  };

  const onCanvasClick = (event) => {
    const id = pickHitId(event);
    if (id) selectContainer(id);
  };

  const onResize = () => {
    updateCameraAndRail();
    if (activeId && phase === 'idle') {
      const obj = containerObjects.get(activeId);
      if (obj) {
        currentHang = getHangTarget(obj);
        obj.group.position.copy(currentHang.pos);
        obj.group.scale.setScalar(currentHang.scale);
        const attach = getAttachWorld(obj);
        layoutState.trolleyX = attach.x;
        layoutState.cableLen = Math.max(16, layoutState.railY - 31 - attach.y - 12);
        projectOpenCard(obj, currentHang);
      }
    }
    if (isSceneVisible) {
      syncCraneMeshes();
      renderer.render(scene, camera);
    }
  };

  canvasEl.addEventListener('pointermove', onPointerMove, { passive: true });
  canvasEl.addEventListener('click', onCanvasClick);
  window.addEventListener('resize', onResize, { passive: true });

  const resizeObserver =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
  resizeObserver?.observe(stageEl);

  const visibilityObserver =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
          isSceneVisible = entries.some((entry) => entry.isIntersecting);
          if (isSceneVisible) {
            renderer.render(scene, camera);
            if (phase !== 'idle') {
              wakeRender();
            }
          } else if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        })
      : null;
  visibilityObserver?.observe(stageEl);

  const onCanvasContextLost = (event) => {
    event.preventDefault();
    alive = false;
    cancelAnimationFrame(rafId);
    rafId = 0;
    onContextLost?.();
  };
  canvasEl.addEventListener('webglcontextlost', onCanvasContextLost);

  updateCameraAndRail();
  syncCraneMeshes();
  renderer.render(scene, camera);

  return {
    selectContainer,
    closeActive: () => {
      if (activeId) beginClose();
    },
    dispose: () => {
      alive = false;
      cancelAnimationFrame(rafId);
      rafId = 0;
      resizeObserver?.disconnect();
      visibilityObserver?.disconnect();
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('click', onCanvasClick);
      canvasEl.removeEventListener('webglcontextlost', onCanvasContextLost);
      window.removeEventListener('resize', onResize);
      baseNormalMap.dispose();
      insideMat.dispose();
      lockRodMat.dispose();
      steelMat.dispose();
      boltMat.dispose();
      cableMat.dispose();
      cachedWallMats.forEach((mat) => {
        mat.normalMap?.dispose();
        mat.dispose();
      });
      containerObjects.forEach((item) => {
        item.labelMat.map?.dispose();
        item.labelMat.dispose();
      });
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
      });
      renderer.dispose();
    },
  };
}
