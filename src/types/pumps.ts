export type Wp01bMode = 'off' | 'normal' | 'boost' | 'bypass';
export type Wp02Mode = 'off' | 'normal' | 'boost';
export type Mx03Mode = 'off' | 'forward' | 'reverse' | 'boost';
export type Wp04Mode = 'off' | 'normal' | 'boost' | 'reverse';
export type Wp05Mode = 'off' | 'ras' | 'was' | 'both';
export type Fp07aMode = 'off' | 'filter' | 'backwash';

export interface PumpOperationState {
  wp01b: Wp01bMode;
  wp02: Wp02Mode;
  mx03: Mx03Mode;
  wp04: Wp04Mode;
  wp05: Wp05Mode;
  fp07a: Fp07aMode;
}

export const DEFAULT_PUMP_STATES: PumpOperationState = {
  wp01b: 'normal',
  wp02: 'normal',
  mx03: 'forward',
  wp04: 'normal',
  wp05: 'ras',
  fp07a: 'filter',
};

export interface PumpScenarioPreset {
  id: string;
  label: string;
  description: string;
  states: PumpOperationState;
}

export const PUMP_SCENARIO_PRESETS: PumpScenarioPreset[] = [
  {
    id: 'standard',
    label: 'Vận hành chuẩn',
    description: 'Lưu lượng thiết kế 2,2 m³/h · Tuần hoàn Nitrat T04→T03 & RAS T05→T03',
    states: {
      wp01b: 'normal',
      wp02: 'normal',
      mx03: 'forward',
      wp04: 'normal',
      wp05: 'ras',
      fp07a: 'filter',
    },
  },
  {
    id: 'peak',
    label: 'Cao điểm 52,8 m³',
    description: 'Tăng tốc bơm nạp, khuấy T03, tuần hoàn NO₃⁻ và chạy song song RAS + WAS',
    states: {
      wp01b: 'boost',
      wp02: 'boost',
      mx03: 'boost',
      wp04: 'boost',
      wp05: 'both',
      fp07a: 'filter',
    },
  },
  {
    id: 'was-waste',
    label: 'Xả bùn WAS → T06',
    description: 'Chuyển hướng bơm bùn WP05 xả bùn dư sang bể chứa bùn T06 · Đảo chiều khuấy MX03',
    states: {
      wp01b: 'normal',
      wp02: 'normal',
      mx03: 'reverse',
      wp04: 'off',
      wp05: 'was',
      fp07a: 'filter',
    },
  },
  {
    id: 'backwash',
    label: 'Rửa ngược FT07',
    description: 'Bơm lọc FP07A rửa ngược cột lọc FT07 xả theo ống nâu nổi về T01-B · WP01B chạy bypass',
    states: {
      wp01b: 'bypass',
      wp02: 'normal',
      mx03: 'forward',
      wp04: 'normal',
      wp05: 'ras',
      fp07a: 'backwash',
    },
  },
];

export function isSamePumpState(a: PumpOperationState, b: PumpOperationState): boolean {
  return (
    a.wp01b === b.wp01b &&
    a.wp02 === b.wp02 &&
    a.mx03 === b.mx03 &&
    a.wp04 === b.wp04 &&
    a.wp05 === b.wp05 &&
    a.fp07a === b.fp07a
  );
}

export function normalizePumpStates(raw: unknown): PumpOperationState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PUMP_STATES };
  const r = raw as Record<string, unknown>;
  const wp01b: Wp01bMode =
    r.wp01b === 'off' || r.wp01b === 'normal' || r.wp01b === 'boost' || r.wp01b === 'bypass'
      ? r.wp01b
      : DEFAULT_PUMP_STATES.wp01b;
  const wp02: Wp02Mode =
    r.wp02 === 'off' || r.wp02 === 'normal' || r.wp02 === 'boost'
      ? r.wp02
      : DEFAULT_PUMP_STATES.wp02;
  const mx03: Mx03Mode =
    r.mx03 === 'off' || r.mx03 === 'forward' || r.mx03 === 'reverse' || r.mx03 === 'boost'
      ? r.mx03
      : DEFAULT_PUMP_STATES.mx03;
  const wp04: Wp04Mode =
    r.wp04 === 'off' || r.wp04 === 'normal' || r.wp04 === 'boost' || r.wp04 === 'reverse'
      ? r.wp04
      : DEFAULT_PUMP_STATES.wp04;
  const wp05: Wp05Mode =
    r.wp05 === 'off' || r.wp05 === 'ras' || r.wp05 === 'was' || r.wp05 === 'both'
      ? r.wp05
      : DEFAULT_PUMP_STATES.wp05;
  const fp07a: Fp07aMode =
    r.fp07a === 'off' || r.fp07a === 'filter' || r.fp07a === 'backwash'
      ? r.fp07a
      : DEFAULT_PUMP_STATES.fp07a;

  return { wp01b, wp02, mx03, wp04, wp05, fp07a };
}

export function getWp02OutflowM3h(mode: Wp02Mode): number {
  if (mode === 'off') return 0;
  if (mode === 'boost') return 3.85;
  return 2.2;
}

export function getWp01bInflowFactor(mode: Wp01bMode): number {
  if (mode === 'off') return 0;
  if (mode === 'bypass') return 0.15;
  if (mode === 'boost') return 1.55;
  return 1.0;
}

export function getMx03TargetVelocity(mode: Mx03Mode): number {
  if (mode === 'off') return 0;
  if (mode === 'reverse') return -1.1;
  if (mode === 'boost') return 1.85;
  return 1.0;
}
