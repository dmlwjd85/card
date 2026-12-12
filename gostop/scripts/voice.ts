// Node 22.13+. API 키는 빌드와 브라우저에 전달하지 않는다.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dialects, regions, lineFor, type Dialect } from '../src/lines.ts';

const args = process.argv.slice(2);
const option = (key: string) => args.find((a) => a.startsWith('--' + key + '='))?.split('=')[1];
const key = process.env.ELEVENLABS_API_KEY;
const voice = option('voice') || process.env.ELEVENLABS_VOICE_ID;
async function request(path: string, body?: object) {
  if (!key) throw Error('ELEVENLABS_API_KEY 비밀 변수를 설정하세요.');
  const res = await fetch('https://api.elevenlabs.io' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'xi-api-key': key,
      ...(body ? { 'Content-Type': 'application/json', Accept: 'audio/mpeg' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok)
    throw Error('ElevenLabs HTTP ' + res.status + ' · 키, 권한, 음성 ID와 잔여 크레딧을 확인하세요.');
  return res;
}
async function main() {
  if (args.includes('--list')) {
    const res = await request('/v2/voices?page_size=100');
    const { voices } = (await res.json()) as { voices: { name: string; voice_id: string }[] };
    for (const v of voices) console.log(v.name, v.voice_id);
    return;
  }
  const region = (option('region') ?? 'chungnam') as Dialect;
  if (!regions.includes(region)) throw Error('지역 코드 확인 · ' + regions.join(', '));
  const id = Number(option('card') ?? 0);
  if (!Number.isInteger(id) || id < 0 || id > 47) throw Error('패 번호는 0~47입니다.');
  const dir = 'src/voice/' + region;
  const jobs = (args.includes('--deck') ? Array.from({ length: 48 }, (_, n) => n) : [id])
    .map((i) => ({ file: dir + '/' + i + '.mp3', text: lineFor(region, i) }))
    .filter((j) => !existsSync(j.file));
  for (const j of jobs) console.log(j.file, j.text);
  console.log(dialects[region], jobs.length + '개', jobs.reduce((n, j) => n + j.text.length, 0) + '자');
  if (!jobs.length || !args.includes('--generate')) return;
  if (!voice || !/^[a-zA-Z0-9_-]{1,80}$/.test(voice))
    throw Error('ELEVENLABS_VOICE_ID 또는 --voice=ID가 필요합니다.');
  await mkdir(dir, { recursive: true });
  for (const j of jobs) {
    const res = await request('/v1/text-to-speech/' + voice + '?output_format=mp3_44100_128', {
      text: j.text,
      model_id: 'eleven_multilingual_v2',
      language_code: 'ko',
      voice_settings: { stability: 0.37, similarity_boost: 0.78, style: 0.34, use_speaker_boost: true },
    });
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!res.headers.get('content-type')?.includes('audio/mpeg') || bytes.length < 512)
      throw Error('MP3 응답이 아닙니다.');
    await writeFile(j.file, bytes, { flag: 'wx' });
    console.log('저장 완료', j.file);
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
