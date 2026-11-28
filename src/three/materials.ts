import * as THREE from 'three';
import { ConcreteMode, ThemeMode } from '../data/wwtpData';

export interface MaterialLibrary {
  concreteWall: THREE.MeshStandardMaterial;
  concreteFrontWall: THREE.MeshStandardMaterial;
  concreteFloor: THREE.MeshStandardMaterial;
  concreteSlabTop: THREE.MeshStandardMaterial;
  concreteHouseWall: THREE.MeshStandardMaterial;
  concreteEdgeLine: THREE.LineBasicMaterial;
  trenchConcrete: THREE.MeshStandardMaterial;
  trenchSand: THREE.MeshStandardMaterial;
  gratingMetal: THREE.MeshStandardMaterial;
  inox304: THREE.MeshStandardMaterial;
  inoxMeshCage: THREE.MeshStandardMaterial;
  castIronPump: THREE.MeshStandardMaterial;
  pumpAccentBlue: THREE.MeshStandardMaterial;
  blowerBody: THREE.MeshStandardMaterial;
  blowerMotor: THREE.MeshStandardMaterial;
  frpFilterBlue: THREE.MeshStandardMaterial;
  frpScrubberGrey: THREE.MeshStandardMaterial;
  chemTankPE: THREE.MeshStandardMaterial;
  panelCabinet: THREE.MeshStandardMaterial;
  panelFrontFace: THREE.MeshStandardMaterial;
  pipeRaw: THREE.MeshStandardMaterial;
  pipeProcess: THREE.MeshStandardMaterial;
  pipeClean: THREE.MeshStandardMaterial;
  pipeAir: THREE.MeshStandardMaterial;
  pipeInoxHotAir: THREE.MeshStandardMaterial;
  pipeOdor: THREE.MeshStandardMaterial;
  pipeChem: THREE.MeshStandardMaterial;
  pipeElectrical: THREE.MeshStandardMaterial;
  valveRed: THREE.MeshStandardMaterial;
  diffuserRubber: THREE.MeshStandardMaterial;
  mbbrCarrier: THREE.MeshStandardMaterial;
  highlightBox: THREE.MeshBasicMaterial;
  groundApron: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  applyTheme: (theme: ThemeMode, concreteMode: ConcreteMode) => void;
  applyConcreteMode: (mode: ConcreteMode, theme: ThemeMode) => void;
  dispose: () => void;
}

function createConcreteTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c8cfd6';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle formwork seam lines and aggregate speckles
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 180 + Math.floor(Math.random() * 40);
    ctx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 5}, 0.25)`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(120, 130, 142, 0.22)';
  ctx.lineWidth = 1;
  for (let y = 0; y <= 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 512; x += 256) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createGratingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d3748';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#94a3b8';
  for (let x = 0; x < 256; x += 16) {
    ctx.fillRect(x, 0, 4, 256);
  }
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 256, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createInoxMeshTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createControlPanelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  // Powder-coated industrial cabinet door
  ctx.fillStyle = '#d8dee4';
  ctx.fillRect(0, 0, 512, 768);

  // Door bevel frame
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 476, 732);

  // Header nameplate
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(48, 44, 416, 48);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TỦ ĐIỆN ĐIỀU KHIỂN HTXLNT 52.8 M3', 256, 76);

  // 3 Phase Volt/Amp digital meters
  for (let i = 0; i < 3; i++) {
    const x = 60 + i * 136;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, 120, 112, 64);
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(['382V', '380V', '14.2A'][i], x + 56, 160);
  }

  // HMI SCADA Screen
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(60, 212, 392, 188);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(72, 224, 368, 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('TONA SCADA · QCVN 14:2025 COL-A', 84, 244);

  // Mini schematic bars on HMI
  const colors = ['#92400e', '#2563eb', '#0d9488', '#0284c7', '#06b6d4'];
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = colors[i];
    ctx.fillRect(84 + i * 70, 286, 52, 74);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '12px monospace';
    ctx.fillText(['T01', 'T02', 'T03', 'T04', 'T07'][i], 96 + i * 70, 378);
  }

  // Rows of status lamps and Auto/Off/Man selectors (matching Drawing 14!)
  const lampColors = ['#22c55e', '#22c55e', '#eab308', '#22c55e', '#22c55e', '#ef4444', '#22c55e', '#3b82f6'];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 8; col++) {
      const cx = 74 + col * 52;
      const cy = 445 + row * 62;
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fillStyle = row === 2 ? '#334155' : lampColors[(col + row * 3) % lampColors.length];
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // Ventilation louvers at bottom
  ctx.fillStyle = '#64748b';
  for (let y = 636; y < 712; y += 12) {
    ctx.fillRect(80, y, 352, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createMaterialLibrary(renderer: THREE.WebGLRenderer): MaterialLibrary {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const concreteTex = createConcreteTexture(maxAniso);
  const gratingTex = createGratingTexture(maxAniso);
  const inoxMeshTex = createInoxMeshTexture(maxAniso);
  const panelTex = createControlPanelTexture(maxAniso);

  const concreteWall = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    map: concreteTex,
    roughness: 0.85,
    metalness: 0.05,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const concreteFrontWall = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    map: concreteTex,
    roughness: 0.85,
    metalness: 0.05,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const concreteFloor = new THREE.MeshStandardMaterial({
    color: 0xb0bac5,
    map: concreteTex,
    roughness: 0.9,
    metalness: 0.04,
  });

  const concreteSlabTop = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    map: concreteTex,
    roughness: 0.82,
    metalness: 0.05,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const concreteHouseWall = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    map: concreteTex,
    roughness: 0.8,
    metalness: 0.04,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const concreteEdgeLine = new THREE.LineBasicMaterial({
    color: 0x475569,
    transparent: true,
    opacity: 0.55,
  });

  const trenchConcrete = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: concreteTex,
    roughness: 0.88,
    metalness: 0.06,
  });

  const trenchSand = new THREE.MeshStandardMaterial({
    color: 0xd6c39c,
    roughness: 0.96,
    metalness: 0.0,
  });

  const gratingMetal = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: gratingTex,
    roughness: 0.42,
    metalness: 0.72,
    transparent: true,
    opacity: 0.88,
  });

  const inox304 = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.24,
    metalness: 0.88,
  });

  const inoxMeshCage = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    map: inoxMeshTex,
    roughness: 0.32,
    metalness: 0.78,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    alphaTest: 0.15,
  });

  const castIronPump = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.52,
    metalness: 0.65,
  });

  const pumpAccentBlue = new THREE.MeshStandardMaterial({
    color: 0x0369a1,
    roughness: 0.35,
    metalness: 0.55,
  });

  const blowerBody = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.32,
    metalness: 0.62,
  });

  const blowerMotor = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.7,
  });

  const frpFilterBlue = new THREE.MeshStandardMaterial({
    color: 0x1d6fa5,
    roughness: 0.25,
    metalness: 0.18,
  });

  const frpScrubberGrey = new THREE.MeshStandardMaterial({
    color: 0xd1d8e0,
    roughness: 0.32,
    metalness: 0.12,
  });

  const chemTankPE = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.38,
    metalness: 0.05,
    transparent: true,
    opacity: 0.78,
  });

  const panelCabinet = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.4,
    metalness: 0.45,
  });

  const panelFrontFace = new THREE.MeshStandardMaterial({
    map: panelTex,
    roughness: 0.38,
    metalness: 0.2,
  });

  const pipeRaw = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.38,
    metalness: 0.15,
  });

  const pipeProcess = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    roughness: 0.32,
    metalness: 0.18,
  });

  const pipeClean = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    roughness: 0.28,
    metalness: 0.2,
  });

  const pipeAir = new THREE.MeshStandardMaterial({
    color: 0xec4899,
    roughness: 0.3,
    metalness: 0.2,
  });

  // High-contrast metallic gold-yellow for Inox 304 hot compressed air header (AB04) so it pops against concrete walls
  const pipeInoxHotAir = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.28,
    metalness: 0.45,
  });

  const pipeOdor = new THREE.MeshStandardMaterial({
    color: 0x9333ea,
    roughness: 0.35,
    metalness: 0.16,
  });

  const pipeChem = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    roughness: 0.32,
    metalness: 0.15,
  });

  const pipeElectrical = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.4,
    metalness: 0.12,
  });

  const valveRed = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.34,
    metalness: 0.45,
  });

  const diffuserRubber = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.85,
    metalness: 0.08,
  });

  const mbbrCarrier = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.48,
    metalness: 0.05,
  });

  const highlightBox = new THREE.MeshBasicMaterial({
    color: 0x0284c7,
    wireframe: true,
    transparent: true,
    opacity: 0.9,
  });

  const groundApron = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.92,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  const applyConcreteMode = (mode: ConcreteMode, theme: ThemeMode) => {
    const isDark = theme === 'dark-studio';
    if (mode === 'solid') {
      concreteWall.transparent = false;
      concreteWall.opacity = 1;
      concreteWall.depthWrite = true;
      concreteFrontWall.visible = true;
      concreteFrontWall.transparent = false;
      concreteFrontWall.opacity = 1;
      concreteFrontWall.depthWrite = true;
      concreteSlabTop.transparent = false;
      concreteSlabTop.opacity = 1;
      concreteSlabTop.depthWrite = true;
      concreteHouseWall.transparent = true;
      concreteHouseWall.opacity = 0.78;
      concreteEdgeLine.opacity = isDark ? 0.5 : 0.45;
    } else if (mode === 'cutaway') {
      concreteWall.transparent = false;
      concreteWall.opacity = 0.96;
      concreteWall.depthWrite = true;
      concreteFrontWall.visible = false;
      concreteSlabTop.transparent = true;
      concreteSlabTop.opacity = 0.22;
      concreteSlabTop.depthWrite = false;
      concreteHouseWall.transparent = true;
      concreteHouseWall.opacity = 0.26;
      concreteEdgeLine.opacity = isDark ? 0.65 : 0.6;
    } else {
      // xray
      concreteWall.transparent = true;
      concreteWall.opacity = isDark ? 0.26 : 0.34;
      concreteWall.depthWrite = false;
      concreteFrontWall.visible = true;
      concreteFrontWall.transparent = true;
      concreteFrontWall.opacity = isDark ? 0.16 : 0.22;
      concreteFrontWall.depthWrite = false;
      concreteSlabTop.transparent = true;
      concreteSlabTop.opacity = isDark ? 0.28 : 0.36;
      concreteSlabTop.depthWrite = false;
      concreteHouseWall.transparent = true;
      concreteHouseWall.opacity = isDark ? 0.22 : 0.28;
      concreteEdgeLine.opacity = isDark ? 0.58 : 0.55;
    }
    concreteWall.needsUpdate = true;
    concreteFrontWall.needsUpdate = true;
    concreteSlabTop.needsUpdate = true;
    concreteHouseWall.needsUpdate = true;
  };

  const applyTheme = (theme: ThemeMode, concreteMode: ConcreteMode) => {
    const isDark = theme === 'dark-studio';
    concreteWall.color.setHex(isDark ? 0x64748b : 0xcbd5e1);
    concreteFrontWall.color.setHex(isDark ? 0x64748b : 0xcbd5e1);
    concreteFloor.color.setHex(isDark ? 0x475569 : 0xb0bac5);
    concreteSlabTop.color.setHex(isDark ? 0x64748b : 0xdbe2ea);
    concreteHouseWall.color.setHex(isDark ? 0x475569 : 0xe2e8f0);
    concreteEdgeLine.color.setHex(isDark ? 0x94a3b8 : 0x475569);
    groundApron.color.setHex(isDark ? 0x111a28 : 0xe2e8f0);
    highlightBox.color.setHex(isDark ? 0x38bdf8 : 0x0284c7);

    // Subtle emissive boost on pipes in Dark Studio mode so P&ID lines pop cleanly
    const pipeEmissive = isDark ? 0.22 : 0.0;
    pipeRaw.emissive.setHex(0xb45309);
    pipeRaw.emissiveIntensity = pipeEmissive;
    pipeProcess.emissive.setHex(0x2563eb);
    pipeProcess.emissiveIntensity = pipeEmissive;
    pipeClean.emissive.setHex(0x06b6d4);
    pipeClean.emissiveIntensity = pipeEmissive;
    pipeAir.emissive.setHex(0xec4899);
    pipeAir.emissiveIntensity = pipeEmissive;
    pipeInoxHotAir.emissive.setHex(0xeab308);
    pipeInoxHotAir.emissiveIntensity = pipeEmissive;
    pipeOdor.emissive.setHex(0x9333ea);
    pipeOdor.emissiveIntensity = pipeEmissive;
    pipeChem.emissive.setHex(0x10b981);
    pipeChem.emissiveIntensity = pipeEmissive;
    pipeElectrical.emissive.setHex(0xdc2626);
    pipeElectrical.emissiveIntensity = pipeEmissive;

    applyConcreteMode(concreteMode, theme);
  };

  const textures = [concreteTex, gratingTex, inoxMeshTex, panelTex];

  const allMaterials: THREE.Material[] = [
    concreteWall,
    concreteFrontWall,
    concreteFloor,
    concreteSlabTop,
    concreteHouseWall,
    concreteEdgeLine,
    trenchConcrete,
    trenchSand,
    gratingMetal,
    inox304,
    inoxMeshCage,
    castIronPump,
    pumpAccentBlue,
    blowerBody,
    blowerMotor,
    frpFilterBlue,
    frpScrubberGrey,
    chemTankPE,
    panelCabinet,
    panelFrontFace,
    pipeRaw,
    pipeProcess,
    pipeClean,
    pipeAir,
    pipeInoxHotAir,
    pipeOdor,
    pipeChem,
    pipeElectrical,
    valveRed,
    diffuserRubber,
    mbbrCarrier,
    highlightBox,
    groundApron,
  ];

  return {
    concreteWall,
    concreteFrontWall,
    concreteFloor,
    concreteSlabTop,
    concreteHouseWall,
    concreteEdgeLine,
    trenchConcrete,
    trenchSand,
    gratingMetal,
    inox304,
    inoxMeshCage,
    castIronPump,
    pumpAccentBlue,
    blowerBody,
    blowerMotor,
    frpFilterBlue,
    frpScrubberGrey,
    chemTankPE,
    panelCabinet,
    panelFrontFace,
    pipeRaw,
    pipeProcess,
    pipeClean,
    pipeAir,
    pipeInoxHotAir,
    pipeOdor,
    pipeChem,
    pipeElectrical,
    valveRed,
    diffuserRubber,
    mbbrCarrier,
    highlightBox,
    groundApron,
    textures,
    applyTheme,
    applyConcreteMode,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
