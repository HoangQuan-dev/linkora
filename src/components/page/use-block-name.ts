import { useTranslations } from 'next-intl';
import { blockTitle, type BlockData } from '@/lib/page/blocks';

/** The block's own first words, or its type when it has none. */
export function useBlockName() {
  const t = useTranslations('blocks.types');
  return (block: BlockData) => blockTitle(block) || t(block.type);
}
