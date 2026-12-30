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
  const portraits = Array.from({ length: 9 }, (_, i) => photo('av' + i));
  const album = (s, uid) => (uid === s.profileId ? s.album : []);
  const members = (s, c) => c.members.map((id) => s.users[id]);
  const memberCount = (_s, c) => c.size;
  return {
    photo,
    themes,
    deco,
    labels,
    norm,
    tags,
    portraits,
    album,
    members,
    memberCount,
  };
})();
