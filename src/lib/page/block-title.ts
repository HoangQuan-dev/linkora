import type { BlockData } from './blocks';

/** The first words a person would recognise the block by; empty when it has none. */
export function blockTitle({ type, content }: BlockData): string {
  switch (type) {
    case 'link':
    case 'service':
      return content.title;
    case 'text':
      return content.title || content.body;
    case 'custom':
      return content.title || content.body || content.buttons[0]?.label || content.imageAlt;
    case 'image':
      return content.images[0].alt;
    case 'faq':
      return content.items[0].question;
    case 'ai':
      return content.title;
    case 'social':
      return '';
  }
}
