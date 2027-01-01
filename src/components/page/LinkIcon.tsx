import {
  BookOpen, Camera, Code, Coffee, Facebook, Github, Heart, Image, Instagram, Link, Linkedin, Mail, MessageCircle, Music, Palette, Phone, Play, Send,
  ShoppingBag, Twitter, Youtube, type LucideIcon,
} from 'lucide-react';

const ICONS = {
  link: Link, mail: Mail, phone: Phone, facebook: Facebook, instagram: Instagram, youtube: Youtube, twitter: Twitter, linkedin: Linkedin, github: Github,
  'message-circle': MessageCircle, send: Send, music: Music, play: Play, image: Image, camera: Camera, palette: Palette, 'book-open': BookOpen, code: Code,
  'shopping-bag': ShoppingBag, coffee: Coffee, heart: Heart,
} satisfies Record<string, LucideIcon>;

export const ICON_NAMES = Object.keys(ICONS) as (keyof typeof ICONS)[];

export function LinkIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name as keyof typeof ICONS] ?? Link;
  return <Icon className={className} aria-hidden />;
}
