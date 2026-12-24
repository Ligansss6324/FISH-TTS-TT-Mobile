const paths={
    plug:'M8 3v5m8-5v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v4',
    person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 8 0 0 1 16 0',
    book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    time:'M3 10a9 9 0 1 1 2 8M3 4v6h6m3-3v5l4 2',
    sliders:'M3 6h10m5 0h3M3 12h3m5 0h10M3 18h10m5 0h3M18 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm-7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
    close:'M5 5l14 14M19 5 5 19',
    stars:'M9 3Q9 10 2 10q7 0 7 7 0-7 7-7-7 0-7-7ZM18 13q0 4-4 4 4 0 4 4 0-4 4-4-4 0-4-4Z',
    tick:'M4 13l5 5L20 6'
};
export const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
export const moon='<svg class="nc-moon" aria-hidden="true" viewBox="0 0 64 64"><path fill="#fff4ff" d="M54 24A22 22 0 1 0 54 40A17 17 0 1 1 54 24"/><circle cx="33" cy="32" r="2.9" fill="#fff4ff"/><circle cx="46" cy="32" r="2.9" fill="#fff4ff"/></svg>';
export const eye=`<svg class="nc-eye" aria-hidden="true" viewBox="0 0 100 64">
  <g class="nc-blink">
    <path d="M2 33Q46 -12 98 31Q57 76 2 33Z" fill="#120407" stroke="#fa433c" stroke-width="2"/>
    <path d="M22 20Q13 33 24 45L34 50Q17 33 35 14ZM76 18Q86 33 75 46L66 50Q81 33 65 14Z" fill="#ba1126"/>
    <g class="nc-iris" fill="none" stroke="#ff473d">
      <circle cx="50" cy="32" r="19" stroke-dasharray="20 2 1 2"/>
      <circle cx="50" cy="32" r="16.5" stroke-dasharray="2 1.4"/>
      <path d="M50 14Q54 26 64 20Q57 30 68 34Q56 36 61 46Q50 40 47 50Q46 39 34 43Q42 34 32 29Q44 29 40 18Q50 26 50 14Z" fill="#e12031"/>
      <path d="M50 22 54 32 50 42 46 32Z" fill="#190306" stroke="none"/>
    </g>
    <path d="M11 24Q47 -4 90 20M23 48Q48 62 77 48" fill="none" stroke="#ed3131" stroke-width=".8"/>
  </g>
</svg>`;
export function edgeEyes(){
    const layer=document.createElement('div');
    layer.className='nc-haunt';layer.setAttribute('aria-hidden','true');
    layer.innerHTML=Array.from({length:5},()=>'<span>'+eye+'</span>').join('');
    return layer;
}
export const themes=[
    ['kanade','宵崎奏','#bd7191'],
    ['mafuyu','朝比奈真冬','#908acb'],
    ['ena','东云绘名','#c39e79'],
    ['mizuki','晓山瑞希','#edaac6'],
    ['bake','化けの花','#e12639']
];
