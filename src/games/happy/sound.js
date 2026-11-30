export const TRACK_ID = 't-b2254a27045ff97ea1c217a0';
const sharedModules = [
  '/game-nightfall/src/stream-audio.js',
  '/game-nightfall/src/game-audio-config.js',
];
const loadSharedClient = () =>
  Promise.all(sharedModules.map((path) => import(/* @vite-ignore */ path)));

export function createSound(
  media,
  canPlay,
  onState,
  { loadClient = loadSharedClient, fetchImpl = globalThis.fetch } = {},
) {
  let client = null,
    loading = null,
    prepared = false,
    generation = 0,
    muted = false,
    destroyed = false;
  async function getClient() {
    loading ??= loadClient().then(
      ([{ createStreamAudio }, { loadGameAudioConfig }]) => {
        client = createStreamAudio({
          media,
          canPlay,
          onState,
          loadAvailability: loadGameAudioConfig,
          async fetchImpl(url, options) {
            const response = await fetchImpl(url, options);
            if (!String(url).endsWith('/catalog') || !response.ok)
              return response;
            const data = await response.json();
            const tracks = data.tracks || [];
            const track =
              tracks.find((t) => t.id === TRACK_ID) ||
              tracks.find((t) =>
                /happy (?:retro|amiga) bounce reactor/i.test(t.title),
              );
            data.tracks = track ? [track] : [];
            return new Response(JSON.stringify(data), {
              headers: { 'Content-Type': 'application/json' },
            });
          },
        });
        client.setVolume(0.65);
        client.setMuted(muted);
        if (destroyed) client.destroy();
        return client;
      },
    );
    return loading;
  }
  return {
    async play(elapsed) {
      if (destroyed) return false;
      const intent = ++generation;
      try {
        const audio = await getClient();
        if (destroyed || intent !== generation || !canPlay()) return false;
        if (!prepared) {
          const tracks = await audio.loadCatalog();
          if (
            !tracks.length ||
            destroyed ||
            intent !== generation ||
            !canPlay()
          )
            return false;
          await audio.selectTrack(tracks[0].id);
          prepared = true;
        }
        if (destroyed || intent !== generation || !canPlay()) return false;
        const played = await audio.play({ userGesture: true });
        if (
          played &&
          intent === generation &&
          Math.abs(audio.state.currentTime - (elapsed % 718)) > 2
        )
          audio.seek(elapsed % 718);
        return played;
      } catch {
        loading = null;
        if (!destroyed) onState({ status: 'unavailable' });
        return false;
      }
    },
    pause() {
      generation++;
      client?.pause();
    },
    mute(value) {
      muted = value;
      client?.setMuted(value);
    },
    destroy() {
      destroyed = true;
      generation++;
      client?.destroy();
    },
    get time() {
      return client?.state.playing ? client.state.currentTime : null;
    },
  };
}
