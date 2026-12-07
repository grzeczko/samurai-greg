import { Monitor, Smartphone, Tablet, Trophy } from 'lucide-react';

export const DEVICE_FILTERS = [
  { value: '', label: 'All Devices', Icon: Trophy },
  { value: 'desktop', label: 'Desktop', Icon: Monitor },
  { value: 'mobile', label: 'Mobile', Icon: Smartphone },
  { value: 'tablet', label: 'Tablet', Icon: Tablet },
];
