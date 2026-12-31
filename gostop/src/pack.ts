// 짧은 소리 수십 개를 한 파일에 담은 묶음. 파일 하나만 받으면 되고, 쓸 것만 풀어 메모리를 아낀다.
// 모양: [머리말 길이 4바이트][머리말 JSON {이름: [자리, 길이, 글의 지문]}][mp3 mp3 mp3 …]
export type Pack = { names: string[]; bytes: (name: string) => ArrayBuffer | undefined };
export type Entry = [at: number, length: number, mark?: number];

export function openPack(data: ArrayBuffer): Pack & { index: Record<string, Entry> } {
  const size = new DataView(data).getUint32(0, true);
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))) as Record<string, Entry>;
  const base = 4 + size;
  return {
    index,
    names: Object.keys(index),
    bytes(name) {
      const entry = index[name];
      return entry && data.slice(base + entry[0], base + entry[0] + entry[1]);
    },
  };
}

// 녹음할 때의 글과 지금 글이 같은지 견주는 지문(FNV-1a)
export function markOf(text: string) {
  let h = 0x811c9dc5;
  for (const c of new TextEncoder().encode(text)) h = Math.imul(h ^ c, 0x01000193) >>> 0;
  return h;
}
