import { getTranslations } from 'next-intl/server';
import { InviteForm } from '@/components/admin/InviteForm';
import { RemoveInvite } from '@/components/admin/RemoveInvite';
import { listInvites } from '@/lib/admin/queries';

export default async function AdminInvites() {
  const invites = await listInvites();
  const t = await getTranslations('admin');
  return (
    <>
      <h1 className="wide text-2xl font-bold">{t('invites')}</h1>
      <InviteForm />
      <section>
        <h2 className="wide mb-2 text-lg font-bold">{t('invitedPeople', { count: invites.length })}</h2>
        {invites.length === 0 && <p className="text-muted">{t('noInvites')}</p>}
        <ul className="divide-y divide-line">
          {invites.map(({ email, hasAccount }) => (
            <li key={email} className="flex min-h-12 flex-wrap items-center gap-x-4">
              <span className="min-w-0 grow wrap-anywhere">{email}</span>
              {hasAccount ? <span className="text-sm text-good">{t('hasAccount')}</span> : <RemoveInvite email={email} />}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
