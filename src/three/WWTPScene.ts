import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAMERA_PRESETS,
  ConcreteMode,
  EQUIPMENT_ITEMS,
  TANKS,
  ThemeMode,
  getEntityInfo,
} from '../data/wwtpData';
import {
  ANNOTATION_CATEGORIES,
  AnnotationCategory,
  FieldAnnotation,
} from '../types/annotations';
import { DistanceMeasurement, MeasurementPoint } from '../types/measurements';
import {
  ApprovedSleeveItem,
  ClashIssue,
  ClashScanSummary,
  ProjectedClash,
} from '../types/clashes';
import { buildEquipment } from './buildEquipment';
import { buildNightLighting, NightLightingResult } from './buildNightLighting';
import { buildPipingAndSim } from './buildPipingAndSim';
import { buildProjectInlet, ProjectInletResult } from './buildProjectInlet';
import { buildProjectOutlet, ProjectOutletResult } from './buildProjectOutlet';
import { buildTanks } from './buildTanks';
import { runPipeConcreteClashDetection } from './clashDetection';
import { createMaterialLibrary } from './materials';
import { detectZoneLabelFromCoords } from '../utils/zoneDetector';

export interface LayerVisibility {
  coverSlab: boolean;
  trenchGrating: boolean;
  concrete: boolean;
  controlHouse: boolean;
  piping: boolean;
  equipment: boolean;
  waterAndSim: boolean;
  labels: boolean;
  annotations: boolean;
  measurements: boolean;
}

export interface ExplodeSegments {
  tank: boolean;
  equipment: boolean;
  piping: boolean;
}

export interface ProjectedLabel {
  id: string;
  code: string;
  subLabel: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface ProjectedPin {
  id: string;
  index: number;
  title: string;
  category: AnnotationCategory;
  resolved: boolean;
  x: number;
  y: number;
  visible: boolean;
}

export interface ProjectedMeasurement {
  id: string;
  index: number;
  distanceM: number;
  x: number;
  y: number;
  visible: boolean;
}

export interface ProjectedLiveMeasure {
  distanceM: number;
  horizDistM: number;
  dyM: number;
  x: number;
  y: number;
  visible: boolean;
}

export interface ProjectedT02Telemetry {
  x: number;
  y: number;
  visible: boolean;
  inflowM3h: number;
  outflowM3h: number;
  waterLevelM: number;
  volumeM3: number;
  simSpeed: number;
  simPlaying: boolean;
  accumulating: boolean;
}

export interface ProjectedPinHover {
  x: number;
  y: number;
  visible: boolean;
  zoneLabel: string;
  elevationY: number;
}

export interface PerformanceStats {
  fps: number;
  frameTimeMs: number;
  triangles: number;
  drawCalls: number;
  points: number;
  lines: number;
  geometries: number;
  textures: number;
  pixelRatio: number;
  rendererType: 'GPU WebGL2' | 'Software WebGL';
  jsHeapUsedMb: number | null;
  jsHeapLimitMb: number | null;
  fpsHistory: number[];
}

export interface WWTPSceneCallbacks {
  onSelectEntity: (id: string | null) => void;
  onHoverEntity: (id: string | null) => void;
  onLabelsProject: (labels: ProjectedLabel[]) => void;
  onPinsProject: (pins: ProjectedPin[]) => void;
  onPinHoverProject?: (hover: ProjectedPinHover | null) => void;
  onPlacePinAt: (position: [number, number, number], zoneLabel: string) => void;
  onSelectPin: (id: string) => void;
  onMeasurePickPoint: (position: [number, number, number], zoneLabel: string) => void;
  onSelectMeasurement: (id: string) => void;
  onMeasurementsProject: (items: ProjectedMeasurement[]) => void;
  onLiveMeasureProject: (live: ProjectedLiveMeasure | null) => void;
  onT02TelemetryProject?: (telemetry: ProjectedT02Telemetry) => void;
  onClashReport?: (summary: ClashScanSummary) => void;
  onClashesProject?: (clashes: ProjectedClash[]) => void;
  onSelectClash?: (clashId: string) => void;
  onPerfStats?: (stats: PerformanceStats) => void;
  onWebGLError?: (msg: string) => void;
}

export class WWTPSceneController {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private isSoftwareGl = false;

  private mats!: ReturnType<typeof createMaterialLibrary>;
  private tanks!: ReturnType<typeof buildTanks>;
  private equip!: ReturnType<typeof buildEquipment>;
  private piping!: ReturnType<typeof buildPipingAndSim>;
  private projectInlet!: ProjectInletResult;
  private projectOutlet!: ProjectOutletResult;
  private nightLighting!: NightLightingResult;

  private gridHelper!: THREE.GridHelper;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private envTexture: THREE.Texture | null = null;

  private callbacks: WWTPSceneCallbacks;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  // Dynamic state driven from React without recreating WebGL
  private theme: ThemeMode = 'light-bim';
  private concreteMode: ConcreteMode = 'xray';
  private simPlaying = true;
  private simSpeed = 1.0;
  private simElapsed = 0;
  private simActiveFactor = 1.0;
  private aerationBoost = false;
  private aerationBoostFactor = 0.0;
  private aeroPhaseElapsed = 0;
  private targetExplode = 0;
  private currentExplode = 0;
  private autoExplodeEnabled = true;
  private explodeSegments: ExplodeSegments = { tank: true, equipment: true, piping: true };
  private autoExplodeCollapsed = false;
  private autoExplodeActiveTank: (typeof TANKS)[number] | null = null;
  private autoExplodeTimer = 0;
  private currentExplodeTank = 0;
  private currentExplodePiping = 0;
  private currentExplodeEquip = 0;
  private explodeGuideLines!: THREE.LineSegments;
  private explodeGuidePositions = new Float32Array(24);
  private selectedId: string | null = null;
  private hoveredId: string | null = null;
  private labelsEnabled = true;
  private annotationsEnabled = true;
  private measurementsEnabled = true;
  private pinPlacementMode = false;
  private measureMode = false;
  private autoRotateEnabled = false;
  private t02WaterEnabled = true;
  private t02InflowM3h = 3.41;
  private t02OutflowM3h = 2.2;
  private t02WaterLevelM = 3.0;
  private t02VolumeM3 = 27.26;
  private t02Accumulating = true;

  // Lightweight browser/WebGL performance monitor state (throttled 500ms when open)
  private perfMonitorEnabled = false;
  private perfFrameCount = 0;
  private perfLastSampleTime = performance.now();
  private perfFpsHistory: number[] = [];

  // 3D Field Annotations (Pin beacons, hover preview ghost, pending pin marker)
  private annotationsGroup!: THREE.Group;
  private hoverGhostPin!: THREE.Group;
  private pendingPinMarker!: THREE.Group;
  private surfacePickGroups: THREE.Object3D[] = [];
  private pinHitMeshes: THREE.Mesh[] = [];
  private pinDataList: FieldAnnotation[] = [];
  private pinVisualEntries: {
    id: string;
    order: number;
    group: THREE.Group;
    stemMat: THREE.MeshStandardMaterial;
    headMat: THREE.MeshStandardMaterial;
    baseMat: THREE.MeshBasicMaterial;
    pulseRing: THREE.Mesh;
    pulseRingMat: THREE.MeshBasicMaterial;
    pulseHalo: THREE.Mesh;
    pulseHaloMat: THREE.MeshBasicMaterial;
  }[] = [];
  private pinAnimElapsed = 0;
  private pinFadeElapsed = 0;
  private pinHoverValid = false;
  private pinHoverZoneLabel = '';
  private selectedPinId: string | null = null;
  private pinStemGeo = new THREE.CylinderGeometry(0.014, 0.01, 0.42, 10);
  private pinHeadGeo = new THREE.SphereGeometry(0.075, 14, 14);
  private pinPulseHaloGeo = new THREE.SphereGeometry(0.105, 14, 14);
  private pinBaseGeo = new THREE.RingGeometry(0.04, 0.11, 20);
  private pinHitGeo = new THREE.SphereGeometry(0.18, 10, 10);

  // 3D Distance Measurement System
  private measurementsGroup!: THREE.Group;
  private measureHoverMarker!: THREE.Group;
  private measureDraftGroup!: THREE.Group;
  private measureDraftStartMarker!: THREE.Group;
  private measureDraftLine!: THREE.Line;
  private measureDraftLineXray!: THREE.Line;
  private measureDraftAuxLine!: THREE.Line;
  private measureDraftStartPos: THREE.Vector3 | null = null;
  private measureHoverPos = new THREE.Vector3();
  private measureHoverValid = false;
  private measurementList: DistanceMeasurement[] = [];
  private selectedMeasureId: string | null = null;
  private measureHitMeshes: THREE.Mesh[] = [];
  private measurePtGeo = new THREE.SphereGeometry(0.055, 14, 14);
  private measureRingGeo = new THREE.RingGeometry(0.07, 0.13, 24);
  private measureHitGeo = new THREE.SphereGeometry(0.22, 10, 10);

  // Automatic 3D Pipe-Concrete & Pipe-Pipe Clash Detection Visuals
  private clashesGroup!: THREE.Group;
  private clashSummary: ClashScanSummary | null = null;
  private clashOverlayEnabled = true;
  private clashShowSleeves = false;
  private selectedClashId: string | null = null;
  private clashToleranceMm = 0;
  private clashHitMeshes: THREE.Mesh[] = [];
  private clashVisualEntries: {
    id: string;
    kind: 'clash' | 'sleeve';
    severity: 'error' | 'warning';
    coreMat: THREE.MeshBasicMaterial;
    boxFillMat: THREE.MeshBasicMaterial;
    ringMesh: THREE.Mesh;
    ringMat: THREE.MeshBasicMaterial;
    group: THREE.Group;
  }[] = [];
  private clashAnimElapsed = 0;
  private clashCoreGeo = new THREE.SphereGeometry(0.062, 14, 14);
  private clashRingGeo = new THREE.RingGeometry(0.08, 0.135, 24);
  private clashHitGeo = new THREE.SphereGeometry(0.22, 10, 10);

  // Smooth camera transition targets
  private camAnimating = false;
  private camGoalPos = new THREE.Vector3();
  private camGoalTarget = new THREE.Vector3();

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private pointerDownButton = 0;
  private hitProxies: THREE.Mesh[] = [];
  private highlightBoxes = new Map<string, THREE.LineSegments>();
  private labelAnchors: { id: string; code: string; subLabel: string; pos: THREE.Vector3 }[] = [];
  private lastHoverCheck = 0;

  // Reusable scratch vectors (Zero GC)
  private readonly _projVec = new THREE.Vector3();
  private readonly _measureMid = new THREE.Vector3();
  private readonly _rotOffset = new THREE.Vector3();
  private readonly _systemCenter = new THREE.Vector3(-0.8, -1.2, -1.8);

  constructor(container: HTMLElement, callbacks: WWTPSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.init();
  }

  private detectSoftwareGL(): boolean {
    try {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private init() {
    this.isSoftwareGl = this.detectSoftwareGL();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.callbacks.onWebGLError?.('Trình duyệt không hỗ trợ WebGL.');
      return;
    }

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.appendChild(this.renderer.domElement);

    // Context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // Scene & Studio Environment
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    // Camera & Controls
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    const initialPreset = CAMERA_PRESETS[0];
    this.camera.position.set(...initialPreset.position);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...initialPreset.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.panSpeed = 1.15;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    this.controls.maxDistance = 42;
    this.controls.minDistance = 2.2;
    this.controls.maxPolarAngle = Math.PI * 0.85;
    this.controls.addEventListener('start', () => {
      // Cancel scripted transition immediately when user interacts
      this.camAnimating = false;
    });
    this.controls.update();

    // 3-Point Warm/Cool Studio Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x94a3b8, 0.9);
    this.hemiLight.position.set(0, 20, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    this.keyLight.position.set(14, 22, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.left = -14;
    this.keyLight.shadow.camera.right = 14;
    this.keyLight.shadow.camera.top = 14;
    this.keyLight.shadow.camera.bottom = -14;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 55;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    this.rimLight.position.set(-14, 10, -14);
    this.scene.add(this.rimLight);

    // Materials & Procedural Geometry Assembly
    this.mats = createMaterialLibrary(this.renderer);
    this.buildSiteContext();

    this.tanks = buildTanks(this.mats);
    this.equip = buildEquipment(this.mats);
    this.piping = buildPipingAndSim(this.mats, this.equip.diffuserPositions);
    this.projectInlet = buildProjectInlet(this.mats);
    this.projectOutlet = buildProjectOutlet(this.mats);
    this.nightLighting = buildNightLighting(this.mats, this.isSoftwareGl);

    this.scene.add(this.tanks.structureGroup);
    this.scene.add(this.tanks.coverSlabGroup);
    this.scene.add(this.tanks.waterGroup);
    this.scene.add(this.tanks.internalsGroup);
    this.scene.add(this.equip.tankEquipGroup);
    this.scene.add(this.equip.trenchGroup);
    this.scene.add(this.equip.trenchGratingGroup);
    this.scene.add(this.equip.controlHouseStructureGroup);
    this.scene.add(this.equip.controlHouseEquipGroup);
    this.scene.add(this.piping.pipingGroup);
    this.scene.add(this.piping.simulationGroup);
    this.scene.add(this.piping.pipeSimGroup);
    this.scene.add(this.projectInlet.structureGroup);
    this.scene.add(this.projectInlet.coverGroup);
    this.scene.add(this.projectInlet.pipingGroup);
    this.scene.add(this.projectInlet.chamberSimGroup);
    this.scene.add(this.projectInlet.pipeSimGroup);
    this.scene.add(this.projectOutlet.structureGroup);
    this.scene.add(this.projectOutlet.coverGroup);
    this.scene.add(this.projectOutlet.pipingGroup);
    this.scene.add(this.projectOutlet.chamberSimGroup);
    this.scene.add(this.projectOutlet.pipeSimGroup);
    this.scene.add(this.nightLighting.group);

    // 3D Annotations group, hover preview ghost & pending pin indicator
    this.pinBaseGeo.rotateX(-Math.PI / 2);
    this.measureRingGeo.rotateX(-Math.PI / 2);
    this.annotationsGroup = new THREE.Group();
    this.annotationsGroup.name = 'FieldAnnotations3D';
    this.scene.add(this.annotationsGroup);

    this.hoverGhostPin = this.createPinVisual(0x0ea5e9, true);
    this.hoverGhostPin.visible = false;
    this.scene.add(this.hoverGhostPin);

    this.pendingPinMarker = this.createPinVisual(0xf97316, false);
    this.pendingPinMarker.visible = false;
    this.scene.add(this.pendingPinMarker);

    // 3D Distance Measurements group, hover crosshair & draft preview line
    this.measurementsGroup = new THREE.Group();
    this.measurementsGroup.name = 'Measurements3D';
    this.scene.add(this.measurementsGroup);

    // 3D Automatic Clash Detection red warning visuals group
    this.clashRingGeo.rotateX(-Math.PI / 2);
    this.clashesGroup = new THREE.Group();
    this.clashesGroup.name = 'ClashWarnings3D';
    this.scene.add(this.clashesGroup);

    // 4-corner vertical dashed CAD alignment guides shown when a selected tank auto-explodes
    const guideGeo = new THREE.BufferGeometry();
    guideGeo.setAttribute('position', new THREE.BufferAttribute(this.explodeGuidePositions, 3));
    const guideMat = new THREE.LineDashedMaterial({
      color: 0x0284c7,
      dashSize: 0.14,
      gapSize: 0.1,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.explodeGuideLines = new THREE.LineSegments(guideGeo, guideMat);
    this.explodeGuideLines.visible = false;
    this.explodeGuideLines.renderOrder = 14;
    this.scene.add(this.explodeGuideLines);

    this.measureHoverMarker = this.createMeasureEndpointVisual(0x14b8a6, true);
    this.measureHoverMarker.visible = false;
    this.scene.add(this.measureHoverMarker);

    this.measureDraftGroup = new THREE.Group();
    this.measureDraftGroup.visible = false;
    this.measureDraftStartMarker = this.createMeasureEndpointVisual(0x0d9488, false);
    this.measureDraftGroup.add(this.measureDraftStartMarker);

    const draftLineGeo = new THREE.BufferGeometry();
    draftLineGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(6), 3)
    );
    this.measureDraftLine = new THREE.Line(
      draftLineGeo,
      new THREE.LineBasicMaterial({ color: 0x0d9488 })
    );
    this.measureDraftGroup.add(this.measureDraftLine);

    const draftXrayGeo = new THREE.BufferGeometry();
    draftXrayGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(6), 3)
    );
    this.measureDraftLineXray = new THREE.Line(
      draftXrayGeo,
      new THREE.LineDashedMaterial({
        color: 0x2dd4bf,
        dashSize: 0.14,
        gapSize: 0.08,
        transparent: true,
        opacity: 0.55,
        depthTest: false,
      })
    );
    this.measureDraftLineXray.renderOrder = 20;
    this.measureDraftGroup.add(this.measureDraftLineXray);

    const draftAuxGeo = new THREE.BufferGeometry();
    draftAuxGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(9), 3)
    );
    this.measureDraftAuxLine = new THREE.Line(
      draftAuxGeo,
      new THREE.LineDashedMaterial({
        color: 0x94a3b8,
        dashSize: 0.1,
        gapSize: 0.08,
        transparent: true,
        opacity: 0.65,
        depthTest: false,
      })
    );
    this.measureDraftAuxLine.renderOrder = 19;
    this.measureDraftGroup.add(this.measureDraftAuxLine);

    this.scene.add(this.measureDraftGroup);

    // Ordered surface-pick targets for exact 3D annotation placement
    this.surfacePickGroups = [
      this.piping.pipingGroup,
      this.projectInlet.pipingGroup,
      this.projectOutlet.pipingGroup,
      this.equip.tankEquipGroup,
      this.equip.controlHouseEquipGroup,
      this.tanks.internalsGroup,
      this.equip.trenchGroup,
      this.equip.trenchGratingGroup,
      this.projectInlet.coverGroup,
      this.projectOutlet.coverGroup,
      this.tanks.coverSlabGroup,
      this.tanks.structureGroup,
      this.projectInlet.structureGroup,
      this.projectOutlet.structureGroup,
      this.equip.controlHouseStructureGroup,
    ];

    // Collect raycast targets, highlights, and label anchors
    this.hitProxies = [...this.tanks.hitProxies, ...this.equip.hitProxies];
    this.tanks.highlightBoxes.forEach((v, k) => this.highlightBoxes.set(k, v));
    this.equip.highlightBoxes.forEach((v, k) => this.highlightBoxes.set(k, v));
    this.labelAnchors = [...this.tanks.labelAnchors, ...this.equip.labelAnchors];

    this.applyThemeInternal();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);

    // Run automatic initial BIM Clash Detection between process piping and concrete structures
    this.rescanClashes(this.clashToleranceMm);

    this.clock.start();
    this.tick();
  }

  private buildSiteContext() {
    // Architectural reference ground plane at Y = -4.02 (beneath tank foundation) & subtle site grid
    const subGround = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      this.mats.groundApron
    );
    subGround.rotation.x = -Math.PI / 2;
    subGround.position.set(0, -4.04, -2);
    subGround.receiveShadow = true;
    this.scene.add(subGround);

    // Technical BIM reference grid at ground level (+0.000) surrounding tank pit
    this.gridHelper = new THREE.GridHelper(32, 32, 0x64748b, 0x94a3b8);
    this.gridHelper.position.set(-0.5, -4.02, -2.0);
    (this.gridHelper.material as THREE.Material).transparent = true;
    (this.gridHelper.material as THREE.Material).opacity = 0.25;
    this.scene.add(this.gridHelper);

    // Subtle ground elevation boundary frame at Y = 0.000 (site level indicator)
    const datumFrame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(15.6, 0.01, 13.6)),
      new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.35 })
    );
    datumFrame.position.set(-0.6, 0.0, -2.5);
    this.scene.add(datumFrame);
  }

  private applyThemeInternal() {
    const isDark = this.theme === 'dark-studio';
    const bgHex = isDark ? 0x0b1220 : 0xeef2f6;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, 0.014);

    // Dim global fill/moonlight in dark-studio so floodlights & spotlights create crisp pools of light
    this.hemiLight.color.setHex(isDark ? 0x60a5fa : 0xe0f2fe);
    this.hemiLight.groundColor.setHex(isDark ? 0x0f172a : 0x94a3b8);
    this.hemiLight.intensity = isDark ? 0.34 : 0.95;
    this.keyLight.color.setHex(isDark ? 0x93c5fd : 0xfff7ed);
    this.keyLight.intensity = isDark ? 0.44 : 1.55;
    this.rimLight.intensity = isDark ? 0.55 : 0.6;

    this.nightLighting?.setTheme(this.theme);
    this.projectInlet?.setTheme(this.theme);
    this.projectOutlet?.setTheme(this.theme);
    this.piping?.setTheme(this.theme);
    this.mats.applyTheme(this.theme, this.concreteMode);

    this.highlightBoxes.forEach((lines) => {
      (lines.material as THREE.LineBasicMaterial).color.setHex(isDark ? 0x38bdf8 : 0x0284c7);
    });
    if (this.explodeGuideLines) {
      (this.explodeGuideLines.material as THREE.LineDashedMaterial).color.setHex(
        isDark ? 0x38bdf8 : 0x0284c7
      );
    }
  }

  public setTheme(theme: ThemeMode) {
    if (this.theme === theme) return;
    this.theme = theme;
    this.applyThemeInternal();
  }

  public setConcreteMode(mode: ConcreteMode) {
    if (this.concreteMode === mode) return;
    this.concreteMode = mode;
    this.mats.applyConcreteMode(mode, this.theme);
  }

  public setPerfMonitorEnabled(enabled: boolean) {
    this.perfMonitorEnabled = enabled;
    if (enabled) {
      this.perfFrameCount = 0;
      this.perfLastSampleTime = performance.now();
      this.emitPerfSnapshot(60, 16.7);
    }
  }

  private emitPerfSnapshot(fps: number, frameTimeMs: number) {
    if (!this.callbacks.onPerfStats || !this.renderer) return;
    this.perfFpsHistory.push(fps);
    if (this.perfFpsHistory.length > 24) {
      this.perfFpsHistory.shift();
    }

    const perfWithMem = performance as Performance & {
      memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
    };
    const mem = perfWithMem.memory;

    this.callbacks.onPerfStats({
      fps,
      frameTimeMs,
      triangles: this.renderer.info.render.triangles,
      drawCalls: this.renderer.info.render.calls,
      points: this.renderer.info.render.points,
      lines: this.renderer.info.render.lines,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      pixelRatio: this.renderer.getPixelRatio(),
      rendererType: this.isSoftwareGl ? 'Software WebGL' : 'GPU WebGL2',
      jsHeapUsedMb: mem ? mem.usedJSHeapSize / (1024 * 1024) : null,
      jsHeapLimitMb: mem ? mem.jsHeapSizeLimit / (1024 * 1024) : null,
      fpsHistory: [...this.perfFpsHistory],
    });
  }

  public setAutoRotate(enabled: boolean, speed: number) {
    const wasEnabled = this.autoRotateEnabled;
    this.autoRotateEnabled = enabled;
    this.controls.autoRotateSpeed = 2.0 * speed;

    if (enabled && !wasEnabled) {
      const distToCenter = this.controls.target.distanceTo(this._systemCenter);
      this._rotOffset.copy(this.camera.position).sub(this.controls.target);
      const offsetLen = this._rotOffset.length();
      const isTopDown = offsetLen > 0.001 && this._rotOffset.y / offsetLen > 0.92;

      if (distToCenter > 0.45 || isTopDown) {
        this.camGoalTarget.copy(this._systemCenter);
        if (isTopDown || offsetLen < 0.5) {
          this.camGoalPos.set(...CAMERA_PRESETS[0].position);
        } else {
          const targetRadius = THREE.MathUtils.clamp(offsetLen, 14.5, 26.0);
          this._rotOffset.normalize().multiplyScalar(targetRadius);
          this.camGoalPos.copy(this._systemCenter).add(this._rotOffset);
          if (this.camGoalPos.y < 2.2) {
            this.camGoalPos.y = 2.2;
          }
        }
        this.camAnimating = true;
      }
    }
  }

  public setLayers(layers: LayerVisibility) {
    this.tanks.coverSlabGroup.visible = layers.coverSlab;
    this.equip.trenchGratingGroup.visible = layers.trenchGrating;
    this.projectInlet.coverGroup.visible = layers.coverSlab;
    this.projectOutlet.coverGroup.visible = layers.coverSlab;
    this.tanks.structureGroup.visible = layers.concrete;
    this.equip.trenchGroup.visible = layers.concrete;
    this.projectInlet.structureGroup.visible = layers.concrete;
    this.projectOutlet.structureGroup.visible = layers.concrete;
    this.equip.controlHouseStructureGroup.visible = layers.controlHouse;
    this.piping.pipingGroup.visible = layers.piping;
    this.projectInlet.pipingGroup.visible = layers.piping;
    this.projectOutlet.pipingGroup.visible = layers.piping;
    this.equip.tankEquipGroup.visible = layers.equipment;
    this.equip.controlHouseEquipGroup.visible = layers.equipment;
    this.tanks.internalsGroup.visible = layers.equipment;
    this.tanks.waterGroup.visible = layers.waterAndSim;
    this.piping.simulationGroup.visible = layers.waterAndSim;
    this.piping.pipeSimGroup.visible = layers.waterAndSim;
    this.projectInlet.chamberSimGroup.visible = layers.waterAndSim;
    this.projectInlet.pipeSimGroup.visible = layers.waterAndSim;
    this.projectOutlet.chamberSimGroup.visible = layers.waterAndSim;
    this.projectOutlet.pipeSimGroup.visible = layers.waterAndSim;
    this.t02WaterEnabled = layers.waterAndSim;
    this.labelsEnabled = layers.labels;
    const wasAnnotationsEnabled = this.annotationsEnabled;
    this.annotationsEnabled = layers.annotations;
    this.annotationsGroup.visible = layers.annotations;
    if (layers.annotations && !wasAnnotationsEnabled) {
      this.pinFadeElapsed = 0;
    }
    this.measurementsEnabled = layers.measurements;
    this.measurementsGroup.visible = layers.measurements;
  }

  private createPinVisual(colorHex: number, isGhost: boolean): THREE.Group {
    const g = new THREE.Group();
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.75,
      roughness: 0.25,
      transparent: true,
      opacity: isGhost ? 0.65 : 1.0,
      depthWrite: !isGhost,
    });
    const stem = new THREE.Mesh(this.pinStemGeo, stemMat);
    stem.name = 'pinStem';
    stem.position.y = 0.21;
    g.add(stem);

    const headMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: isGhost ? 0.35 : 0.22,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: isGhost ? 0.72 : 1.0,
      depthWrite: !isGhost,
    });
    const head = new THREE.Mesh(this.pinHeadGeo, headMat);
    head.name = 'pinHead';
    head.position.y = 0.44;
    g.add(head);

    const baseMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isGhost ? 0.85 : 0.65,
      depthWrite: false,
    });
    const base = new THREE.Mesh(this.pinBaseGeo, baseMat);
    base.name = 'pinBase';
    base.position.y = 0.015;
    g.add(base);

    return g;
  }

  public setPinPlacementMode(active: boolean) {
    this.pinPlacementMode = active;
    if (!active) {
      this.hoverGhostPin.visible = false;
      this.pinHoverValid = false;
      this.pinHoverZoneLabel = '';
      if (!this.measureMode) {
        this.renderer.domElement.style.cursor = 'grab';
      }
    } else {
      this.renderer.domElement.style.cursor = 'crosshair';
    }
  }

  private createMeasureEndpointVisual(colorHex: number, isGhost: boolean): THREE.Group {
    const g = new THREE.Group();
    const ptMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: isGhost,
      opacity: isGhost ? 0.85 : 1.0,
      depthTest: !isGhost,
    });
    const pt = new THREE.Mesh(this.measurePtGeo, ptMat);
    if (isGhost) pt.renderOrder = 22;
    g.add(pt);

    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isGhost ? 0.85 : 0.75,
      depthWrite: false,
      depthTest: false,
    });
    const ring = new THREE.Mesh(this.measureRingGeo, ringMat);
    ring.renderOrder = 21;
    g.add(ring);
    return g;
  }

  public setMeasureMode(active: boolean) {
    this.measureMode = active;
    if (!active) {
      this.measureHoverMarker.visible = false;
      this.measureHoverValid = false;
      this.measureDraftLine.visible = false;
      this.measureDraftLineXray.visible = false;
      this.measureDraftAuxLine.visible = false;
      this.callbacks.onLiveMeasureProject(null);
      if (!this.pinPlacementMode) {
        this.renderer.domElement.style.cursor = 'grab';
      }
    } else {
      this.renderer.domElement.style.cursor = 'crosshair';
    }
  }

  public setMeasureDraftStart(point: MeasurementPoint | null) {
    if (!point) {
      this.measureDraftStartPos = null;
      this.measureDraftGroup.visible = false;
      this.measureDraftLine.visible = false;
      this.measureDraftLineXray.visible = false;
      this.measureDraftAuxLine.visible = false;
      this.callbacks.onLiveMeasureProject(null);
      return;
    }
    this.measureDraftStartPos = new THREE.Vector3(...point.position);
    this.measureDraftStartMarker.position.copy(this.measureDraftStartPos);
    this.measureDraftGroup.visible = true;
    this.measureDraftLine.visible = false;
    this.measureDraftLineXray.visible = false;
    this.measureDraftAuxLine.visible = false;
  }

  private updateDraftMeasureLines(endPt: THREE.Vector3) {
    if (!this.measureDraftStartPos) return;
    const s = this.measureDraftStartPos;

    const arr1 = (this.measureDraftLine.geometry.getAttribute('position') as THREE.BufferAttribute)
      .array as Float32Array;
    arr1[0] = s.x;
    arr1[1] = s.y;
    arr1[2] = s.z;
    arr1[3] = endPt.x;
    arr1[4] = endPt.y;
    arr1[5] = endPt.z;
    this.measureDraftLine.geometry.getAttribute('position').needsUpdate = true;
    this.measureDraftLine.geometry.computeBoundingSphere();
    this.measureDraftLine.visible = true;

    const arr2 = (
      this.measureDraftLineXray.geometry.getAttribute('position') as THREE.BufferAttribute
    ).array as Float32Array;
    arr2.set(arr1);
    this.measureDraftLineXray.geometry.getAttribute('position').needsUpdate = true;
    this.measureDraftLineXray.geometry.computeBoundingSphere();
    this.measureDraftLineXray.computeLineDistances();
    this.measureDraftLineXray.visible = true;

    // Orthogonal corner: P1 -> (P2.x, P1.y, P2.z) -> P2
    const arrAux = (
      this.measureDraftAuxLine.geometry.getAttribute('position') as THREE.BufferAttribute
    ).array as Float32Array;
    arrAux[0] = s.x;
    arrAux[1] = s.y;
    arrAux[2] = s.z;
    arrAux[3] = endPt.x;
    arrAux[4] = s.y;
    arrAux[5] = endPt.z;
    arrAux[6] = endPt.x;
    arrAux[7] = endPt.y;
    arrAux[8] = endPt.z;
    this.measureDraftAuxLine.geometry.getAttribute('position').needsUpdate = true;
    this.measureDraftAuxLine.geometry.computeBoundingSphere();
    this.measureDraftAuxLine.computeLineDistances();
    this.measureDraftAuxLine.visible = true;
  }

  public setMeasurements(list: DistanceMeasurement[], selectedId: string | null) {
    this.measurementList = list;
    this.selectedMeasureId = selectedId;

    // Dispose previous measurement visuals
    while (this.measurementsGroup.children.length > 0) {
      const child = this.measurementsGroup.children[0];
      child.traverse((obj) => {
        const anyObj = obj as THREE.Mesh & THREE.Line;
        if (anyObj.geometry && anyObj.geometry !== this.measurePtGeo && anyObj.geometry !== this.measureRingGeo && anyObj.geometry !== this.measureHitGeo) {
          anyObj.geometry.dispose();
        }
        if (anyObj.material) {
          if (Array.isArray(anyObj.material)) anyObj.material.forEach((m) => m.dispose());
          else anyObj.material.dispose();
        }
      });
      this.measurementsGroup.remove(child);
    }
    this.measureHitMeshes = [];

    list.forEach((m) => {
      const isSelected = m.id === selectedId;
      const colorHex = isSelected ? 0xf59e0b : 0x0d9488;
      const group = new THREE.Group();

      const p1 = new THREE.Vector3(...m.p1.position);
      const p2 = new THREE.Vector3(...m.p2.position);

      const m1 = this.createMeasureEndpointVisual(colorHex, false);
      m1.position.copy(p1);
      if (isSelected) m1.scale.setScalar(1.28);
      group.add(m1);

      const m2 = this.createMeasureEndpointVisual(colorHex, false);
      m2.position.copy(p2);
      if (isSelected) m2.scale.setScalar(1.28);
      group.add(m2);

      // Solid primary line (depth-tested)
      const solidGeo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
      const solidLine = new THREE.Line(
        solidGeo,
        new THREE.LineBasicMaterial({ color: colorHex })
      );
      group.add(solidLine);

      // X-ray dashed overlay line so measurements inside tanks stay legible through walls
      const xrayGeo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
      const xrayLine = new THREE.Line(
        xrayGeo,
        new THREE.LineDashedMaterial({
          color: colorHex,
          dashSize: 0.14,
          gapSize: 0.08,
          transparent: true,
          opacity: isSelected ? 0.85 : 0.45,
          depthTest: false,
        })
      );
      xrayLine.computeLineDistances();
      xrayLine.renderOrder = isSelected ? 22 : 18;
      group.add(xrayLine);

      // Show orthogonal ΔXZ & ΔY triangle legs when selected
      if (isSelected) {
        const corner = new THREE.Vector3(p2.x, p1.y, p2.z);
        const auxGeo = new THREE.BufferGeometry().setFromPoints([p1, corner, p2]);
        const auxLine = new THREE.Line(
          auxGeo,
          new THREE.LineDashedMaterial({
            color: 0x94a3b8,
            dashSize: 0.1,
            gapSize: 0.08,
            transparent: true,
            opacity: 0.75,
            depthTest: false,
          })
        );
        auxLine.computeLineDistances();
        auxLine.renderOrder = 21;
        group.add(auxLine);
      }

      // Hit spheres on endpoints & midpoint for easy 3D selection
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      [p1, mid, p2].forEach((pt) => {
        const hitMesh = new THREE.Mesh(
          this.measureHitGeo,
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitMesh.position.copy(pt);
        hitMesh.userData.measureId = m.id;
        group.add(hitMesh);
        this.measureHitMeshes.push(hitMesh);
      });

      this.measurementsGroup.add(group);
    });
  }

  public focusMeasurement(m: DistanceMeasurement) {
    const mx = (m.p1.position[0] + m.p2.position[0]) * 0.5;
    const my = (m.p1.position[1] + m.p2.position[1]) * 0.5;
    const mz = (m.p1.position[2] + m.p2.position[2]) * 0.5;
    this.camGoalTarget.set(mx, my, mz);
    const span = THREE.MathUtils.clamp(m.distanceM * 1.45, 3.6, 13.5);
    const dirX = mx >= 0 ? 0.65 : -0.65;
    this.camGoalPos.set(
      mx + span * dirX,
      Math.max(my + span * 0.62, 1.1),
      mz + span * 0.78
    );
    this.camAnimating = true;
  }

  public setPendingPinPosition(pos: [number, number, number] | null) {
    if (!pos) {
      this.pendingPinMarker.visible = false;
    } else {
      this.pendingPinMarker.position.set(pos[0], pos[1], pos[2]);
      this.pendingPinMarker.visible = true;
    }
  }

  public setAnnotations(annotations: FieldAnnotation[], selectedPinId: string | null) {
    this.pinDataList = annotations;
    this.selectedPinId = selectedPinId;

    // Clear previous 3D pin beacons safely
    while (this.annotationsGroup.children.length > 0) {
      const child = this.annotationsGroup.children[0];
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mat = (obj as THREE.Mesh).material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      });
      this.annotationsGroup.remove(child);
    }
    this.pinHitMeshes = [];
    this.pinVisualEntries = [];

    annotations.forEach((ann, order) => {
      const cfg = ANNOTATION_CATEGORIES[ann.category];
      const colorHex = ann.resolved ? 0x64748b : cfg.hex;
      const pinGroup = this.createPinVisual(colorHex, false);
      pinGroup.position.set(ann.position[0], ann.position[1], ann.position[2]);

      const stemMesh = pinGroup.getObjectByName('pinStem') as THREE.Mesh;
      const headMesh = pinGroup.getObjectByName('pinHead') as THREE.Mesh;
      const baseMesh = pinGroup.getObjectByName('pinBase') as THREE.Mesh;
      const stemMat = stemMesh.material as THREE.MeshStandardMaterial;
      const headMat = headMesh.material as THREE.MeshStandardMaterial;
      const baseMat = baseMesh.material as THREE.MeshBasicMaterial;

      // Expanding ground sonar pulse ring (visible when selected)
      const pulseRingMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const pulseRing = new THREE.Mesh(this.pinBaseGeo, pulseRingMat);
      pulseRing.position.y = 0.022;
      pulseRing.visible = false;
      pinGroup.add(pulseRing);

      // Soft pulsing head aura (visible when selected)
      const pulseHaloMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const pulseHalo = new THREE.Mesh(this.pinPulseHaloGeo, pulseHaloMat);
      pulseHalo.position.y = 0.44;
      pulseHalo.visible = false;
      pinGroup.add(pulseHalo);

      if (ann.id === selectedPinId) {
        pinGroup.scale.setScalar(1.26);
      }

      // Invisible enlarged hit sphere at pin head for easy clicking
      const hitMesh = new THREE.Mesh(
        this.pinHitGeo,
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.set(0, 0.44, 0);
      hitMesh.userData.pinId = ann.id;
      pinGroup.add(hitMesh);
      this.pinHitMeshes.push(hitMesh);

      this.pinVisualEntries.push({
        id: ann.id,
        order,
        group: pinGroup,
        stemMat,
        headMat,
        baseMat,
        pulseRing,
        pulseRingMat,
        pulseHalo,
        pulseHaloMat,
      });

      this.annotationsGroup.add(pinGroup);
    });
  }

  public focusAnnotation(ann: FieldAnnotation) {
    const [px, py, pz] = ann.position;
    this.camGoalTarget.set(px, py + 0.15, pz);
    // Choose a clean viewing direction slightly toward South-East and above
    const offsetX = px >= 0 ? 3.2 : -3.2;
    const offsetZ = pz < -3.5 ? 3.8 : 4.2;
    this.camGoalPos.set(px + offsetX, Math.max(py + 2.4, 0.8), pz + offsetZ);
    this.camAnimating = true;
  }

  public rescanClashes(toleranceMm = this.clashToleranceMm): ClashScanSummary {
    this.clashToleranceMm = Math.max(0, toleranceMm);
    const summary = runPipeConcreteClashDetection(
      {
        mats: this.mats,
        pipeGroups: [
          this.piping.pipingGroup,
          this.projectInlet.pipingGroup,
          this.projectOutlet.pipingGroup,
        ],
        concreteGroups: [
          this.tanks.structureGroup,
          this.tanks.coverSlabGroup,
          this.equip.trenchGroup,
          this.equip.controlHouseStructureGroup,
          this.projectInlet.structureGroup,
          this.projectOutlet.structureGroup,
        ],
        explodeGroupsToZero: [
          this.tanks.coverSlabGroup,
          this.equip.trenchGratingGroup,
          this.projectInlet.coverGroup,
          this.projectOutlet.coverGroup,
          this.piping.pipingGroup,
          this.projectInlet.pipingGroup,
          this.projectOutlet.pipingGroup,
          this.equip.tankEquipGroup,
          this.tanks.internalsGroup,
        ],
      },
      this.clashToleranceMm
    );
    this.clashSummary = summary;
    this.rebuildClashVisuals();
    this.callbacks.onClashReport?.(summary);
    return summary;
  }

  public setClashDisplay(
    overlayEnabled: boolean,
    showSleeves: boolean,
    selectedClashId: string | null
  ) {
    const changed =
      this.clashOverlayEnabled !== overlayEnabled ||
      this.clashShowSleeves !== showSleeves ||
      this.selectedClashId !== selectedClashId;
    this.clashOverlayEnabled = overlayEnabled;
    this.clashShowSleeves = showSleeves;
    this.selectedClashId = selectedClashId;
    if (this.clashesGroup) {
      this.clashesGroup.visible = overlayEnabled;
    }
    if (changed) {
      this.rebuildClashVisuals();
    }
  }

  public focusClash(target: ClashIssue | ApprovedSleeveItem) {
    const [cx, cy, cz] = target.position;
    this.camGoalTarget.set(cx, cy, cz);
    const dirX = cx >= 0 ? 1.85 : -1.85;
    const dirZ = cz < -3.2 ? 2.35 : 2.55;
    this.camGoalPos.set(cx + dirX, Math.max(cy + 1.45, 0.7), cz + dirZ);
    this.camAnimating = true;
  }

  private getVisibleClashMarkers(): {
    id: string;
    index: number;
    kind: 'clash' | 'sleeve';
    severity: 'error' | 'warning';
    position: [number, number, number];
    boxMin: [number, number, number];
    boxMax: [number, number, number];
  }[] {
    if (!this.clashSummary || !this.clashOverlayEnabled) return [];
    const items: {
      id: string;
      index: number;
      kind: 'clash' | 'sleeve';
      severity: 'error' | 'warning';
      position: [number, number, number];
      boxMin: [number, number, number];
      boxMax: [number, number, number];
    }[] = [];

    for (let i = 0; i < this.clashSummary.issues.length; i++) {
      const c = this.clashSummary.issues[i];
      items.push({
        id: c.id,
        index: c.index,
        kind: 'clash',
        severity: c.severity,
        position: c.position,
        boxMin: c.boxMin,
        boxMax: c.boxMax,
      });
    }

    for (let i = 0; i < this.clashSummary.approvedSleeves.length; i++) {
      const s = this.clashSummary.approvedSleeves[i];
      if (!this.clashShowSleeves && s.id !== this.selectedClashId) continue;
      items.push({
        id: s.id,
        index: s.index,
        kind: 'sleeve',
        severity: 'warning',
        position: s.position,
        boxMin: s.boxMin,
        boxMax: s.boxMax,
      });
    }

    return items;
  }

  private rebuildClashVisuals() {
    if (!this.clashesGroup) return;

    while (this.clashesGroup.children.length > 0) {
      const child = this.clashesGroup.children[0];
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.LineSegments).isLineSegments) {
          const geo = (obj as THREE.Mesh).geometry;
          if (
            geo &&
            geo !== this.clashCoreGeo &&
            geo !== this.clashRingGeo &&
            geo !== this.clashHitGeo
          ) {
            geo.dispose();
          }
          const mat = (obj as THREE.Mesh).material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      });
      this.clashesGroup.remove(child);
    }

    this.clashHitMeshes = [];
    this.clashVisualEntries = [];
    this.clashesGroup.visible = this.clashOverlayEnabled;
    if (!this.clashOverlayEnabled) return;

    const visibleMarkers = this.getVisibleClashMarkers();

    visibleMarkers.forEach((item) => {
      const isClash = item.kind === 'clash';
      const isSelected = item.id === this.selectedClashId;
      const colorHex = isClash ? 0xef4444 : 0x10b981;
      const wireHex = isClash ? 0xff3b3b : 0x34d399;

      const group = new THREE.Group();
      group.position.set(item.position[0], item.position[1], item.position[2]);

      const sx = Math.max(0.13, item.boxMax[0] - item.boxMin[0] + 0.05);
      const sy = Math.max(0.13, item.boxMax[1] - item.boxMin[1] + 0.05);
      const sz = Math.max(0.13, item.boxMax[2] - item.boxMin[2] + 0.05);

      // 1. Translucent crimson (clash) or emerald (cast-in-place sleeve) volume box
      const boxGeo = new THREE.BoxGeometry(sx, sy, sz);
      const boxFillMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: isSelected ? 0.44 : isClash ? 0.28 : 0.16,
        depthWrite: false,
      });
      const boxFill = new THREE.Mesh(boxGeo, boxFillMat);
      boxFill.renderOrder = 23;
      group.add(boxFill);

      // 2. X-ray wireframe box so clashes/sleeves remain legible through concrete
      const wireGeo = new THREE.EdgesGeometry(boxGeo);
      const wireMat = new THREE.LineBasicMaterial({
        color: wireHex,
        transparent: true,
        opacity: isSelected ? 1.0 : isClash ? 0.92 : 0.62,
        depthTest: false,
      });
      const wireBox = new THREE.LineSegments(wireGeo, wireMat);
      wireBox.renderOrder = 24;
      group.add(wireBox);

      // 3. Center marker sphere
      const coreMat = new THREE.MeshBasicMaterial({
        color: isSelected ? 0xffffff : colorHex,
        transparent: true,
        opacity: isSelected ? 0.98 : isClash ? 0.9 : 0.78,
        depthTest: false,
      });
      const core = new THREE.Mesh(this.clashCoreGeo, coreMat);
      core.scale.setScalar(isSelected ? 1.25 : isClash ? 0.95 : 0.68);
      core.renderOrder = 25;
      group.add(core);

      // 4. Expanding 3D sonar ring (pulses for clashes or selected sleeve)
      const ringMat = new THREE.MeshBasicMaterial({
        color: wireHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isClash || isSelected ? 0.75 : 0,
        depthTest: false,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(this.clashRingGeo, ringMat);
      ringMesh.visible = isClash || isSelected;
      ringMesh.renderOrder = 24;
      group.add(ringMesh);

      // 5. Invisible hit sphere for direct 3D click selection
      const hitMesh = new THREE.Mesh(
        this.clashHitGeo,
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.userData.clashId = item.id;
      group.add(hitMesh);
      this.clashHitMeshes.push(hitMesh);

      this.clashVisualEntries.push({
        id: item.id,
        kind: item.kind,
        severity: item.severity,
        coreMat,
        boxFillMat,
        ringMesh,
        ringMat,
        group,
      });

      this.clashesGroup.add(group);
    });
  }

  public captureSnapshotDataUrl(): string {
    const prevGhostPin = this.hoverGhostPin.visible;
    const prevMeasureHover = this.measureHoverMarker.visible;
    this.hoverGhostPin.visible = false;
    this.measureHoverMarker.visible = false;
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    this.hoverGhostPin.visible = prevGhostPin;
    this.measureHoverMarker.visible = prevMeasureHover;
    return dataUrl;
  }

  public getCameraPose(): {
    position: [number, number, number];
    target: [number, number, number];
  } {
    return {
      position: [
        Number(this.camera.position.x.toFixed(3)),
        Number(this.camera.position.y.toFixed(3)),
        Number(this.camera.position.z.toFixed(3)),
      ],
      target: [
        Number(this.controls.target.x.toFixed(3)),
        Number(this.controls.target.y.toFixed(3)),
        Number(this.controls.target.z.toFixed(3)),
      ],
    };
  }

  public setCameraPose(
    position: [number, number, number],
    target: [number, number, number],
    immediate = false
  ) {
    if (immediate) {
      this.camAnimating = false;
      this.camera.position.set(position[0], position[1], position[2]);
      this.controls.target.set(target[0], target[1], target[2]);
      this.controls.update();
    } else {
      this.camGoalPos.set(position[0], position[1], position[2]);
      this.camGoalTarget.set(target[0], target[1], target[2]);
      this.camAnimating = true;
    }
  }

  public async exportGlbBytes(): Promise<Uint8Array> {
    const prevGhostPin = this.hoverGhostPin.visible;
    const prevMeasureHover = this.measureHoverMarker.visible;
    this.hoverGhostPin.visible = false;
    this.measureHoverMarker.visible = false;

    try {
      const exporter = new GLTFExporter();
      const result = await new Promise<ArrayBuffer>((resolve, reject) => {
        exporter.parse(
          this.scene,
          (output) => {
            if (output instanceof ArrayBuffer) {
              resolve(output);
            } else {
              reject(new Error('Expected binary GLB ArrayBuffer output.'));
            }
          },
          (error) => reject(error),
          {
            binary: true,
            onlyVisible: true,
          }
        );
      });
      return new Uint8Array(result);
    } finally {
      this.hoverGhostPin.visible = prevGhostPin;
      this.measureHoverMarker.visible = prevMeasureHover;
    }
  }

  private isDescendantOf(obj: THREE.Object3D, ancestor: THREE.Object3D): boolean {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      if (curr === ancestor) return true;
      curr = curr.parent;
    }
    return false;
  }

  private detectZoneLabel(pt: THREE.Vector3, hitObj?: THREE.Object3D): string {
    const isCoverSlab = hitObj ? this.isDescendantOf(hitObj, this.tanks.coverSlabGroup) : false;
    const isTrenchGrating = hitObj
      ? this.isDescendantOf(hitObj, this.equip.trenchGratingGroup)
      : false;
    return detectZoneLabelFromCoords([pt.x, pt.y, pt.z], {
      isCoverSlab,
      isTrenchGrating,
      explodeFactor: this.currentExplodeTank,
    });
  }

  private raycastVisibleSurface(): THREE.Intersection | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.surfacePickGroups, true);
    for (let i = 0; i < hits.length; i++) {
      const obj = hits[i].object;
      if (!obj.visible) continue;
      if ((obj as THREE.LineSegments).isLineSegments) continue;
      if (obj.userData.entityId) continue; // skip invisible hit proxies
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) continue;
      const mat = mesh.material as THREE.Material;
      if (mat && mat.visible === false) continue;
      // Ensure all ancestor groups are visible
      let ancestorVisible = true;
      let p = obj.parent;
      while (p) {
        if (!p.visible) {
          ancestorVisible = false;
          break;
        }
        p = p.parent;
      }
      if (!ancestorVisible) continue;
      return hits[i];
    }
    return null;
  }

  public setExplode(value: number) {
    this.targetExplode = THREE.MathUtils.clamp(value, 0, 1);
  }

  public setAutoExplodeConfig(
    enabled: boolean,
    segments: ExplodeSegments,
    collapsedOverride: boolean
  ) {
    const wasAutoActive =
      this.autoExplodeEnabled && !this.autoExplodeCollapsed && this.autoExplodeActiveTank !== null;
    this.autoExplodeEnabled = enabled;
    this.explodeSegments = { ...segments };
    this.autoExplodeCollapsed = collapsedOverride;
    const isNowAutoActive =
      this.autoExplodeEnabled && !this.autoExplodeCollapsed && this.autoExplodeActiveTank !== null;
    if (isNowAutoActive && !wasAutoActive) {
      this.autoExplodeTimer = 0;
    }
  }

  public setSimulation(playing: boolean, speed: number) {
    this.simPlaying = playing;
    this.simSpeed = speed;
  }

  public setAerationBoost(enabled: boolean) {
    this.aerationBoost = enabled;
  }

  public setFlowParticlesEnabled(enabled: boolean) {
    this.piping?.setFlowParticlesVisible(enabled);
  }

  public setCameraPreset(presetId: string) {
    const preset = CAMERA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    this.camGoalPos.set(...preset.position);
    this.camGoalTarget.set(...preset.target);
    this.camAnimating = true;
  }

  public focusEntity(id: string | null) {
    this.setSelectedId(id);
    if (!id) return;
    const info = getEntityInfo(id);
    if (!info) return;
    this.camGoalPos.set(...info.cameraPos);
    this.camGoalTarget.set(...info.cameraTarget);
    this.camAnimating = true;
  }

  public setSelectedId(id: string | null) {
    const prevTank = this.autoExplodeActiveTank;
    const nextTank = id ? TANKS.find((t) => t.id === id) ?? null : null;
    this.selectedId = id;
    this.autoExplodeActiveTank = nextTank;
    if (nextTank && !prevTank) {
      this.autoExplodeTimer = 0;
    }
    this.updateHighlights();
  }

  private updateHighlights() {
    this.highlightBoxes.forEach((lines, key) => {
      const active = key === this.selectedId || key === this.hoveredId;
      lines.visible = active;
      const mat = lines.material as THREE.LineBasicMaterial;
      if (key === this.selectedId) {
        mat.color.setHex(this.theme === 'dark-studio' ? 0x38bdf8 : 0x0284c7);
        mat.opacity = 1;
      } else if (key === this.hoveredId) {
        mat.color.setHex(0xf59e0b);
        mat.opacity = 0.8;
      }
    });
  }

  private updatePointer(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.pointerDownButton = e.button;
    if (e.button === 2) {
      this.renderer.domElement.style.cursor = 'move';
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.button === 2 || this.pointerDownButton === 2) {
      this.renderer.domElement.style.cursor =
        this.measureMode || this.pinPlacementMode
          ? 'crosshair'
          : this.hoveredId
            ? 'pointer'
            : 'grab';
      return;
    }
    if (e.button !== 0 || this.pointerDownButton !== 0) return;

    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return; // Ignore orbit drag
    this.updatePointer(e);

    // Measure Mode: pick exact 3D surface coordinate anywhere on the model
    if (this.measureMode) {
      const hit = this.raycastVisibleSurface();
      if (hit) {
        const pt = hit.point;
        const pos: [number, number, number] = [
          Number(pt.x.toFixed(3)),
          Number(pt.y.toFixed(3)),
          Number(pt.z.toFixed(3)),
        ];
        this.callbacks.onMeasurePickPoint(pos, this.detectZoneLabel(pt, hit.object));
      }
      return;
    }

    // Pin Placement Mode: pick exact 3D surface coordinate anywhere on the model
    if (this.pinPlacementMode) {
      const hit = this.raycastVisibleSurface();
      if (hit) {
        const pt = hit.point;
        const pos: [number, number, number] = [
          Number(pt.x.toFixed(3)),
          Number(pt.y.toFixed(3)),
          Number(pt.z.toFixed(3)),
        ];
        this.hoverGhostPin.visible = false;
        this.pinHoverValid = false;
        this.setPendingPinPosition(pos);
        this.callbacks.onPlacePinAt(pos, this.detectZoneLabel(pt, hit.object));
      }
      return;
    }

    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Priority 0: Clicking an active 3D Clash Warning marker
    if (this.clashOverlayEnabled && this.clashHitMeshes.length > 0) {
      const cHits = this.raycaster.intersectObjects(this.clashHitMeshes, false);
      if (cHits.length > 0) {
        const clashId = cHits[0].object.userData.clashId as string;
        this.callbacks.onSelectClash?.(clashId);
        return;
      }
    }

    // Priority 1: Clicking an existing 3D measurement endpoint/midpoint
    if (this.measurementsEnabled && this.measureHitMeshes.length > 0) {
      const mHits = this.raycaster.intersectObjects(this.measureHitMeshes, false);
      if (mHits.length > 0) {
        const measureId = mHits[0].object.userData.measureId as string;
        this.callbacks.onSelectMeasurement(measureId);
        return;
      }
    }

    // Priority 2: Clicking an existing 3D annotation pin
    if (this.annotationsEnabled && this.pinHitMeshes.length > 0) {
      const pinHits = this.raycaster.intersectObjects(this.pinHitMeshes, false);
      if (pinHits.length > 0) {
        const pinId = pinHits[0].object.userData.pinId as string;
        this.callbacks.onSelectPin(pinId);
        return;
      }
    }

    // Priority 3: Clicking a tank or equipment zone
    const hits = this.raycaster.intersectObjects(this.hitProxies, false);
    if (hits.length > 0) {
      const entityId = hits[0].object.userData.entityId as string;
      this.setSelectedId(entityId);
      this.callbacks.onSelectEntity(entityId);
    } else {
      this.setSelectedId(null);
      this.callbacks.onSelectEntity(null);
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if ((e.buttons & 2) !== 0) {
      this.renderer.domElement.style.cursor = 'move';
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverCheck < 40) return;
    this.lastHoverCheck = now;

    this.updatePointer(e);

    if (this.measureMode) {
      const hit = this.raycastVisibleSurface();
      if (hit) {
        this.measureHoverPos.copy(hit.point);
        this.measureHoverValid = true;
        this.measureHoverMarker.position.copy(hit.point);
        this.measureHoverMarker.visible = true;
        this.renderer.domElement.style.cursor = 'crosshair';
        if (this.measureDraftStartPos) {
          this.updateDraftMeasureLines(hit.point);
        }
      } else {
        this.measureHoverValid = false;
        this.measureHoverMarker.visible = false;
        this.measureDraftLine.visible = false;
        this.measureDraftLineXray.visible = false;
        this.measureDraftAuxLine.visible = false;
      }
      return;
    }

    if (this.pinPlacementMode) {
      const hit = this.raycastVisibleSurface();
      if (hit) {
        this.hoverGhostPin.position.copy(hit.point);
        this.hoverGhostPin.visible = true;
        this.pinHoverValid = true;
        this.pinHoverZoneLabel = this.detectZoneLabel(hit.point, hit.object);
        this.renderer.domElement.style.cursor = 'crosshair';
      } else {
        this.hoverGhostPin.visible = false;
        this.pinHoverValid = false;
        this.pinHoverZoneLabel = '';
      }
      return;
    }

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitProxies, false);
    const nextHover = hits.length > 0 ? (hits[0].object.userData.entityId as string) : null;

    if (nextHover !== this.hoveredId) {
      this.hoveredId = nextHover;
      this.renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';
      this.updateHighlights();
      this.callbacks.onHoverEntity(nextHover);
    }
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private handleContextRestored = () => {
    if (!this.disposed) this.tick();
  };

  private projectLabels() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    if (!this.labelsEnabled) {
      this.callbacks.onLabelsProject([]);
    } else {
      const projected: ProjectedLabel[] = [];

      for (let i = 0; i < this.labelAnchors.length; i++) {
        const a = this.labelAnchors[i];
        this._projVec.copy(a.pos);
        // Follow tank opening subtly when exploded so labels remain anchored near the basin
        if (a.id.startsWith('T0')) {
          this._projVec.y += this.currentExplodeTank * 0.65;
        }
        this._projVec.project(this.camera);
        const visible = this._projVec.z < 1 && this._projVec.z > -1;
        const x = (this._projVec.x * 0.5 + 0.5) * width;
        const y = (-this._projVec.y * 0.5 + 0.5) * height;
        projected.push({
          id: a.id,
          code: a.code,
          subLabel: a.subLabel,
          x,
          y,
          visible: visible && x > 40 && x < width - 40 && y > 55 && y < height - 90,
        });
      }
      this.callbacks.onLabelsProject(projected);
    }

    // Project 3D field annotation pins to 2D screen coordinates
    if (!this.annotationsEnabled || this.pinDataList.length === 0) {
      this.callbacks.onPinsProject([]);
    } else {
      const projectedPins: ProjectedPin[] = [];
      for (let i = 0; i < this.pinDataList.length; i++) {
        const ann = this.pinDataList[i];
        this._projVec.set(ann.position[0], ann.position[1] + 0.56, ann.position[2]);
        this._projVec.project(this.camera);
        const visible = this._projVec.z < 1 && this._projVec.z > -1;
        const x = (this._projVec.x * 0.5 + 0.5) * width;
        const y = (-this._projVec.y * 0.5 + 0.5) * height;
        projectedPins.push({
          id: ann.id,
          index: ann.index,
          title: ann.title,
          category: ann.category,
          resolved: ann.resolved,
          x,
          y,
          visible: visible && x > 24 && x < width - 24 && y > 48 && y < height - 70,
        });
      }
      this.callbacks.onPinsProject(projectedPins);
    }

    // Project live auto-detected zone tooltip while hovering in Pin Placement Mode
    if (this.callbacks.onPinHoverProject) {
      if (this.pinPlacementMode && this.pinHoverValid && this.hoverGhostPin.visible) {
        const hp = this.hoverGhostPin.position;
        this._projVec.set(hp.x, hp.y + 0.56, hp.z);
        this._projVec.project(this.camera);
        const visible = this._projVec.z < 1 && this._projVec.z > -1;
        const x = (this._projVec.x * 0.5 + 0.5) * width;
        const y = (-this._projVec.y * 0.5 + 0.5) * height;
        this.callbacks.onPinHoverProject({
          x,
          y,
          visible: visible && x > 24 && x < width - 24 && y > 48 && y < height - 60,
          zoneLabel: this.pinHoverZoneLabel,
          elevationY: hp.y,
        });
      } else {
        this.callbacks.onPinHoverProject(null);
      }
    }

    // Project completed 3D distance measurements
    if (!this.measurementsEnabled || this.measurementList.length === 0) {
      this.callbacks.onMeasurementsProject([]);
    } else {
      const projectedMeasures: ProjectedMeasurement[] = [];
      for (let i = 0; i < this.measurementList.length; i++) {
        const m = this.measurementList[i];
        this._measureMid.set(
          (m.p1.position[0] + m.p2.position[0]) * 0.5,
          (m.p1.position[1] + m.p2.position[1]) * 0.5,
          (m.p1.position[2] + m.p2.position[2]) * 0.5
        );
        this._measureMid.project(this.camera);
        const visible = this._measureMid.z < 1 && this._measureMid.z > -1;
        const x = (this._measureMid.x * 0.5 + 0.5) * width;
        const y = (-this._measureMid.y * 0.5 + 0.5) * height;
        projectedMeasures.push({
          id: m.id,
          index: m.index,
          distanceM: m.distanceM,
          x,
          y,
          visible: visible && x > 24 && x < width - 24 && y > 48 && y < height - 70,
        });
      }
      this.callbacks.onMeasurementsProject(projectedMeasures);
    }

    // Project live measurement midpoint while picking Point 2
    if (this.measureMode && this.measureDraftStartPos && this.measureHoverValid) {
      const s = this.measureDraftStartPos;
      const e = this.measureHoverPos;
      const dx = e.x - s.x;
      const dy = e.y - s.y;
      const dz = e.z - s.z;
      const distanceM = Math.hypot(dx, dy, dz);
      const horizDistM = Math.hypot(dx, dz);

      this._measureMid.set((s.x + e.x) * 0.5, (s.y + e.y) * 0.5, (s.z + e.z) * 0.5);
      this._measureMid.project(this.camera);
      const visible = this._measureMid.z < 1 && this._measureMid.z > -1;
      const x = (this._measureMid.x * 0.5 + 0.5) * width;
      const y = (-this._measureMid.y * 0.5 + 0.5) * height;

      this.callbacks.onLiveMeasureProject({
        distanceM,
        horizDistM,
        dyM: dy,
        x,
        y,
        visible: visible && x > 20 && x < width - 20 && y > 44 && y < height - 60,
      });
    } else {
      this.callbacks.onLiveMeasureProject(null);
    }

    // Project active 3D Clash Detection & Cast-in-place Sleeve badges
    if (this.callbacks.onClashesProject) {
      const visibleMarkers = this.getVisibleClashMarkers();
      if (visibleMarkers.length === 0) {
        this.callbacks.onClashesProject([]);
      } else {
        const projectedClashes: ProjectedClash[] = [];
        for (let i = 0; i < visibleMarkers.length; i++) {
          const m = visibleMarkers[i];
          this._projVec.set(m.position[0], m.position[1] + 0.16, m.position[2]);
          this._projVec.project(this.camera);
          const visible = this._projVec.z < 1 && this._projVec.z > -1;
          const x = (this._projVec.x * 0.5 + 0.5) * width;
          const y = (-this._projVec.y * 0.5 + 0.5) * height;
          projectedClashes.push({
            id: m.id,
            index: m.index,
            kind: m.kind,
            severity: m.severity,
            x,
            y,
            visible: visible && x > 24 && x < width - 24 && y > 48 && y < height - 70,
          });
        }
        this.callbacks.onClashesProject(projectedClashes);
      }
    }

    // Emit T02 Equalization live wastewater inflow telemetry (docked cleanly at top-right HUD)
    if (this.callbacks.onT02TelemetryProject) {
      this.callbacks.onT02TelemetryProject({
        x: 0,
        y: 0,
        visible: this.t02WaterEnabled,
        inflowM3h: this.t02InflowM3h,
        outflowM3h: this.t02OutflowM3h,
        waterLevelM: this.t02WaterLevelM,
        volumeM3: this.t02VolumeM3,
        simSpeed: this.simSpeed,
        simPlaying: this.simPlaying,
        accumulating: this.t02Accumulating,
      });
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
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
    } else {
      this.frameId = window.setTimeout(cb, 85);
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.1);

    // 1. Smooth exponential damping for camera preset/focus transitions
    if (this.camAnimating) {
      const lambda = 5.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camGoalPos.x, lambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camGoalPos.y, lambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camGoalPos.z, lambda, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camGoalTarget.x, lambda, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camGoalTarget.y, lambda, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camGoalTarget.z, lambda, dt);

      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.04 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.04
      ) {
        this.camAnimating = false;
      }
    }

    this.controls.autoRotate =
      this.autoRotateEnabled &&
      !this.camAnimating &&
      !this.pinPlacementMode &&
      !this.measureMode;
    this.controls.update(dt);

    // 2. Smooth segmented exploded-view layer separation (staggered auto-explode on tank select + manual slider)
    const autoActive =
      this.autoExplodeEnabled &&
      !this.autoExplodeCollapsed &&
      this.autoExplodeActiveTank !== null;

    let targetTank = this.explodeSegments.tank ? this.targetExplode : 0;
    let targetPiping = this.explodeSegments.piping ? this.targetExplode : 0;
    let targetEquip = this.explodeSegments.equipment ? this.targetExplode : 0;

    if (autoActive) {
      this.autoExplodeTimer = Math.min(this.autoExplodeTimer + dt, 2.0);
      if (this.explodeSegments.tank) {
        targetTank = Math.max(targetTank, 1.0);
      }
      if (this.explodeSegments.piping && this.autoExplodeTimer >= 0.22) {
        targetPiping = Math.max(targetPiping, 1.0);
      }
      if (this.explodeSegments.equipment && this.autoExplodeTimer >= 0.44) {
        targetEquip = Math.max(targetEquip, 1.0);
      }
    }

    // Lift order: Tank Cover -> Piping -> Equipment; Reverse collapse order: Equipment -> Piping -> Tank Cover
    const lambdaTank = targetTank >= this.currentExplodeTank ? 5.4 : 4.3;
    const lambdaPiping = targetPiping >= this.currentExplodePiping ? 5.2 : 5.6;
    const lambdaEquip = targetEquip >= this.currentExplodeEquip ? 5.0 : 7.4;

    this.currentExplodeTank = THREE.MathUtils.damp(this.currentExplodeTank, targetTank, lambdaTank, dt);
    this.currentExplodePiping = THREE.MathUtils.damp(this.currentExplodePiping, targetPiping, lambdaPiping, dt);
    this.currentExplodeEquip = THREE.MathUtils.damp(this.currentExplodeEquip, targetEquip, lambdaEquip, dt);
    this.currentExplode = Math.max(
      this.currentExplodeTank,
      this.currentExplodePiping,
      this.currentExplodeEquip
    );

    this.tanks.coverSlabGroup.position.y = this.currentExplodeTank * 3.45;
    this.equip.trenchGratingGroup.position.y = this.currentExplodeTank * 2.95;
    this.projectInlet.coverGroup.position.y = this.currentExplodeTank * 2.75;
    this.projectOutlet.coverGroup.position.y = this.currentExplodeTank * 2.75;

    this.piping.pipingGroup.position.y = this.currentExplodePiping * 2.25;
    this.piping.pipeSimGroup.position.y = this.currentExplodePiping * 2.25;
    this.projectInlet.pipingGroup.position.y = this.currentExplodePiping * 2.25;
    this.projectInlet.pipeSimGroup.position.y = this.currentExplodePiping * 2.25;
    this.projectOutlet.pipingGroup.position.y = this.currentExplodePiping * 2.25;
    this.projectOutlet.pipeSimGroup.position.y = this.currentExplodePiping * 2.25;

    this.equip.tankEquipGroup.position.y = this.currentExplodeEquip * 1.25;
    this.tanks.internalsGroup.position.y = this.currentExplodeEquip * 1.25;

    // Update 4-corner vertical dashed alignment guide lines for the selected tank (zero GC)
    const guideTank = this.autoExplodeActiveTank;
    const guideTopY = Math.max(
      this.currentExplodeTank * 3.45,
      this.currentExplodePiping * 2.25,
      this.currentExplodeEquip * 1.25
    );
    if (guideTank && guideTopY > 0.08) {
      const p = this.explodeGuidePositions;
      const y0 = 0.02;
      const y1 = guideTopY;
      // Corner 1: (xMin, zMin)
      p[0] = guideTank.xMin; p[1] = y0; p[2] = guideTank.zMin;
      p[3] = guideTank.xMin; p[4] = y1; p[5] = guideTank.zMin;
      // Corner 2: (xMax, zMin)
      p[6] = guideTank.xMax; p[7] = y0; p[8] = guideTank.zMin;
      p[9] = guideTank.xMax; p[10] = y1; p[11] = guideTank.zMin;
      // Corner 3: (xMax, zMax)
      p[12] = guideTank.xMax; p[13] = y0; p[14] = guideTank.zMax;
      p[15] = guideTank.xMax; p[16] = y1; p[17] = guideTank.zMax;
      // Corner 4: (xMin, zMax)
      p[18] = guideTank.xMin; p[19] = y0; p[20] = guideTank.zMax;
      p[21] = guideTank.xMin; p[22] = y1; p[23] = guideTank.zMax;

      const posAttr = this.explodeGuideLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.needsUpdate = true;
      this.explodeGuideLines.computeLineDistances();
      (this.explodeGuideLines.material as THREE.LineDashedMaterial).opacity = THREE.MathUtils.clamp(
        this.currentExplode * 1.4,
        0,
        0.65
      );
      this.explodeGuideLines.visible = true;
    } else {
      this.explodeGuideLines.visible = false;
    }

    // 3. Process animations (MX03 propellers, tank water level cycles & surface waves, bubbles, MBBR, waterfalls, pipe tracers)
    this.simActiveFactor = THREE.MathUtils.damp(
      this.simActiveFactor,
      this.simPlaying ? 1.0 : 0.0,
      7.0,
      dt
    );
    this.aerationBoostFactor = THREE.MathUtils.damp(
      this.aerationBoostFactor,
      this.aerationBoost ? 1.0 : 0.0,
      4.5,
      dt
    );
    for (let i = 0; i < this.tanks.waterSurfaces.length; i++) {
      const ws = this.tanks.waterSurfaces[i];
      ws.uniforms.uSimActive.value = this.simActiveFactor;
      if (ws.tankId === 'T02' || ws.tankId === 'T04') {
        ws.uniforms.uAerationBoost.value = this.aerationBoostFactor;
      }
    }
    this.piping.setSimActive(this.simActiveFactor, this.aerationBoostFactor);
    this.projectInlet.setSimActive(this.simActiveFactor);
    this.projectOutlet.setSimActive(this.simActiveFactor);

    if (this.simPlaying) {
      const spd = this.simSpeed;
      this.simElapsed += dt * spd;
      const aeroRate = 1.0 + this.aerationBoostFactor * 2.0; // Smoothly scales 1.0x -> 3.0x aerobic bubble speed
      this.aeroPhaseElapsed += dt * spd * aeroRate;
      const simT = this.simElapsed;

      // Spin MX03 submersible mixer propellers
      for (let i = 0; i < this.equip.mixerPropellers.length; i++) {
        this.equip.mixerPropellers[i].rotation.x += dt * 7.5 * spd;
      }

      // Dynamic tank water levels (bulk volume + wave surface + meniscus rim + GPU uniforms)
      for (let i = 0; i < this.tanks.waterSurfaces.length; i++) {
        const ws = this.tanks.waterSurfaces[i];
        const primary = Math.sin(simT * ws.levelFreq + ws.phase) * ws.levelAmp;
        const secondary = Math.sin(simT * ws.levelFreq * 2.15 + ws.phase * 1.4) * ws.secondaryAmp;
        const nextDepth = Math.max(0.35, ws.baseH + primary + secondary);
        const nextY = ws.baseY + (nextDepth - ws.baseH);

        ws.currentY = nextY;
        ws.mesh.position.y = nextY;
        ws.rimMesh.position.y = nextY + 0.008;
        ws.volumeMesh.scale.y = Math.max(0.1, (nextDepth - 0.02) / ws.baseH);
        ws.uniforms.uTime.value = simT;
        this.tanks.waterLevelMap.set(ws.tankId, nextY);

        if (ws.tankId === 'T02') {
          this.t02WaterLevelM = nextDepth;
          this.t02VolumeM3 = nextDepth * 9.088;
        }
      }

      // Update bubbles, MBBR carriers, inter-basin flow particles, surface rings, waterfalls, and pipe tracers
      this.piping.updateSimulation(
        dt,
        simT,
        1.0,
        this.tanks.waterLevelMap,
        this.aeroPhaseElapsed,
        this.aerationBoostFactor,
        this.simSpeed
      );
      this.projectInlet.updateSimulation(dt, simT, 1.0);
      this.projectOutlet.updateSimulation(dt, simT, 1.0);
    }

    // Compute live T02 Equalization inflow telemetry (m3/h) synced to simSpeed & live tank level slope
    const t02Ws = this.tanks.waterSurfaces.find((w) => w.tankId === 'T02');
    if (t02Ws) {
      const simT = this.simElapsed;
      const dDepth =
        t02Ws.levelAmp * t02Ws.levelFreq * Math.cos(simT * t02Ws.levelFreq + t02Ws.phase) +
        t02Ws.secondaryAmp *
          t02Ws.levelFreq *
          2.15 *
          Math.cos(simT * t02Ws.levelFreq * 2.15 + t02Ws.phase * 1.4);
      const maxSlope = t02Ws.levelAmp * t02Ws.levelFreq + t02Ws.secondaryAmp * t02Ws.levelFreq * 2.15;
      const normSlope = maxSlope > 0 ? THREE.MathUtils.clamp(dDepth / maxSlope, -1, 1) : 0;
      const diurnal = Math.sin(simT * 0.14 + 1.05) * 0.36;
      const rawInflow = THREE.MathUtils.clamp(3.16 + normSlope * 1.38 + diurnal, 1.42, 4.86);
      this.t02InflowM3h = rawInflow * this.simActiveFactor;
      this.t02OutflowM3h = 2.2 * this.simActiveFactor;
      this.t02Accumulating = this.t02InflowM3h >= this.t02OutflowM3h;
    }

    // 3.5. 3D Field Annotation Pin Animations (staggered fade-in on reveal + pulse on selection)
    this.pinAnimElapsed += dt;
    if (this.annotationsEnabled && this.pinVisualEntries.length > 0) {
      this.pinFadeElapsed = Math.min(this.pinFadeElapsed + dt, 2.0);
      const pulseCycle = 1.45;
      const phase = (this.pinAnimElapsed % pulseCycle) / pulseCycle;
      const breath = 0.5 + 0.5 * Math.sin(this.pinAnimElapsed * 4.4);

      for (let i = 0; i < this.pinVisualEntries.length; i++) {
        const entry = this.pinVisualEntries[i];
        const delay = Math.min(entry.order * 0.045, 0.26);
        const rawFade = THREE.MathUtils.clamp((this.pinFadeElapsed - delay) / 0.38, 0, 1);
        const fade = 1 - Math.pow(1 - rawFade, 3);

        entry.stemMat.opacity = fade;
        entry.headMat.opacity = fade;
        entry.baseMat.opacity = 0.65 * fade;

        const revealScale = 0.82 + 0.18 * fade;
        if (entry.id === this.selectedPinId) {
          entry.group.scale.setScalar((1.22 + 0.16 * breath) * revealScale);
          entry.headMat.emissiveIntensity = 0.36 + 0.78 * breath;

          entry.pulseRing.visible = true;
          entry.pulseRing.scale.setScalar(1.0 + phase * 2.8);
          entry.pulseRingMat.opacity = (1.0 - phase) * (1.0 - phase) * 0.85 * fade;

          entry.pulseHalo.visible = true;
          entry.pulseHalo.scale.setScalar(1.0 + phase * 1.45);
          entry.pulseHaloMat.opacity = (1.0 - phase) * 0.42 * fade;
        } else {
          entry.group.scale.setScalar(revealScale);
          entry.headMat.emissiveIntensity = 0.22;
          entry.pulseRing.visible = false;
          entry.pulseHalo.visible = false;
        }
      }
    }

    // 3.6. 3D Clash Detection Red Warning Beacon Animation (smooth zero-GC 3D sonar pulse)
    this.clashAnimElapsed += dt;
    if (this.clashOverlayEnabled && this.clashVisualEntries.length > 0) {
      const phase = (this.clashAnimElapsed % 1.6) / 1.6;
      const breath = 0.5 + 0.5 * Math.sin(this.clashAnimElapsed * 5.2);
      for (let i = 0; i < this.clashVisualEntries.length; i++) {
        const entry = this.clashVisualEntries[i];
        const isSel = entry.id === this.selectedClashId;
        const isClash = entry.kind === 'clash';
        if (isClash || isSel) {
          entry.ringMesh.visible = true;
          entry.ringMesh.scale.setScalar((isSel ? 1.35 : 0.95) + phase * (isSel ? 2.6 : 1.7));
          entry.ringMat.opacity = (1.0 - phase) * (1.0 - phase) * (isSel ? 0.92 : 0.68);
          entry.boxFillMat.opacity = (isSel ? 0.34 : 0.2) + breath * (isSel ? 0.22 : 0.14);
        } else {
          entry.ringMesh.visible = false;
          entry.boxFillMat.opacity = 0.14;
        }
      }
    }

    // 4. Render frame & project 3D labels
    this.renderer.render(this.scene, this.camera);
    this.projectLabels();

    // 5. Throttled performance monitor telemetry (500ms window, zero work when closed)
    if (this.perfMonitorEnabled) {
      this.perfFrameCount++;
      const nowMs = performance.now();
      const elapsedMs = nowMs - this.perfLastSampleTime;
      if (elapsedMs >= 500) {
        const fps = Math.max(1, Math.round((this.perfFrameCount * 1000) / elapsedMs));
        const frameTimeMs = elapsedMs / Math.max(1, this.perfFrameCount);
        this.emitPerfSnapshot(fps, frameTimeMs);
        this.perfFrameCount = 0;
        this.perfLastSampleTime = nowMs;
      }
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
      this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
      this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
      this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.renderer.domElement.remove();
    }
    this.controls?.dispose();
    this.tanks?.dispose();
    this.piping?.dispose();
    this.projectInlet?.dispose();
    this.projectOutlet?.dispose();
    this.nightLighting?.dispose();
    this.mats?.dispose();
    this.pinStemGeo.dispose();
    this.pinHeadGeo.dispose();
    this.pinPulseHaloGeo.dispose();
    this.pinBaseGeo.dispose();
    this.pinHitGeo.dispose();
    this.measurePtGeo.dispose();
    this.measureRingGeo.dispose();
    this.measureHitGeo.dispose();
    this.clashCoreGeo.dispose();
    this.clashRingGeo.dispose();
    this.clashHitGeo.dispose();
    this.measureDraftLine.geometry.dispose();
    (this.measureDraftLine.material as THREE.Material).dispose();
    this.measureDraftLineXray.geometry.dispose();
    (this.measureDraftLineXray.material as THREE.Material).dispose();
    this.measureDraftAuxLine.geometry.dispose();
    (this.measureDraftAuxLine.material as THREE.Material).dispose();
    if (this.explodeGuideLines) {
      this.explodeGuideLines.geometry.dispose();
      (this.explodeGuideLines.material as THREE.Material).dispose();
    }
    this.envTexture?.dispose();
    this.renderer?.dispose();
  }
}
