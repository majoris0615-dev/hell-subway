// 빠른하차 원본 JSON을 게임용 역 데이터(src/data/stations.js)로 변환
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const raw = JSON.parse(fs.readFileSync(path.join(root, 'data', 'fast_exit_raw.json'), 'utf8'));
const items = raw.response.body.items.item;

const stations = {};
for (const it of items) {
  const key = `${it.lineNm}|${it.stnNm}|${it.drtnInfo}`;
  if (!stations[key]) stations[key] = { stairs: [], elevators: [], escalators: [], floor: '' };
  const s = stations[key];
  const door = it.qckgffVhclDoorNo;
  if (it.plfmCmgFac === '계단') s.stairs.push(door);
  else if (it.plfmCmgFac === '엘리베이터') s.elevators.push(door);
  else if (it.plfmCmgFac === '에스컬레이터') s.escalators.push(door);
  const floor = (it.fwkPstnNm || '').match(/B\d+/);
  if (floor && !s.floor) s.floor = floor[0];
}

// 칸-문 번호 순으로 정렬
const order = (d) => d.split('-').map(Number).reduce((a, b) => a * 10 + b, 0);
for (const s of Object.values(stations)) {
  for (const k of ['stairs', 'elevators', 'escalators']) s[k] = [...new Set(s[k])].sort((a, b) => order(a) - order(b));
}

const out = `// 자동 생성 파일: node tools/build-stations.js (원본 서울교통공사 빠른하차정보, 기준일 ${items[0].crtrYmd})
(function (root) {
  const data = ${JSON.stringify(stations)};
  if (typeof module === 'object' && module.exports) module.exports = data;
  else root.SUBWAY_STATIONS = data;
})(typeof self !== 'undefined' ? self : this);
`;
fs.mkdirSync(path.join(root, 'src', 'data'), { recursive: true });
fs.writeFileSync(path.join(root, 'src', 'data', 'stations.js'), out);
console.log('stations:', Object.keys(stations).length);
console.log('2호선|삼성|종합운동장', stations['2호선|삼성|종합운동장']);
