import type { MaterialId, RoomType } from '../types';

export const HOURS_PER_MONTH = 720;
export const PLOT_W = 40;
export const PLOT_H = 40;
export const START_MONEY = 10000;
export const BASE_ELECTRICITY_PRICE = 0.16; // EUR per kWh
export const AMBIENT_TEMP = 21;
export const BASE_UPLINK_GBPS = 1;
export const BASE_ISP_FEE = 80;
/** Wall sockets that come with the building. */
export const BASE_DISTRIBUTION_KW = 4;
/** Heat every server room sheds on its own (windows, walls). */
export const PASSIVE_COOLING_KW = 2.4;
export const OVERDRAFT_LIMIT = -5000;

export interface RoomDef {
  id: RoomType;
  name: string;
  desc: string;
  level: number;
  research?: string;
  tileCost: number;
  minSize: number;
}

export const ROOMS: RoomDef[] = [
  { id: 'server', name: 'Server Room', level: 1, tileCost: 120, minSize: 3, desc: 'Where server racks live.' },
  { id: 'office', name: 'Office', level: 1, tileCost: 90, minSize: 3, desc: 'Desks here boost staff productivity by 10%.' },
  { id: 'electrical', name: 'Electrical Room', level: 2, tileCost: 110, minSize: 2, desc: 'UPS and generators placed here are 25% stronger.' },
  { id: 'storage', name: 'Storage Room', level: 2, tileCost: 70, minSize: 2, desc: 'Spare shelves here count double.' },
  { id: 'reception', name: 'Reception', level: 2, tileCost: 100, minSize: 3, desc: 'Customers visit: offers arrive more often.' },
  { id: 'noc', name: 'Network Operations Center', level: 2, tileCost: 140, minSize: 3, desc: 'Monitoring cuts hardware failures by 20%.' },
  { id: 'meeting', name: 'Meeting Room', level: 2, tileCost: 100, minSize: 3, desc: 'Sign bigger contracts (+5%).' },
  { id: 'security', name: 'Security Room', level: 2, tileCost: 130, minSize: 3, desc: '+12 security.' },
  { id: 'cooling', name: 'Cooling Room', level: 3, tileCost: 130, minSize: 3, desc: 'Home of central chillers. Chillers here are 15% stronger.' },
  { id: 'highdensity', name: 'High-Density Room', level: 4, research: 'density', tileCost: 450, minSize: 4, desc: 'For high-density, NVIDIA and AI hardware. +15% cooling efficiency.' },
  { id: 'hyperscale', name: 'Hyperscale Hall', level: 7, research: 'hyperscale', tileCost: 900, minSize: 8, desc: 'Massive hall. +25% cooling efficiency, +10% compute.' },
];

export const ROOM_BY_ID = Object.fromEntries(ROOMS.map((r) => [r.id, r])) as Record<RoomType, RoomDef>;

export const MATERIALS: { id: MaterialId; name: string; level: number; tileCost: number; desc: string }[] = [
  { id: 'drywall', name: 'Painted Drywall', level: 1, tileCost: 0, desc: 'Standard walls.' },
  { id: 'insulated', name: 'Insulated Panels', level: 2, tileCost: 60, desc: '+10% cooling efficiency in the room.' },
  { id: 'glass', name: 'Glass Partitions', level: 3, tileCost: 80, desc: '+4 staff comfort per room.' },
  { id: 'steel', name: 'Reinforced Steel', level: 4, tileCost: 140, desc: '+3 security per room.' },
];

export const RAISED_FLOOR_COST = 60;

export const GRID_TIERS = [
  { kw: 9, cost: 0, fee: 30 },
  { kw: 25, cost: 1500, fee: 90 },
  { kw: 75, cost: 5000, fee: 220 },
  { kw: 250, cost: 18000, fee: 600 },
  { kw: 800, cost: 55000, fee: 1600 },
  { kw: 2500, cost: 160000, fee: 4200 },
  { kw: 8000, cost: 500000, fee: 11000 },
  { kw: 25000, cost: 1500000, fee: 30000 },
  { kw: 80000, cost: 5000000, fee: 80000 },
];

export interface LevelDef {
  level: number;
  title: string;
  mrr: number;
  contracts: number;
  reputation: number;
  reward: number;
}

export const LEVELS: LevelDef[] = [
  { level: 1, title: 'Small server room', mrr: 0, contracts: 0, reputation: 0, reward: 0 },
  { level: 2, title: 'Small datacenter', mrr: 3500, contracts: 2, reputation: 0, reward: 2000 },
  { level: 3, title: 'Colocation provider', mrr: 12000, contracts: 4, reputation: 35, reward: 6000 },
  { level: 4, title: 'Enterprise datacenter', mrr: 45000, contracts: 6, reputation: 40, reward: 25000 },
  { level: 5, title: 'Cloud infrastructure provider', mrr: 150000, contracts: 8, reputation: 45, reward: 80000 },
  { level: 6, title: 'AI computing facility', mrr: 650000, contracts: 12, reputation: 50, reward: 250000 },
  { level: 7, title: 'Hyperscale datacenter', mrr: 3500000, contracts: 16, reputation: 55, reward: 900000 },
  { level: 8, title: 'Global datacenter company', mrr: 12000000, contracts: 22, reputation: 60, reward: 3000000 },
];

export interface TechDef {
  id: string;
  name: string;
  desc: string;
  level: number;
  cost: number;
  hours: number;
  requires?: string[];
}

export const TECH: TechDef[] = [
  { id: 'aisles', name: 'Hot/Cold Aisle Containment', level: 1, cost: 1500, hours: 72, desc: '+20% cooling capacity.' },
  { id: 'psu', name: 'Titanium Power Supplies', level: 2, cost: 4000, hours: 120, desc: '-10% power draw of all IT equipment.' },
  { id: 'monitoring', name: 'Remote Monitoring', level: 2, cost: 5000, hours: 120, desc: '-35% hardware failures.' },
  { id: 'gpu', name: 'GPU Computing', level: 3, cost: 9000, hours: 168, desc: 'Unlocks GPU Server Racks and GPU customers.' },
  { id: 'gen2', name: 'Gen-2 Server Platform', level: 3, cost: 15000, hours: 240, desc: '+30% compute on new racks; upgrade old ones.' },
  { id: 'sdn', name: 'Software-Defined Networking', level: 3, cost: 8000, hours: 168, desc: '+30% effective bandwidth.' },
  { id: 'virtualization', name: 'Virtualization Platform', level: 4, cost: 30000, hours: 240, desc: '+20% CPU capacity and unlocks Cloud customers.' },
  { id: 'density', name: 'High-Density Design', level: 4, cost: 35000, hours: 240, desc: 'Unlocks High-Density rooms and racks.' },
  { id: 'green', name: 'Renewable Power Agreement', level: 4, cost: 40000, hours: 200, desc: '-20% electricity price.' },
  { id: 'zerotrust', name: 'Zero Trust Security', level: 4, cost: 25000, hours: 200, desc: '+25 security.' },
  { id: 'liquid', name: 'Liquid Cooling', level: 5, cost: 90000, hours: 320, requires: ['density'], desc: 'Unlocks liquid cooling CDUs and NVIDIA GPU Clusters.' },
  { id: 'gen3', name: 'Gen-3 Server Platform', level: 5, cost: 150000, hours: 360, requires: ['gen2'], desc: '+70% compute over Gen-1 on new racks.' },
  { id: 'ai', name: 'AI Computing Infrastructure', level: 6, cost: 400000, hours: 480, requires: ['liquid', 'gpu'], desc: 'Unlocks AI Supercluster Pods and AI training customers.' },
  { id: 'hyperscale', name: 'Hyperscale Architecture', level: 7, cost: 1200000, hours: 600, requires: ['density'], desc: 'Unlocks Hyperscale Halls and Compute Pods.' },
  { id: 'global', name: 'Global Edge Network', level: 7, cost: 2000000, hours: 720, requires: ['sdn'], desc: '+20% value on every new contract.' },
];

export const TECH_BY_ID = Object.fromEntries(TECH.map((t) => [t.id, t])) as Record<string, TechDef>;

/** Compute multiplier for each server generation. */
export const GEN_MULT = [1, 1, 1.3, 1.7];
