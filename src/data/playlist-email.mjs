export const requestEmail = 'arisut@riseup.net';

export function songRequestMailto(locale, suggestion = '') {
  const english = locale === 'en';
  const subject = english
    ? 'Gyaru Song Researcher: song suggestion'
    : 'ギャル曲研究家 曲のリクエスト';
  const body =
    suggestion.trim() ||
    (english
      ? 'Song title and artist, or a listening link:'
      : '曲名とアーティスト名、または曲のリンク：');
  return `mailto:${requestEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r\n?|\n/g, '\r\n'))}`;
}
