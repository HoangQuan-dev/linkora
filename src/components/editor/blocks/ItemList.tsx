'use client';

import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button, IconButton } from '@/components/ui/Button';

type ItemListProps<Item> = {
  items: Item[];
  /** What one entry is called, such as "Question". */
  name: string;
  min?: number;
  max: number;
  /** Leave out when entries are added another way. */
  newItem?: Item;
  onChange: (change: (items: Item[]) => Item[]) => void;
  children: (item: Item, index: number, update: (updates: Partial<Item>) => void) => ReactNode;
};

export function ItemList<Item>({ items, name, min = 0, max, newItem, onChange, children }: ItemListProps<Item>) {
  const t = useTranslations('blocks');

  const swap = (from: number, to: number) =>
    onChange((current) => {
      const next = [...current];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });

  return (
    <div className="space-y-3">
      {items.map((item, index) => {
        const label = `${name} ${index + 1}`;
        return (
          <fieldset key={index} className="rounded-lg border border-line px-3 pb-3">
            <legend className="sr-only">{label}</legend>
            <div className="flex items-center justify-between">
              <span aria-hidden className="text-sm text-muted">
                {label}
              </span>
              <span className="flex">
                <IconButton label={t('itemUp', { name: label })} disabled={index === 0} onClick={() => swap(index, index - 1)}>
                  <ArrowUp className="size-4" aria-hidden />
                </IconButton>
                <IconButton label={t('itemDown', { name: label })} disabled={index === items.length - 1} onClick={() => swap(index, index + 1)}>
                  <ArrowDown className="size-4" aria-hidden />
                </IconButton>
                <IconButton label={t('itemRemove', { name: label })} disabled={items.length <= min} onClick={() => onChange((current) => current.filter((_, at) => at !== index))}>
                  <X className="size-4" aria-hidden />
                </IconButton>
              </span>
            </div>
            <div className="space-y-3">
              {children(item, index, (updates) => onChange((current) => current.map((entry, at) => (at === index ? { ...entry, ...updates } : entry))))}
            </div>
          </fieldset>
        );
      })}
      {newItem && items.length < max && (
        <Button variant="secondary" onClick={() => onChange((current) => [...current, newItem])}>
          <Plus className="size-5" aria-hidden />
          {t('addItem', { name: name.toLowerCase() })}
        </Button>
      )}
    </div>
  );
}
