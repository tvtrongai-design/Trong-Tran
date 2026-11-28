import * as THREE from 'three';
import { EQUIPMENT_ITEMS, TANK_FLOOR_Y } from '../data/wwtpData';
import { MaterialLibrary } from './materials';

export interface EquipmentBuildResult {
  tankEquipGroup: THREE.Group;
  controlHouseStructureGroup: THREE.Group;
  controlHouseEquipGroup: THREE.Group;
  trenchGroup: THREE.Group;
  trenchGratingGroup: THREE.Group;
  mixerPropellers: THREE.Object3D[];
  diffuserPositions: THREE.Vector3[];
  hitProxies: THREE.Mesh[];
  highlightBoxes: Map<string, THREE.LineSegments>;
  labelAnchors: { id: string; code: string; subLabel: string; pos: THREE.Vector3 }[];
}

function createSubmersiblePump(mats: MaterialLibrary, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  // 1. Cast-iron suction base strainer
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.09, 14), mats.castIronPump);
  base.position.y = 0.045;
  g.add(base);
  // 2. Volute casing
  const volute = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.11, 16), mats.castIronPump);
  volute.position.y = 0.145;
  g.add(volute);
  // 3. Motor body (industrial blue)
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.24, 16), mats.pumpAccentBlue);
  motor.position.y = 0.32;
  g.add(motor);
  // 4. Top cap & lifting handle
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.115, 0.05, 14), mats.castIronPump);
  cap.position.y = 0.465;
  g.add(cap);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 14, Math.PI), mats.inox304);
  handle.position.y = 0.49;
  g.add(handle);
  // 5. Auto-coupling discharge elbow & vertical riser stub
  const elbow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.09), mats.castIronPump);
  elbow.position.set(0.15, 0.15, 0);
  g.add(elbow);
  // 6. Stainless guide rail pole
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 3.25, 8), mats.inox304);
  rail.position.set(0.19, 1.65, 0);
  g.add(rail);

  g.scale.setScalar(scale);
  return g;
}

function createSubmersibleMixer(mats: MaterialLibrary): { group: THREE.Group; propeller: THREE.Group } {
  const g = new THREE.Group();
  // Stainless vertical guide mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.35, 10), mats.inox304);
  mast.position.set(0, 1.675, 0);
  g.add(mast);

  // Mounting bracket collar
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), mats.castIronPump);
  collar.position.set(0, 0.95, 0);
  g.add(collar);

  // Horizontal motor barrel (MR21NF250)
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.36, 16), mats.pumpAccentBlue);
  motor.rotation.z = Math.PI / 2;
  motor.position.set(0.22, 0.95, 0);
  g.add(motor);

  // Flow shroud ring
  const shroud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.14, 20, 1, true),
    mats.inox304
  );
  shroud.material = mats.inox304.clone();
  (shroud.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  shroud.rotation.z = Math.PI / 2;
  shroud.position.set(0.46, 0.95, 0);
  g.add(shroud);

  // Spinning 3-blade stainless propeller
  const propeller = new THREE.Group();
  propeller.position.set(0.45, 0.95, 0);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), mats.inox304);
  propeller.add(hub);
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.13, 0.055), mats.inox304);
    const angle = (i * Math.PI * 2) / 3;
    blade.position.set(0, Math.cos(angle) * 0.07, Math.sin(angle) * 0.07);
    blade.rotation.x = angle;
    blade.rotation.y = 0.35;
    propeller.add(blade);
  }
  g.add(propeller);
  return { group: g, propeller };
}

function createDiffuser(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 10), mats.pipeAir);
  stem.position.y = 0.04;
  g.add(stem);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.11, 0.045, 18), mats.castIronPump);
  body.position.y = 0.095;
  g.add(body);
  const membrane = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.018, 18), mats.diffuserRubber);
  membrane.position.y = 0.125;
  g.add(membrane);
  return g;
}

function createRootBlower(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  // Concrete vibration-isolation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.72), mats.concreteFloor);
  plinth.position.y = 0.07;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Steel base frame with rubber anti-vibration pads
  const skid = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 0.58), mats.castIronPump);
  skid.position.y = 0.17;
  g.add(skid);

  // Electric motor (2.2 kW) with cooling fins
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.42, 18), mats.blowerMotor);
  motor.rotation.z = Math.PI / 2;
  motor.position.set(-0.18, 0.38, -0.06);
  motor.castShadow = true;
  g.add(motor);

  // Twin-lobe Root Blower head (shifted forward slightly to give clean rear discharge clearance)
  const lobe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.34, 18), mats.blowerBody);
  lobe1.rotation.z = Math.PI / 2;
  lobe1.position.set(0.18, 0.44, 0.1);
  lobe1.castShadow = true;
  g.add(lobe1);
  const lobe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.34, 18), mats.blowerBody);
  lobe2.rotation.z = Math.PI / 2;
  lobe2.position.set(0.18, 0.31, 0.1);
  g.add(lobe2);

  // Yellow V-belt safety guard
  const beltGuard = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.34), mats.pipeAir);
  beltGuard.position.set(-0.02, 0.38, 0.02);
  g.add(beltGuard);

  // Vertical intake filter silencer (front/top of blower head, Z = +0.10)
  const intakeNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12), mats.castIronPump);
  intakeNeck.position.set(0.18, 0.59, 0.1);
  g.add(intakeNeck);
  const intakeSilencer = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.32, 16), mats.blowerBody);
  intakeSilencer.position.set(0.18, 0.8, 0.1);
  intakeSilencer.castShadow = true;
  g.add(intakeSilencer);

  // Rear discharge silencer drum (clearly separated at Z = -0.22 so intake & discharge never clash)
  const dischConnector = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.26, 12), mats.inox304);
  dischConnector.rotation.x = Math.PI / 2;
  dischConnector.position.set(0.18, 0.36, -0.08);
  g.add(dischConnector);
  const dischSilencer = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.34, 16), mats.blowerMotor);
  dischSilencer.rotation.z = Math.PI / 2;
  dischSilencer.position.set(0.18, 0.36, -0.24);
  dischSilencer.castShadow = true;
  g.add(dischSilencer);

  // Flexible heat-resistant bellows joint on discharge vertical exit (X=+0.18, Z=-0.28)
  const bellowsBase = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.16, 12), mats.inox304);
  bellowsBase.position.set(0.18, 0.5, -0.28);
  g.add(bellowsBase);
  for (let b = 0; b < 3; b++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.011, 8, 14), mats.diffuserRubber);
    rib.rotation.x = Math.PI / 2;
    rib.position.set(0.18, 0.6 + b * 0.036, -0.28);
    g.add(rib);
  }

  // SUS304 hot-side discharge stub up to Y = 1.00 (joins piping network seamlessly at world Z = -6.98)
  const dischStub = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.32, 12), mats.inox304);
  dischStub.position.set(0.18, 0.85, -0.28);
  g.add(dischStub);

  // Mandatory Pressure Relief Valve (PRV - Van an toàn xả áp) on side tee of discharge stub
  const prvTee = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 10), mats.inox304);
  prvTee.rotation.z = Math.PI / 2;
  prvTee.position.set(0.25, 0.78, -0.28);
  g.add(prvTee);
  const prvBody = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.13, 12), mats.pipeAir);
  prvBody.position.set(0.32, 0.84, -0.28);
  g.add(prvBody);
  const prvCap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.045, 12), mats.valveRed);
  prvCap.position.set(0.32, 0.925, -0.28);
  g.add(prvCap);

  // Dial pressure gauge facing front service aisle (+Z)
  const gaugeStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.07, 8), mats.inox304);
  gaugeStem.rotation.x = Math.PI / 2;
  gaugeStem.position.set(0.18, 0.92, -0.23);
  g.add(gaugeStem);
  const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.024, 14), mats.inox304);
  gauge.rotation.x = Math.PI / 2;
  gauge.position.set(0.18, 0.92, -0.19);
  g.add(gauge);

  return g;
}

function createPressureFilterColumn(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  // Base skirt
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.18, 22), mats.castIronPump);
  skirt.position.y = 0.09;
  g.add(skirt);
  // Lower dome
  const botDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 22, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    mats.frpFilterBlue
  );
  botDome.position.y = 0.42;
  g.add(botDome);
  // Main Composite FRP cylinder
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.15, 24), mats.frpFilterBlue);
  cyl.position.y = 0.995;
  cyl.castShadow = true;
  g.add(cyl);
  // Upper dome
  const topDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    mats.frpFilterBlue
  );
  topDome.position.y = 1.57;
  g.add(topDome);
  // Top multi-port flange & manual valve head (Y = 1.88 inlet, Y = 1.72 rear backwash port)
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.22, 16), mats.castIronPump);
  head.position.y = 1.9;
  g.add(head);

  // Front top inlet nozzle stub (Z = +0.10..+0.32, Y = 1.88 — mates directly with pump discharge riser)
  const topInletStub = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.26, 12), mats.pipeProcess);
  topInletStub.rotation.x = Math.PI / 2;
  topInletStub.position.set(0, 1.88, 0.2);
  g.add(topInletStub);
  const topInletFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.025, 12), mats.castIronPump);
  topInletFlange.rotation.x = Math.PI / 2;
  topInletFlange.position.set(0, 1.88, 0.32);
  g.add(topInletFlange);

  // Front bottom filtered-water outlet nozzle stub (Z = +0.20..+0.32, Y = 0.36 — mates directly with clean collector)
  const botOutletStub = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.22, 12), mats.pipeClean);
  botOutletStub.rotation.x = Math.PI / 2;
  botOutletStub.position.set(0, 0.36, 0.24);
  g.add(botOutletStub);
  const botOutletFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.025, 12), mats.castIronPump);
  botOutletFlange.rotation.x = Math.PI / 2;
  botOutletFlange.position.set(0, 0.36, 0.32);
  g.add(botOutletFlange);

  // Rear backwash drain port (Z = -0.22..-0.32, Y = 1.72 — mates directly with backwash header to T01-B)
  const bwStub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 10), mats.pipeRaw);
  bwStub.rotation.x = Math.PI / 2;
  bwStub.position.set(0, 1.72, -0.22);
  g.add(bwStub);
  const bwFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.024, 12), mats.castIronPump);
  bwFlange.rotation.x = Math.PI / 2;
  bwFlange.position.set(0, 1.72, -0.32);
  g.add(bwFlange);

  // P1 (inlet) & P2 (outlet) differential pressure gauges mounted cleanly on front face
  const p1Gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.024, 14), mats.inox304);
  p1Gauge.rotation.x = Math.PI / 2;
  p1Gauge.position.set(0.11, 1.88, 0.31);
  g.add(p1Gauge);

  const p2Gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.024, 14), mats.inox304);
  p2Gauge.rotation.x = Math.PI / 2;
  p2Gauge.position.set(0.11, 0.48, 0.33);
  g.add(p2Gauge);

  return g;
}

function createCentrifugalPump(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  // Oriented along Z: Motor at rear (-Z), Volute in front (+Z), Axial Suction facing +Z, Radial Discharge straight UP (+Y)
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.48), mats.concreteFloor);
  base.position.y = 0.04;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.26, 16), mats.pumpAccentBlue);
  motor.rotation.x = Math.PI / 2;
  motor.position.set(0, 0.2, -0.09);
  motor.castShadow = true;
  g.add(motor);

  const shaftCoupling = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 12), mats.castIronPump);
  shaftCoupling.rotation.x = Math.PI / 2;
  shaftCoupling.position.set(0, 0.2, 0.055);
  g.add(shaftCoupling);

  const volute = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 18), mats.inox304);
  volute.rotation.x = Math.PI / 2;
  volute.position.set(0, 0.2, 0.11);
  volute.castShadow = true;
  g.add(volute);

  // Axial suction flange facing +Z (world Z = pumpZ + 0.18)
  const suctFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14), mats.castIronPump);
  suctFlange.rotation.x = Math.PI / 2;
  suctFlange.position.set(0, 0.2, 0.175);
  g.add(suctFlange);

  // Top radial discharge flange facing +Y (world Y = 0.34, Z = pumpZ + 0.11)
  const dischFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 14), mats.castIronPump);
  dischFlange.position.set(0, 0.33, 0.11);
  g.add(dischFlange);

  return g;
}

function createChemicalTankSkid(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  // Containment bund floor + outer perimeter lip
  const bund = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.1, 0.96), mats.concreteFloor);
  bund.position.y = 0.05;
  bund.receiveShadow = true;
  g.add(bund);

  // Perimeter containment curb walls (prevent chemical spills from reaching walkways)
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.16, 0.05), mats.trenchConcrete);
  frontLip.position.set(0, 0.12, 0.455);
  g.add(frontLip);
  const backLip = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.16, 0.05), mats.trenchConcrete);
  backLip.position.set(0, 0.12, -0.455);
  g.add(backLip);
  [-1.345, 1.345].forEach((ex) => {
    const sideLip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.96), mats.trenchConcrete);
    sideLip.position.set(ex, 0.12, 0);
    g.add(sideLip);
  });

  // 3 internal chemical-segregation bund divider walls (isolates Molasses / PAC Acid / Na2CO3 Alkali / Chlorine Oxidizer!)
  [-0.64, 0.0, 0.64].forEach((dx) => {
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.18, 0.88), mats.trenchConcrete);
    divider.position.set(dx, 0.13, 0);
    divider.castShadow = true;
    g.add(divider);
  });

  // 4 PE tanks: ChT01 (Mật rỉ), ChT04 (PAC), ChT03 (Na2CO3), ChT02 (Chlorine)
  const chemColors = [0x6b3a19, 0xd97706, 0x94a3b8, 0x14b8a6];
  const tankOffsets = [-0.96, -0.32, 0.32, 0.96];

  tankOffsets.forEach((ox, i) => {
    // PE translucent cylinder
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.85, 18), mats.chemTankPE);
    tank.position.set(ox, 0.525, -0.11);
    tank.castShadow = true;
    g.add(tank);

    // Internal liquid level
    const liqMat = new THREE.MeshStandardMaterial({
      color: chemColors[i],
      roughness: 0.3,
      metalness: 0.05,
    });
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.58, 16), liqMat);
    liq.position.set(ox, 0.4, -0.11);
    g.add(liq);

    // Lid + top agitator motor
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 18), mats.castIronPump);
    lid.position.set(ox, 0.97, -0.11);
    g.add(lid);
    const mixer = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 12), mats.blowerMotor);
    mixer.position.set(ox, 1.07, -0.11);
    g.add(mixer);

    // Tank-to-pump suction pipe + inline Y-strainer (connects tank lower wall z=+0.12 to pump z=+0.28)
    const suctPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), mats.pipeChem);
    suctPipe.rotation.x = Math.PI / 2;
    suctPipe.position.set(ox, 0.22, 0.18);
    g.add(suctPipe);
    const yStrainer = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 8), mats.castIronPump);
    yStrainer.rotation.x = Math.PI / 4;
    yStrainer.position.set(ox, 0.2, 0.19);
    g.add(yStrainer);

    // Metering pump ĐL-01..04 mounted in front of each tank inside its own segregated cell
    const dlBase = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.15), mats.castIronPump);
    dlBase.position.set(ox, 0.17, 0.28);
    g.add(dlBase);
    const dlTag = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.16), liqMat);
    dlTag.position.set(ox, 0.25, 0.28);
    g.add(dlTag);
    const dlHead = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.11, 10), mats.inox304);
    dlHead.position.set(ox, 0.32, 0.28);
    g.add(dlHead);

    // Back-pressure / anti-siphon relief valve assembly above metering head
    const bpValve = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.045, 10), mats.valveRed);
    bpValve.position.set(ox, 0.365, 0.28);
    g.add(bpValve);
  });

  return g;
}

function createOdorScrubberTower(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  // Base sump tank (H = 0.55m, D = 0.64m)
  const sump = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.55, 22), mats.frpScrubberGrey);
  sump.position.y = 0.275;
  sump.castShadow = true;
  g.add(sump);

  // Main packed scrubbing column (D500 x H2100mm)
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 2.1, 24), mats.frpScrubberGrey);
  col.position.y = 1.6;
  col.castShadow = true;
  g.add(col);

  // Flanged joints
  [0.55, 1.35, 2.15, 2.65].forEach((fy) => {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.045, 22), mats.castIronPump);
    fl.position.y = fy;
    g.add(fl);
  });

  // Top cone reducer & exhaust stack through roof (+3.50 to +4.65)
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.26, 0.35, 20), mats.frpScrubberGrey);
  cone.position.y = 2.825;
  g.add(cone);

  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.6, 18), mats.pipeOdor);
  stack.position.y = 3.8;
  g.add(stack);

  // Rain cap on exhaust stack
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 16), mats.inox304);
  cap.position.y = 4.68;
  g.add(cap);

  // Recirculation pump DP (0.20 kW) on plinth at local (-0.44, 0, +0.06) with COMPLETE closed-loop suction & discharge piping
  const dpPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.24), mats.concreteFloor);
  dpPlinth.position.set(-0.44, 0.03, 0.06);
  g.add(dpPlinth);
  const dp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.18), mats.pumpAccentBlue);
  dp.position.set(-0.44, 0.14, 0.06);
  dp.castShadow = true;
  g.add(dp);

  // Horizontal suction pipe + isolation valve connecting BH sump lower port (-0.28) directly into DP suction (-0.44)
  const dpSuction = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 10), mats.pipeChem);
  dpSuction.rotation.z = Math.PI / 2;
  dpSuction.position.set(-0.35, 0.14, 0.06);
  g.add(dpSuction);
  const dpSuctValve = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 10), mats.valveRed);
  dpSuctValve.rotation.z = Math.PI / 2;
  dpSuctValve.position.set(-0.35, 0.14, 0.06);
  g.add(dpSuctValve);

  // Vertical discharge riser directly out of DP top (-0.44, 0.22, +0.06) up to spray header (Y = 2.02) + elbow into column
  const recircRiser = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.82, 10), mats.pipeChem);
  recircRiser.position.set(-0.44, 1.13, 0.06);
  g.add(recircRiser);
  const recircTop = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10), mats.pipeChem);
  recircTop.rotation.z = Math.PI / 2;
  recircTop.position.set(-0.34, 2.02, 0.06);
  g.add(recircTop);
  // Operator-height isolation valve + pressure gauge on DP discharge riser (Y = 1.25)
  const dpDischValve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.05, 12), mats.castIronPump);
  dpDischValve.position.set(-0.44, 1.25, 0.06);
  g.add(dpDischValve);
  const dpWheel = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 8, 12), mats.valveRed);
  dpWheel.position.set(-0.44, 1.25, 0.13);
  g.add(dpWheel);

  // Centrifugal odor extraction fan QH (1.50 kW) in front of scrubber (world Z = -5.10)
  // Motor mounted on -X side so axial suction eye faces +X directly toward the East odor duct (zero sharp reversals!)
  const fanBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.36), mats.concreteFloor);
  fanBase.position.set(-0.08, 0.04, 0.85);
  g.add(fanBase);

  const fanHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 20), mats.pipeOdor);
  fanHousing.rotation.z = Math.PI / 2;
  fanHousing.position.set(0, 0.36, 0.85);
  fanHousing.castShadow = true;
  g.add(fanHousing);

  // Axial suction collar facing +X (world X = 1.54, Y = 0.36, Z = -5.10) with anti-vibration flex collar
  const suctionCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.1, 14), mats.diffuserRubber);
  suctionCollar.rotation.z = Math.PI / 2;
  suctionCollar.position.set(0.12, 0.36, 0.85);
  g.add(suctionCollar);

  const fanMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.26, 14), mats.blowerMotor);
  fanMotor.rotation.z = Math.PI / 2;
  fanMotor.position.set(-0.22, 0.32, 0.85);
  g.add(fanMotor);

  // Discharge duct from top/rear of QH volute through flexible connector cleanly into lower side of BH tower
  const dischFlex = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.1, 14), mats.diffuserRubber);
  dischFlex.rotation.x = Math.PI / 2;
  dischFlex.position.set(0, 0.58, 0.66);
  g.add(dischFlex);

  const fanDuct = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.44, 12), mats.pipeOdor);
  fanDuct.rotation.x = Math.PI / 2;
  fanDuct.position.set(0, 0.58, 0.42);
  g.add(fanDuct);

  return g;
}

export function buildEquipment(mats: MaterialLibrary): EquipmentBuildResult {
  const tankEquipGroup = new THREE.Group();
  tankEquipGroup.name = 'SubmergedTankEquipment';

  const controlHouseStructureGroup = new THREE.Group();
  controlHouseStructureGroup.name = 'ControlHouseStructure';

  const controlHouseEquipGroup = new THREE.Group();
  controlHouseEquipGroup.name = 'ControlHouseEquipment';

  const trenchGroup = new THREE.Group();
  trenchGroup.name = 'TechnicalTrench';

  const trenchGratingGroup = new THREE.Group();
  trenchGratingGroup.name = 'TechnicalTrenchGratings';

  const mixerPropellers: THREE.Object3D[] = [];
  const diffuserPositions: THREE.Vector3[] = [];
  const hitProxies: THREE.Mesh[] = [];
  const highlightBoxes = new Map<string, THREE.LineSegments>();
  const labelAnchors: { id: string; code: string; subLabel: string; pos: THREE.Vector3 }[] = [];

  // =========================================================================
  // 1. SUBMERGED PUMPS & MIXERS INSIDE TANKS (12.11 SPEC: NO WP03 IN T03!)
  // =========================================================================

  // T01-A: 02x WP-01A-A/B sludge pumps in hopper pit
  [-4.8, -4.4].forEach((px) => {
    const p = createSubmersiblePump(mats, 0.95);
    p.position.set(px, TANK_FLOOR_Y, 1.1);
    tankEquipGroup.add(p);
  });

  // T01-B: 02x WP01B-A/B raw sewage transfer pumps
  [-4.85, -4.35].forEach((px) => {
    const p = createSubmersiblePump(mats, 0.95);
    p.position.set(px, TANK_FLOOR_Y, -1.25);
    tankEquipGroup.add(p);
  });

  // T02: 02x WP02-A/B equalization pumps inside East Inox 304 cage
  [2.52, 2.92].forEach((px) => {
    const p = createSubmersiblePump(mats, 0.92);
    p.position.set(px, TANK_FLOOR_Y, -1.55);
    tankEquipGroup.add(p);
  });

  // T03: 02x MX03 submersible mixers (MR21NF250) at diagonal corners (NO WP03!)
  const mx1 = createSubmersibleMixer(mats);
  mx1.group.position.set(5.15, TANK_FLOOR_Y, -1.65);
  mx1.group.rotation.y = Math.PI * 0.72;
  tankEquipGroup.add(mx1.group);
  mixerPropellers.push(mx1.propeller);

  const mx2 = createSubmersibleMixer(mats);
  mx2.group.position.set(3.85, TANK_FLOOR_Y, 1.65);
  mx2.group.rotation.y = -Math.PI * 0.28;
  tankEquipGroup.add(mx2.group);
  mixerPropellers.push(mx2.propeller);

  // T04: 02x WP04-A/B Nitrate internal recycle pumps inside West Inox 304 cage
  [1.25, 1.65].forEach((px) => {
    const p = createSubmersiblePump(mats, 1.0);
    p.position.set(px, TANK_FLOOR_Y, 0.65);
    tankEquipGroup.add(p);
  });

  // T05: 02x WP05-A/B RAS/WAS sludge pumps in center pyramid hopper
  [-0.48, -0.12].forEach((px) => {
    const p = createSubmersiblePump(mats, 0.9);
    p.position.set(px, TANK_FLOOR_Y, 1.1);
    tankEquipGroup.add(p);
  });

  // T07B: 02x WP07B-A/B clean effluent pumps
  [-2.12, -1.72].forEach((px) => {
    const p = createSubmersiblePump(mats, 0.98);
    p.position.set(px, TANK_FLOOR_Y, -1.35);
    tankEquipGroup.add(p);
  });

  // =========================================================================
  // 2. 21 FINE BUBBLE DIFFUSERS (10 in T02, 10 in T04, 1 in T06)
  // =========================================================================
  // T02: 2 rows x 5 diffusers (avoiding East WP02 pump cage)
  const t02DiffX = [-0.85, -0.15, 0.55, 1.25, 1.95];
  const t02DiffZ = [-1.55, -0.65];
  t02DiffZ.forEach((dz) => {
    // Bottom air distribution manifold bar
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.0, 8), mats.pipeAir);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0.55, TANK_FLOOR_Y + 0.08, dz);
    tankEquipGroup.add(bar);

    t02DiffX.forEach((dx) => {
      const diff = createDiffuser(mats);
      diff.position.set(dx, TANK_FLOOR_Y + 0.06, dz);
      tankEquipGroup.add(diff);
      diffuserPositions.push(new THREE.Vector3(dx, TANK_FLOOR_Y + 0.2, dz));
    });
  });

  // T04: 2 rows x 5 diffusers
  const t04DiffX = [1.2, 1.65, 2.1, 2.55, 3.0];
  const t04DiffZ = [1.05, 1.65];
  t04DiffZ.forEach((dz) => {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.0, 8), mats.pipeAir);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(2.1, TANK_FLOOR_Y + 0.08, dz);
    tankEquipGroup.add(bar);

    t04DiffX.forEach((dx) => {
      const diff = createDiffuser(mats);
      diff.position.set(dx, TANK_FLOOR_Y + 0.06, dz);
      tankEquipGroup.add(diff);
      diffuserPositions.push(new THREE.Vector3(dx, TANK_FLOOR_Y + 0.2, dz));
    });
  });

  // T06: 1 diffuser at center
  const t06Diff = createDiffuser(mats);
  t06Diff.position.set(-2.5, TANK_FLOOR_Y + 0.06, 1.1);
  tankEquipGroup.add(t06Diff);
  diffuserPositions.push(new THREE.Vector3(-2.5, TANK_FLOOR_Y + 0.2, 1.1));

  // =========================================================================
  // 3. TECHNICAL TRENCH (MƯƠNG KỸ THUẬT DỌC + NHÁNH SONG SONG GOM ỐNG TẬP TRUNG)
  // =========================================================================
  // Main longitudinal trench along North edge of Tank Cluster (X = -5.55 to +5.65, Z = -2.80)
  // Interior clear width 0.76m (Z = -3.18 to -2.42) accommodates all parallel pipes, recessed FLOWTECH, breather & East effluent line
  const mainTrenchLen = 11.2;
  const mainTrenchCX = 0.05;
  const mainTrenchCZ = -2.8;

  // Concrete bottom slab + sand bed + two side walls (flush with +0.000 driveway)
  const tBot = new THREE.Mesh(new THREE.BoxGeometry(mainTrenchLen, 0.1, 0.96), mats.trenchConcrete);
  tBot.position.set(mainTrenchCX, -0.7, mainTrenchCZ);
  tBot.receiveShadow = true;
  trenchGroup.add(tBot);

  const tSand = new THREE.Mesh(new THREE.BoxGeometry(mainTrenchLen - 0.1, 0.09, 0.76), mats.trenchSand);
  tSand.position.set(mainTrenchCX, -0.605, mainTrenchCZ);
  trenchGroup.add(tSand);

  [-0.43, 0.43].forEach((oz) => {
    const wMesh = new THREE.Mesh(new THREE.BoxGeometry(mainTrenchLen, 0.65, 0.1), mats.trenchConcrete);
    wMesh.position.set(mainTrenchCX, -0.325, mainTrenchCZ + oz);
    wMesh.receiveShadow = true;
    trenchGroup.add(wMesh);
  });

  // Widened parallel bridge feeder trench at South-East wall corner near Odor Scrubber BH (X = +1.50, clear 0.96m)
  const bridgeLen = 1.12;
  const bridgeCX = 1.5;
  const bridgeCZ = -3.76;
  const bBot = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.1, bridgeLen), mats.trenchConcrete);
  bBot.position.set(bridgeCX, -0.7, bridgeCZ);
  bBot.receiveShadow = true;
  trenchGroup.add(bBot);
  const bSand = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.09, bridgeLen), mats.trenchSand);
  bSand.position.set(bridgeCX, -0.605, bridgeCZ);
  trenchGroup.add(bSand);
  [-0.53, 0.53].forEach((ox) => {
    const bw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.65, bridgeLen), mats.trenchConcrete);
    bw.position.set(bridgeCX + ox, -0.325, bridgeCZ);
    bw.receiveShadow = true;
    trenchGroup.add(bw);
  });

  // Waterproof concrete splash curb around the Wet Pipe Entry Portal (East corner)
  const entryCurb = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 0.32), mats.trenchConcrete);
  entryCurb.position.set(bridgeCX, 0.06, -4.28);
  entryCurb.castShadow = true;
  entryCurb.receiveShadow = true;
  trenchGroup.add(entryCurb);

  // Dedicated SEGREGATED DRY ELECTRICAL DUCT at South-West corner below EP cabinet (X = -5.25, 6.4m away from chemicals!)
  const elecDuctBot = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, bridgeLen), mats.trenchConcrete);
  elecDuctBot.position.set(-5.25, -0.36, bridgeCZ);
  trenchGroup.add(elecDuctBot);
  const elecCurb = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.28), mats.trenchConcrete);
  elecCurb.position.set(-5.25, 0.06, -4.28);
  trenchGroup.add(elecCurb);

  // Indoor flush-grated recessed low-level pump suction & backwash floor channel (Z = -4.78, X = -0.82..+1.72)
  // Eliminates inverted U-loop air-lock on FP07A suction while keeping the indoor floor 100% flat & walkable!
  const indoorFloorGrate = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.024, 0.34), mats.gratingMetal);
  indoorFloorGrate.position.set(0.45, 0.008, -4.78);
  trenchGratingGroup.add(indoorFloorGrate);

  // Flush load-bearing removable grating cover panels (Y = -0.01, top flush with +0.000 driveway)
  const mainGrate = new THREE.Mesh(new THREE.BoxGeometry(mainTrenchLen, 0.03, 0.88), mats.gratingMetal);
  mainGrate.position.set(mainTrenchCX, -0.008, mainTrenchCZ);
  trenchGratingGroup.add(mainGrate);
  const bridgeGrate = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.03, bridgeLen - 0.18), mats.gratingMetal);
  bridgeGrate.position.set(bridgeCX, -0.008, bridgeCZ + 0.08);
  trenchGratingGroup.add(bridgeGrate);
  const elecGrate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, bridgeLen - 0.18), mats.gratingMetal);
  elecGrate.position.set(-5.25, -0.008, bridgeCZ + 0.08);
  trenchGratingGroup.add(elecGrate);

  // =========================================================================
  // 4. CONTROL HOUSE ARCHITECTURE (NHÀ ĐIỀU HÀNH +0.000 đến +3.500 — BV 06 & 14)
  // Footprint: X = -5.60 to +2.20 (7.80m), Z = -4.20 to -8.00 (3.80m)
  // =========================================================================
  const houseW = 7.8;
  const houseD = 3.8;
  const houseH = 3.5;
  const houseCX = -1.7;
  const houseCZ = -6.1;

  // Floor slab (+0.000 to -0.250) with recessed equipment pipe trench channel
  const hFloor = new THREE.Mesh(new THREE.BoxGeometry(houseW, 0.25, houseD), mats.concreteFloor);
  hFloor.position.set(houseCX, -0.125, houseCZ);
  hFloor.receiveShadow = true;
  controlHouseStructureGroup.add(hFloor);
  const hFloorEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(houseW, 0.25, houseD)),
    mats.concreteEdgeLine
  );
  hFloorEdges.position.copy(hFloor.position);
  controlHouseStructureGroup.add(hFloorEdges);

  // Back wall (North, Z = -8.00), Left wall (West, X = -5.60), Right wall (East, X = +2.20)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(houseW, houseH, 0.18), mats.concreteHouseWall);
  backWall.position.set(houseCX, houseH / 2, -7.91);
  controlHouseStructureGroup.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, houseH, houseD), mats.concreteHouseWall);
  leftWall.position.set(-5.51, houseH / 2, houseCZ);
  controlHouseStructureGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, houseH, houseD), mats.concreteHouseWall);
  rightWall.position.set(2.11, houseH / 2, houseCZ);
  controlHouseStructureGroup.add(rightWall);

  // Structural corner columns & overhead roof beam outline (keeps South face open for Section B-B!)
  const colPositions: [number, number][] = [
    [-5.5, -4.3],
    [-1.7, -4.3],
    [2.1, -4.3],
    [-5.5, -7.9],
    [-1.7, -7.9],
    [2.1, -7.9],
  ];
  colPositions.forEach(([cx, cz]) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, houseH, 0.24), mats.concreteFloor);
    col.position.set(cx, houseH / 2, cz);
    col.castShadow = true;
    controlHouseStructureGroup.add(col);
  });

  // Mezzanine / Roof slab (+3.500) — translucent so Plan view stays unobstructed
  const roof = new THREE.Mesh(new THREE.BoxGeometry(houseW + 0.2, 0.16, houseD + 0.2), mats.concreteSlabTop);
  roof.position.set(houseCX, houseH + 0.08, houseCZ);
  controlHouseStructureGroup.add(roof);
  const roofEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(houseW + 0.2, 0.16, houseD + 0.2)),
    mats.concreteEdgeLine
  );
  roofEdges.position.copy(roof.position);
  controlHouseStructureGroup.add(roofEdges);

  // =========================================================================
  // 5. CONTROL HOUSE EQUIPMENT (EXACTLY MATCHING DRAWING 6 & 14)
  // =========================================================================

  // 5a. Tủ điện điều khiển trung tâm EP (Left wall, facing East & South)
  const panelGroup = new THREE.Group();
  const panelBody = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.75, 1.1), mats.panelCabinet);
  panelBody.position.y = 0.975;
  panelBody.castShadow = true;
  panelGroup.add(panelBody);
  const panelPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 1.14), mats.castIronPump);
  panelPlinth.position.y = 0.06;
  panelGroup.add(panelPlinth);
  // Graphic front face oriented towards +X and +Z
  const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.65), mats.panelFrontFace);
  faceMesh.rotation.y = Math.PI / 2;
  faceMesh.position.set(0.28, 0.98, 0);
  panelGroup.add(faceMesh);
  panelGroup.position.set(-5.05, 0, -5.85);
  controlHouseEquipGroup.add(panelGroup);

  // 5b. 02 Máy thổi khí Root Blower AB04-A & AB04-B (2.20 kW)
  const blowerA = createRootBlower(mats);
  blowerA.position.set(-3.4, 0, -6.7);
  controlHouseEquipGroup.add(blowerA);

  const blowerB = createRootBlower(mats);
  blowerB.position.set(-2.1, 0, -6.7);
  controlHouseEquipGroup.add(blowerB);

  // 5c. 04 Cụm bồn & bơm định lượng hóa chất ChT01..04 / ĐL01..04
  const chemSkid = createChemicalTankSkid(mats);
  chemSkid.position.set(-2.4, 0, -4.95);
  controlHouseEquipGroup.add(chemSkid);

  // 5d. 02 Bơm ly tâm cấp lọc FP07A-A/B (0.90 kW)
  const fpA = createCentrifugalPump(mats);
  fpA.position.set(-0.65, 0, -5.35);
  controlHouseEquipGroup.add(fpA);

  const fpB = createCentrifugalPump(mats);
  fpB.position.set(0.25, 0, -5.35);
  controlHouseEquipGroup.add(fpB);

  // 5e. 02 Cột lọc áp lực Composite FT07-A & FT07-B (10 bar)
  const ftA = createPressureFilterColumn(mats);
  ftA.position.set(-0.65, 0, -6.8);
  controlHouseEquipGroup.add(ftA);

  const ftB = createPressureFilterColumn(mats);
  ftB.position.set(0.25, 0, -6.8);
  controlHouseEquipGroup.add(ftB);

  // 5f. Tháp hấp thụ khử mùi BH (D500×H2100) + Quạt QH (1.5 kW) + Bơm DP (0.2 kW)
  const scrubber = createOdorScrubberTower(mats);
  scrubber.position.set(1.45, 0, -5.95);
  controlHouseEquipGroup.add(scrubber);

  // 5g. Đồng hồ lưu lượng điện từ FLOWTECH R250 (recessed cleanly inside technical trench below +0.000 driveway)
  const flowMeter = new THREE.Group();
  const fmBody = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.24, 14), mats.pumpAccentBlue);
  fmBody.rotation.z = Math.PI / 2;
  flowMeter.add(fmBody);
  const fmHead = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.1), mats.castIronPump);
  fmHead.position.y = 0.135;
  flowMeter.add(fmHead);
  const fmScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.1, 0.065),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  fmScreen.position.set(0, 0.135, 0.052);
  flowMeter.add(fmScreen);
  flowMeter.position.set(-3.15, -0.36, -2.48);
  controlHouseEquipGroup.add(flowMeter);

  // =========================================================================
  // 6. CLICK HIT PROXIES, HIGHLIGHT BOXES & 3D LABEL ANCHORS FOR EQUIPMENT
  // =========================================================================
  const equipProxyDims: Record<string, { pos: [number, number, number]; size: [number, number, number] }> = {
    AB04: { pos: [-2.75, 0.6, -6.7], size: [2.4, 1.25, 1.0] },
    FT07: { pos: [-0.2, 1.05, -6.8], size: [1.7, 2.15, 1.0] },
    FP07A: { pos: [-0.2, 0.35, -5.35], size: [1.5, 0.7, 0.65] },
    ChT: { pos: [-2.4, 0.65, -4.95], size: [2.8, 1.3, 1.05] },
    BH: { pos: [1.45, 1.65, -5.75], size: [1.25, 3.3, 1.7] },
    EP: { pos: [-5.05, 0.95, -5.85], size: [0.75, 1.9, 1.3] },
    FLOWTECH: { pos: [-3.15, -0.3, -2.48], size: [0.46, 0.42, 0.42] },
    TRENCH: { pos: [0.5, -0.3, -3.15], size: [6.8, 0.85, 1.95] },
    PROJECT_INLET: { pos: [-8.95, -0.45, 1.85], size: [4.7, 3.2, 2.75] },
    PROJECT_OUTLET: { pos: [9.15, -0.65, -2.15], size: [4.5, 2.55, 4.3] },
  };

  EQUIPMENT_ITEMS.forEach((eq) => {
    const cfg = equipProxyDims[eq.id];
    if (cfg) {
      const proxy = new THREE.Mesh(
        new THREE.BoxGeometry(...cfg.size),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      proxy.position.set(...cfg.pos);
      proxy.userData.entityId = eq.id;
      hitProxies.push(proxy);
      controlHouseEquipGroup.add(proxy);

      const hl = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(cfg.size[0] + 0.08, cfg.size[1] + 0.08, cfg.size[2] + 0.08)),
        new THREE.LineBasicMaterial({ color: 0x0284c7 })
      );
      hl.position.set(...cfg.pos);
      hl.visible = false;
      highlightBoxes.set(eq.id, hl);
      controlHouseEquipGroup.add(hl);
    }

    labelAnchors.push({
      id: eq.id,
      code: eq.code,
      subLabel:
        eq.id === 'TRENCH'
          ? '600×700 mm'
          : eq.id === 'PROJECT_INLET'
            ? 'HDPE D300 → T01-A'
            : eq.id === 'PROJECT_OUTLET'
              ? 'Đi âm → Cống D600'
              : eq.powerKw.split(' ')[0] + ' ' + (eq.powerKw.split(' ')[1] || ''),
      pos: new THREE.Vector3(...eq.anchorPos),
    });
  });

  return {
    tankEquipGroup,
    controlHouseStructureGroup,
    controlHouseEquipGroup,
    trenchGroup,
    trenchGratingGroup,
    mixerPropellers,
    diffuserPositions,
    hitProxies,
    highlightBoxes,
    labelAnchors,
  };
}
