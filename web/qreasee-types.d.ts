// Shared shapes for the browser client. Keep these in sync with src/model.rs,
// src/main.rs, and the JSON written by the Rust server.
// Document/Object/Sheet/Mesh types are generated in qreasee-generated.d.ts.

type QreaseePoint2 = [number, number];
type QreaseeView = 'perspective' | 'iso' | 'plan' | 'front' | 'right';
type QreaseeMaterial = 'brick' | 'hebel' | 'timber' | 'zinc' | 'clay_tile' |
  'concrete_tile' | 'glass' | 'grass' | 'sand' | 'asphalt' | 'metal' | 'paint' |
  'ceramic_white_40' | 'ceramic_beige_60' | 'ceramic_black_60' |
  `custom:${string}`;
type QreaseeTool =
  | 'select' | 'line' | 'arc' | 'offset' | 'rectangle' | 'circle'
  | 'pull' | 'move' | 'rotate' | 'scale' | 'erase' | 'measure'
  | 'section' | 'bucket' | 'orbit' | 'pan';

// Exposed by the bundled i18n module (web/studio/i18n-entry.js) to the legacy
// concatenated editor files.
declare function t(value: string): string;
declare function uiLocale(): string;
declare function initI18n(): void;
declare function setLanguage(language: string): void;
// Public API of the bundled comments module (web/studio/comments-entry.js).
declare function commentTargetObjects(id: string): QreaseeObject[];
declare function commentTargetName(id: string): string;
declare function renderComments(): void;
declare function focusCommentTarget(target: string): void;
declare function toggleComments(force?: boolean): void;
declare function closeCommentComposer(): void;
declare function showObjectMenu(target: string, clientX: number, clientY: number): void;
declare function showSectionMenu(section: QreaseeSectionPlane, clientX: number, clientY: number): void;
declare function hideObjectMenu(): void;
declare function drawCommentPins(): void;
declare function commentPinAt(point: QreaseePoint2): any | null;
// Public API of the bundled units/measurement module (web/studio/units-entry.js).
interface QreaseeMeasurement {
  primary?: number;
  secondary?: number;
  invalid?: boolean;
}
declare var displayUnit: string;
declare const unitFactors: Record<string, number>;
declare const displayLength: (value: number) => number;
declare const lengthLabel: (value: number) => string;
declare function measurement(tool?: string): QreaseeMeasurement | null;
declare function measurementError(): void;
declare function updateLineLength(): void;
declare function setDisplayUnit(unit: string): string;
// Single mutable context exposed by the bundled state module.
declare const state: QreaseeState;
declare const camera: QreaseeCamera;
declare const identity: () => string;
declare const editorContext: import('./studio/editor-context').EditorContext;
declare const layoutRuntime: import('./studio/editor-context').LayoutRuntime;

interface QreaseeObjectEdit {
  type: 'object';
  before?: QreaseeObject | null;
  after?: QreaseeObject | null;
}

interface QreaseeBatchEdit {
  type: 'batch';
  before: QreaseeObject[];
  after: QreaseeObject[];
  replay?: boolean;
}

interface QreaseeSheetEdit {
  type: 'sheet';
  before: QreaseeSheet;
  after: QreaseeSheet;
}

interface QreaseeCommentEdit {
  type: 'comment';
  before?: QreaseeComment | null;
  after?: QreaseeComment | null;
}

interface QreaseeShareEdit {
  type: 'share';
  before: QreaseeShare;
  after: QreaseeShare;
}

interface QreaseeSectionEdit {
  type: 'section';
  before?: QreaseeSectionPlane | null;
  after?: QreaseeSectionPlane | null;
}

type QreaseeEdit = QreaseeObjectEdit | QreaseeBatchEdit | QreaseeSheetEdit |
  QreaseeCommentEdit | QreaseeShareEdit | QreaseeSectionEdit;

interface QreaseeChangeSet {
  delta?: false;
  document: QreaseeDocument;
  meshes: QreaseeMesh[];
  plans: QreaseeMesh[];
}

interface QreaseeDeltaChangeSet {
  delta: true;
  revision: number;
  meta: {
    sheet: QreaseeSheet;
    comments?: QreaseeComment[];
    sections?: QreaseeSectionPlane[];
    share?: QreaseeShare;
    faces_initialized?: boolean;
    schema_version?: number;
  };
  objects: { put: QreaseeObject[]; remove: string[] };
  meshes: { put: { id: string; mesh: QreaseeMesh }[]; remove: string[] };
  plans: { put: { id: string; plan: QreaseeMesh }[]; remove: string[] };
}

type QreaseeChanges = QreaseeChangeSet | QreaseeDeltaChangeSet;

interface QreaseeLinePreview {
  a: QreaseePoint;
  b: QreaseePoint;
}

interface QreaseeCursor {
  mode: 'model' | 'layout';
  x: number;
  y: number;
  z?: number;
  line?: QreaseeLinePreview;
  outline?: QreaseePoint[];
}

interface QreaseePeer {
  id: string;
  name: string;
  cursor: QreaseeCursor | null;
}

interface QreaseeFaceChanges {
  added: QreaseeObject[];
  removed: QreaseeObject[];
}

interface QreaseeResponse {
  changes?: QreaseeChanges | null;
  peers?: QreaseePeer[];
  online_count?: number;
  error?: string | null;
  can_manage?: boolean;
  role?: 'edit' | 'comment' | 'view';
  topology?: QreaseeFaceChanges | null;
  room?: string;
}

interface QreaseeLinePending {
  a: QreaseePoint;
  b: QreaseePoint | null;
  preview: QreaseePoint[];
  raw?: QreaseePoint | null;
}

declare const QreaseeLine: typeof import('./line-geometry');

interface QreaseeInference {
  world: QreaseePoint;
  label: string;
}

interface QreaseeHit {
  object: QreaseeObject;
  points: number[][];
  edges: boolean[] | null;
  world: QreaseePoint[];
  top: boolean;
  tone: number;
  cut: boolean;
  depth: number;
  smooth: boolean;
  quiet: boolean;
  section?: boolean;
  hidden?: boolean;
  hiddenEdgeIndices?: Set<number>;
  edgeHides?: ([number, number][] | undefined)[];
  key: string;
}

interface QreaseeCamera {
  yaw: number;
  pitch: number;
  axes: number[][] | null;
  scale: number;
  base: number;
  baseDistance: number;
  x: number;
  y: number;
  center: QreaseePoint;
  distance: number;
  perspective: boolean;
}

interface QreaseeState {
  room: string;
  client: string;
  name: string;
  doc: QreaseeDocument | null;
  meshes: QreaseeMesh[];
  plans: QreaseeMesh[];
  selected: Set<string>;
  inside: string | null;
  tool: QreaseeTool;
  layout: boolean;
  busy: boolean;
  snapping: boolean;
  inference: QreaseeInference | null;
  undo: any[];
  redo: any[];
  drag: any;
  arcPending: any;
  linePending: QreaseeLinePending | null;
  linePress: any;
  drawPending: any;
  movePending: any;
  rotatePending: any;
  offsetPending: any;
  offsetHover: any;
  measurePending: any;
  sectionPending: any;
  sectionHover: any;
  hits: QreaseeHit[];
  hoverKey: string | null;
  epoch: number;
  polling: boolean;
  syncFailures: number;
  peers: QreaseePeer[];
  cursor: QreaseeCursor | null;
  canManageShare: boolean;
  shareRole: 'edit' | 'comment' | 'view';
  showHidden: boolean;
}

interface QreaseeCloudConfig {
  url: string;
  key: string;
}

interface Window {
  t?: (value: string) => string;
  uiLocale?: () => string;
  initI18n?: () => void;
  setLanguage?: (language: string) => void;
  qreaseeDemoPost?: (url: string, request: any) => Promise<{ code: number; data: QreaseeResponse }>;
  qreaseeCloudPost?: boolean;
  qreaseeCloudConfig?: QreaseeCloudConfig;
  qreaseeErrors?: string[];
  __lastEditSummary?: any;
  qreaseeRenderer?: {
    contract: number;
    modes: readonly string[];
    storageKey: string;
    readonly preference: string;
    setPreference(mode: string): string;
    isMode(value: unknown): boolean;
    available(): string[];
    active(): any;
    get(id: string): any;
    register(renderer: any): void;
    renderScene(hits: any[], viewport: any, options?: any): any;
    stats(): any;
    resetStats(): any;
    probeWebGL2(): any;
  };
  qreaseeAuth?: {
    ready: Promise<unknown>;
    session(): Promise<{ access_token: string }>;
    readonly userId: string;
    readonly recentProjects: Array<{ id: string; title: string; updatedAt: number }>;
    rememberProject(project: { id: string; title: string; updatedAt: number }): Promise<void>;
    readonly displayName: string;
    readonly avatarUrl: string;
    readonly email: string;
    signOut(): Promise<void>;
  };
}
