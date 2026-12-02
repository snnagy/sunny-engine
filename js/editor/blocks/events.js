// Events: hats that start scripts, messages, keys and mouse.
import { hat, stack, boolean, reporter, field, text, keyOptions } from './kit.js';

export default () => ({
  id: 'events',
  icon: 'bolt',
  colour: '#D98E04',
  items: [
    hat('ev_start', 'blocks.ev_start'),
    hat('ev_key', 'blocks.ev_key', [keyOptions('KEY')]),
    hat('ev_click', 'blocks.ev_click'),
    hat('ev_receive', 'blocks.ev_receive', [field('MSG', 'message 1')]),
    hat('ev_clone', 'blocks.ev_clone'),
    stack('ev_broadcast', 'blocks.ev_broadcast', [text('MSG', 'message 1')]),
    stack('ev_broadcast_wait', 'blocks.ev_broadcast_wait', [text('MSG', 'message 1')]),
    boolean('ev_key_down', 'blocks.ev_key_down', [keyOptions('KEY')]),
    boolean('ev_mouse_down', 'blocks.ev_mouse_down'),
    reporter('ev_mouse_x', 'blocks.ev_mouse_x'),
    reporter('ev_mouse_y', 'blocks.ev_mouse_y'),
    reporter('ev_timer', 'blocks.ev_timer'),
    stack('ev_reset_timer', 'blocks.ev_reset_timer'),
  ],
});
