// Sound: effects, music, volume.
import { stack, num, drop, soundOptions } from './kit.js';

export default () => ({
  id: 'sound',
  icon: 'sound',
  colour: '#B0479C',
  items: [
    stack('so_play', 'blocks.so_play', [drop('SOUND', soundOptions())]),
    stack('so_play_wait', 'blocks.so_play_wait', [drop('SOUND', soundOptions())]),
    stack('so_music', 'blocks.so_music', [drop('SOUND', soundOptions())]),
    stack('so_music_stop', 'blocks.so_music_stop'),
    stack('so_stop_all', 'blocks.so_stop_all'),
    stack('so_volume', 'blocks.so_volume', [num('PCT', 100)]),
  ],
});
