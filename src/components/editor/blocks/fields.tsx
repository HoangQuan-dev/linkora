'use client';

import { useTranslations } from 'next-intl';
import { useState, type ComponentType } from 'react';
import { ICON_NAMES } from '@/components/page/LinkIcon';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { BLOCK_LIMITS, type BlockContent, type BlockType } from '@/lib/page/blocks';
import { TEMPLATE_NAMES, type TemplateName } from '@/lib/page/templates';
import { ImageField, UploadButton } from './ImageField';
import { ItemList } from './ItemList';

export type FieldsProps<Content> = {
  content: Content;
  /** Takes a function, so an upload that finishes later does not undo what was typed meanwhile. */
  update: (change: (content: Content) => Partial<Content>) => void;
  /** The message for the value at a path such as "items.0.question". */
  errorAt: (path: string) => string | null;
  onBusy: (busy: boolean) => void;
};

function LinkFields({ content, update, errorAt }: FieldsProps<BlockContent['link']>) {
  const t = useTranslations();
  return (
    <>
      <TextField
        label={t('blocks.linkTitle')}
        placeholder={t('blocks.linkTitlePlaceholder')}
        value={content.title}
        maxLength={BLOCK_LIMITS.title}
        error={errorAt('title')}
        onChange={(event) => update(() => ({ title: event.target.value }))}
      />
      <UrlField value={content.url} error={errorAt('url')} onChange={(url) => update(() => ({ url }))} />
      <SelectField label={t('blocks.icon')} value={content.icon} onChange={(event) => update(() => ({ icon: event.target.value }))}>
        <option value="">{t('blocks.iconAuto')}</option>
        {ICON_NAMES.map((name) => (
          <option key={name} value={name}>
            {t(`icons.${name}`)}
          </option>
        ))}
      </SelectField>
    </>
  );
}

function UrlField({ value, error, onChange }: { value: string; error: string | null; onChange: (url: string) => void }) {
  const t = useTranslations('blocks');
  return (
    <TextField
      label={t('url')}
      placeholder={t('urlPlaceholder')}
      autoCapitalize="none"
      spellCheck={false}
      value={value}
      maxLength={BLOCK_LIMITS.url}
      error={error}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function SocialFields({ content, update, errorAt }: FieldsProps<BlockContent['social']>) {
  const t = useTranslations('blocks');
  return (
    <ItemList
      items={content.links}
      name={t('account')}
      min={1}
      max={BLOCK_LIMITS.socialLinks}
      newItem={{ url: '' }}
      onChange={(change) => update(({ links }) => ({ links: change(links) }))}
    >
      {(link, index, set) => <UrlField value={link.url} error={errorAt(`links.${index}.url`)} onChange={(url) => set({ url })} />}
    </ItemList>
  );
}

function TextFields({ content, update }: FieldsProps<BlockContent['text']>) {
  const t = useTranslations('blocks');
  return (
    <>
      <TextField label={t('heading')} value={content.title} maxLength={BLOCK_LIMITS.title} onChange={(event) => update(() => ({ title: event.target.value }))} />
      <TextArea label={t('body')} rows={6} value={content.body} maxLength={BLOCK_LIMITS.text} onChange={(event) => update(() => ({ body: event.target.value }))} />
    </>
  );
}

function ImageFields({ content, update, errorAt, onBusy }: FieldsProps<BlockContent['image']>) {
  const t = useTranslations();
  const left = BLOCK_LIMITS.images - content.images.length;
  const error = errorAt('images');
  return (
    <>
      <ItemList items={content.images} name={t('blocks.picture')} max={BLOCK_LIMITS.images} onChange={(change) => update(({ images }) => ({ images: change(images) }))}>
        {(image, index, set) => (
          <div className="flex items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- pictures can come from any address */}
            <img src={image.url} alt="" className="size-20 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0 grow">
              <TextField
                label={t('images.alt')}
                hint={t('images.altHint')}
                value={image.alt}
                maxLength={BLOCK_LIMITS.alt}
                error={errorAt(`images.${index}.alt`)}
                onChange={(event) => set({ alt: event.target.value })}
              />
            </div>
          </div>
        )}
      </ItemList>
      {left > 0 && (
        <UploadButton label={t('images.add')} max={left} onBusy={onBusy} onUploaded={(url) => update(({ images }) => ({ images: [...images, { url, alt: '' }] }))} />
      )}
      {error && <p className="text-sm text-bad">{error}</p>}
    </>
  );
}

function ServiceFields({ content, update, errorAt, onBusy }: FieldsProps<BlockContent['service']>) {
  const t = useTranslations();
  const { button } = content;
  return (
    <>
      <TextField
        label={t('blocks.serviceName')}
        value={content.title}
        maxLength={BLOCK_LIMITS.title}
        error={errorAt('title')}
        onChange={(event) => update(() => ({ title: event.target.value }))}
      />
      <TextField
        label={t('blocks.price')}
        placeholder="5.000.000đ"
        hint={t('blocks.priceHint')}
        value={content.price}
        maxLength={BLOCK_LIMITS.price}
        onChange={(event) => update(() => ({ price: event.target.value }))}
      />
      <TextArea
        label={t('blocks.description')}
        value={content.description}
        maxLength={BLOCK_LIMITS.description}
        onChange={(event) => update(() => ({ description: event.target.value }))}
      />
      <ImageField label={t('blocks.picture')} url={content.imageUrl} onChange={(imageUrl) => update(() => ({ imageUrl }))} onBusy={onBusy} />
      {button ? (
        <fieldset className="space-y-3 rounded-lg border border-line p-3">
          <legend className="px-1 text-sm text-muted">{t('blocks.button')}</legend>
          <ButtonFields button={button} path="button" errorAt={errorAt} onChange={(updates) => update(() => ({ button: { ...button, ...updates } }))} />
          <Button variant="quiet" onClick={() => update(() => ({ button: null }))}>
            {t('blocks.removeButton')}
          </Button>
        </fieldset>
      ) : (
        <Button variant="secondary" onClick={() => update(() => ({ button: { label: '', url: '' } }))}>
          {t('blocks.addButton')}
        </Button>
      )}
    </>
  );
}

type ButtonContent = { label: string; url: string };
type ButtonFieldsProps = { button: ButtonContent; path: string; errorAt: (path: string) => string | null; onChange: (updates: Partial<ButtonContent>) => void };

function ButtonFields({ button, path, errorAt, onChange }: ButtonFieldsProps) {
  const t = useTranslations('blocks');
  return (
    <>
      <TextField
        label={t('buttonLabel')}
        placeholder={t('buttonLabelPlaceholder')}
        value={button.label}
        maxLength={BLOCK_LIMITS.buttonLabel}
        error={errorAt(`${path}.label`)}
        onChange={(event) => onChange({ label: event.target.value })}
      />
      <UrlField value={button.url} error={errorAt(`${path}.url`)} onChange={(url) => onChange({ url })} />
    </>
  );
}

function FaqFields({ content, update, errorAt }: FieldsProps<BlockContent['faq']>) {
  const t = useTranslations('blocks');
  return (
    <ItemList
      items={content.items}
      name={t('question')}
      min={1}
      max={BLOCK_LIMITS.faqItems}
      newItem={{ question: '', answer: '' }}
      onChange={(change) => update(({ items }) => ({ items: change(items) }))}
    >
      {(item, index, set) => (
        <>
          <TextField
            label={t('question')}
            value={item.question}
            maxLength={BLOCK_LIMITS.question}
            error={errorAt(`items.${index}.question`)}
            onChange={(event) => set({ question: event.target.value })}
          />
          <TextArea
            label={t('answer')}
            rows={3}
            value={item.answer}
            maxLength={BLOCK_LIMITS.answer}
            error={errorAt(`items.${index}.answer`)}
            onChange={(event) => set({ answer: event.target.value })}
          />
        </>
      )}
    </ItemList>
  );
}

function CustomFields({ content, update, errorAt, onBusy }: FieldsProps<BlockContent['custom']>) {
  const t = useTranslations();
  return (
    <>
      <TextField label={t('blocks.heading')} value={content.title} maxLength={BLOCK_LIMITS.title} onChange={(event) => update(() => ({ title: event.target.value }))} />
      <ImageField label={t('blocks.picture')} url={content.imageUrl} onChange={(imageUrl) => update(() => ({ imageUrl }))} onBusy={onBusy} />
      {content.imageUrl && (
        <TextField
          label={t('images.alt')}
          hint={t('images.altHint')}
          value={content.imageAlt}
          maxLength={BLOCK_LIMITS.alt}
          onChange={(event) => update(() => ({ imageAlt: event.target.value }))}
        />
      )}
      <TextArea label={t('blocks.body')} value={content.body} maxLength={BLOCK_LIMITS.text} onChange={(event) => update(() => ({ body: event.target.value }))} />
      <ItemList
        items={content.buttons}
        name={t('blocks.button')}
        max={BLOCK_LIMITS.customButtons}
        newItem={{ label: '', url: '' }}
        onChange={(change) => update(({ buttons }) => ({ buttons: change(buttons) }))}
      >
        {(button, index, set) => <ButtonFields button={button} path={`buttons.${index}`} errorAt={errorAt} onChange={set} />}
      </ItemList>
    </>
  );
}

function AiFields({ content, update, errorAt }: FieldsProps<BlockContent['ai']>) {
  const t = useTranslations('blocks');
  return (
    <>
      <TextField label={t('heading')} placeholder={t('aiTitlePlaceholder')} value={content.title} maxLength={BLOCK_LIMITS.title} onChange={(event) => update(() => ({ title: event.target.value }))} />
      <TextArea
        label={t('greeting')}
        rows={2}
        value={content.greeting}
        maxLength={BLOCK_LIMITS.greeting}
        error={errorAt('greeting')}
        onChange={(event) => update(() => ({ greeting: event.target.value }))}
      />
      <ListHeading title={t('suggestions')} hint={t('suggestionsHint')} />
      <ItemList
        items={content.suggestions}
        name={t('question')}
        max={BLOCK_LIMITS.suggestions}
        newItem={{ question: '' }}
        onChange={(change) => update(({ suggestions }) => ({ suggestions: change(suggestions) }))}
      >
        {(item, index, set) => (
          <TextField
            label={t('question')}
            value={item.question}
            maxLength={BLOCK_LIMITS.question}
            error={errorAt(`suggestions.${index}.question`)}
            onChange={(event) => set({ question: event.target.value })}
          />
        )}
      </ItemList>
      <LeadQuestions content={content} update={update} errorAt={errorAt} />
      <ListHeading title={t('contacts')} hint={t('contactsHint')} />
      <ItemList
        items={content.contacts}
        name={t('contact')}
        min={1}
        max={BLOCK_LIMITS.contacts}
        newItem={{ label: '', url: '' }}
        onChange={(change) => update(({ contacts }) => ({ contacts: change(contacts) }))}
      >
        {(contact, index, set) => <ButtonFields button={contact} path={`contacts.${index}`} errorAt={errorAt} onChange={set} />}
      </ItemList>
    </>
  );
}

function LeadQuestions({ content, update, errorAt }: Pick<FieldsProps<BlockContent['ai']>, 'content' | 'update' | 'errorAt'>) {
  const t = useTranslations();
  const [replacement, setReplacement] = useState<TemplateName | null>(null);
  const name = t('blocks.leadQuestion');

  function fill(preset: TemplateName) {
    const questions = t(`blocks.leadPresets.${preset}`).split('\n');
    update(() => ({ leadQuestions: questions.map((question) => ({ question })) }));
    setReplacement(null);
  }

  return (
    <>
      <ListHeading title={t('blocks.leadQuestions')} hint={t('blocks.leadQuestionsHint')} />
      <div role="group" aria-label={t('blocks.leadPresetsLabel')} className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">{t('blocks.leadPresetsLabel')}</span>
        {TEMPLATE_NAMES.map((preset) => (
          <Button key={preset} variant="secondary" onClick={() => (content.leadQuestions.length ? setReplacement(preset) : fill(preset))}>
            {t(`templates.names.${preset}`)}
          </Button>
        ))}
      </div>
      <ItemList
        items={content.leadQuestions}
        name={name}
        max={BLOCK_LIMITS.leadQuestions}
        newItem={{ question: '' }}
        onChange={(change) => update(({ leadQuestions }) => ({ leadQuestions: change(leadQuestions) }))}
      >
        {(item, index, set) => (
          <TextField
            label={name}
            value={item.question}
            maxLength={BLOCK_LIMITS.question}
            error={errorAt(`leadQuestions.${index}.question`)}
            onChange={(event) => set({ question: event.target.value })}
          />
        )}
      </ItemList>
      {replacement && (
        <Dialog title={t('blocks.replaceQuestions')} onClose={() => setReplacement(null)}>
          <p>{t('blocks.replaceQuestionsBody')}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => fill(replacement)}>{t('blocks.replace')}</Button>
            <Button variant="secondary" onClick={() => setReplacement(null)}>
              {t('blocks.keepQuestions')}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function ListHeading({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="pt-2">
      <h3 className="font-semibold">{title}</h3>
      <p className="text-sm text-muted">{hint}</p>
    </div>
  );
}

export const BLOCK_FIELDS: { [Type in BlockType]: ComponentType<FieldsProps<BlockContent[Type]>> } = {
  link: LinkFields,
  social: SocialFields,
  text: TextFields,
  image: ImageFields,
  service: ServiceFields,
  faq: FaqFields,
  custom: CustomFields,
  ai: AiFields,
};
