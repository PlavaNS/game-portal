import sharp from 'sharp';
import fs from 'node:fs';
// portrait game -> 800x600 cover: the game itself in the middle, its own art blurred behind it
const [src, out, title, cropStr, bright] = process.argv.slice(2);
const [l,t,w,h] = cropStr.split(',').map(Number);
const game = await sharp(src).extract({left:l,top:t,width:w,height:h}).modulate({ brightness: Number(bright||1) }).toBuffer();
const bg = await sharp(game).resize(800, 500, { fit:'cover' }).blur(24).modulate({ brightness: 0.8 }).toBuffer();
const fg = await sharp(game).resize({ height: 500, fit:'contain' }).toBuffer();
const fgm = await sharp(fg).metadata();
const size = Math.min(62, Math.floor(690 / (Math.max(6,title.length) * 0.56)));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect y="500" width="800" height="100" fill="#140a24"/><text x="400" y="${500+50+size*0.36}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="800" font-size="${size}" fill="#ffffff">${title.replace(/&/g,'&amp;')}</text></svg>`;
const canvas = await sharp({ create:{ width:800, height:600, channels:3, background:'#140a24' } })
  .composite([{ input: bg, top:0, left:0 }, { input: fg, top:0, left: Math.round((800-fgm.width)/2) }, { input: Buffer.from(svg), top:0, left:0 }])
  .jpeg({ quality:86 }).toBuffer();
fs.writeFileSync(out, canvas);
fs.writeFileSync(out.replace(/\.jpg$/,'-s.jpg'), await sharp(canvas).resize(400,300).jpeg({quality:82}).toBuffer());
console.log('wrote', out, canvas.length, 'game w', fgm.width);
