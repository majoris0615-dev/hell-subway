// 바닥을 글자로 보기: node tools/show-nav.mjs x0 x1 z0 z1 lo|hi
import fs from 'fs'; import zlib from 'zlib'; import { parse, World } from '../sillim/world.js';
const b = zlib.gunzipSync(fs.readFileSync(new URL('../sillim/sillim.bin', import.meta.url))), w = new World(parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
const [x0, x1, z0, z1, l] = process.argv.slice(2); for (let z = +z0; z < +z1; z += .15) { let s = z.toFixed(1).padStart(6) + ' '; for (let x = +x0; x < +x1; x += .15) { const h = w[l][w.cell(x, z)]; s += h < -900 ? '#' : l === 'lo' ? (h / 50 | 0) : ((h - 440) / 60 | 0).toString(36); } console.log(s); }
