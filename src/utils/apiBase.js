// 루트(https://appletree-seven.vercel.app)와 서브경로(https://kfcman.link/appletree)
// 모두에서 API와 Socket.IO가 완벽하게 동작하도록 자동 Base Path 계산

export function getBasePath() {
  if (typeof window === 'undefined') return '';
  const p = window.location.pathname || '/';
  if (p === '/appletree' || p.startsWith('/appletree/')) {
    return '/appletree';
  }
  return '';
}

export function apiUrl(path) {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${getBasePath()}${clean}`;
}

export function getSocketPath() {
  const base = getBasePath();
  return base ? `${base}/socket.io` : '/socket.io';
}
