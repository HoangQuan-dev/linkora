// Creates a local demo account with a published page. Refuses any host but this machine.
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error('The demo data is only for a local Supabase.');

const DEMO = { email: 'demo@linkora.test', password: 'linkora-demo', username: 'lan-pham' };
const MAILPIT = 'http://127.0.0.1:54324/api/v1';
const supabase = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });

function check({ data, error }) {
  if (error) throw error;
  return data;
}

async function confirmEmail() {
  for (let attempt = 0; attempt < 20; attempt++) {
    const { messages } = await (await fetch(`${MAILPIT}/search?query=to:${DEMO.email}`)).json();
    if (messages.length) {
      const { HTML } = await (await fetch(`${MAILPIT}/message/${messages[0].ID}`)).json();
      return fetch(HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&'), { redirect: 'manual' });
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('The confirmation email did not arrive.');
}

if ((await supabase.auth.signInWithPassword(DEMO)).error) {
  check(await supabase.auth.signUp(DEMO));
  await confirmEmail();
}
const { user } = check(await supabase.auth.signInWithPassword(DEMO));

const theme = {
  primaryColor: '#10b981', backgroundColor: '#ecfdf5', textColor: '#0f172a', cardColor: '#ffffff',
  backgroundGradient: { from: '#ecfdf5', to: '#d1fae5', direction: 'to-br' },
};
const link = (title, url, icon) => ({ id: crypto.randomUUID(), type: 'link', isVisible: true, content: { title, url, icon } });

let page = check(await supabase.from('pages').select('id, revision').maybeSingle());
page ??= check(await supabase.from('pages').insert({ owner_id: user.id, title: 'Lan Phạm', theme }).select('id, revision').single());
check(await supabase.rpc('save_draft', {
  p_page_id: page.id,
  p_expected_revision: page.revision,
  p_draft: {
    title: 'Lan Phạm', bio: 'Chụp ảnh cưới và gia đình tại Đà Nẵng', avatarUrl: '', theme,
    blocks: [
      link('Ảnh mới trên Instagram', 'https://www.instagram.com/lanpham.photo', 'instagram'),
      link('Xem bảng giá', 'https://example.com/bang-gia', 'camera'),
      link('Nhắn Zalo cho Lan', 'https://zalo.me/0900000000', 'message-circle'),
      link('Gọi điện', 'tel:0900000000', 'phone'),
    ],
  },
}));
check(await supabase.from('pages').update({ username: DEMO.username }).eq('id', page.id));
check(await supabase.rpc('publish_page', { p_page_id: page.id }));
console.log(`Demo ready: sign in as ${DEMO.email} / ${DEMO.password}, public page /u/${DEMO.username}`);
