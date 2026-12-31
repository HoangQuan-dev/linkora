import { CircleHelp, Image, Link, MessageCircleQuestion, Share2, SquarePen, Tag, Type, type LucideIcon } from 'lucide-react';
import type { BlockType } from '@/lib/page/blocks';

export const BLOCK_ICONS: Record<BlockType, LucideIcon> = {
  link: Link,
  social: Share2,
  text: Type,
  image: Image,
  service: Tag,
  faq: CircleHelp,
  custom: SquarePen,
  ai: MessageCircleQuestion,
};
