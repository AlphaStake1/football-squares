import GameGuide from '@/components/GameGuide';

export const metadata = {
  title: 'How to play | Football Squares',
  description: "Pick your squares before the digits are revealed. Each simulated quarter gives you another shot at a win.",
};

export default function Page() {
  return (
    <GameGuide
      title="How to play"
      intro={metadata.description}
      sections={[
        ["1. Claim your tiles","Pick any one to three of the 100 numbered squares, or use Quick pick. Tap a tile again to remove it, even after picking three. Game night lets two to four people take turns on the same device."],
        ["2. Reveal the digits","Lock in to shuffle the score digits. Home runs across the top and away runs down the left. Your tile number identifies your pick. The digits along the edges decide the result."],
        ["3. Call the quarter","Solo players can pick which side will score more points in the upcoming quarter, or call a tie. A 10–0 lead that becomes 10–7 means the away side won that quarter."],
        ["4. Read the score","For a 17–13 score, find home column 7 and away row 3. Their intersection wins. The fourth quarter includes overtime if needed. Tap a game log entry to see its winner again."],
        ["5. Earn XP","Finish a new board for 25 XP. Earn 40 per quarter hit and 10 per correct quarter call. Every 100 XP earns a level. Replays keep the same results and award no extra board XP."],
        ["6. Play again","Visit the lounge for daily goals, challenges and rematches. Visit the arcade to adjust your aim against the wind in Field Goal or follow a growing pattern in Route Rush."],
      ]}
    />
  );
}
