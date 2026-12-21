// Each postcard has one caption and a short story in the game's three languages.
const labels = {
  jpArrive: [
    '最後の街まで走ろ',
    'Reach the final city.',
    'Raggiungi l’ultima città.',
  ],
  jpTokyo: [
    '全国9エリアを走破',
    'Finish all nine regions.',
    'Completa tutte le nove regioni.',
  ],
  jpGoal_landings: [
    '3つの街でジャンプ台からハートに着地',
    'Take the ramp and land on a heart in three cities.',
    'Salta dalla rampa e atterra sul cuore in tre città.',
  ],
  jpGoal_stops: [
    '2つの街で＋の車線に入ってブレーキ',
    'Brake in the + lane for service in two cities.',
    'Frena nella corsia + per una sosta in due città.',
  ],
  jpGoal_helpers: [
    '仲間2人の後ろについて、矢印で追い抜こう',
    'Draft two different teammates and pass each on the arrow.',
    'Prendi la scia di due compagne diverse e superale alla freccia.',
  ],
  jpGoal_passes: [
    '接触せずに一般車を4台追い抜こう',
    'Make four clean traffic passes.',
    'Supera quattro auto senza contatto.',
  ],
  jpGoal_places: [
    '一般車4台を抜いてライバル3人に勝ち、ツアーで首位へ',
    'Take first place on Tour with four clean passes and wins over three different rivals.',
    'Conquista il primo posto con quattro sorpassi puliti e tre vittorie sulle rivali.',
  ],
  jpGoal_cover: [
    '街を完走してパネルを取り付けたら、ライバルに勝とう',
    'Finish a city to fit the panels, then beat a rival.',
    'Completa una città per montare i pannelli, poi batti una rivale.',
  ],
  jpGoal_models: [
    'ガレージで車を売買して、違う車種2台で買取の話をもらお',
    'Earn offers on two models. Trade project cars in the garage.',
    'Ottieni offerte per due modelli. Puoi venderli e comprarli in garage.',
  ],
  jpGoal_double: [
    '矢印で仲間を抜いたら、その街でライバルにも勝とう',
    'Pass a teammate on the arrow, then beat the rival in that city.',
    'Supera una compagna alla freccia e batti la rivale nella stessa città.',
  ],
  jpGoal_duels: [
    '別々の街でライバルに2勝',
    'Beat a rival in two different cities.',
    'Vinci duelli in due città diverse.',
  ],
  jpGoal_slings: [
    '違うライバル3人の後ろについて矢印で追い抜こう',
    'Draft and pass three different rivals on the arrow.',
    'Prendi la scia di tre rivali diverse e superale alla freccia.',
  ],
  jpGoal_invites: [
    '仲間の先導のあと、2つの街で招待レースに勝とう',
    'Win invitation races in two cities after the team lead.',
    'Vinci due gare su invito in città diverse dopo la staffetta di squadra.',
  ],
  jpGoal_echo: [
    'ハートを取って隣の車線へ　金のハートを3個ゲット',
    'Collect three gold hearts by switching lanes after a pink heart.',
    'Cambia corsia dopo il cuore rosa e raccogli tre cuori dorati.',
  ],
  jpGoal_relay: [
    'リレーで街を抜ける前にライバル2人を連続で追い抜こう',
    'Pass both relay rivals before leaving one city.',
    'Supera entrambe le rivali della staffetta prima di lasciare la città.',
  ],
  jpGoal_pair: [
    '別の街で整備してから、2人同時整備を受けよう',
    'Get paired service after training the crew in another city.',
    'Ottieni il servizio in coppia dopo aver allenato la squadra in un’altra città.',
  ],
  jpGoal_stake: [
    '勝ったらガレージのツアーの成績と特典で賞金を持ち越して、次も勝とう',
    'Win, choose Risk in Garage › Tour standings and rewards, then beat the next rival.',
    'Vinci, scegli Rischia in Garage › Classifica e premi del tour e batti la rivale successiva.',
  ],
  jpGoal_keep: [
    'リカに売らずに同じレストア車でもう1勝',
    'Keep the car after Rika’s offer and win another duel with it.',
    'Tieni l’auto dopo l’offerta di Rika e vinci ancora con quella.',
  ],
  jpGoal_friends: [
    '違うライバル3人に勝って仲間にしよう',
    'Beat three different rivals to recruit them.',
    'Batti tre rivali diverse per averle in squadra.',
  ],
  jpGoal_islands: [
    '北海道、本州、四国、九州で1エリアずつ走破',
    'Finish a region on Hokkaido, Honshu, Shikoku and Kyushu.',
    'Completa una regione in Hokkaido, Honshu, Shikoku e Kyushu.',
  ],
  jpPerk_hokkaido: [
    'ジャンプの後、空いてる隣の車線にも着地できるで',
    'Extra landing lanes on clear ramps.',
    'Più corsie di atterraggio se libere.',
  ],
  jpPerk_tohoku: [
    '街のスタート時にチェイン最低1',
    'Start each city with at least one chain point.',
    'Almeno un punto catena alla partenza di ogni città.',
  ],
  jpPerk_kanto: [
    '合図でライバルを抜くとブースト＋15',
    'Pass a rival on cue for +15 boost.',
    'Sorpasso al segnale della rivale, +15 turbo.',
  ],
  jpPerk_chubu: [
    'レストア車でハートを取るとブースト＋5',
    'Road hearts give project cars +5 boost.',
    'I cuori su strada danno +5 turbo alle auto in restauro.',
  ],
  jpPerk_kansai: [
    'ライバル対決は参加費ゼロ',
    'Duel entry is free.',
    'Duelli al raduno senza quota d’ingresso.',
  ],
  jpPerk_chugoku: [
    '金のハートが4つまでつながるで',
    'Link up to four gold hearts.',
    'Concatena fino a quattro cuori dorati.',
  ],
  jpPerk_shikoku: [
    'ピットでいつでも2人同時整備',
    'Paired service at every pit.',
    'Servizio in coppia a ogni sosta.',
  ],
  jpPerk_kyushu: [
    'ライバルに勝つと耐久＋5',
    'Every rival win repairs 5 HP.',
    'Ogni vittoria su una rivale ripristina 5 PV.',
  ],
  jpPerk_okinawa: [
    '各街で最初のハートはチェイン＋1',
    'The first road heart in each city adds one extra chain point.',
    'Il primo cuore su strada di ogni città dà un punto catena extra.',
  ],
  jpPerk_tokyo: [
    'ラジオで全国ツアーの特別番組を聴こう',
    'Hear the national tour special on the radio.',
    'Ascolta lo speciale del giro del Giappone alla radio.',
  ],
};

const postcards = {
  hokkaido: [
    [
      ['夜明けの缶コーヒー', 'First light', 'Prima luce'],
      [
        'ありねぇとちゃな、朝焼けの下であったかい缶コーヒーを半分こ',
        'Under the first morning light, ありねぇ and ちゃな share a hot coffee beside the car.',
        'Alle prime luci ありねぇ e ちゃな dividono un caffè caldo accanto all’auto.',
      ],
    ],
    [
      ['北のスクリーン', 'Northern lights', 'Luci del nord'],
      [
        'トラックの荷台がスクリーンに　決めたジャンプをみんなでもう一回！',
        'The stunt crew projects the landings onto the side of the truck. Everyone cheers again.',
        'La squadra proietta i salti sul fianco del camion. Riparte l’applauso.',
      ],
    ],
    [
      ['夜勤明け', 'Night shift', 'Fine turno'],
      [
        '港に並んだ整備士たち　ボンネットに一人ずつサインを残してくれた',
        'At the harbour the mechanics each leave a signature on the bonnet.',
        'Al porto ogni meccanica lascia la sua firma sul cofano.',
      ],
    ],
  ],
  tohoku: [
    [
      ['最後の乗船案内', 'Last boarding', 'Ultimo imbarco'],
      [
        '船が岸を離れる直前、ちゃなが港の灯りを一枚撮ってくれた',
        'ちゃな catches the harbour lights just as the ferry pulls away.',
        'ちゃな scatta una foto alle luci del porto mentre il traghetto salpa.',
      ],
    ],
    [
      ['デッキに3台', 'Three on deck', 'Tre sul ponte'],
      [
        '一緒に走ってくれた2台も乗ってきた　海の向こうも一緒やな',
        'Both teammates roll onto the ferry behind you. Same crew on the other side.',
        'Le due compagne salgono sul traghetto. Stessa squadra anche sull’altra sponda.',
      ],
    ],
    [
      ['ポールは港で', 'Port pole', 'Pole al porto'],
      [
        'デッキの一番前、うちらのゼッケンやん！',
        'Your race number hangs over the first space on the car deck.',
        'Il vostro numero di gara segna il primo posto sul ponte auto.',
      ],
    ],
  ],
  kanto: [
    [
      ['湾岸の灯り', 'Bay lights', 'Luci sulla baia'],
      [
        'ありねぇが海辺に車を停める　ミラー越しにちゃながふたりをパシャッ',
        'ありねぇ parks beside the bay. ちゃな catches both of you in the mirror.',
        'ありねぇ parcheggia sulla baia. ちゃな vi fotografa insieme nello specchietto.',
      ],
    ],
    [
      [
        '真夜中のチャンピオン',
        'Midnight champions',
        'Campionesse di mezzanotte',
      ],
      [
        'リンがすっと横に寄って、先頭をうちらに譲ってくれた',
        'Rin leads the podium convoy, then pulls aside for your car.',
        'Rin guida la parata, poi si sposta per lasciarvi in testa.',
      ],
    ],
    [
      ['初めての表紙', 'First cover', 'Prima copertina'],
      [
        'リカが持ってきた雑誌、表紙にあの車が載ってる！',
        'Rika brings a car magazine. Your restoration is on the cover.',
        'Rika porta una rivista. In copertina c’è il vostro restauro.',
      ],
    ],
  ],
  chubu: [
    [
      ['雨上がり', 'After the rain', 'Dopo la pioggia'],
      [
        '最後のカーブ、雨に濡れたショーウィンドウを愛車が流れてく',
        'The roadster glides across the wet shop windows on the last turn.',
        'All’ultima curva la cabrio si riflette nelle vetrine bagnate.',
      ],
    ],
    [
      ['ふたりの工房', 'Coachbuilders', 'Carrozzeria aperta'],
      [
        'シャッターが開くと手がけた2台の写真が並んでた',
        'The shutters rise on two side-by-side portraits of your restored cars.',
        'Si apre la serranda. Due foto affiancate raccontano i vostri restauri.',
      ],
    ],
    [
      ['ふたつの鍵', 'Two sets of keys', 'Due mazzi di chiavi'],
      [
        '先導してくれた仲間がちゃなに渡したのは、もうひとつの車庫の鍵',
        'Your teammate parks beside you and hands ちゃな the keys to another garage.',
        'La compagna si ferma accanto a voi e consegna a ちゃな le chiavi di un altro garage.',
      ],
    ],
  ],
  kansai: [
    [
      ['ラストオーダー', 'Last order', 'Ultimo ordine'],
      [
        'ギリ間に合った！ たこ焼きをふたりで分けよ',
        'You make it before closing and share the last tray of takoyaki.',
        'Arrivate appena in tempo per dividervi l’ultima porzione di takoyaki.',
      ],
    ],
    [
      ['みんな来てくれた', 'Everybody showed up', 'Sono arrivate tutte'],
      [
        '駐車場がいっぱい！ 次の走行会は地元のみんなが開いてくれるって',
        'Your meet fills the car park. The local club offers to host the next one.',
        'Il raduno riempie il parcheggio. Il club locale si offre di organizzare il prossimo.',
      ],
    ],
    [
      ['朝まで見せ合いっこ', 'After hours', 'Dopo la chiusura'],
      [
        'ミキもアヤもリンも、抜かれた瞬間を違う角度で撮ってたんや',
        'Miki, Aya and Rin each bring a different photo of your winning pass.',
        'Miki, Aya e Rin hanno una foto diversa del vostro sorpasso vincente.',
      ],
    ],
  ],
  chugoku: [
    [
      ['対岸の灯り', 'Lights across the water', 'Luci sull’acqua'],
      [
        'ちゃながフロントガラスに指で明日の島めぐりを描く',
        'ちゃな traces tomorrow’s island crossing on the windscreen.',
        'ちゃな disegna sul parabrezza il percorso di domani tra le isole.',
      ],
    ],
    [
      ['もう一通の招待状', 'A second invitation', 'Un altro invito'],
      [
        '仲間の手には海の向こうから届いた手書きの招待状　次は四国やな',
        'Your teammate brings a handwritten invitation from the Shikoku crew across the water.',
        'La compagna porta un invito scritto a mano dalla squadra dello Shikoku.',
      ],
    ],
    [
      ['金色の航跡', 'Golden wake', 'Scia dorata'],
      [
        'ふたりの後ろで、金色の光が港の水面に揺れてる',
        'A trail of gold lights ripples across the harbour behind you.',
        'Una scia dorata si increspa sull’acqua del porto alle vostre spalle.',
      ],
    ],
  ],
  shikoku: [
    [
      ['島じかん', 'Island time', 'Il tempo delle isole'],
      [
        '島の向こうに夕日が沈む　ボンネットの熱もゆっくり引いてきた',
        'The roadster cools as the last light disappears behind the islands.',
        'La cabrio si raffredda mentre l’ultimo raggio sparisce dietro le isole.',
      ],
    ],
    [
      ['最後の一台', 'Last car in', 'L’ultima arrivata'],
      [
        '追い抜いた2台のライトが、勝利の一枚を照らしてくれた',
        'Both rivals arrive behind you. Their headlights frame the winner’s photo.',
        'Arrivano le due rivali. I loro fari incorniciano la foto delle vincitrici.',
      ],
    ],
    [
      ['全員集合', 'The whole crew', 'Squadra al completo'],
      [
        'ピットの車も到着！ ちゃなのカメラにみんなギリギリ入ったで',
        'The pit van pulls up. Everyone squeezes into ちゃな’s photo.',
        'Arriva il furgone dei box. Tutti si stringono per entrare nella foto di ちゃな.',
      ],
    ],
  ],
  kyushu: [
    [
      ['坂の向こうの港', 'Harbour glow', 'Il porto si accende'],
      [
        '坂の上から順番に灯りがともる　もう少しだけふたりで見てよ',
        'The two of you watch the harbour lights come on, one hillside at a time.',
        'Guardate insieme le luci del porto accendersi su un pendio dopo l’altro.',
      ],
    ],
    [
      ['勝負の行方', 'Double or nothing', 'Raddoppio'],
      [
        'リンが差し出した封筒、前よりずっしり重いで！',
        'Rin hands over the prize envelope. This one feels heavier.',
        'Rin consegna la busta del premio. Stavolta pesa di più.',
      ],
    ],
    [
      ['鍵はうちらの手に', 'Keeping the keys', 'Le chiavi restano a noi'],
      [
        'リカが鍵を返してくれた　ドアにこの子の名前を入れよか',
        'Rika slides the keys back. ありねぇ paints the car’s name on its door.',
        'Rika restituisce le chiavi. ありねぇ dipinge il nome dell’auto sulla portiera.',
      ],
    ],
  ],
  okinawa: [
    [
      ['いつもの夕暮れ', 'The original sunset', 'Il primo tramonto'],
      [
        'エンジンを切って、ありねぇとちゃな、あと一曲だけ海辺でゆっくり',
        'The engine goes quiet. ありねぇ and ちゃな stay by the water for one more song.',
        'Il motore tace. ありねぇ e ちゃな restano sul mare per un’altra canzone.',
      ],
    ],
    [
      ['夕暮れに5人', 'Five at sunset', 'In cinque al tramonto'],
      [
        'オープンカーがさらに3台　ちゃながタイマーを押して走ってきた！',
        'Three more open cars pull in. ちゃな sets the timer and runs into the shot.',
        'Arrivano altre tre cabrio. ちゃな imposta il timer e corre nella foto.',
      ],
    ],
    [
      ['遠回りの帰り道', 'The long way home', 'La strada più lunga'],
      [
        '旅の写真がダッシュボードいっぱいに　最後の一枚はふたりで',
        'A strip of photos from the journey unrolls across the dashboard. The last frame is yours.',
        'Una striscia di foto del viaggio si srotola sul cruscotto. L’ultimo scatto è per voi.',
      ],
    ],
  ],
  tokyo: [
    [
      ['ただいま、東京', 'Back in Tokyo', 'Di nuovo a Tokyo'],
      [
        '全国で出会ったみんながお出迎え　ありねぇとちゃな、揃って東京に帰ってきたで！',
        'ありねぇ and ちゃな pull into Tokyo together. Every crew on the tour is waiting for them.',
        'ありねぇ e ちゃな rientrano insieme a Tokyo. Tutte le squadre del viaggio le aspettano.',
      ],
    ],
  ],
};
export const japanGoalCopy = {};
for (const [i, locale] of ['ja', 'en', 'it'].entries()) {
  const copy = Object.fromEntries(
    Object.entries(labels).map(([key, words]) => [key, words[i]]),
  );
  for (const [region, stories] of Object.entries(postcards))
    stories.forEach(([titles, scenes], goal) => {
      copy['jpEnd_' + region + goal] = titles[i];
      copy['jpScene_' + region + goal] = scenes[i];
    });
  japanGoalCopy[locale] = copy;
}
