// Makes a voice higher or lower while it plays, without making it faster or slower.
// How: the voice runs through two delays whose length keeps sliding. A delay that gets shorter plays its sound faster (higher),
// one that gets longer plays it slower (lower). Before a delay runs out it fades over to the other one, so there is never a gap.
const GRAIN = 0.07; // seconds each delay slides over. Longer = smoother but more echo

// ratio: 1.3 = higher, 0.75 = lower. Returns { input, output, stop() }.
export function createPitch(context, ratio) {
  const input = context.createGain(), output = context.createGain(), rate = context.sampleRate;
  const length = Math.round((GRAIN / Math.abs(1 - ratio)) * rate), slide = context.createBuffer(1, length, rate), fade = context.createBuffer(1, length, rate);
  const s = slide.getChannelData(0), f = fade.getChannelData(0), up = ratio > 1;
  for (let i = 0; i < length; i++) {
    const t = i / length;
    s[i] = 0.002 + GRAIN * (up ? 1 - t : t);
    f[i] = Math.sin(Math.PI * t) ** 2; // the two fades always add up to 1
  }
  const sources = [], start = context.currentTime + 0.02;
  for (const half of [0, 0.5]) {
    const delay = context.createDelay(0.2), gain = context.createGain();
    delay.delayTime.value = 0; gain.gain.value = 0;
    for (const [buffer, param] of [[slide, delay.delayTime], [fade, gain.gain]]) {
      const source = context.createBufferSource();
      source.buffer = buffer; source.loop = true;
      source.connect(param);
      source.start(start, (half * length) / rate);
      sources.push(source);
    }
    input.connect(delay).connect(gain).connect(output);
  }
  return { input, output, stop() { for (const source of sources) source.stop(); input.disconnect(); output.disconnect(); } };
}
