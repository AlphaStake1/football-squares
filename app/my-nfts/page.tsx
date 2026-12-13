import GameGuide from '@/components/GameGuide';

export const metadata = {
  title: 'Player collection | Football Squares',
  description: "This game uses local achievements. You can play and collect badges without a wallet or NFT.",
};

export default function Page() {
  return (
    <GameGuide
      title="Player collection"
      intro={metadata.description}
      sections={[
        ["Your badges","Open your player profile in the top right of the game to see achievements for finishing boards, winning quarters and playing arcade games."],
        ["Your progress","Visit the lounge to track goals and earn XP. Badges stay in your browser and have no cash value."],
      ]}
    />
  );
}
