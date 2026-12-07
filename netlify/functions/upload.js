// ================= تنظیمات =================
const PASSWORD = '1821';
const MAX_WORKS = 50;
// ===========================================

const OWNER = process.env.GITHUB_OWNER;
const REPO = process.env.GITHUB_REPO;
const TOKEN = process.env.GITHUB_TOKEN;
const BRANCH = process.env.GITHUB_BRANCH || 'main';
const API = `https://api.github.com/repos/${OWNER}/${REPO}/contents`;

function gh(path, opts = {}) {
  return fetch(`${API}/${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'art-portfolio',
    },
  });
}

function reply(statusCode, obj) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(obj),
  };
}

async function readJson(path, fallback) {
  const r = await gh(`${path}?ref=${BRANCH}`);
  if (!r.ok) return { data: fallback, sha: undefined };
  const f = await r.json();
  return {
    data: JSON.parse(Buffer.from(f.content, 'base64').toString('utf8')),
    sha: f.sha,
  };
}

function writeJson(path, data, sha, message) {
  return gh(path, {
    method: 'PUT',
    body: JSON.stringify({
      message,
      content: Buffer.from(JSON.stringify(data, null, 2)).toString('base64'),
      sha,
      branch: BRANCH,
    }),
  });
}

function toBase64(dataUrl) {
  const m = String(dataUrl || '').match(/^data:image\/jpeg;base64,(.+)$/);
  return m ? m[1] : null;
}

exports.handler = async (event) => {
  try {
    return await route(event);
  } catch (err) {
    return reply(500, { error: 'خطای سرور: ' + err.message });
  }
};

async function route(event) {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'روش نامعتبر' });

  if (!OWNER || !REPO || !TOKEN) {
    return reply(500, { error: 'تنظیمات سرور کامل نیست' });
  }

  let data;
  try {
    data = JSON.parse(event.body || '{}');
  } catch {
    return reply(400, { error: 'درخواست نامعتبر' });
  }

  if (data.password !== PASSWORD) {
    return reply(401, { error: 'رمز عبور اشتباه است' });
  }

  switch (data.action) {
    case 'login':        return reply(200, { ok: true });
    case 'upload':       return upload(data);
    case 'artist-photo': return artistPhoto(data);
    case 'delete':       return remove(data);
    default:             return reply(400, { error: 'عملیات نامعتبر' });
  }
}

/* ---------- افزودن اثر (حداکثر ۵۰ اثر) ---------- */
async function upload({ title, description = '', image }) {
  const content = toBase64(image);
  if (!title || !content) return reply(400, { error: 'عنوان و تصویر معتبر الزامی است' });

  const { data: works, sha } = await readJson('data/works.json', []);
  if (works.length >= MAX_WORKS) {
    return reply(400, { error: `حداکثر ${MAX_WORKS} اثر مجاز است. ابتدا یکی را حذف کنید.` });
  }

  const id = Date.now().toString();
  const path = `uploads/${id}.jpg`;

  const imgRes = await gh(path, {
    method: 'PUT',
    body: JSON.stringify({ message: `add: ${title}`, content, branch: BRANCH }),
  });
  if (!imgRes.ok) return reply(500, { error: 'خطا در ذخیره تصویر' });

  const work = {
    id,
    title: String(title).slice(0, 150),
    description: String(description).slice(0, 1000),
    path,
    image: `/${path}`,
    date: new Date().toISOString(),
  };
  works.unshift(work);

  const putRes = await writeJson('data/works.json', works, sha, 'update works');
  if (!putRes.ok) return reply(500, { error: 'خطا در ثبت اطلاعات' });

  return reply(200, { ok: true, work });
}

/* ---------- عکس هنرمند ---------- */
async function artistPhoto({ image }) {
  const content = toBase64(image);
  if (!content) return reply(400, { error: 'تصویر معتبر نیست' });

  const path = 'uploads/artist.jpg';

  const existing = await gh(`${path}?ref=${BRANCH}`);
  const sha = existing.ok ? (await existing.json()).sha : undefined;

  const imgRes = await gh(path, {
    method: 'PUT',
    body: JSON.stringify({ message: 'update artist photo', content, sha, branch: BRANCH }),
  });
  if (!imgRes.ok) return reply(500, { error: 'خطا در ذخیره عکس هنرمند' });

  const { data: artist, sha: aSha } = await readJson('data/artist.json', {});
  artist.photo = `/${path}?v=${Date.now()}`;

  const putRes = await writeJson('data/artist.json', artist, aSha, 'update artist');
  if (!putRes.ok) return reply(500, { error: 'خطا در ثبت اطلاعات هنرمند' });

  return reply(200, { ok: true, photo: artist.photo });
}

/* ---------- حذف اثر ---------- */
async function remove({ id }) {
  const { data: works, sha } = await readJson('data/works.json', []);
  const work = works.find((w) => w.id === id);
  if (!work) return reply(404, { error: 'اثر پیدا نشد' });

  const filePath = work.path || work.image.replace(/^\//, '');
  const f = await gh(`${filePath}?ref=${BRANCH}`);
  if (f.ok) {
    const file = await f.json();
    await gh(filePath, {
      method: 'DELETE',
      body: JSON.stringify({
        message: `remove: ${work.title}`,
        sha: file.sha,
        branch: BRANCH,
      }),
    });
  }

  const rest = works.filter((w) => w.id !== id);
  const putRes = await writeJson('data/works.json', rest, sha, 'update works');
  if (!putRes.ok) return reply(500, { error: 'خطا در به‌روزرسانی فهرست' });

  return reply(200, { ok: true });
}
