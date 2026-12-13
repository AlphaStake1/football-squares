import GameGuide from '@/components/GameGuide';

export const metadata = {
  title: 'Frequently asked questions | Football Squares',
  description: "How free games, friend challenges and local progress work.",
};

export default function Page() {
  return (
    <GameGuide
      title="Frequently asked questions"
      intro={metadata.description}
      sections={[
        ["Is there a fee?","No. All four matchups are simulated. No real wagers, wallets, NFTs or payouts are part of this game."],
        ["Where is my progress?","The browser keeps your board, streak and profile on this device for this website. Other devices, private windows and different website addresses have separate records. Clearing site data resets progress."],
        ["How do friend links work?","A link contains a nickname, board seed, matchup and picks. Send it to someone you trust. They pick their own squares, then see how the results compare. No live connection is needed."],
        ["How can I play together?","Use Game night for up to four people on one board. The first seat earns profile XP. Pass & play in the lounge lets someone else try a finished board and compare the number of hits."],
        ["What happens at midnight?","The daily matchup and goals reset at midnight UTC. Complete a new board or an arcade game each day to keep your streak going."],
        ["Why is a replay identical?","The same board seed and matchup produce the same score and digits. Your picks never change the simulation. Choose a new matchup to generate a new board."],
      ]}
    />
  );
}
