export const Model = (() => {
  const photo = (name) => `images/${name}.webp`;
  const themes = ['pink', 'honey', 'aqua', 'purple', 'night', 'rose'];
  const deco = ['flower', 'star', 'heart', 'bow', 'disco', 'phone'];
  const labels = {
    style: ['系統', 'Style'],
    area: ['活動エリア', 'Area'],
    start: ['ギャル歴', 'Gyaru since'],
    brand: ['好きなブランド', 'Favorite brands'],
    tune: ['アガる曲', 'Hype song'],
    hobby: ['趣味', 'Hobbies'],
    fave: ['マイブーム', 'Current obsession'],
    motto: ['座右の銘', 'Motto'],
  };
  const people = [
    [
      'りなち',
      'rinachi',
      'pink',
      'flower',
      'ヒョウ柄の勝負服でDJ♡ 175BPMで跳ねよ！',
      '平成強めギャル',
      '東京',
      '7年目',
      'd.i.a',
      'おーりとーりギャル',
      'パラパラ、ハードバウンスの曲作り、d.i.aのベルト集め',
      'ハイビスカス',
      '今日も全力で盛る！',
    ],
    [
      'みぃたん',
      'miitan',
      'honey',
      'heart',
      '盛り髪もキラキラのロングネイルも映る角度で、もう一枚♡',
      '平成強めギャル',
      '東京',
      '8年目',
      'EGOIST',
      'Butterfly',
      'DJ、プリの落書き、映画のワンシーンみたいなセットを組んで撮影',
      '平成デコ',
      '盛れたもん勝ち！',
    ],
    [
      'れいぽよ',
      'reipoyo',
      'aqua',
      'flower',
      '海とパラパラと夏が好き！',
      '白ギャル',
      '湘南',
      '10年目',
      'ALBA ROSA',
      'NIGHT OF FIRE',
      'サーフィン、パラパラ',
      '貝殻のアクセ集め',
      '毎日が夏休み',
    ],
    [
      '姫りあ',
      'himeria',
      'purple',
      'bow',
      'ネイルは長さもキラキラも全力♡',
      '姫ギャル',
      '大阪',
      '5年目',
      'LIZ LISA',
      '桃色片想い',
      'セルフネイル',
      '姫デコ',
      'リボンは何個でも',
    ],
    [
      'なつき',
      'natsukix',
      'night',
      'star',
      '週末は踊りたい派✩',
      'お姉ギャル',
      '名古屋',
      '12年目',
      'SLY',
      'LOVE & JOY',
      'クラブ、旅行',
      'ユーロビート',
      'やりたいことは今やる',
    ],
    [
      'Rii',
      'rii109',
      'rose',
      'phone',
      'デコ電にどハマり中♡',
      '渋谷ギャル',
      '東京',
      '6年目',
      'DURAS',
      'キューティーハニー',
      'ハンドメイド',
      'デコ電',
      '好きなものに囲まれたい',
    ],
    [
      'ルナ',
      'runa',
      'night',
      'disco',
      '爆音とモノトーンが好き',
      'ロックギャル',
      '京都',
      '9年目',
      'GLAD NEWS',
      'Around the World',
      'レコード集め',
      'ブーツ探し',
      '音楽がないと無理',
    ],
    [
      'ゆぅみん',
      'yumin',
      'aqua',
      'flower',
      '海までドライブしよ〜！',
      '黒ギャル',
      '千葉',
      '7年目',
      'me Jane',
      'BLUE BIRD',
      'ドライブ',
      '車内をデコること',
      'どこでもパラパラ',
    ],
    [
      'あやか',
      'ayaka',
      'purple',
      'star',
      '音楽と古着がすきです♡',
      '大人ギャル',
      '福岡',
      '11年目',
      'moussy',
      'Boys & Girls',
      '古着屋巡り',
      'レコード',
      '気分でいこっ',
    ],
  ];
  const portraits = people.map((_, id) => photo(`av${id}`));
  function profiles() {
    return people.map(
      ([name, handle, theme, sticker, bio, ...answers], id) => ({
        id,
        name,
        handle,
        theme,
        sticker,
        bio,
        picture: portraits[id],
        extra: [],
        ...Object.fromEntries(
          Object.keys(labels).map((k, i) => [k, answers[i]]),
        ),
      }),
    );
  }
  function seed(time = Date.now()) {
    const users = profiles();
    const circles = [
      [
        'heisei',
        '平成ギャル同盟',
        'flower',
        'aqua',
        '平成のコーデ、盛り髪、懐かしのプリ！ 好きな時代を一緒に楽しも♡',
        1,
        327,
      ],
      [
        'nail',
        '盛りネイル部',
        'nails',
        'pink',
        'セルフ派もサロン派も大歓迎♡ お気に入りのネイル見せて！',
        3,
        218,
      ],
      [
        'para',
        'パラパラ愛好会',
        'disco',
        'night',
        '新曲も懐かしのユーロも。振り付けのコツから練習曲まで語ろ！',
        2,
        185,
      ],
      [
        'dia',
        '強めギャル連合',
        'heart',
        'honey',
        'ヒョウ柄とデニムが大好き！ 強めコーデとメイクの情報交換しよ♡',
        4,
        146,
      ],
      [
        'deco',
        'デコ電倶楽部',
        'flip',
        'purple',
        'デコったケータイと小物の写真を見せ合うサー。作り方の相談も歓迎！',
        5,
        86,
      ],
      [
        'dj',
        'ギャルDJ部',
        'deck',
        'rose',
        'DJ、ダンス、ハードバウンス。フロアでアガる推し曲教えて！',
        6,
        103,
      ],
      [
        'travel',
        '海までドライブ',
        'star',
        'aqua',
        '海が見えるスポットとドライブにぴったりな曲を教え合おう！',
        7,
        64,
      ],
      [
        'hime',
        '姫ギャルの部屋',
        'bow',
        'pink',
        '巻き髪、リボン、フリル。好きな姫アイテムの話をしよ♡',
        3,
        57,
      ],
    ].map(([id, name, icon, theme, description, owner, size]) => ({
      id,
      name,
      icon,
      theme,
      description,
      owner,
      size,
    }));
    const posts = [
      [
        'p1',
        1,
        3,
        '',
        '久々に渋谷で親友とプリ撮ってきたぁ♡\nやっぱ平成の盛れ方しか勝たんっ！',
        'プリクラ 平成ギャル 渋谷',
        'puri',
        128,
        [
          [2, 'えっ待って二人とも盛れすぎ♡'],
          [3, 'この落書きめっちゃ懐かしい！'],
          [5, '今度うちとも撮ろ〜'],
        ],
      ],
      [
        'p2',
        3,
        18,
        'nail',
        'ネイル変えたよん♡ 今回はピンクにヒョウ柄とリボン盛り盛り！',
        'ギャルネイル ヒョウ柄 セルフネイル',
        'nails',
        82,
        [
          [1, 'リボンかわいすぎる♡'],
          [8, '色味めちゃ好み！'],
        ],
      ],
      [
        'p3',
        2,
        42,
        'para',
        'みんなの初めて覚えたパラパラって何？ うちはNIGHT OF FIRE！ サビなら今も体が覚えてる笑',
        'パラパラ ユーロビート',
        '',
        51,
        [
          [4, 'うちも一緒！'],
          [6, 'LOVE & JOY やったな〜'],
        ],
      ],
      [
        'p4',
        4,
        60,
        'dia',
        'このベルト、古着屋でやっと見つけた！ 今日の主役は間違いなくこれ♡',
        'ギャルコーデ 平成ギャル ヒョウ柄',
        'look',
        95,
        [[7, 'デニムと合う！']],
      ],
      [
        'p5',
        5,
        98,
        'deco',
        'ガラケー復活計画♡ 一粒ずつストーン貼って、気づいたらもう朝やん！',
        '平成ギャル デコ電 ヒョウ柄',
        'flip',
        69,
        [[8, 'ストラップまでピンクなのすき']],
      ],
      [
        'p6',
        0,
        175,
        'dj',
        '今日の一曲は「おーりとーりギャル」♡ みんなのテンション上がる一曲も教えてな！',
        'ギャル曲 ハードバウンス',
        'deck',
        64,
        [
          [6, '朝から爆音で聴きたい！'],
          [1, 'ドライブの時も合いそう♡'],
        ],
      ],
      [
        'p7',
        7,
        255,
        'travel',
        '海が見えた瞬間、毎回テンション上がるのなんで？笑 助手席はうちの指定席！',
        'ドライブ ギャル曲',
        '',
        44,
        [],
      ],
      [
        'p8',
        8,
        641,
        'heisei',
        '昔のプリ帳見たら全部同じ角度で笑った！ みんなの鉄板ポーズ教えて〜',
        '渋谷 プリクラ 平成ギャル',
        '',
        38,
        [[2, '小顔ピースしか勝たん！']],
      ],
      [
        'p9',
        0,
        1570,
        '',
        '平成ギャルの好きなとこ、うちはやっぱ盛り髪！ まだまだ高く盛りたい♡',
        '平成ギャル 盛り髪',
        '',
        40,
        [[5, 'わかる〜！']],
      ],
      [
        'p10',
        6,
        2150,
        'dj',
        '週末にかける曲選んでたら夜更かししてた。みんな最近なに聴いてる？',
        'ギャル曲 パラパラ',
        '',
        27,
        [],
      ],
      [
        'p11',
        0,
        3200,
        'para',
        '久々にパラパラ踊ったら、明日の筋肉痛もう確定やわ笑',
        'パラパラ 平成ギャル',
        '',
        72,
        [[4, 'それな！']],
      ],
      [
        'p12',
        3,
        4140,
        'hime',
        '今日は髪にもバッグにもリボンつけた！ いちばんお気に入りの色はやっぱピンク♡',
        'ギャルコーデ 姫ギャル',
        '',
        22,
        [],
      ],
    ].map(([id, uid, age, circle, body, tags, img, hearts, comments]) => ({
      id,
      uid,
      at: time - age * 60000,
      circle,
      body,
      tags: tags.split(' '),
      img: img ? photo(img) : '',
      hearts,
      liked: false,
      saved: false,
      comments: comments.map(([uid, body]) => ({ uid, body })),
    }));
    return upgrade(
      {
        users,
        circles,
        posts,
        following: [1, 3, 4, 6, 8],
        followers: [1, 2, 3, 4, 5, 6, 7, 8],
        joined: ['dj', 'para'],
        language: 'ja',
        read: false,
      },
      time,
    );
  }
  const norm = (s) => s.normalize('NFKC').toLowerCase().trim();
  const tags = (s) =>
    Array.from(
      new Set(
        s
          .trim()
          .split(/[#＃,、\s]+/u)
          .filter(Boolean),
      ),
    );
  function toggle(list, id) {
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    else list.unshift(id);
    return i < 0;
  }
  function upgradeAccounts(s, now) {
    const extraCircles = [
      [],
      ['nail', 'deco'],
      ['travel', 'dj'],
      ['heisei', 'deco'],
      ['travel', 'dj'],
      ['nail', 'heisei'],
      ['para', 'dia'],
      ['dia', 'para'],
      ['hime', 'dj'],
    ];
    s.current = 0;
    s.accounts = s.users.map(({ id }) => ({
      following: id === 0 ? s.following : s.followers.includes(id) ? [0] : [],
      joined:
        id === 0
          ? s.joined
          : s.circles
              .filter(
                (c) =>
                  c.owner === id ||
                  extraCircles[id]?.includes(c.id) ||
                  s.posts.some((p) => p.uid === id && p.circle === c.id),
              )
              .map((c) => c.id),
      leaveTracks: true,
      read: id === 0 ? s.read : true,
    }));
    // Older counts included all members except the original viewer.
    for (const c of s.circles) {
      const represented = s.accounts
        .slice(1)
        .filter((a) => a.joined.includes(c.id)).length;
      c.size = Math.max(0, c.size - represented);
    }
    for (const p of s.posts) {
      p.likedBy = p.liked ? [0] : [];
      p.savedBy = p.saved ? [0] : [];
      delete p.liked;
      delete p.saved;
    }
    delete s.following;
    delete s.followers;
    delete s.joined;
    delete s.read;
    s.visits = [
      [1, 0, 12],
      [6, 0, 70],
      [3, 0, 125],
      [2, 1, 190],
      [4, 3, 320],
    ].map(([from, to, min]) => ({ from, to, at: now - min * 60000 }));
    s.book = [
      ['b1', 1, 0, 16, 'flower', 'プロフ見に来たよ♡ 今度プリ帳交換しよ〜！'],
      ['b2', 6, 0, 75, 'disco', 'DJ部から来たよ！ 今度一緒に選曲しよっ'],
      ['b3', 2, 1, 205, 'heart', 'プリの落書きうますぎ！ 次はうちにも描いて♡'],
      ['b4', 4, 3, 320, 'bow', 'ピンクのネイルめっちゃ似合ってる！'],
    ].map(([id, from, to, min, sticker, body]) => ({
      id,
      from,
      to,
      at: now - min * 60000,
      sticker,
      body,
      replies: [],
    }));
  }
  function upgrade(s, now = Date.now()) {
    if (!s.accounts) upgradeAccounts(s, now);
    if (s.accounts.every((a) => a.album)) return s;
    const oldProfiles = [
      { bio: '平成強めギャル♡ DJ練習中！', hobby: 'DJ、パラパラ、プリ帳作り' },
      {
        bio: 'プリ帳は宝物♡ ギャル友募集中！',
        style: '平成ギャル',
        hobby: 'プリクラ、盛り髪',
      },
    ];
    const defaults = profiles();
    const samples = {
      0: { p1: 'puri', p6: 'deck' },
      1: { p1: 'puri' },
      3: { p2: 'nails' },
      4: { p4: 'look' },
      5: { p5: 'flip' },
    };
    for (const u of s.users) {
      const account = s.accounts[u.id];
      if (account.album) continue;
      for (const [key, old] of Object.entries(oldProfiles[u.id] || {})) {
        if (u[key] === old) u[key] = defaults[u.id][key];
      }
      // A sample post may now contain a member's own upload.
      account.album = Object.entries(samples[u.id] || {})
        .filter(([id, img]) =>
          s.posts.some((p) => p.id === id && p.img === photo(img)),
        )
        .map(([id]) => id);
    }
    return s;
  }
  function album(s, uid = s.current) {
    const photos = new Map(s.posts.filter((p) => p.img).map((p) => [p.id, p]));
    return (s.accounts[uid]?.album || [])
      .map((id) => photos.get(id))
      .filter(Boolean);
  }
  function addPhoto(s, id) {
    const account = s.accounts[s.current];
    if (!account || !s.posts.some((p) => p.id === id && p.img)) return false;
    account.album = [id, ...account.album.filter((k) => k !== id)];
    return true;
  }
  function removePhoto(s, id) {
    const ids = s.accounts[s.current]?.album;
    const index = ids?.indexOf(id) ?? -1;
    if (index === -1) return false;
    ids.splice(index, 1);
    return true;
  }
  function pruneAlbums(s, replacedId) {
    const photos = new Set(
      s.posts.filter((p) => p.img && p.id !== replacedId).map((p) => p.id),
    );
    for (const a of s.accounts)
      a.album = a.album.filter((id) => photos.has(id));
  }
  function followers(s, uid = s.current) {
    return s.users
      .filter((u) => s.accounts[u.id].following.includes(uid))
      .map((u) => u.id);
  }
  function members(s, c) {
    const joined = s.users.filter((u) =>
      s.accounts[u.id].joined.includes(c.id),
    );
    return joined.sort(
      (a, b) => Number(b.id === c.owner) - Number(a.id === c.owner),
    );
  }
  function memberCount(s, c) {
    return c.size + members(s, c).length;
  }
  function belongs(s, p, f) {
    const account = s.accounts[s.current];
    if (f === 'following') return account.following.includes(p.uid);
    if (f === 'joined') return account.joined.includes(p.circle);
    if (f === 'saved') return p.savedBy.includes(s.current);
    if (f === 'likes') return p.likedBy.includes(s.current);
    return true;
  }
  function dissolve(s, id) {
    if (!s.circles.some((c) => c.id === id && c.owner === s.current))
      return false;
    s.circles = s.circles.filter((c) => c.id !== id);
    s.posts = s.posts.filter((p) => p.circle !== id);
    pruneAlbums(s);
    for (const a of s.accounts) a.joined = a.joined.filter((k) => k !== id);
    return true;
  }
  function visit(s, to, at = Date.now()) {
    const from = s.current;
    if (from === to || !s.users[to] || !s.accounts[from].leaveTracks)
      return false;
    eraseVisit(s, to);
    s.visits.unshift({ from, to, at });
    return true;
  }
  function eraseVisit(s, to) {
    s.visits = s.visits.filter((v) => v.from !== s.current || v.to !== to);
  }
  function signBook(s, { id, to, body, sticker, parent, at = Date.now() }) {
    const from = s.current;
    if (
      !s.users[to] ||
      !deco.includes(sticker) ||
      !body.trim() ||
      body.trim().length > 280
    )
      return false;
    const item = { id, from, body: body.trim(), sticker, at };
    if (parent) {
      const thread = s.book.find((b) => b.id === parent && b.to === to);
      if (!thread || (from !== thread.to && from !== thread.from)) return false;
      thread.replies.push(item);
      s.accounts[from === to ? thread.from : to].read = false;
    } else {
      if (from === to) return false;
      s.book.unshift({ ...item, to, replies: [] });
      s.accounts[to].read = false;
    }
    return true;
  }
  function removeMessage(s, id) {
    for (const thread of s.book) {
      if (
        thread.id === id &&
        (thread.from === s.current || thread.to === s.current)
      ) {
        s.book = s.book.filter((b) => b.id !== id);
        return true;
      }
      const index = thread.replies.findIndex(
        (m) => m.id === id && (m.from === s.current || thread.to === s.current),
      );
      if (index !== -1) {
        thread.replies.splice(index, 1);
        return true;
      }
    }
    return false;
  }
  function bookActivity(s) {
    return s.book
      .flatMap((b) => {
        if (b.from !== s.current && b.to !== s.current) return [];
        const latest = [b, ...b.replies].findLast((m) => m.from !== s.current);
        return latest ? [{ ...latest, to: b.to, thread: b.id }] : [];
      })
      .sort((a, b) => b.at - a.at);
  }
  function storeState(store, state) {
    if (store.keyPath === 'key') return store.put({ ...state, key: 'current' });
    return store.put(state, 'current');
  }
  return {
    storeState,
    upgrade,
    portraits,
    album,
    addPhoto,
    removePhoto,
    pruneAlbums,
    members,
    followers,
    visit,
    eraseVisit,
    signBook,
    removeMessage,
    bookActivity,
    seed,
    themes,
    deco,
    labels,
    photo,
    norm,
    tags,
    toggle,
    memberCount,
    belongs,
    dissolve,
  };
})();
