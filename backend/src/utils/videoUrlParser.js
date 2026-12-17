function parseVideoUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (ytMatch) return { provider: 'youtube', videoId: ytMatch[1] };
  const vimeoMatch = url.match(/vimeo\.com\/(\d+)/);
  if (vimeoMatch) return { provider: 'vimeo', videoId: vimeoMatch[1] };
  if (url.match(/\.m3u8(\?|$)/i)) return { provider: 'hls', videoId: null };
  if (url.match(/\.(mp4|webm)(\?|$)/i)) return { provider: 'mp4', videoId: null };
  return null;
}
module.exports = { parseVideoUrl };
