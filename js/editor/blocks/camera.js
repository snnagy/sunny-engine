// Camera: follow, shake, zoom, move.
import { stack, num, drop, objectOptions } from './kit.js';

export default () => ({
  id: 'camera',
  icon: 'camera',
  colour: '#4A5A8C',
  items: [
    stack('ca_follow', 'blocks.ca_follow', [drop('TARGET', objectOptions({ myself: true }))]),
    stack('ca_stop_follow', 'blocks.ca_stop_follow'),
    stack('ca_shake', 'blocks.ca_shake', [num('POWER', 8), num('SECS', 0.4)]),
    stack('ca_zoom', 'blocks.ca_zoom', [num('PCT', 100)]),
    stack('ca_goto', 'blocks.ca_goto', [num('X', 0), num('Y', 0)]),
  ],
});
