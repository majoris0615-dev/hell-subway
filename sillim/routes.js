// 고를 수 있는 구간. 역을 새로 만들면 STATIONS와 ROUTES에 한 줄씩 추가한다
export const STATIONS = { sillim: '신림', samseong: '삼성' };
export const ROUTES = [
  { from: 'sillim', to: 'samseong', line: '2호선', enter: '4번 출구', exit: '8번 출구', dir: '강남, 잠실 방면', data: './sillim.bin?v=3', size: 1060000 },
];
export const starts = () => [...new Set(ROUTES.map(r => r.from))];
export const ends = from => ROUTES.filter(r => r.from === from).map(r => r.to);
export const find = (from, to) => ROUTES.find(r => r.from === from && r.to === to);
