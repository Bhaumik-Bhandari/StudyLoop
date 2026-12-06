export async function playStudyChime() {
  const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AudioContextClass) return false;

  let context;
  try {
    context = new AudioContextClass();
    await context.resume();
    const startAt = context.currentTime + 0.03;
    for (const [index, frequency] of [660, 880].entries()) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const onset = startAt + index * 0.16;
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, onset);
      gain.gain.exponentialRampToValueAtTime(0.08, onset + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, onset + 0.42);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(onset);
      oscillator.stop(onset + 0.44);
    }
    window.setTimeout(() => { void context.close().catch(() => {}); }, 900);
    return true;
  } catch {
    if (context && context.state !== "closed") void context.close().catch(() => {});
    return false;
  }
}
