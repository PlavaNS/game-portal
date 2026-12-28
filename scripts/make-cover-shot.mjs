import sharp from 'sharp';
import fs from 'node:fs';
// portrait game -> 800x600 cover: the game itself in the middle, its own art blurred behind it
const [src, out, , cropStr, bright] = process.argv.slice(2);
const [l,t,w,h] = cropStr.split(',').map(Number);
const game = await sharp(src).extract({left:l,top:t,width:w,height:h}).modulate({ brightness: Number(bright||1) }).toBuffer();
const bg = await sharp(game).resize(800, 600, { fit:'cover' }).blur(24).modulate({ brightness: 0.8 }).toBuffer();
const fg = await sharp(game).resize({ height: 600, width: 800, fit:'inside' }).toBuffer();
const fgm = await sharp(fg).metadata();
const canvas = await sharp(bg)
  .composite([{ input: fg, top: Math.round((600-fgm.height)/2), left: Math.round((800-fgm.width)/2) }])
  .jpeg({ quality:86 }).toBuffer();
fs.writeFileSync(out, canvas);
fs.writeFileSync(out.replace(/\.jpg$/,'-s.jpg'), await sharp(canvas).resize(400,300).jpeg({quality:82}).toBuffer());
console.log('wrote', out, canvas.length, 'game w', fgm.width);
