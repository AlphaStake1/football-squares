'use client';

import { useEffect } from 'react';

// Keep older guide links working and give the game the full viewport. A
// same-origin transition also keeps private invitations out of query strings.
export default function GameEntry({ view = 'board', title = 'Game board' }) {
  const href = '/play/index.html#' + view;
  useEffect(() => {
    const fragment = window.location.hash;
    const shared = /^#(?:challenge|locker|room)=/.test(fragment) && fragment.length < 4096;
    window.location.replace(shared ? '/play/index.html' + fragment : href);
  }, [href]);
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeContent: 'center', gap: 16,
      background: '#f6f1e7', textAlign: 'center', color: '#202442', font: 'bold 18px system-ui' }}>
      <img alt="" src="/play/mark.svg" width={60} height={60} style={{ margin: '0 auto' }} />
      <h1>Football Squares</h1>
      <a style={{ color: '#5545b8', textDecoration: 'underline' }} href={href}>{title}</a>
      <noscript>JavaScript is required for this interactive game.</noscript>
    </main>
  );
}
