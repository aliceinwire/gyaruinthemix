import { TRACK_ID } from './sound.js';

// The recording stays in the shared catalogue. Each ending has its own
// cassette and conversation, even when two stations request the same song.
const chrome = ['t-f94235330c38c18c91f21c6a', 'Chrome Floor Magnet'];
const subfloor = ['t-f93804b89102d55ceb5eef9e', 'Subfloor Magnet'];
export const stations = {
  hokkaido: [...chrome, '#96eaff'],
  tohoku: [...subfloor, '#baaaff'],
  kanto: [...chrome, '#ff81ba'],
  chubu: ['t-f3961eb9e7d0e66059b2ee35', 'Subfloor redirection', '#9dc6ff'],
  kansai: ['t-e85d4590b891969ac00070a3', 'Floor Ignition Protocol', '#ff9576'],
  chugoku: [...subfloor, '#ffe181'],
  shikoku: [TRACK_ID, 'Happy Retro Bounce Reactor', '#78f6cb'],
  kyushu: ['t-5bfd9b0135298a65d1d78763', 'Floor Becomes Mandatory', '#e69fff'],
  okinawa: ['t-93fcd1e67965064beb01910d', 'おーりとーりギャル', '#68e5f2'],
  tokyo: ['t-22c0b722610970edd5d324ec', 'かたずれない部屋でBounce', '#ff6caa'],
};
export const secretSong = [
  't-b6803b1506a2293804889abb',
  'Chrome Bounce Ritual',
  '#ffd669',
];

export const japanRadioCopy = {
  ja: {
    omakeTitle: 'おまけラジオ',
    omakeFlip: 'テープを裏返して返事を読む',
    omakePlay: 'カーステレオで再生',
    omakePause: '一時停止',
    omakeMuted: 'カーステレオの音量を確認してな',
    omakeOffline: 'この曲は今は聴けないで',
    omakeWait: '選曲中…',
    omakeRetry: 'もう一度再生',
    omake_hokkaido: 'あったかい缶コーヒー、どれにする？',
    omake_hokkaido0: 'ブラック！ 夜明けに乾杯しよ',
    omake_hokkaido1: '甘いやつ！ 3本目の着地、もう一回見せて',
    omake_hokkaido2: 'ピットのみんなにも買ってくるわ',
    omake_tohoku: '甲板から港、まだ見える？',
    omake_tohoku0: 'ちっちゃい光がひとつ　今がシャッターチャンス！',
    omake_tohoku1: '後ろの2台からも手ぇ振ってるで！',
    omake_tohoku2: '一番前やから、めっちゃよく見える！',
    omake_kanto: '横浜の夜景、どこから撮ろ？',
    omake_kanto0: 'ミラー越しならうちらも入るやん',
    omake_kanto1: '表彰台から！ リンも一緒に撮ろ',
    omake_kanto2: '雑誌の表紙と同じ角度、狙ってみて！',
    omake_chubu: '金沢、雨上がったで　何が映ってる？',
    omake_chubu0: 'ショーウィンドウにうちら　髪、盛れてる！',
    omake_chubu1: '直した2台、並べたら最高やん',
    omake_chubu2: '鍵がふたつ！ 次のガレージも見に行こ',
    omake_kansai: 'たこ焼き、何人分頼む？',
    omake_kansai0: 'ふたりで半分こ　最後の一個はちゃなにあげる！',
    omake_kansai1: '駐車場いっぱいやん　お店の人に相談しよ！',
    omake_kansai2: '5人分！ 写真見ながら食べよ',
    omake_chugoku: '尾道の向こう、明日はどこ走ろ？',
    omake_chugoku0: 'ちゃなが窓になぞった道、行ってみよ',
    omake_chugoku1: '招待状きたで！ 四国のみんなに会いに行こ',
    omake_chugoku2: '金色のハート、海の上にも続いてるみたいやな',
    omake_shikoku: '松山到着！ 写真のタイマー押すで？',
    omake_shikoku0: 'ちょい待ち、島に日が沈む瞬間にしよ',
    omake_shikoku1: '後ろのふたり、ライトそのままでお願い！',
    omake_shikoku2: '整備班もこっちおいで　もっと詰めれば入れるって！',
    omake_kyushu: '長崎の灯り、山の上までついたで',
    omake_kyushu0: 'どこが空でどこが街か、わからんくらいやな',
    omake_kyushu1: 'リンの封筒、分厚っ！ 祝勝会はうちのおごりやで',
    omake_kyushu2: 'この車でまた見に来よ　やっぱり手放せんわ',
    omake_okinawa: '石垣の夕日、もう一曲ぶん見てく？',
    omake_okinawa0: 'もちろん　エンジン切ったら波の音も聴こえるで',
    omake_okinawa1: '5人そろったし、今度はちゃなも写ってな！',
    omake_okinawa2: 'うん　旅のアルバム、最後の一枚はここやな',
    omake_tokyo: '全国走り切ったで！ 最後の案内、どこにする？',
    omake_tokyo0: '中野やな　せーの、ただいま東京！',
  },
  en: {
    omakeTitle: 'Bonus radio',
    omakeFlip: 'Flip the tape for the reply',
    omakePlay: 'Play on car stereo',
    omakePause: 'Pause',
    omakeMuted: 'Turn up the car stereo to listen',
    omakeOffline: 'Track unavailable',
    omakeWait: 'Tuning in…',
    omakeRetry: 'Try playing again',
    omake_hokkaido: 'Hot canned coffee. Which one do you want?',
    omake_hokkaido0: 'Black! Let’s toast the sunrise.',
    omake_hokkaido1: 'Sweet! Show me that third landing again.',
    omake_hokkaido2: 'I’ll grab some for the pit crew, too.',
    omake_tohoku: 'Can you still see the port from the deck?',
    omake_tohoku0: 'One tiny light left. Take the shot!',
    omake_tohoku1: 'Both drivers behind us are waving!',
    omake_tohoku2: 'Best view on the ferry, right at the front!',
    omake_kanto: 'Where should I shoot the Yokohama skyline from?',
    omake_kanto0: 'Try the mirror. We’ll both be in it.',
    omake_kanto1: 'The podium! Get Rin in the shot, too.',
    omake_kanto2: 'Try the angle from that magazine cover!',
    omake_chubu: 'Rain’s stopped in Kanazawa. What do you see?',
    omake_chubu0: 'Us in the shop window. Our hair looks amazing!',
    omake_chubu1: 'Both our restorations, side by side. Gorgeous!',
    omake_chubu2: 'Two keys! Let’s check out the other garage.',
    omake_kansai: 'How many people are we ordering takoyaki for?',
    omake_kansai0: 'Let’s split a box. You get the last one!',
    omake_kansai1: 'That whole car park. Better ask the cook first!',
    omake_kansai2: 'Five! Let’s eat and go through the photos.',
    omake_chugoku: 'Where to after Onomichi?',
    omake_chugoku0: 'That route you traced on the glass.',
    omake_chugoku1: 'We got an invite! Let’s meet the Shikoku crew.',
    omake_chugoku2: 'Those gold hearts look like they go right across the sea.',
    omake_shikoku: 'Made it to Matsuyama! Ready for the timer?',
    omake_shikoku0: 'Wait for the sun to dip behind the islands.',
    omake_shikoku1: 'You two in the back, keep those headlights on!',
    omake_shikoku2: 'Pit crew, get in here! We can all squeeze in.',
    omake_kyushu: 'The lights in Nagasaki go right up the hill.',
    omake_kyushu0: 'I can barely tell where the city ends and the sky begins.',
    omake_kyushu1: 'That’s a thick envelope, Rin! Dinner’s on me.',
    omake_kyushu2: 'Let’s come back in this car. I can’t part with it.',
    omake_okinawa: 'One more song before the sun sets on Ishigaki?',
    omake_okinawa0: 'Absolutely. Engine off so we can hear the waves.',
    omake_okinawa1: 'All five of us are here. Get in the shot this time!',
    omake_okinawa2: 'Yeah. This is the last photo for our album.',
    omake_tokyo: 'We’ve crossed Japan! Where am I taking us now?',
    omake_tokyo0: 'Nakano. Say it with me. Tokyo, we’re home!',
  },
  it: {
    omakeTitle: 'Radio extra',
    omakeFlip: 'Gira la cassetta per la risposta',
    omakePlay: 'Ascolta sull’autoradio',
    omakePause: 'Pausa',
    omakeMuted: 'Alza il volume dell’autoradio',
    omakeOffline: 'Brano non disponibile',
    omakeWait: 'Sintonizzazione…',
    omakeRetry: 'Riprova a riprodurre',
    omake_hokkaido: 'Caffè caldo in lattina. Come lo vuoi?',
    omake_hokkaido0: 'Nero! Brindiamo all’alba.',
    omake_hokkaido1: 'Dolce! Fammi rivedere il terzo atterraggio.',
    omake_hokkaido2: 'Ne prendo anche per la squadra ai box.',
    omake_tohoku: 'Dal ponte si vede ancora il porto?',
    omake_tohoku0: 'Una lucina. Scatta ora!',
    omake_tohoku1: 'Le due piloti dietro ci salutano!',
    omake_tohoku2: 'In prima fila sul traghetto si vede benissimo!',
    omake_kanto: 'Da dove fotografo le luci di Yokohama?',
    omake_kanto0: 'Prova dallo specchietto, così ci siamo anche noi.',
    omake_kanto1: 'Dal podio! Inquadra anche Rin.',
    omake_kanto2: 'Prova la stessa angolazione della copertina!',
    omake_chubu: 'A Kanazawa ha smesso di piovere. Cosa vedi?',
    omake_chubu0: 'Noi in vetrina. Che capelli stupendi!',
    omake_chubu1: 'Le due auto che abbiamo restaurato, una accanto all’altra!',
    omake_chubu2: 'Due chiavi! Andiamo a vedere l’altra officina.',
    omake_kansai: 'Per quante persone ordino i takoyaki?',
    omake_kansai0: 'Dividiamo una porzione. L’ultimo è tuo!',
    omake_kansai1: 'Per tutto il parcheggio. Prima sentiamo il cuoco!',
    omake_kansai2: 'Cinque! Guardiamo le foto mentre mangiamo.',
    omake_chugoku: 'Dopo Onomichi dove andiamo?',
    omake_chugoku0: 'Seguiamo la strada che hai disegnato sul vetro.',
    omake_chugoku1: 'Ci hanno invitate! Andiamo dalla squadra di Shikoku.',
    omake_chugoku2: 'Quei cuori dorati sembrano attraversare il mare.',
    omake_shikoku: 'Eccoci a Matsuyama! Avvio l’autoscatto?',
    omake_shikoku0: 'Aspetta che il sole scenda dietro le isole.',
    omake_shikoku1: 'Voi due dietro, lasciate i fari accesi!',
    omake_shikoku2: 'Anche la squadra dei box! Se ci stringiamo, ci stiamo.',
    omake_kyushu: 'A Nagasaki si accendono le luci fino in collina.',
    omake_kyushu0: 'Dove finisce la città e comincia il cielo?',
    omake_kyushu1: 'Che busta, Rin! Stasera offro io.',
    omake_kyushu2: 'Torniamoci con quest’auto. Non riesco a venderla.',
    omake_okinawa: 'Ancora una canzone prima del tramonto a Ishigaki?',
    omake_okinawa0: 'Certo. Spengo il motore per sentire le onde.',
    omake_okinawa1: 'Ci siamo tutte e cinque. Stavolta vieni nella foto!',
    omake_okinawa2: 'Sì. Qui scattiamo l’ultima foto per il nostro album.',
    omake_tokyo: 'Abbiamo attraversato il Giappone! Dove ti guido ora?',
    omake_tokyo0: 'A Nakano. Diciamolo insieme. Tokyo, siamo a casa!',
  },
};

// A two-sided cassette. The label has a regional skyline, one to three
// notches for the ending, and reels that swap sides on the reply.
export function cassette(canvas, region, goal, flipped) {
  const ctx = canvas.getContext('2d');
  const ink = '#150d21',
    shell = '#42334e',
    cream = '#fff0bd';
  const tint = (stations[region] ?? secretSong)[2];
  const index = [...Object.keys(stations), 'secret'].indexOf(region);
  const rect = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  rect(ink, 0, 0, 60, 38);
  rect(shell, 1, 1, 58, 36);
  rect('#80607c', 2, 1, 56, 1);
  for (const x of [3, 55]) for (const y of [3, 33]) rect(ink, x, y, 2, 2);
  rect(tint, 6, 4, 48, 24);
  rect(cream, 11 + index * 4, 5, 5, 5);
  for (let i = 0; i < 16; i++) {
    const height = 1 + (((i * 7 + index * 3) % 9) % 6);
    rect(ink, 6 + i * 3, 12 - height, 3, height);
  }
  rect(ink, 10, 14, 40, 10);
  rect(shell, 23, 17, 14, 4);
  rect(cream, flipped ? 33 : 26, 17, 1, 4);
  for (const x of [16, 44]) {
    rect(cream, x - 3, 16, 6, 6);
    rect(ink, x - 2, 18, 4, 2);
    rect(ink, x - 1, 17, 2, 4);
  }
  for (let i = 0; i <= goal; i++) rect(ink, 9 + i * 4, 25, 2, 2);
  rect(ink, 14, 30, 32, 7);
  rect('#71536c', 16, 31, 28, 5);
  for (const x of [18, 40]) rect(ink, x, 33, 2, 2);
}

export function japanRadio(root, sound, t) {
  const document = root.ownerDocument;
  root.classList.add('japan-omake');
  const tape = document.createElement('canvas');
  tape.width = 60;
  tape.height = 38;
  tape.setAttribute('aria-hidden', 'true');
  const label = document.createElement('div');
  const heading = document.createElement('strong');
  const title = document.createElement('span');
  title.translate = false;
  label.append(heading, title);
  const intro = document.createElement('div');
  const reply = document.createElement('div');
  reply.setAttribute('aria-live', 'polite');
  const action = document.createElement('button');
  action.type = 'button';
  let ending, flipped, radio;

  function command(song, current) {
    if (!flipped) return 'omakeFlip';
    if (!song) return radio.status === 'idle' ? 'omakeWait' : 'omakeOffline';
    if (current && radio.enabled) return 'omakePause';
    if (radio.muted || !radio.volume) return 'omakeMuted';
    if (current && radio.status === 'unavailable') return 'omakeRetry';
    return 'omakePlay';
  }

  function transport() {
    if (!ending) return;
    const [id, name] = stations[ending.region];
    const song = radio.catalog?.find((track) => track.id === id);
    const track = song?.title || name;
    if (title.textContent !== track) title.textContent = track;
    const current = radio.track?.id === id;
    const playing =
      current && radio.playing && !radio.muted && radio.volume > 0;
    const indicator = playing ? 'on-air' : '';
    if (heading.className !== indicator) heading.className = indicator;
    const key = command(song, current);
    const text = t(key);
    if (action.textContent !== text) {
      action.textContent = text;
      action.disabled = ['omakeMuted', 'omakeWait', 'omakeOffline'].includes(
        key,
      );
    }
  }

  function display() {
    const { region, goal } = ending;
    const number = Object.keys(stations).indexOf(region) * 3 + goal + 1;
    heading.textContent =
      t('omakeTitle') +
      ' · ' +
      String(number).padStart(2, '0') +
      (flipped ? ' B' : ' A');
    cassette(tape, region, goal, flipped);
    intro.textContent = 'ちゃな　' + t('omake_' + region);
    reply.textContent = flipped
      ? 'ありねぇ　' + t('omake_' + region + goal)
      : '';
    transport();
  }

  sound.onRadio((state) => {
    radio = state;
    transport();
  });
  action.addEventListener('click', () => {
    if (!ending || action.disabled) return;
    if (flipped) {
      void sound.tune(stations[ending.region][0]);
      return;
    }
    flipped = true;
    display();
  });

  return (next) => {
    const { region, goal } = next || {};
    if (
      !Object.hasOwn(stations, region) ||
      ![0, 1, 2].includes(goal) ||
      (region === 'tokyo' && goal !== 0)
    ) {
      ending = null;
      root.hidden = true;
      root.replaceChildren();
      return;
    }
    if (ending?.region !== region || ending?.goal !== goal) flipped = false;
    if (!ending) root.replaceChildren(tape, label, intro, reply, action);
    ending = { region, goal };
    root.hidden = false;
    display();
  };
}
