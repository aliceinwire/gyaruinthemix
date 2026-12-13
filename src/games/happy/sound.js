export const TRACK_ID = 't-b2254a27045ff97ea1c217a0';
const sharedModules = [
  '/game/radio/src/car-stereo.js',
  '/game/radio/src/stream-audio.js',
  '/game/radio/src/game-audio-config.js',
  '/game/radio/src/i18n.js',
];
const loadSharedClient = () =>
  Promise.all(
    sharedModules.map(
      (path) =>
        import(/* @vite-ignore */ new URL(path, globalThis.location.href).href),
    ),
  );
const isHappy = (track) =>
  track?.id === TRACK_ID ||
  /happy (?:retro|amiga) bounce reactor/i.test(track?.title || '');

export function createSound(
  mount,
  canPlay,
  onState,
  { loadClient = loadSharedClient, fetchImpl = globalThis.fetch } = {},
) {
  let stereo = null,
    client = null,
    translator = null,
    loading = null,
    catalogRequest = null,
    generation = 0,
    language = 'ja',
    muted = false,
    manual = false,
    started = false,
    suspended = false,
    destroyed = false,
    radioState = { status: 'idle' },
    mix;
  const listeners = new Set();
  const publish = (state) => {
    radioState = { ...state, mix: mix?.name, position: mix?.index };
    onState(state);
    for (const listener of listeners) listener(radioState);
  };
  const chooseTransport = () => {
    manual = true;
    suspended = false;
    generation++;
  };
  function getClient() {
    loading ??= loadClient()
      .then(
        ([
          { createCarStereo },
          { createStreamAudio },
          { loadGameAudioConfig },
          { i18n },
        ]) => {
          if (destroyed) return null;
          translator = i18n;
          const initialMuted = muted;
          let settingUp = true;
          stereo = createCarStereo({
            mount,
            canPlay: () => !destroyed && !suspended && canPlay(),
            loadAvailability: loadGameAudioConfig,
            controllerFactory(options) {
              client = createStreamAudio({
                ...options,
                trackId: TRACK_ID,
                nextInSet(id) {
                  if (!mix) return;
                  if (id === mix.ids[mix.index]) {
                    const next = mix.ids[mix.index + 1];
                    if (
                      next &&
                      client.state.catalog.some((track) => track.id === next)
                    ) {
                      mix.index++;
                      return next;
                    }
                  }
                  mix = undefined;
                  return null;
                },
                async fetchImpl(url, options) {
                  const response = await fetchImpl(url, options);
                  if (!String(url).endsWith('/catalog') || !response.ok)
                    return response;
                  const data = await response.json();
                  const tracks = Array.isArray(data.tracks) ? data.tracks : [];
                  const preferred =
                    tracks.find((track) => track.id === TRACK_ID) ||
                    tracks.find(isHappy);
                  data.tracks = preferred
                    ? [
                        preferred,
                        ...tracks.filter((track) => track !== preferred),
                      ]
                    : tracks;
                  return new Response(JSON.stringify(data), {
                    headers: { 'Content-Type': 'application/json' },
                  });
                },
              });
              const controls = Object.create(client);
              controls.loadCatalog = () => {
                catalogRequest ??= client.loadCatalog().finally(() => {
                  catalogRequest = null;
                });
                return catalogRequest;
              };
              for (const action of [
                'toggle',
                'previous',
                'next',
                'selectTrack',
                'seek',
              ])
                controls[action] = (...args) => {
                  chooseTransport();
                  if (['next', 'previous', 'selectTrack'].includes(action))
                    mix = undefined;
                  return client[action](...args);
                };
              return controls;
            },
            onState(state) {
              if (!settingUp) muted = state.muted;
              publish({
                ...state,
                muted: settingUp ? initialMuted : state.muted,
              });
            },
          });
          stereo.media.id = 'soundtrack';
          client.setVolume(0.65);
          client.setMuted(initialMuted);
          settingUp = false;
          void translator
            .setLanguage(language, { persist: false })
            .catch(() => {});
          return stereo;
        },
      )
      .catch((error) => {
        loading = null;
        console.warn('Car stereo unavailable', error);
        if (!destroyed) publish({ status: 'unavailable', muted });
        return null;
      });
    return loading;
  }
  const ready = getClient();
  return {
    ready,
    onRadio(listener) {
      listeners.add(listener);
      listener(radioState);
      return () => listeners.delete(listener);
    },
    playSet(name, ids) {
      if (!stereo || destroyed || !canPlay() || !name || !ids?.length)
        return false;
      const state = client.state;
      if (mix?.name === name && state.enabled)
        return stereo.controller.toggle();
      if (
        state.muted ||
        !state.volume ||
        !ids.every((id) => state.catalog.some((song) => song.id === id))
      )
        return false;
      void stereo.equalizer.unlock();
      if (mix?.name === name) return stereo.controller.toggle();
      chooseTransport();
      mix = { name, ids: [...ids], index: 0 };
      return client.selectTrack(ids[0], { userGesture: true, autoplay: true });
    },
    // The garage shares the stereo's transport and manual selection. Never
    // queue playback for later if the recording isn't available on this tap.
    tune(id) {
      if (destroyed || !stereo || !canPlay()) return false;
      const state = client.state;
      if (!state.catalog.some((track) => track.id === id)) return false;
      const selected = state.track?.id === id;
      if (selected && state.enabled) return stereo.controller.toggle();
      if (state.muted || !state.volume) return false;
      void stereo.equalizer.unlock();
      return selected
        ? stereo.controller.toggle()
        : stereo.controller.selectTrack(id, {
            userGesture: true,
            autoplay: true,
          });
    },
    async play(elapsed, { explicit = false } = {}) {
      if (destroyed) return false;
      if (explicit) chooseTransport();
      else if (manual) return false;
      suspended = false;
      const intent = ++generation;
      const view = await getClient();
      if (
        !view ||
        destroyed ||
        intent !== generation ||
        !canPlay() ||
        (!explicit && manual)
      )
        return false;
      await (catalogRequest ||
        (client.state.catalog.length
          ? Promise.resolve()
          : view.controller.loadCatalog()));
      if (
        destroyed ||
        intent !== generation ||
        !canPlay() ||
        (!explicit && manual)
      )
        return false;
      if (!explicit && (!isHappy(client.state.track) || started)) return false;
      void view.equalizer.unlock();
      const played = await client.play({ userGesture: true });
      if (destroyed || intent !== generation) return false;
      if (played) {
        if (
          !explicit &&
          Number.isFinite(elapsed) &&
          Math.abs(client.state.currentTime - (elapsed % 718)) > 2
        )
          client.seek(elapsed % 718);
        started = true;
      }
      return played;
    },
    pause() {
      suspended = true;
      generation++;
      client?.pause();
    },
    mute(value) {
      muted = Boolean(value);
      client?.setMuted(muted);
    },
    setLanguage(value) {
      language = value;
      if (translator)
        void translator.setLanguage(value, { persist: false }).catch(() => {});
    },
    destroy() {
      destroyed = true;
      listeners.clear();
      mix = undefined;
      generation++;
      stereo?.destroy();
    },
    get playback() {
      const state = client?.state;
      if (!state?.playing) return null;
      const audible =
        state.status === 'playing' &&
        !state.seeking &&
        !state.ended &&
        !state.muted &&
        state.volume > 0;
      const theme = isHappy(state.track);
      return {
        time: state.currentTime,
        audible,
        theme,
        onsets: audible && !theme ? stereo.equalizer.onsets : null,
        levels: audible && !theme ? stereo.equalizer.reactivity : null,
      };
    },
  };
}
