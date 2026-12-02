// Levels: scenes, tiles, falling-blocks helpers.
import { hat, stack, reporter, boolean, num, drop, sceneOptions, tilemapOptions } from './kit.js';

export default () => ({
  id: 'levels',
  icon: 'grid',
  colour: '#5C7A29',
  items: [
    hat('lv_scene_start', 'blocks.lv_scene_start'),
    stack('lv_goto_scene', 'blocks.lv_goto_scene', [drop('SCENE', sceneOptions())]),
    stack('lv_next_scene', 'blocks.lv_next_scene'),
    stack('lv_restart', 'blocks.lv_restart'),
    reporter('lv_scene_name', 'blocks.lv_scene_name'),
    stack('lv_set_tile', 'blocks.lv_set_tile', [drop('TM', tilemapOptions()), num('COL', 0), num('ROW', 0), num('TILE', 1)]),
    reporter('lv_get_tile', 'blocks.lv_get_tile', [drop('TM', tilemapOptions()), num('COL', 0), num('ROW', 0)]),
    boolean('lv_row_full', 'blocks.lv_row_full', [drop('TM', tilemapOptions()), num('ROW', 0)]),
    stack('lv_clear_row', 'blocks.lv_clear_row', [drop('TM', tilemapOptions()), num('ROW', 0)]),
    reporter('lv_col_at', 'blocks.lv_col_at', [drop('TM', tilemapOptions()), num('X', 0)]),
    reporter('lv_row_at', 'blocks.lv_row_at', [drop('TM', tilemapOptions()), num('Y', 0)]),
    reporter('lv_cell_x', 'blocks.lv_cell_x', [drop('TM', tilemapOptions()), num('COL', 0)]),
    reporter('lv_cell_y', 'blocks.lv_cell_y', [drop('TM', tilemapOptions()), num('ROW', 0)]),
  ],
});
