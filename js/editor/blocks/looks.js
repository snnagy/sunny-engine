// Looks: costumes, animations, size, show/hide, layers, flip, transparency.
import { stack, reporter, num, opts, drop, animOptions } from './kit.js';

export default () => ({
  id: 'looks',
  icon: 'costume',
  colour: '#8B57D1',
  items: [
    stack('lo_costume', 'blocks.lo_costume', [num('COSTUME', 1)]),
    stack('lo_next', 'blocks.lo_next'),
    stack('lo_anim_play', 'blocks.lo_anim_play', [drop('ANIM', animOptions())]),
    stack('lo_anim_wait', 'blocks.lo_anim_wait', [drop('ANIM', animOptions())]),
    stack('lo_anim_stop', 'blocks.lo_anim_stop'),
    reporter('lo_anim_name', 'blocks.lo_anim_name'),
    reporter('lo_costume_num', 'blocks.lo_costume_num'),
    stack('lo_size_set', 'blocks.lo_size_set', [num('PCT', 100)]),
    stack('lo_size_change', 'blocks.lo_size_change', [num('PCT', 10)]),
    reporter('lo_size', 'blocks.lo_size'),
    stack('lo_show', 'blocks.lo_show'),
    stack('lo_hide', 'blocks.lo_hide'),
    stack('lo_face', 'blocks.lo_face', [opts('SIDE', ['right', 'left'])]),
    stack('lo_front', 'blocks.lo_front'),
    stack('lo_back', 'blocks.lo_back'),
    stack('lo_ghost', 'blocks.lo_ghost', [num('PCT', 50)]),
  ],
});
