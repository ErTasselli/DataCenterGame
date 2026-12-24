import type { ContractType, Role } from '../types';

export interface RoleDef {
  id: Role;
  name: string;
  salary: number;
  level: number;
  effect: string;
  preferred: string[];
}

export const ROLES: RoleDef[] = [
  { id: 'sysadmin', name: 'System Administrator', salary: 800, level: 1, preferred: ['office', 'server'], effect: 'Repairs broken servers automatically.' },
  { id: 'network', name: 'Network Engineer', salary: 900, level: 1, preferred: ['noc', 'server'], effect: '+8% bandwidth per skill point; repairs network gear.' },
  { id: 'electrician', name: 'Electrician', salary: 850, level: 2, preferred: ['electrical', 'server'], effect: '-2% electricity cost per skill point; repairs power gear.' },
  { id: 'cooling', name: 'Cooling Technician', salary: 850, level: 2, preferred: ['cooling', 'server'], effect: '+4% cooling per skill point; repairs cooling units.' },
  { id: 'security', name: 'Security Engineer', salary: 1100, level: 2, preferred: ['security', 'noc'], effect: '+5 security per skill point.' },
  { id: 'devops', name: 'DevOps Engineer', salary: 1300, level: 3, preferred: ['office', 'noc'], effect: '+2% compute per skill point; speeds up research.' },
  { id: 'manager', name: 'Data Center Manager', salary: 2000, level: 3, preferred: ['office', 'meeting'], effect: 'More offers, happier customers, better team.' },
  { id: 'cloud', name: 'Cloud Engineer', salary: 1500, level: 4, preferred: ['office', 'noc'], effect: 'Required for Cloud customers; +3% contract value per skill; research.' },
];

export const ROLE_BY_ID = Object.fromEntries(ROLES.map((r) => [r.id, r])) as Record<Role, RoleDef>;

export const FIRST_NAMES = [
  'Ada', 'Alan', 'Grace', 'Linus', 'Margaret', 'Dennis', 'Barbara', 'Ken', 'Radia', 'Tim', 'Hedy', 'Vint',
  'Sofia', 'Marco', 'Yuki', 'Amara', 'Lars', 'Priya', 'Diego', 'Mei', 'Omar', 'Ingrid', 'Kofi', 'Nina',
];
export const LAST_NAMES = [
  'Rossi', 'Novak', 'Okafor', 'Tanaka', 'Silva', 'Berg', 'Moreau', 'Kaya', 'Patel', 'Weber', 'Costa',
  'Nguyen', 'Larsen', 'Haddad', 'Ferrari', 'Kim', 'Lopez', 'Schmidt',
];

/** All customers are fictional. */
export const CUSTOMERS: { name: string; industry: string; from: number }[] = [
  { name: 'PixelBakery Studio', industry: 'Web agency', from: 1 },
  { name: 'Trattoria Online', industry: 'Food delivery', from: 1 },
  { name: 'Moonleaf Blog Co', industry: 'Publishing', from: 1 },
  { name: 'Kettle & Code', industry: 'Software house', from: 1 },
  { name: 'Paddle Club', industry: 'Sports app', from: 1 },
  { name: 'Brickyard Games', industry: 'Game servers', from: 1 },
  { name: 'Orchard Clinics', industry: 'Healthcare', from: 2 },
  { name: 'Tandem Travel', industry: 'Booking platform', from: 2 },
  { name: 'Ledgerlight', industry: 'Accounting SaaS', from: 2 },
  { name: 'Harbor Logistics', industry: 'Shipping', from: 2 },
  { name: 'Fjord Media', industry: 'Video streaming', from: 3 },
  { name: 'Quartz Animation', industry: 'Render farm', from: 3 },
  { name: 'Helix Genomics', industry: 'Biotech', from: 3 },
  { name: 'Northwind Bank', industry: 'Finance', from: 4 },
  { name: 'Aurora Insurance', industry: 'Insurance', from: 4 },
  { name: 'Solstice Retail Group', industry: 'E-commerce', from: 4 },
  { name: 'Vega Automotive', industry: 'Autonomous driving', from: 5 },
  { name: 'Nimbus Social', industry: 'Social network', from: 5 },
  { name: 'DeepTide Labs', industry: 'AI research', from: 5 },
  { name: 'Atlas Foundation Models', industry: 'AI company', from: 6 },
  { name: 'Zenith Exchange', industry: 'Global finance', from: 6 },
  { name: 'Constellation Cloud', industry: 'Tech giant', from: 7 },
];

export const GOVERNMENT_CUSTOMERS = [
  { name: 'Ministry of Digital Affairs', industry: 'Government' },
  { name: 'National Weather Service', industry: 'Government' },
  { name: 'Public Health Agency', industry: 'Government' },
  { name: 'Regional Transport Authority', industry: 'Government' },
];

export const CONTRACT_NAMES: Record<ContractType, string> = {
  dedicated: 'Dedicated servers',
  colocation: 'Colocation',
  cloud: 'Cloud computing',
  gpu: 'GPU computing',
  ai: 'AI training',
  hpc: 'High-performance computing',
};

/** Monthly price per delivered unit. */
export const PRICE = {
  dedicated: { cpu: 135, gpu: 0, colo: 0 },
  colocation: { cpu: 0, gpu: 0, colo: 46 },
  cloud: { cpu: 175, gpu: 0, colo: 0 },
  gpu: { cpu: 0, gpu: 900, colo: 0 },
  ai: { cpu: 0, gpu: 1250, colo: 0 },
  hpc: { cpu: 140, gpu: 850, colo: 0 },
} satisfies Record<ContractType, { cpu: number; gpu: number; colo: number }>;
