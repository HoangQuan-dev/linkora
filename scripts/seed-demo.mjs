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
const block = (type, content) => ({ id: crypto.randomUUID(), type, isVisible: true, content });
const picture = { url: `${process.env.NEXT_PUBLIC_SITE_URL}/samples/photo.svg`, alt: 'Ảnh mẫu' };

let page = check(await supabase.from('pages').select('id, revision').maybeSingle());
page ??= check(await supabase.from('pages').insert({ owner_id: user.id, title: 'Lan Phạm', theme }).select('id, revision').single());
const revision = check(await supabase.rpc('save_draft', {
  p_page_id: page.id,
  p_expected_revision: page.revision,
  p_draft: {
    title: 'Lan Phạm', bio: 'Chụp ảnh cưới và gia đình tại Đà Nẵng', avatarUrl: '', theme,
    blocks: [
      block('social', { links: ['https://www.facebook.com/', 'https://www.instagram.com/', 'https://www.tiktok.com/', 'mailto:lan@example.com'].map((url) => ({ url })) }),
      block('service', {
        title: 'Gói cưới Cơ bản', description: 'Một buổi chụp 4 giờ tại Đà Nẵng, 100 ảnh đã chỉnh màu, giao trong 10 ngày.',
        imageUrl: picture.url, price: '5.000.000đ', button: { label: 'Đặt lịch qua Zalo', url: 'https://zalo.me/0900000000' },
      }),
      block('service', { title: 'Chụp gia đình', description: 'Hai giờ chụp ngoài trời, 40 ảnh đã chỉnh màu.', imageUrl: '', price: '', button: { label: 'Gọi điện', url: 'tel:0900000000' } }),
      block('ai', {
        title: 'Hỏi về dịch vụ của Lan', greeting: 'Chào bạn! Bạn muốn biết gì về dịch vụ chụp ảnh của Lan?',
        suggestions: [{ question: 'Gói cưới Cơ bản giá bao nhiêu?' }, { question: 'Lan có đi chụp ở tỉnh khác không?' }],
        contacts: [{ label: 'Nhắn Zalo cho Lan', url: 'https://zalo.me/0900000000' }],
      }),
      block('image', { images: [picture, picture, picture, picture] }),
      block('faq', {
        items: [
          { question: 'Lan có đi chụp ở tỉnh khác không?', answer: 'Có. Khách trả thêm tiền xe và chỗ ở theo thực tế.' },
          { question: 'Đặt cọc bao nhiêu?', answer: 'Đặt cọc 30% khi giữ lịch, phần còn lại trả khi nhận ảnh.' },
        ],
      }),
      block('text', { title: 'Cách mình làm việc', body: 'Trước buổi chụp, mình gọi 15 phút để hiểu bạn thích kiểu ảnh nào.\nBạn nhận ảnh qua một đường dẫn riêng.' }),
      block('custom', {
        title: 'Album cưới Minh và Hoa', imageUrl: picture.url, imageAlt: 'Ảnh mẫu', body: 'Chụp tại bán đảo Sơn Trà, tháng 3.',
        buttons: [{ label: 'Xem album', url: 'https://example.com/album' }, { label: 'Hỏi về gói này', url: 'https://zalo.me/0900000000' }],
      }),
      block('link', { title: 'Ảnh mới trên Instagram', url: 'https://www.instagram.com/lanpham.photo', icon: '' }),
    ],
  },
}));
check(await supabase.from('pages').update({ username: DEMO.username }).eq('id', page.id));
check(await supabase.rpc('publish_page', { p_page_id: page.id, p_expected_revision: revision }));

const { AI_SERVICE_URL, AI_SERVICE_TOKEN } = process.env;
if (AI_SERVICE_URL) {
  const indexed = await fetch(`${AI_SERVICE_URL}/v1/index`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${AI_SERVICE_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ pageId: page.id, files: [] }),
  }).catch(() => null);
  if (!indexed?.ok) console.log('The AI service is not running. Start it with "make ai", then run "make seed" again.');
}
console.log(`Demo ready: sign in as ${DEMO.email} / ${DEMO.password}, public page /u/${DEMO.username}`);
