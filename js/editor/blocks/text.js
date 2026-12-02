// Text & words: letters, words, shuffling — everything a word game needs.
import { reporter, boolean, num, text } from './kit.js';
import { t } from '../../core/i18n.js';

export default () => ({
  id: 'text',
  icon: 'tText',
  colour: '#2F8F86',
  items: [
    reporter('op_join', 'blocks.op_join', [text('A', 'sunny'), text('B', ' engine')]),
    reporter('op_letter', 'blocks.op_letter', [num('N', 1), text('S', 'sunny')]),
    reporter('op_length', 'blocks.op_length', [text('S', 'sunny')]),
    reporter('tx_word', 'blocks.tx_word', [num('N', 1), text('S', t('blocks.def.sentence'))]),
    reporter('tx_word_count', 'blocks.tx_word_count', [text('S', t('blocks.def.sentence'))]),
    boolean('tx_contains', 'blocks.tx_contains', [text('S', t('blocks.def.word')), text('SUB', t('blocks.def.part'))]),
    reporter('tx_shuffle', 'blocks.tx_shuffle', [text('S', t('blocks.def.word'))]),
    reporter('tx_upper', 'blocks.tx_upper', [text('S', t('blocks.def.word'))]),
    reporter('tx_lower', 'blocks.tx_lower', [text('S', t('blocks.def.word').toUpperCase())]),
    reporter('tx_replace', 'blocks.tx_replace', [text('A', 'o'), text('B', '0'), text('S', t('blocks.def.word'))]),
  ],
});
