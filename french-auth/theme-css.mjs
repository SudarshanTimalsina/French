// Curated mappings for legacy CSS literals. Only presentation declarations are
// touched, never lesson text, answers, JS, user data, image pixels or audio.
// Semantic success/error/warning colors remain distinct from the chosen palette.
const token = name => 'var(--ui-'+name+')';
const colorMap = groups => Object.fromEntries(Object.entries(groups).flatMap(([role,values])=>values.split(' ').filter(Boolean).map(hex=>[hex,role])));
const backgrounds=colorMap({
  surface:'#fff #ffffff #fffdf9 #fffef8 #fbfdff #f8faff',
  bg:'#fbf7ef',
  soft:'#d8d3c2 #dfe5f7 #e2e8d7 #e3e9fc #e6ded0 #e7eaf6 #eceddf #edf0f8 #eeeee4 #eef3fb #eef5ff #eff6ff #f1f7ff #f4f5ee #f5f9ff #fff9ef #fff8ec',
  feature:'#eee2d2 #f4e2d0 #eef2ff #f4edff',
  'good-soft':'#d9f3e5 #dcfce7 #edf9f2 #f6fcf7',
  'bad-soft':'#fee2e2 #ffe9ee #fff1f2',
  'warn-soft':'#fff0e5 #fff6dd #fff7ed',
  accent:'#173d78 #2f5bff #7c4dff #a3422e',
  edge:'#16201c'
});
const foregrounds=colorMap({
  ink:'#000 #000000 #152849 #1b1d33 #203654 #223d65 #263865',
  muted:'#405575 #455976 #495b3d #4c6140 #526989 #654e38 #6b5546',
  link:'#183a74 #19365b #823525 #a3422e',
  'good-ink':'#066b47 #0b4b27 #135936 #166534 #185b38 #196241 #1c5935 #2b6a45',
  'bad-ink':'#6e1b1b #7e3448 #822929 #832e28 #971d27 #9e2523 #a3262b',
  'warn-ink':'#634500 #9a3412 #b45309 #b4570a'
});
const borders=colorMap({
  border:'#b7cbe5 #ba866b #b58a74 #cfdef2 #c4d2ff #d5dec9 #d9e5f4 #dbdecd #dbe9f9 #ddd6bf #dee3f1 #e2c8b2 #e8d8c6 #f0e9c8',
  accent:'#173d78',
  'good-line':'#218250 #438463 #a9e8cf #aed6b9',
  'bad-line':'#b65656 #b95851 #ffc4d0',
  'warn-line':'#f3dd8d #fdba74',
  link:'#427ad0'
});
export function themeCSS(css){
  // Do not touch selectors, comments, strings, CSS variables or URLs. Match
  // a declaration only; the generated value never introduces braces.
  return css.replace(/((?:^|[;{])\s*)([\w-]+)(\s*:\s*)([^{};]+)(?=[;}])/g,(all,start,name,colon,value)=>{
    const p=name.toLowerCase();
    if(p.startsWith('--')||/url\s*\(/i.test(value))return all;
    let map;
    if(p==='color')map=foregrounds;
    else if(p==='background'||p==='background-color') map=backgrounds;
    else if(p.startsWith('border')||p.startsWith('outline'))map=borders;
    else return all;
    let next=value.replace(/#[0-9a-f]{3,8}\b/gi,c=>map[c.toLowerCase()]?token(map[c.toLowerCase()]):c);
    if(map===backgrounds){
      next=next.replace(/\bwhite\b/gi,token('surface'))
          .replace(/rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*\.94\s*\)/gi,token('surface'));
    }
    if(map===borders && next.includes('color-mix'))next=next.replace(/\bwhite\b/gi,token('surface'));
    return start+name+colon+next;
  });
}
