export default async function collect(ctx) {
  const report = ctx.readJson('output/playwright/performance.json', {rows:[]});
  const rows = report.rows.map(({label, metrics}) => [
    label, metrics.fps.toFixed(1), metrics.low1.toFixed(1), String(metrics.drawCalls)
  ]);
  return {
    quality: {blocks:[{type:'table',title:'개발 PC 성능',columns:['장면','평균 FPS','하위 1% FPS','드로 콜'],rows}]},
    sections:[{id:'art',title:'그림체',summary:'같은 시점의 네 가지 렌더링',items:['일반 로우폴리','동화책 카툰','애니메이션 카툰','혼합형 NPR'].map((title,i)=>({id:'mode'+i,title,status:'done',blocks:[{type:'links',items:[{label:'실제 화면',href:ctx.fileHref('output/playwright/style-'+i+'.png')}]}]}))}]
  };
}
