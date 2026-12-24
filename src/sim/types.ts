// Core data model. The whole game is one serialisable `GameState`; everything
// under `src/sim` is pure TypeScript with no DOM, React or Phaser imports.

export type RoomType =
  | 'server'
  | 'noc'
  | 'security'
  | 'office'
  | 'meeting'
  | 'reception'
  | 'electrical'
  | 'cooling'
  | 'storage'
  | 'highdensity'
  | 'hyperscale';

export type MaterialId = 'drywall' | 'insulated' | 'glass' | 'steel';

export interface Room {
  id: string;
  type: RoomType;
  x: number;
  y: number;
  w: number;
  h: number;
  material: MaterialId;
  temp: number;
}

export type ObjectCategory = 'compute' | 'network' | 'cooling' | 'power' | 'furniture';

export type ObjectStatus = 'online' | 'broken' | 'unpowered' | 'no-network' | 'overheated' | 'attacked';

export interface PlacedObject {
  id: string;
  defId: string;
  x: number;
  y: number;
  rot: 0 | 1;
  /** Server generation (1-3); only meaningful for compute. */
  gen: number;
  broken: boolean;
  /** Repair progress 0..1 while a technician works on it. */
  repair: number;
  status: ObjectStatus;
}

export interface ObjectDef {
  id: string;
  name: string;
  category: ObjectCategory;
  desc: string;
  w: number;
  h: number;
  cost: number;
  /** Monthly maintenance in EUR. */
  upkeep: number;
  /** Electrical draw of the device itself, kW (IT load for compute/network). */
  power: number;
  level: number;
  research?: string;
  /** Room types it may be placed in; undefined = any room. */
  rooms?: RoomType[];
  /** May also be placed outside the building. */
  outdoor?: boolean;
  outdoorOnly?: boolean;
  cpu?: number;
  gpu?: number;
  colo?: number;
  /** Network switch ports consumed by this device. */
  uses?: number;
  /** Switch ports provided. */
  ports?: number;
  /** Routing capacity, Gbps. */
  routing?: number;
  /** Internet uplink, Gbps. */
  uplink?: number;
  /** Monthly ISP fee for an uplink. */
  ispFee?: number;
  /** Cooling capacity, kW of heat removed. */
  cooling?: number;
  /** Cooling efficiency: heat removed per kW of electricity. */
  cop?: number;
  /** Chillers serve every room instead of only their own. */
  central?: boolean;
  /** Needs liquid cooling in the same room (or a central chiller). */
  liquid?: boolean;
  /** Power distribution capacity, kW. */
  pdu?: number;
  ups?: number;
  generator?: number;
  /** Electricity generated on site, kW. */
  produces?: number;
  security?: number;
  comfort?: number;
  /** Workstations for employees. */
  desks?: number;
}

export type Role =
  | 'network'
  | 'sysadmin'
  | 'cloud'
  | 'devops'
  | 'security'
  | 'electrician'
  | 'cooling'
  | 'manager';

export interface Look {
  skin: number;
  hair: number;
  style: number;
  shirt: number;
  pants: number;
}

export interface Employee {
  id: string;
  name: string;
  role: Role;
  skill: number;
  salary: number;
  look: Look;
}

export type ContractType = 'dedicated' | 'colocation' | 'cloud' | 'gpu' | 'ai' | 'hpc';

export interface Requirement {
  cpu: number;
  gpu: number;
  colo: number;
  /** Gbps */
  bandwidth: number;
}

export interface ContractOffer {
  id: string;
  customer: string;
  industry: string;
  type: ContractType;
  req: Requirement;
  /** Monthly fee, EUR. */
  monthly: number;
  /** Required uptime, e.g. 0.999. */
  sla: number;
  minSecurity: number;
  durationMonths: number;
  expiresAt: number;
  countered?: boolean;
  special?: 'government' | 'enterprise';
}

export interface Allocation {
  objectId: string;
  cpu: number;
  gpu: number;
  colo: number;
}

export interface Contract extends ContractOffer {
  startedAt: number;
  endsAt: number;
  satisfaction: number;
  /** Uptime accounting for the current billing month. */
  monthHours: number;
  monthDown: number;
  lastUptime: number;
  alloc: Allocation[];
  /** Fraction of the requirement currently being delivered, 0..1. */
  serving: number;
  earned: number;
}

export type EffectKind =
  | 'price-spike'
  | 'grid-outage'
  | 'net-outage'
  | 'cyberattack'
  | 'ai-surge'
  | 'heatwave';

export interface ActiveEffect {
  id: string;
  kind: EffectKind;
  startedAt: number;
  endsAt: number;
  /** Objects knocked offline by a cyberattack. */
  targets?: string[];
}

export interface Ledger {
  revenue: number;
  electricity: number;
  cooling: number;
  maintenance: number;
  connectivity: number;
  salaries: number;
  penalties: number;
  loans: number;
  other: number;
  /** Construction and purchases (capital expenditure). */
  capex: number;
}

export interface MonthRecord extends Ledger {
  month: number;
}

export interface Loan {
  id: string;
  principal: number;
  remaining: number;
  monthlyPayment: number;
}

export interface MissionState {
  id: string;
  kind: string;
  label: string;
  target: number;
  /** Value of the tracked counter when the mission was created. */
  base: number;
  reward: number;
  claimed: boolean;
}

export interface MissionBoard {
  period: string;
  list: MissionState[];
}

export interface Note {
  id: number;
  hour: number;
  kind: 'info' | 'good' | 'warn' | 'bad' | 'event';
  title: string;
  text: string;
}

export interface Stats {
  objectsBuilt: number;
  roomsBuilt: number;
  contractsAccepted: number;
  contractsCompleted: number;
  contractsLost: number;
  hired: number;
  repairs: number;
  researchDone: number;
  revenueTotal: number;
  expenseTotal: number;
  attacksRepelled: number;
  outagesSurvived: number;
  perfectMonths: number;
  healthyHours: number;
  peakMrr: number;
}

export interface Derived {
  power: {
    it: number;
    cooling: number;
    total: number;
    grid: number;
    gridOnline: boolean;
    distribution: number;
    supplied: number;
    onsite: number;
    ups: number;
    generator: number;
  };
  cooling: { capacity: number; heat: number; maxTemp: number };
  network: { bandwidth: number; demand: number; ports: number; portsUsed: number; uplinks: number };
  capacity: { cpu: number; gpu: number; colo: number };
  used: { cpu: number; gpu: number; colo: number };
  security: number;
  comfort: number;
  desks: number;
  revenueHour: number;
  expenseHour: number;
  warnings: string[];
}

export interface GameState {
  saveVersion: number;
  companyName: string;
  rng: number;
  nextId: number;
  money: number;
  hour: number;
  level: number;
  reputation: number;
  gridTier: number;
  rooms: Room[];
  objects: PlacedObject[];
  /** Doorway edge keys, maintained by the room actions. */
  doors: string[];
  raised: Record<string, true>;
  employees: Employee[];
  candidates: Employee[];
  candidatesAt: number;
  offers: ContractOffer[];
  nextOfferAt: number;
  contracts: Contract[];
  research: { done: string[]; active: { id: string; progress: number } | null };
  effects: ActiveEffect[];
  nextEventAt: number;
  loans: Loan[];
  ledger: Ledger;
  history: MonthRecord[];
  notes: Note[];
  stats: Stats;
  achievements: string[];
  daily: MissionBoard;
  weekly: MissionBoard;
  look: Look;
  derived: Derived;
}

/** Result of a player action. `error` is shown to the player verbatim. */
export type Result = { ok: true } | { ok: false; error: string };
