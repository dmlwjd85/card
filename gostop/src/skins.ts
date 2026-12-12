import { group, kind, label, month } from './cards';

export const skins = {
  modern: {
    name: '모던 클래식',
    paper: '#fff5d9',
    ink: '#101932',
    pine: '#095098',
    red: '#ec241e',
    petal: '#ffb7b5',
    gold: '#ffb615',
    line: '#161729',
    light: '#fffdf6',
  },
  folk: {
    name: '한지 민화',
    paper: '#f5e3bc',
    ink: '#261d1c',
    pine: '#226047',
    red: '#ba2820',
    petal: '#f9dfc9',
    gold: '#dfa238',
    line: '#4c261a',
    light: '#fff2cc',
  },
  pearl: {
    name: '나전칠기',
    paper: '#0b111b',
    ink: '#132030',
    pine: 'url(#jade)',
    red: '#cd2019',
    petal: 'url(#pearl)',
    gold: '#ffd17c',
    line: '#f1bc66',
    light: 'url(#pearl)',
  },
};
export type Skin = keyof typeof skins;
const times = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('');
const circle = (x: number, y: number, r: number, color: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const path = (d: string, color: string, stroke = 'none', width = 1) =>
  `<path d="${d}" fill="${color}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`;
const at = (x: number, y: number, s: number, angle: number, art: string) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${s})">${art}</g>`;
const text = (x: number, y: number, size: number, content: string) =>
  `<text x="${x}" y="${y}" font-family="serif" font-size="${size}" font-weight="900" text-anchor="middle" fill="white">${content}</text>`;
function paint(id: number, skin: Skin) {
  const { paper, ink, pine, red, petal, gold, line, light } = skins[skin];
  const m = month(id),
    bright = group(id) === 0,
    animal = group(id) === 1;
  const stroke = (d: string, w = 1, c = line) => path(d, 'none', c, w);
  const shape = (d: string, c: string) => path(d, c, line, 0.7);
  const flower = (color: string, n = 5) =>
    times(n, (i) =>
      at(0, 0, 1, (i * 360) / n, shape('M0 0C-18 -10 -10 -25 0 -19C10 -25 18 -10 0 0', color)),
    ) +
    times(9, (i) => at(0, 0, 1, i * 40, stroke('M0 0V-8', 0.7, red) + circle(0, -8, 1.35, gold))) +
    circle(0, 0, 3, red);
  const leaf = shape('M0 0 Q-19 -5 -3 -33 Q15 -21 0 0', pine) + stroke('M0 0L-3 -26', 1, gold);
  const branch =
    shape('M-8 88L17 62L29 41L60 31L100 -10H113L65 36L36 49L24 59L12 83L-5 107Z', ink) +
    stroke('M25 49L26 22L13 8M45 40L72 47L99 33', 3);
  const tuft =
    shape('M-28 0 Q-32 -21 -11 -19 Q-7 -35 9 -23 Q29 -23 28 -3 Q13 4 -28 0', pine) +
    times(11, (i) => at(0, 0, 1, (i - 5) * 15, stroke('M0 0Q1 -10 0 -19', 0.8, gold)));
  const hill = shape('M-8 123Q58 73 110 119V166H-8Z', ink);
  const bird = at(
    49,
    90,
    1,
    0,
    shape(
      'M-40 27L-20 4 Q5 -26 22 -15L39 -23L26 -10Q27 19 -12 13L-32 34L-27 22Z',
      m === 2 ? '#9aab3e' : ink,
    ) +
      shape('M-27 11 Q-9 -19 11 -4Q0 14 -27 11', gold) +
      circle(17, -9, 4, 'white') +
      circle(18, -9, 2, ink),
  );
  let art = '';
  switch (m) {
    case 1:
      art =
        circle(74, 29, 26, red) +
        branch +
        at(13, 31, 1, 0, tuft) +
        at(42, 48, 0.8, 7, tuft) +
        at(5, 80, 1.1, 8, tuft) +
        at(88, 146, 1.5, -10, tuft);
      if (bright)
        art +=
          stroke('M47 106L43 152H55 M55 103L60 151H72', 2) +
          shape(
            'M12 127Q33 54 62 75 Q74 73 61 50Q53 33 75 34L99 20L78 41Q75 48 80 65Q88 99 53 112L28 130L32 119Z',
            light,
          ) +
          shape('M10 132L25 99Q36 115 63 89L34 126L36 117L23 132L25 120Z', ink) +
          shape('M76 38 Q63 39 72 58 Q88 80 62 88 Q78 77 61 49Q58 37 76 38', ink) +
          circle(71, 37, 1.6, light) +
          path('M60 40Q62 30 76 34Z', red);
      else art += at(35, 117, 1.6, -15, tuft);
      break;
    case 2:
    case 3:
    case 6:
    case 9: {
      const f = flower(m === 2 || m === 6 ? red : m === 9 ? gold : petal, m === 9 ? 14 : m === 6 ? 9 : 5);
      art =
        branch +
        at(22, 52, 1, 55, leaf) +
        at(15, 21, 0.85, 0, f) +
        at(59, 33, 1.21, 25, f) +
        at(96, 4, 0.95, 0, f) +
        at(17, 69, 0.68, 0, f) +
        at(88, 141, 1.5, 0, f) +
        at(42, 155, 1, 0, f);
      if (bright)
        art +=
          shape('M-3 102Q56 110 101 62V165H-3Z', red) +
          times(4, (i) => stroke('M100 66 Q74 ' + (120 + i * 10) + ' ' + i * 24 + ' 150', 2)) +
          times(10, (i) => path('M' + i * 10 + ' 149h10v13h-10Z', [gold, light, red, '#285cae'][i % 4]));
      if (animal)
        art +=
          m === 2
            ? bird
            : m === 6
              ? at(
                  55,
                  90,
                  1,
                  23,
                  times(
                    2,
                    (i) =>
                      `<g transform="scale(${i ? -1 : 1} 1)">` +
                      shape('M0 0Q-39 -58 -34 -17Q-35 -5 -20 -2Q-37 29 -11 21L0 6', gold) +
                      stroke('M0 0L-30 -31M0 0L-17 16', 2) +
                      circle(-21, -13, 5, red) +
                      '</g>',
                  ) + stroke('M0 15V-13', 4),
                )
              : shape('M12 79H88Q84 108 58 111L63 122H37L42 111Q14 104 12 79', red) + text(50, 101, 19, '寿');
      break;
    }
    case 4:
    case 7:
    case 11:
      art =
        branch +
        times(5, (i) =>
          at(
            i * 24,
            30 + (4 - i) * 5,
            1,
            i * 8 - 10,
            times(6, (j) =>
              at((j % 2) * 9, j * 6, (7 - j) * 0.11, 0, circle(0, 0, 10, m === 7 ? red : '#8c67ba')),
            ),
          ),
        ) +
        times(5, (i) => at(50, 155, 2, i * 32 - 64, leaf));
      if (bright)
        art += at(
          50,
          83,
          1,
          0,
          times(
            2,
            (i) =>
              `<g transform="scale(${i ? -1 : 1} 1)">` +
              shape('M0 7L-46 -31L-37 -4L-42 -6L-14 20L-32 24L-5 32Z', gold) +
              stroke('M0 9L-36 -20M-6 14L-30 -2', 2, red) +
              '</g>',
          ) + shape('M0 40Q-14 12 -6 -9L12 -17L4 -6L7 26Z', red),
        );
      if (animal)
        art +=
          m === 4
            ? bird
            : shape(
                'M5 138Q12 61 70 94L93 91L86 105L99 118L72 126L64 151H50L51 130L27 129L24 151H9Z',
                '#9b4e34',
              ) + circle(80, 110, 2, light);
      break;
    case 5:
      art =
        times(6, (i) => at(i * 20, 170, 3 + (i % 3), i % 2 ? 14 : -14, leaf)) +
        times(3, (i) => at(i * 44, 50 + i * 13, 1, 0, flower('#6761bc', 3)));
      if (animal)
        art +=
          stroke('M-5 125L60 104L103 119M13 98V144M80 90V140', 10, '#2860b3') +
          stroke('M0 122L60 101L101 116', 2, gold);
      break;
    case 8:
      art = (bright ? path('M0 0H100V160H0Z', red) + circle(50, 49, 40, light) : '') + hill;
      if (animal)
        art += times(3, (i) =>
          at(
            32 + i * 16,
            22 + i * 25,
            1,
            -18,
            shape('M-30 -10Q-12 -12 0 0Q12 -12 30 -10Q12 -4 0 8Q-12 -4 -30 -10', ink),
          ),
        );
      break;
    case 10:
      art =
        branch +
        times(7, (i) =>
          at(
            (i * 37) % 110,
            18 + i * 21,
            1,
            i * 42,
            shape('M0 19L-25 4L-11 3L-23 -18L-6 -9L0 -30L7 -9L22 -19L11 2L25 4Z', i % 2 ? red : '#ed751f') +
              stroke('M0 27V-17'),
          ),
        );
      if (animal)
        art +=
          shape(
            'M-2 112Q5 78 48 96L65 62L55 45L73 53L93 48L84 60L95 73L77 78L66 122L59 160H52L48 126L18 128L7 161H0Z',
            '#c47a40',
          ) +
          circle(79, 62, 2, ink) +
          stroke('M71 54L56 36L48 10M56 36L36 25M79 55L89 23L86 4M89 23L98 12', 3) +
          times(9, (i) => circle(9 + i * 4, 108 + (i % 3) * 5, 2, light));
      break;
    case 12:
      art =
        times(20, (i) => stroke('M' + i * 8 + ' 0l-47 160', 0.7, pine)) +
        times(5, (i) => at(i * 17, 4, 1, 178, leaf));
      if (bright)
        art +=
          shape('M18 48 Q38 -10 99 28Z', red) +
          stroke('M51 24L73 99', 2) +
          shape('M47 67L56 82L78 89L81 110L67 106L78 147L15 145L38 91Z', '#24519c') +
          circle(53, 61, 10, light) +
          shape('M24 63L39 54L39 40L54 36L60 49L75 48Z', ink) +
          stroke('M50 74L66 106M39 91L28 136', 2, gold);
      else if (animal) art += bird;
      else art += hill + at(28, 82, 1, 0, tuft);
  }
  if (group(id) === 2)
    art += at(
      49,
      84,
      1,
      -23,
      shape('M-14 -55H14V56L0 46L-14 56Z', kind(id) === '청단' ? '#1645ac' : red) +
        (kind(id) === '홍단' || kind(id) === '청단'
          ? text(0, -8, 19, kind(id)[0]) + text(0, 15, 19, '단')
          : ''),
    );
  if (bright || kind(id) === '쌍피')
    art += circle(14, 146, 12, 'white') + circle(14, 146, 11, red) + text(14, 152, 16, bright ? '光' : '雙');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 160"><defs>
 <linearGradient id="jade" x2="1" y2="1"><stop stop-color="#4fa1a6"/><stop offset=".54" stop-color="#b1fff3"/><stop offset="1" stop-color="#476bc9"/></linearGradient>
 <linearGradient id="pearl" x2="1" y2=".65"><stop stop-color="#fff"/><stop offset=".24" stop-color="#a8e6ea"/><stop offset=".46" stop-color="#ffe1dc"/><stop offset=".67" stop-color="#eee1ff"/><stop offset=".81" stop-color="#a5eddb"/><stop offset="1" stop-color="#fff1e2"/></linearGradient>
 </defs><rect width="100" height="160" fill="${paper}"/>${art}</svg>`;
}
const cache = new Map<string, string>();
export function card(id: number, skin: Skin) {
  const key = skin + id;
  if (!cache.has(key))
    cache.set(key, URL.createObjectURL(new Blob([paint(id, skin)], { type: 'image/svg+xml' })));
  return `<span class="card ${skin}" data-id="${id}"><img draggable="false" src="${cache.get(key)}" alt="${label(id)}"></span>`;
}
