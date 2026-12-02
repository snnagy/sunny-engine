// Interface: texts, bars, dialogs, questions, pause menu.
import { stack, reporter, boolean, num, text, drop, objectOptions } from './kit.js';
import { t } from '../../core/i18n.js';

export default () => ({
  id: 'interface',
  icon: 'tText',
  colour: '#C24E7E',
  items: [
    stack('ui_set_text', 'blocks.ui_set_text', [drop('TARGET', objectOptions({ myself: true })), text('TEXT', t('blocks.def.score'))]),
    stack('ui_set_bar', 'blocks.ui_set_bar', [drop('TARGET', objectOptions({ myself: true })), num('VALUE', 3), num('MAX', 5)]),
    stack('ui_show', 'blocks.ui_show', [drop('TARGET', objectOptions({ myself: true }))]),
    stack('ui_hide', 'blocks.ui_hide', [drop('TARGET', objectOptions({ myself: true }))]),
    stack('ui_dialog', 'blocks.ui_dialog', [text('TEXT', t('blocks.def.hello'))]),
    stack('ui_ask', 'blocks.ui_ask', [text('TEXT', t('blocks.def.question'))]),
    reporter('ui_answer', 'blocks.ui_answer'),
    stack('ui_pause', 'blocks.ui_pause'),
    stack('ui_resume', 'blocks.ui_resume'),
    boolean('ui_paused', 'blocks.ui_paused'),
  ],
});
