const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const UPLOADS = path.join(ROOT, 'uploads');
const OUT = path.join(ROOT, 'data', 'works.json');
const MAX = 50;

const files = fs.existsSync(UPLOADS)
  ? fs.readdirSync(UPLOADS).filter(f => /\.(jpe?g|png|webp|gif)$/i.test(f))
  : [];

const works = files.map(file => {
  const base = file.replace(/\.[^.]+$/, '');
  const parts = base.split('__');
  const stamp = /^\d+$/.test(parts[0]) ? Number(parts.shift()) : 0;
  const title = (parts[0] || '').trim() || 'بدون عنوان';
  const description = (parts[1] || '').trim();
  return { stamp, id: file, title, description, image: 'uploads/' + file };
});

// جدیدترین‌ها اول
works.sort((a, b) => (b.stamp - a.stamp) || a.id.localeCompare(b.id));

if (works.length > MAX) {
  console.warn(`${works.length} فایل پیدا شد؛ فقط ${MAX} تای اول نمایش داده می‌شود.`);
}

const list = works.slice(0, MAX).map(({ id, title, description, image }) => ({
  id, title, description, image
}));

fs.writeFileSync(OUT, JSON.stringify(list, null, 2) + '\n', 'utf8');
console.log(`works.json به‌روز شد: ${list.length} اثر`);
