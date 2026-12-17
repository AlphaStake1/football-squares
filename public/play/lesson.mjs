import { periodResults, patterns } from './scoring.mjs';

// A four-by-four crop of a real 10×10 board. Use the exact same period
// scorer as the live board without touching player or ledger state.
const sample = {
  homeDigits:[1,2,7,3,8,0,4,9,5,6],
  awayDigits:[1,4,9,7,3,8,2,5,6,0],
  quarters:[{home:17,away:13}],
};
const tasks = periodResults(sample)[0].hits;
const cues = [
  'Read the last digit of each score. Find home 7 across the top and away 3 down the left.',
  'Swap the last digits. Find home 3 and away 7.',
  'Start with 7 and 3, add five to each, and keep only the last digit. Find home 2 and away 8.',
  'Swap those plus-five digits. Find home 8 and away 2.',
];
const badge = (n,side,label)=>`<span class="edge ${side}" data-digit="${side}-${n}" aria-label="${label} ${n}">${n}</span>`;
export function lessonStep(step=0) {
  const target=tasks[step];
  if(!target)return null;
  const digit=(i)=>[sample.homeDigits[i%10],sample.awayDigits[Math.floor(i/10)]];
  const [home,away]=digit(target.index);
  let tiles='<span aria-hidden="true">↘</span>';
  for(let x=1;x<=4;x++)tiles+=badge(sample.homeDigits[x],'home','Home');
  for(let y=3;y<=6;y++){
    tiles+=badge(sample.awayDigits[y],'away','Away');
    for(let x=1;x<=4;x++){
      const i=y*10+x, [h,a]=digit(i);
      tiles+=`<button type="button" data-sample="${i}" aria-label="Square ${i+1}, home ${h}, away ${a}"><span class="square-number" aria-hidden="true">${i+1}</span></button>`;
    }
  }
  return {target,home,away,digit,html:`<section class="lesson">
    <div class="lesson-score"><span>Home <b>1<em>7</em></b></span><strong>Q1 · Practice</strong><span>Away <b>1<em>3</em></b></span></div>
    <p><b>${step+1} of 4 · ${patterns[target.type]}</b><br>${cues[step]} Tap the matching square.</p>
    <div class="mini-grid" role="group" aria-label="Score practice. Four rows of the board.">${tiles}</div>
    <p role="status">Practice only. Your actual board and points stay the same.</p>
    <div class="guide-actions"><button class="secondary" data-hint>Show a hint</button>
      <button class="primary" data-continue disabled>${step===3?'Finish practice':'Next pattern →'}</button></div>
    <button class="textbutton" data-action="explain">Ask Coach 101 about 17–13</button>
  </section>`};
}

export function openLesson(show,dialog,step=0) {
  const {target,home,away,digit,html}=lessonStep(step);
  show('Score drill',html);
  const root=dialog.querySelector('.lesson');
  const hint=root.querySelector('[data-hint]'),next=root.querySelector('[data-continue]');
  const note=root.querySelector('[role="status"]');
  const cells=[...root.querySelectorAll('button[data-sample]')];
  const axes=()=>{
    for(const axis of ['home-'+home,'away-'+away])root.querySelector(`[data-digit="${axis}"]`).classList.add('hot');
  };
  const check=i=>{
    const cell=root.querySelector(`[data-sample="${i}"]`);
    const [h,a]=digit(i);
    if (!cell||!next.disabled)return;
    root.querySelector('.miss')?.classList.remove('miss');
    if(i!==target.index){
      cell.classList.add('miss');
      note.textContent=`#${i+1} is home ${h}, away ${a}. `+(h===home?'Right column! Follow it to away '+away+'.':
        a===away?'Right row! Follow it to home '+home+'.':'Try home '+home+' and away '+away+'.');
      return;
    }
    axes();
    cell.classList.add('win');
    next.disabled=false;
    hint.hidden=true;
    note.textContent=`Correct! #${i+1} earns ${target.green} Green points in this example. `+
      (step?'Only a direct hit earns a prize.':'That is also the direct winner.');
    next.focus({preventScroll:true});
  };
  for(const cell of cells)cell.addEventListener('click',()=>check(Number(cell.dataset.sample)));
  hint.addEventListener('click',()=>{
    axes();
    for(const button of cells){
      const [h,a]=digit(Number(button.dataset.sample));
      if(h===home||a===away)button.classList.add('track');
    }
    note.textContent='Follow the highlighted row and column to where they cross.';
  });
  next.addEventListener('click',()=>{
    if(step===3)dialog.close();
    else openLesson(show,dialog,step+1);
  });
  if(step)cells[0].focus({preventScroll:true});
}
