import { CircleHelp } from 'lucide-react';
import { DEVICE_FILTERS } from './scoreDeviceOptions.js';

export default function ScoreDevice({ type }) {
  const { label, Icon } = DEVICE_FILTERS.find(device => device.value && device.value === type)
    ?? { label: 'Unknown', Icon: CircleHelp };

  return <span className="score-device"><Icon size={14} aria-hidden="true" />{label}</span>;
}
