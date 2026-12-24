import type { ObjectDef, RoomType } from '../types';

const DATA_ROOMS: RoomType[] = ['server', 'highdensity', 'hyperscale'];
const DENSE_ROOMS: RoomType[] = ['highdensity', 'hyperscale'];
const PLANT_ROOMS: RoomType[] = ['electrical', 'storage', 'server', 'highdensity', 'hyperscale'];

export const OBJECTS: ObjectDef[] = [
  // ---------------------------------------------------------------- compute
  {
    id: 'rack_basic', name: 'Server Rack', category: 'compute', level: 1,
    desc: '16 compute units for dedicated servers. The workhorse of a new datacenter.',
    w: 1, h: 1, cost: 2500, upkeep: 40, power: 2, cpu: 16, uses: 1, rooms: DATA_ROOMS,
  },
  {
    id: 'rack_colo', name: 'Colocation Rack', category: 'compute', level: 2,
    desc: '42U of space where customers install their own hardware.',
    w: 1, h: 1, cost: 1800, upkeep: 20, power: 1.6, colo: 42, uses: 1, rooms: DATA_ROOMS,
  },
  {
    id: 'rack_pro', name: 'Blade Server Rack', category: 'compute', level: 3,
    desc: '48 compute units in blade chassis.',
    w: 1, h: 1, cost: 7500, upkeep: 100, power: 5, cpu: 48, uses: 1, rooms: DATA_ROOMS,
  },
  {
    id: 'rack_gpu', name: 'GPU Server Rack', category: 'compute', level: 3, research: 'gpu',
    desc: '8 GPU units for rendering, ML inference and HPC.',
    w: 1, h: 1, cost: 26000, upkeep: 320, power: 9, gpu: 8, uses: 2, rooms: DATA_ROOMS,
  },
  {
    id: 'rack_dense', name: 'High-Density Rack', category: 'compute', level: 4, research: 'density',
    desc: '160 compute units. Needs a High-Density room or Hyperscale hall.',
    w: 1, h: 1, cost: 24000, upkeep: 260, power: 13, cpu: 160, uses: 2, rooms: DENSE_ROOMS,
  },
  {
    id: 'rack_nvidia', name: 'NVIDIA GPU Cluster', category: 'compute', level: 5, research: 'liquid',
    desc: '40 GPU units. Liquid cooled: needs a CDU in the room or a central chiller.',
    w: 1, h: 1, cost: 240000, upkeep: 2400, power: 34, gpu: 40, uses: 4, liquid: true, rooms: DENSE_ROOMS,
  },
  {
    id: 'pod_ai', name: 'AI Supercluster Pod', category: 'compute', level: 6, research: 'ai',
    desc: '200 GPU units of AI computing infrastructure. Liquid cooled.',
    w: 2, h: 2, cost: 1600000, upkeep: 16000, power: 130, gpu: 200, uses: 8, liquid: true, rooms: DENSE_ROOMS,
  },
  {
    id: 'pod_hyper', name: 'Hyperscale Compute Pod', category: 'compute', level: 7, research: 'hyperscale',
    desc: '1600 compute units in one containerised pod. Hyperscale halls only.',
    w: 2, h: 2, cost: 1300000, upkeep: 12000, power: 100, cpu: 1600, uses: 8, rooms: ['hyperscale'],
  },

  // ---------------------------------------------------------------- network
  {
    id: 'net_router', name: 'Edge Router', category: 'network', level: 1,
    desc: 'Connects the building to the internet. Routes up to 5 Gbps.',
    w: 1, h: 1, cost: 700, upkeep: 12, power: 0.2, routing: 5,
  },
  {
    id: 'net_switch', name: 'Access Switch', category: 'network', level: 1,
    desc: '8 ports. Every server rack needs network ports to go online.',
    w: 1, h: 1, cost: 450, upkeep: 8, power: 0.1, ports: 8,
  },
  {
    id: 'net_firewall', name: 'Firewall', category: 'network', level: 1,
    desc: '+20 security. Blocks a good share of cyberattacks.',
    w: 1, h: 1, cost: 1100, upkeep: 30, power: 0.2, security: 20,
  },
  {
    id: 'net_cabinet', name: 'Networking Cabinet', category: 'network', level: 2,
    desc: '32 patched ports in a tidy cabinet.',
    w: 1, h: 1, cost: 1600, upkeep: 25, power: 0.4, ports: 32,
  },
  {
    id: 'net_fiber', name: 'Fiber Uplink', category: 'network', level: 2,
    desc: '+10 Gbps internet bandwidth. A second one adds outage redundancy.',
    w: 1, h: 1, cost: 1400, upkeep: 10, power: 0.1, uplink: 10, ispFee: 300,
  },
  {
    id: 'net_spine', name: 'Spine Switch', category: 'network', level: 3,
    desc: '128 high-speed ports for large server halls.',
    w: 1, h: 1, cost: 7000, upkeep: 90, power: 0.8, ports: 128,
  },
  {
    id: 'net_router_core', name: 'Core Router', category: 'network', level: 4,
    desc: 'Carrier-grade routing up to 400 Gbps.',
    w: 1, h: 1, cost: 22000, upkeep: 260, power: 1.5, routing: 400,
  },
  {
    id: 'net_firewall_ng', name: 'Next-Gen Firewall', category: 'network', level: 4,
    desc: '+40 security with deep packet inspection.',
    w: 1, h: 1, cost: 14000, upkeep: 200, power: 0.6, security: 40,
  },
  {
    id: 'net_darkfiber', name: 'Dark Fiber Backbone', category: 'network', level: 5,
    desc: '+400 Gbps private backbone.',
    w: 1, h: 1, cost: 60000, upkeep: 200, power: 0.5, uplink: 400, ispFee: 3800,
  },

  // ---------------------------------------------------------------- cooling
  {
    id: 'cool_fan', name: 'Industrial Fan', category: 'cooling', level: 1,
    desc: 'Cheap airflow: removes 2 kW of heat from its room.',
    w: 1, h: 1, cost: 250, upkeep: 5, power: 0, cooling: 2, cop: 12,
  },
  {
    id: 'cool_ac', name: 'Air Conditioning Unit', category: 'cooling', level: 1,
    desc: 'Removes 8 kW of heat from its room.',
    w: 1, h: 1, cost: 1200, upkeep: 25, power: 0, cooling: 8, cop: 3,
  },
  {
    id: 'cool_crac', name: 'CRAC Precision Cooler', category: 'cooling', level: 3,
    desc: 'Computer-room air conditioner: 40 kW per unit.',
    w: 1, h: 1, cost: 7500, upkeep: 110, power: 0, cooling: 40, cop: 3.8,
  },
  {
    id: 'cool_liquid', name: 'Liquid Cooling CDU', category: 'cooling', level: 5, research: 'liquid',
    desc: '220 kW of direct-to-chip liquid cooling. Enables liquid cooled racks.',
    w: 1, h: 1, cost: 42000, upkeep: 420, power: 0, cooling: 220, cop: 7, liquid: true,
  },
  {
    id: 'cool_chiller', name: 'Central Chiller Plant', category: 'cooling', level: 6,
    desc: '1.2 MW shared by every room. Must stand in a Cooling room or outdoors.',
    w: 2, h: 1, cost: 190000, upkeep: 1500, power: 0, cooling: 1200, cop: 6, central: true,
    liquid: true, rooms: ['cooling'], outdoor: true,
  },

  // ---------------------------------------------------------------- power
  {
    id: 'pwr_pdu', name: 'Power Distribution Unit', category: 'power', level: 1,
    desc: '+15 kW of power distribution for racks and devices.',
    w: 1, h: 1, cost: 400, upkeep: 5, power: 0, pdu: 15,
  },
  {
    id: 'pwr_ups', name: 'UPS Battery', category: 'power', level: 1,
    desc: 'Keeps 20 kW alive for the first hour of a grid failure.',
    w: 1, h: 1, cost: 2200, upkeep: 35, power: 0, ups: 20,
  },
  {
    id: 'pwr_gen', name: 'Backup Generator', category: 'power', level: 2,
    desc: '80 kW of diesel backup for long outages.',
    w: 2, h: 1, cost: 9000, upkeep: 90, power: 0, generator: 80, rooms: PLANT_ROOMS, outdoor: true,
  },
  {
    id: 'pwr_solar', name: 'Solar Array', category: 'power', level: 2,
    desc: 'Outdoor panels generating 6 kW and cutting your bill.',
    w: 2, h: 2, cost: 8000, upkeep: 20, power: 0, produces: 6, outdoor: true, outdoorOnly: true,
  },
  {
    id: 'pwr_pdu_hd', name: 'Industrial PDU', category: 'power', level: 3,
    desc: '+100 kW of power distribution.',
    w: 1, h: 1, cost: 3200, upkeep: 40, power: 0, pdu: 100,
  },
  {
    id: 'pwr_ups_lg', name: 'Modular UPS', category: 'power', level: 4,
    desc: '300 kW of battery backup.',
    w: 1, h: 1, cost: 28000, upkeep: 320, power: 0, ups: 300,
  },
  {
    id: 'pwr_busway', name: 'Busway Power System', category: 'power', level: 5,
    desc: '+1000 kW of overhead power distribution.',
    w: 1, h: 1, cost: 30000, upkeep: 260, power: 0, pdu: 1000,
  },
  {
    id: 'pwr_gen_lg', name: 'Turbine Generator', category: 'power', level: 5,
    desc: '1.5 MW of backup generation.',
    w: 2, h: 2, cost: 140000, upkeep: 1200, power: 0, generator: 1500, rooms: ['electrical'], outdoor: true,
  },

  // ---------------------------------------------------------------- furniture & safety
  {
    id: 'desk', name: 'Workstation Desk', category: 'furniture', level: 1,
    desc: 'A desk for one employee. Staff without a desk are less productive.',
    w: 1, h: 1, cost: 300, upkeep: 0, power: 0.1, desks: 1,
    rooms: ['office', 'noc', 'server', 'security', 'reception'],
  },
  {
    id: 'plant', name: 'Potted Plant', category: 'furniture', level: 1,
    desc: 'Makes the place nicer. +2 staff comfort.',
    w: 1, h: 1, cost: 80, upkeep: 0, power: 0, comfort: 2, outdoor: true,
  },
  {
    id: 'sofa', name: 'Lounge Sofa', category: 'furniture', level: 1,
    desc: '+3 staff comfort.',
    w: 1, h: 1, cost: 350, upkeep: 0, power: 0, comfort: 3,
  },
  {
    id: 'coffee', name: 'Coffee Machine', category: 'furniture', level: 1,
    desc: '+5 staff comfort. Engineers run on it.',
    w: 1, h: 1, cost: 450, upkeep: 30, power: 0.2, comfort: 5,
  },
  {
    id: 'shelf', name: 'Spare Parts Shelf', category: 'furniture', level: 1,
    desc: 'Spares on hand: repairs are cheaper. Twice as effective in a Storage room.',
    w: 1, h: 1, cost: 600, upkeep: 0, power: 0,
  },
  {
    id: 'camera', name: 'CCTV Camera Post', category: 'furniture', level: 1,
    desc: '+4 security.',
    w: 1, h: 1, cost: 350, upkeep: 4, power: 0.05, security: 4, outdoor: true,
  },
  {
    id: 'reception_desk', name: 'Reception Desk', category: 'furniture', level: 2,
    desc: 'Greets visitors: more customer offers. Reception room only.',
    w: 2, h: 1, cost: 900, upkeep: 10, power: 0.1, desks: 1, rooms: ['reception'],
  },
  {
    id: 'meeting_table', name: 'Meeting Table', category: 'furniture', level: 2,
    desc: 'Close bigger deals: +5% contract value. Meeting room only.',
    w: 2, h: 1, cost: 1100, upkeep: 0, power: 0, rooms: ['meeting'],
  },
  {
    id: 'fire_supp', name: 'Fire Suppression', category: 'furniture', level: 2,
    desc: 'Halves the chance of hardware failures spreading in its room.',
    w: 1, h: 1, cost: 1500, upkeep: 20, power: 0,
  },
  {
    id: 'noc_console', name: 'NOC Console', category: 'furniture', level: 2,
    desc: 'Monitoring desk: repairs go 25% faster per console (max 3). NOC only.',
    w: 2, h: 1, cost: 2500, upkeep: 20, power: 0.4, desks: 1, rooms: ['noc'],
  },
  {
    id: 'video_wall', name: 'Video Wall', category: 'furniture', level: 3,
    desc: 'Live dashboards: +6 security and +4 comfort. NOC or Security room.',
    w: 2, h: 1, cost: 6000, upkeep: 30, power: 0.8, security: 6, comfort: 4, rooms: ['noc', 'security'],
  },
  {
    id: 'biometric', name: 'Biometric Gate', category: 'furniture', level: 3,
    desc: '+15 security.',
    w: 1, h: 1, cost: 3200, upkeep: 40, power: 0.1, security: 15,
  },
];

export const OBJECT_BY_ID: Record<string, ObjectDef> = Object.fromEntries(OBJECTS.map((o) => [o.id, o]));

export function objectDef(id: string): ObjectDef {
  const def = OBJECT_BY_ID[id];
  if (!def) throw new Error(`Unknown object ${id}`);
  return def;
}
