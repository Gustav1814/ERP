export interface RetrievalNode {
  id: string;
  name: string;
  symbol: string;
  icon: string;
  speed: string;
  change: number;
  latency: string;
  status: 'active' | 'idle' | 'error';
  trend: { time: string; value: number }[];
}

export const DUMMY_NODES: RetrievalNode[] = [
  {
    id: '1',
    name: 'North America Edge',
    symbol: 'NAE',
    icon: '🌐',
    speed: '13.62 GB/s',
    change: 6.25,
    latency: '24ms',
    status: 'active',
    trend: [
      { time: '00:00', value: 12 },
      { time: '04:00', value: 15 },
      { time: '08:00', value: 13 },
      { time: '12:00', value: 18 },
      { time: '16:00', value: 14 },
      { time: '20:00', value: 16 },
      { time: '23:59', value: 13.62 },
    ],
  },
  {
    id: '2',
    name: 'Europe Central',
    symbol: 'EUC',
    icon: '⚡',
    speed: '12.72 GB/s',
    change: 5.67,
    latency: '31ms',
    status: 'active',
    trend: [
      { time: '00:00', value: 10 },
      { time: '04:00', value: 11 },
      { time: '08:00', value: 14 },
      { time: '12:00', value: 12 },
      { time: '16:00', value: 15 },
      { time: '20:00', value: 13 },
      { time: '23:59', value: 12.72 },
    ],
  },
  {
    id: '3',
    name: 'Asia Pacific',
    symbol: 'ASP',
    icon: '🚀',
    speed: '6.29 GB/s',
    change: -1.89,
    latency: '84ms',
    status: 'idle',
    trend: [
      { time: '00:00', value: 8 },
      { time: '04:00', value: 7 },
      { time: '08:00', value: 9 },
      { time: '12:00', value: 6 },
      { time: '16:00', value: 5 },
      { time: '20:00', value: 7 },
      { time: '23:59', value: 6.29 },
    ],
  },
];

export const ACTIVE_RETRIEVALS = [
  {
    id: 'r1',
    name: 'Dataset Alpha (AWS)',
    amount: '7,699.00 GB',
    icon: '📊',
  },
  {
    id: 'r2',
    name: 'Backup Archive',
    amount: '1,340.00 GB',
    icon: '📦',
  },
  {
    id: 'r3',
    name: 'Log Stream Beta',
    amount: '540.00 GB',
    icon: '📜',
  },
];
