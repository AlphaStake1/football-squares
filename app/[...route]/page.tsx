import GameEntry from '@/components/GameEntry';

// Legacy player-facing routes only. The operator console is loopback-only.
const groups: Record<string,string[]> = {
  'guides': ['about', 'guides', 'game-day'],
  'board': ['board', 'play-now'],
  'schedule': ['schedule', 'boards', 'free-board'],
  'lounge': ['lounge'],
  'host': ['board-leader', 'host', 'cbl/apply', 'cbl/create-board', 'cbl/dashboard', 'cbl/economics', 'cbl/guidelines', 'cbl/learn-more', 'cbl/overview', 'cbl/resources', 'cbl/coaching-room'],
  'room': ['room'],
  'support': ['contact', 'help', 'player/submit-email', 'submissions', 'cbl/submit-email', 'business-intake', 'testing/evaluation'],
  'profile': ['profile', 'player/dashboard'],
  'active': ['free-play/dashboard', 'my-boards'],
  'wallet': ['wallet-guide', 'wallet'],
  'verify': ['verify'],
  'collectibles': ['crypto-basics'],
  'locker': ['locker'],
  'studio': ['create-nft', 'studio'],
  'studio/prompt': ['create-nft/ai-generated-artwork'],
  'studio/drawing': ['create-nft/custom-hand-drawn-symbol'],
  'studio/signature': ['create-nft/custom-signature'],
  'studio/gallery': ['create-nft/house-generated-artwork'],
  'studio/animated': ['create-nft/premium-animated'],
  'rules': ['rules'],
  'privacy': ['privacy'],
  'terms': ['terms', 'disclaimer'],
  'arcade': ['arcade'],
  'rewards': ['rewards'],
  'season': ['season-pass', 'season-pass/conferences', 'season-pass/dashboard', 'season-pass/leaderboard', 'season-pass/rules'],
};

const screens = new Map(Object.entries(groups).flatMap(([screen, paths]) =>
  paths.map(path => [path,screen] as const)));
export const dynamicParams = false;

export function generateStaticParams() {
  return Array.from(screens.keys(), path => ({ route: path.split('/') }));
}

export default function PlayerRoute({ params }: { params: { route: string[] } }) {
  const view = screens.get(params.route.join('/')) || 'guides';
  return <GameEntry view={view} title="Open Football Squares" />;
}
