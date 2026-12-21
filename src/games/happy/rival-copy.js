// Skill names appear on the garage cards and during the maneuver.
// A win adds the lane tip to Chana's notebook.
const phrases = {
  rivalSpeed: [
    '巡航 {speed} km/h',
    'Cruise {speed} km/h',
    'Crociera {speed} km/h',
  ],
  rivalUnlock: [
    '違う街で勝つたびに対戦相手が増えるで　{count}/{total}人',
    'A win in a new city invites another driver. {count}/{total} invited',
    'Ogni vittoria in una nuova città invita una pilota. {count}/{total} invitate',
  ],
  mikiSkill: ['右キープ', 'Right-lane guard', 'Difesa a destra'],
  ayaSkill: ['中央に合流', 'Center merge', 'Rientro al centro'],
  rinSkill: ['中央キープ', 'Center guard', 'Difesa al centro'],
  yuiSkill: ['スタートダッシュ', 'Launch boost', 'Scatto iniziale'],
  soraSkill: ['右から切り込み', 'Inside cut', 'Taglio interno'],
  naoSkill: ['渋滞すり抜け', 'Traffic dodge', 'Scarto nel traffico'],
  miuSkill: ['連続ブースト', 'Pulse boost', 'Turbo a impulsi'],
  reiSkill: ['ドラフト外し', 'Slipstream break', 'Cambio di scia'],
  meiSkill: ['接触後に再加速', 'Impact recovery', 'Ripresa dopo un urto'],
  kiraSkill: ['ブースト返し', 'Counterboost', 'Risposta al turbo'],
  runaSkill: ['ラストスパート', 'Finish sprint', 'Scatto finale'],
  yuiLine: [
    'ユイは出だしが速い。左で待ってな',
    'Yui launches hard. Follow on the left',
    'Yui scatta subito. Seguila a sinistra',
  ],
  soraLine: [
    'ソラは右から中央、空いてたら左へ',
    'Sora cuts across from right to left',
    'Sora taglia da destra a sinistra',
  ],
  naoLine: [
    'ナオは前が詰まると隣へ移るで',
    'Nao slips around slower traffic',
    'Nao evita il traffico più lento',
  ],
  miuLine: [
    'ミウは4秒おきに右で加速',
    'Miu surges on the right every 4 s',
    'Miu accelera a destra ogni 4 s',
  ],
  reiLine: [
    'レイは後ろにつくと左から中央へ',
    'Rei moves to the center if you draft',
    'Rei va al centro se le prendi la scia',
  ],
  meiLine: [
    'メイはぶつかった後に加速するで',
    'Mei accelerates after hitting traffic',
    'Mei accelera dopo un urto nel traffico',
  ],
  kiraLine: [
    'キラはこっちのブーストに合わせるで',
    'Kira counters your boost. Draft on the left',
    'Kira risponde al turbo. Scia a sinistra',
  ],
  runaLine: [
    'ルナはゴール前に右で加速',
    'Runa sprints late. Pass early on the left',
    'Runa scatta alla fine. Superala prima a sinistra',
  ],
  yuiPaint: ['赤いリボン', 'Scarlet bows', 'Fiocchi scarlatti'],
  soraPaint: ['青い翼', 'Cobalt wings', 'Ali cobalto'],
  naoPaint: ['ライムサンダー', 'Lime lightning', 'Fulmine lime'],
  miuPaint: ['スミレ蝶', 'Violet butterfly', 'Farfalla viola'],
  reiPaint: ['白真珠とバラ', 'Pearl rose', 'Rosa perlata'],
  meiPaint: ['夕日のひまわり', 'Sunset sunflower', 'Girasole al tramonto'],
  kiraPaint: ['ピンクスター', 'Candy stars', 'Stelle rosa'],
  runaPaint: ['深海の月', 'Tidal moon', 'Luna di marea'],
};
export const rivalCopy = Object.fromEntries(
  ['ja', 'en', 'it'].map((language, i) => [
    language,
    Object.fromEntries(
      Object.entries(phrases).map(([key, values]) => [key, values[i]]),
    ),
  ]),
);
