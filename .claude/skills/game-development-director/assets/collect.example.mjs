// 이 게임의 코드·데이터를 대시보드 항목으로 바꾸는 어댑터. 게임마다 다르게 쓴다(references/dashboard.md).
// 게임 데이터를 복사해 적지 말고 파일에서 읽는다. 그래야 데이터가 바뀌면 대시보드도 저절로 바뀐다.
export default async function collect(ctx, { project, state }) {
  void project; void state;
  return {
    metrics: {},    // { 'id': { done, total, label } } 단계·분야 카드의 진행 수치. 셀 수 있는 것만.
    sections: [],   // 세계·시스템·카드 도감 같은 위키 분류. 게임에 맞게 고른다.
    stageTasks: {}, // { '단계 id': [{ id, name, status, after, to }] } 게임 데이터에서 읽는 단계 안 작업.
    trend: null,    // { title, names, points: [{ date, done, total }], basis } git 옛 판에서 센 추이. 없으면 차트 없음.
    decisions: [],  // 문서에서 자동으로 뽑은 '사용자 결정 대기'
    problems: [],   // 문서에서 자동으로 뽑은 문제
    attention: [],  // { level: 'warn', text } 빠뜨린 것 알림
    quality: {},    // { blocks: [...] } 품질 화면에 더할 표
    ctxExample: ctx.exists('package.json'),
  };
}
