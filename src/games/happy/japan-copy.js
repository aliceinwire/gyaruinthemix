import { japanGoalCopy } from './japan-goal-copy.js';
import { japanRadioCopy } from './japan-radio.js';

const phrases = {
  jpTour: ['旅の記録', 'Travel log', 'Diario di viaggio'],
  jpLog: ['エリア', 'Regions', 'Regioni'],
  jpHint: [
    '分岐の看板を見て出口へ。走るたびに目標の達成度が残るで',
    'Follow the exit signs at each fork. Your progress is recorded as you drive.',
    'Segui le indicazioni ai bivi. I progressi si registrano lungo la strada.',
  ],
  jpRoute: ['分岐案内', 'Exits', 'Uscite'],
  jpFinish: [
    'エリア内の街をすべて走破しよう',
    'Drive through every city on the regional route.',
    'Attraversa tutte le città del percorso regionale.',
  ],
  jpArchive: ['アルバム', 'Album', 'Album'],
  jpRecords: ['ラジオ', 'Radio', 'Radio'],
  jpMix: ['選曲', 'Playlist', 'Playlist'],
  jpAll: ['曲一覧', 'All songs', 'Tutti i brani'],
  jp_theme: ['テーマ曲', 'Theme song', 'Sigla'],
  jpSeeSet: ['セットへ', 'View set', 'Vedi set'],
  jpSets: ['ラジオセット', 'Radio sets', 'Set radio'],
  jpDone: ['達成', 'Done', 'Fatto'],
  jpListen: ['再生', 'Play', 'Ascolta'],
  jpOffline: ['休止中', 'Offline', 'Offline'],
  jpTuning: ['選曲中', 'Tuning', 'Attendi'],
  jpRetry: ['再試行', 'Retry', 'Riprova'],
  jpFind: ['ヒント', 'Hint', 'Indizio'],
  jpSecret: ['隠し曲', 'Secret track', 'Brano segreto'],
  jpComplete: [
    '1エリアのエンディングを3つ集めよ',
    'Collect all three endings in one region.',
    'Ottieni i tre finali di una regione.',
  ],
  jpOr: ['か', ' or ', ' o '],
  jpRadioHelp: [
    '気になる曲のセットを見てみよ！ 目標が3つそろうと、セットの曲がカーステレオに入るで',
    'Choose a locked track to see its set. Complete all three goals to add the songs to your car stereo.',
    'Scegli un brano bloccato per vedere il set. Completa i tre obiettivi per aggiungere i brani all’autoradio.',
  ],
  jpAllSets: [
    '全曲そろったで！ 好きなセットでドライブしよ',
    'You’ve unlocked every song! Pick a set for your next drive.',
    'Hai sbloccato tutti i brani! Scegli un set per il prossimo viaggio.',
  ],
  jpSetHelp: [
    '目標を3つそろえて全曲ゲット！ ヒントは旅の記録にあるで',
    'Complete three goals to unlock the set. See your travel log for hints.',
    'Completa i tre obiettivi per sbloccare il set. Trovi gli indizi nel diario.',
  ],
  jpPlaySet: ['3曲続けて再生', 'Play all three', 'Ascolta i tre brani'],
  jpResumeSet: ['続きから再生', 'Resume set', 'Riprendi il set'],
  jpSet_arinee: [
    '1曲目から飛ばすで！ ラストはうちらのテーマで決まりやん',
    'Straight into the bounce! Saving our theme for the last stretch.',
    'Si parte subito forte! Tengo il nostro tema per il gran finale.',
  ],
  jpSet_chana: [
    '窓開けてみて　島の風が入ってくる頃にあの曲やで',
    'Roll the windows down. Here comes our island song.',
    'Abbassa il finestrino. Arriva la nostra canzone delle isole.',
  ],
  jpSet_miki: [
    'ピンクのテールランプ、見失わんといてな！',
    'Keep those pink tail lights in sight!',
    'Segui i miei fanali rosa!',
  ],
  jpSet_aya: [
    '海沿いのカーブ、このベースに合わせると気持ちええで',
    'Feel how that bass lines up with the curves along the coast?',
    'Senti come il basso segue le curve sul mare?',
  ],
  jpSet_rin: [
    '東京まであと3曲　最後の一曲はみんな一緒に！',
    'Three tracks to Tokyo. Everybody in for the last one!',
    'Tre brani a Tokyo. L’ultimo lo cantiamo tutte insieme!',
  ],
  jpGoalMode: [
    '走行中に目標の達成度を記録',
    'Goals are tracked as you drive.',
    'I progressi si registrano mentre guidi.',
  ],
  jpBonus: ['走破特典', 'Region bonus', 'Bonus regionale'],
  jpProgress: ['都道府県', 'Prefectures', 'Prefetture'],
  jpSave: [
    '街を抜けるたびに自動でセーブ',
    'Your drive is saved after each city.',
    'Il viaggio si salva dopo ogni città.',
  ],
  jpCruise: ['ドライブ', 'Cruise', 'Viaggio'],
  jpHome: ['ただいま、東京', 'Back in Tokyo', 'Di nuovo a Tokyo'],
  jpMovie: ['エンディング', 'Ending', 'Finale'],
  jpEmpty: [
    '1エリア走ると、旅の写真とラジオのおまけがここに残るで',
    'Finish a region to keep its photo and bonus radio event.',
    'Completa una regione per sbloccare una foto e la radio extra.',
  ],
  jpCrossing_north: [
    '青森から函館へ、車と一緒にフェリーで渡ろ',
    'Aomori to Hakodate · Car ferry',
    'Da Aomori a Hakodate · Traghetto auto',
  ],
  jpCrossing_south: [
    '函館から青森へ、フェリーで本州に戻ろ',
    'Hakodate to Aomori · Car ferry',
    'Da Hakodate ad Aomori · Traghetto auto',
  ],
  jpCrossing_motobu: [
    '鹿児島から本部港へ、フェリーで沖縄入りやで',
    'Kagoshima to Motobu · Car ferry',
    'Da Kagoshima a Motobu · Traghetto auto',
  ],
  jpCrossing_hiroshima: [
    '松山から広島へ、フェリーで瀬戸内海を渡ろ',
    'Matsuyama to Hiroshima · Car ferry',
    'Da Matsuyama a Hiroshima · Traghetto auto',
  ],
  jpCrossing_flight: [
    '那覇から石垣へ、車は貨物船でうちらは飛行機やで',
    'Naha to Ishigaki · Car by ship, crew by air',
    'Da Naha a Ishigaki · Auto via mare, equipaggio in aereo',
  ],
  jpSkip: ['スキップ', 'Skip', 'Salta'],
  jpMap: ['全国の道路データ', 'Japan road data', 'Dati stradali del Giappone'],
  jp_hokkaido: ['北海道', 'Hokkaido', 'Hokkaido'],
  jp_tohoku: ['東北', 'Tohoku', 'Tohoku'],
  jp_kanto: ['関東', 'Kanto', 'Kanto'],
  jp_chubu: ['中部', 'Chubu', 'Chubu'],
  jp_kansai: ['関西', 'Kansai', 'Kansai'],
  jp_chugoku: ['中国', 'Chugoku', 'Chugoku'],
  jp_shikoku: ['四国', 'Shikoku', 'Shikoku'],
  jp_kyushu: ['九州', 'Kyushu', 'Kyushu'],
  jp_okinawa: ['沖縄', 'Okinawa', 'Okinawa'],
  jp_tokyo: ['東京', 'Tokyo', 'Tokyo'],
};
export const japanCopy = Object.fromEntries(
  ['ja', 'en', 'it'].map((lang, i) => [
    lang,
    {
      ...japanGoalCopy[lang],
      ...japanRadioCopy[lang],
      ...Object.fromEntries(
        Object.entries(phrases).map(([key, values]) => [key, values[i]]),
      ),
    },
  ]),
);
