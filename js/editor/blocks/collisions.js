// Collisions: named hitboxes, kinds of zones (attack, hurt…), turning hitboxes on/off.
import { hat, stack, boolean, drop, opts, objectOptions, hitboxOptions } from './kit.js';

export default () => ({
  id: 'collisions',
  icon: 'hitbox',
  colour: '#1F7FB8',
  items: [
    hat('cl_when_touch', 'blocks.cl_when_touch', [drop('TARGET', objectOptions())]),
    boolean('ph_touching', 'blocks.ph_touching', [drop('TARGET', objectOptions({ mouse: true }))]),
    boolean('cl_hb_touch', 'blocks.cl_hb_touch', [drop('HB', hitboxOptions()), drop('TARGET', objectOptions())]),
    boolean('cl_zone_touch', 'blocks.cl_zone_touch', [opts('KIND', ['hurt', 'attack', 'trigger', 'solid']), drop('TARGET', objectOptions())]),
    stack('cl_hb_enable', 'blocks.cl_hb_enable', [opts('ON', ['on', 'off']), drop('HB', hitboxOptions())]),
  ],
});
