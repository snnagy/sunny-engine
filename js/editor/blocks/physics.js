// Physics: speed, gravity, ground, walls, touching.
import { stack, reporter, boolean, num, opts, drop, objectOptions } from './kit.js';

export default () => ({
  id: 'physics',
  icon: 'physDynamic',
  colour: '#008C7E',
  items: [
    stack('ph_set_vx', 'blocks.ph_set_vx', [num('V', 5)]),
    stack('ph_set_vy', 'blocks.ph_set_vy', [num('V', -10)]),
    stack('ph_change_vx', 'blocks.ph_change_vx', [num('V', 1)]),
    stack('ph_change_vy', 'blocks.ph_change_vy', [num('V', 1)]),
    reporter('ph_vx', 'blocks.ph_vx'),
    reporter('ph_vy', 'blocks.ph_vy'),
    stack('ph_gravity', 'blocks.ph_gravity', [num('PCT', 100)]),
    stack('ph_type', 'blocks.ph_type', [opts('TYPE', ['dynamic', 'static', 'kinematic', 'none'])]),
    boolean('ph_on_ground', 'blocks.ph_on_ground'),
    boolean('ph_on_wall', 'blocks.ph_on_wall'),
    boolean('ph_touching', 'blocks.ph_touching', [drop('TARGET', objectOptions({ mouse: true }))]),
  ],
});
