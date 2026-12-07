const BRANCH = process.env.GITHUB_BRANCH || 'main';
const API = `https://api.github.com/repos/${process.env.GITHUB_OWNER}/${process.env.GITHUB_REPO}/contents`;

const headers = {
  Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
  Accept: 'application/vnd.github+json',
  'Content-Type': 'application/json',
  'User-Agent': 'artwork-portfolio',
};

const json = (statusCode, obj) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(obj),
});

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'روش درخواست نامعتبر است' });

  let data;
  try {
    data = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'درخواست نامعتبر است' });
  }

  const { password, title, description = '', image } = data;

  // ۱) بررسی رمز عبور (از متغیر محیطی خوانده می‌شود، نه از کد)
  if (!process.env.UPLOAD_PASSWORD || password !== process.env.UPLOAD_PASSWORD) {
    return json(401, { error: 'رمز عبور اشتباه است' });
  }

  if (!title || !image) {
    return json(400, { error: 'عنوان و تصویر الزامی است' });
  }

  const base64 = image.replace(/^data:image\/\w+;base64,/, '');
  const id = Date.now().toString();
  const imagePath = `uploads/${id}.jpg`;

  // ۲) ذخیره تصویر در ریپوی گیت‌هاب
  const imgRes = await fetch(`${API}/${imagePath}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      message: `add artwork: ${title}`,
      content: base64,
      branch: BRANCH,
    }),
  });
  if (!imgRes.ok) return json(500, { error: 'خطا در ذخیره تصویر' });

  // ۳) خواندن فهرست فعلی آثار
  let works = [];
  let sha;
  const getRes = await fetch(`${API}/data/works.json?ref=${BRANCH}`, { headers });
  if (getRes.ok) {
    const file = await getRes.json();
    sha = file.sha;
    works = JSON.parse(Buffer.from(file.content, 'base64').toString('utf8'));
  }

  // ۴) افزودن اثر جدید به ابتدای فهرست
  works.unshift({
    id,
    title,
    description,
    image: `/${imagePath}`,
    date: new Date().toISOString(),
  });

  // ۵) ذخیره فهرست به‌روز شده
  const putRes = await fetch(`${API}/data/works.json`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      message: 'update works.json',
      content: Buffer.from(JSON.stringify(works, null, 2)).toString('base64'),
      sha, // در اولین بار undefined است و حذف می‌شود
      branch: BRANCH,
    }),
  });
  if (!putRes.ok) return json(500, { error: 'خطا در ثبت اطلاعات اثر' });

  return json(200, { ok: true });
};
