// 지휘관(플레이어 초상)과 대사. 하스스톤의 영웅 초상·감정 표현처럼, 덱마다 지휘관 한 명이 판을 지켜보며 가끔 말한다.
// 이름과 대사는 가안이다. 초상 그림은 assets/cards/hero_<덱>.svg (화풍 생성기로 그린다).

export type LineKey =
  | 'start' | 'turn' | 'think'
  | 'greet' | 'thanks' | 'wellplayed' | 'wow' | 'oops' | 'threat'
  | 'bigPlay' | 'duelWin' | 'unitLost' | 'shatter' | 'debris' | 'star' | 'lowLife'
  | 'win' | 'lose'
  /** 캐릭터의 노림수가 이뤄졌을 때 (개성 캐릭터만, client/character-lines.ts) */
  | 'aim';

export interface Hero {
  deck: string;
  art: string;
  name: string;
  title: string;
  lines: Partial<Record<LineKey, string[]>>;
}

/** 플레이어가 누르는 감정 표현 (하스스톤의 여섯 가지와 같은 구성) */
export const EMOTES: { key: LineKey; label: string }[] = [
  { key: 'greet', label: '인사' },
  { key: 'thanks', label: '감사' },
  { key: 'wellplayed', label: '칭찬' },
  { key: 'wow', label: '놀람' },
  { key: 'oops', label: '실수' },
  { key: 'threat', label: '위협' },
];

/** 상대가 내 감정 표현에 답할 때 */
export const REPLY: Partial<Record<LineKey, LineKey>> = {
  greet: 'greet',
  thanks: 'greet',
  wellplayed: 'thanks',
  wow: 'threat',
  oops: 'threat',
  threat: 'threat',
};

export const HEROES: Record<string, Hero> = {
  glass: {
    deck: 'glass',
    art: 'hero_glass',
    name: '이리스',
    title: '채광사',
    lines: {
      start: ['빛을 모아 창을 세운다. 시작하지.', '오늘의 빛은 내 편이오.'],
      turn: ['빛을 모을 때다.', '내 차례요.'],
      think: ['어느 빛을 비출까…', '흐음.'],
      greet: ['빛이 그대와 함께하길.', '반갑소, 맞수여.'],
      thanks: ['고맙소.', '그 호의, 빛으로 갚겠소.'],
      wellplayed: ['아름다운 수였소.', '훌륭하오.'],
      wow: ['…이런 빛깔은 처음이오.', '놀랍군.'],
      oops: ['금이 갔군. 다시 잇겠소.', '실수였소.'],
      threat: ['그대의 판은 곧 산산이 흩어질 것이오.', '빛 앞에 숨을 곳은 없소.'],
      bigPlay: ['보라, 빛이 몸을 얻었다.', '창이여, 깨어나라.'],
      duelWin: ['빛이 길을 열었다.', '깨지기 전에 베었다.'],
      unitLost: ['흩어진 조각도 빛을 남긴다.', '다시 녹여 세우겠소.'],
      shatter: ['깨지는 순간이 가장 밝지.', '조각난 빛이여…'],
      lowLife: ['창에 금이 가고 있다…', '아직, 아직은 빛난다.'],
      win: ['빛이 이겼소.', '창은 끝내 서 있었소.'],
      lose: ['…빛이 꺼지는군.', '다음 창은 더 단단히 세우겠소.'],
    },
  },
  steel: {
    deck: 'steel',
    art: 'hero_steel',
    name: '볼크',
    title: '제철장',
    lines: {
      start: ['용광로에 불을 넣어라!', '쇠는 거짓말을 하지 않는다.'],
      turn: ['불을 올려라.', '망치 들어.'],
      think: ['어디를 두드릴까.', '음.'],
      greet: ['어이.', '망치를 들어라.'],
      thanks: ['고맙다.', '빚은 쇠로 갚지.'],
      wellplayed: ['제법 단단한 수다.', '잘 두드렸군.'],
      wow: ['허, 이것 봐라.', '놀랍군.'],
      oops: ['담금질이 덜 됐군.', '헛망치질이었다.'],
      threat: ['녹여서 못으로 써 주마.', '네 판은 고철이 된다.'],
      bigPlay: ['쇳물이 식었다. 나와라!', '이게 진짜 쇠다.'],
      duelWin: ['단단한 쪽이 이긴다.', '두드린 만큼 강해진다.'],
      unitLost: ['녹여서 다시 부어라.', '쓸 만한 쇠였는데.'],
      lowLife: ['아직 식지 않았다!', '망치는 아직 손에 있다.'],
      win: ['단조 끝.', '쇠는 꺾이지 않았다.'],
      lose: ['…다시 용광로로.', '이번엔 쇠가 물렀다.'],
    },
  },
  silicon: {
    deck: 'silicon',
    art: 'hero_silicon',
    name: '세오',
    title: '연산관',
    lines: {
      start: ['연산을 시작한다.', '모든 경우의 수를 보았다.'],
      turn: ['다음 연산.', '입력을 받는다.'],
      think: ['연산 중…', '경우의 수를 줄이는 중.'],
      greet: ['접속 확인.', '인사 신호를 보낸다.'],
      thanks: ['기록해 두지.', '감사. 효율적이었다.'],
      wellplayed: ['예측보다 나은 수다.', '흥미로운 변수였다.'],
      wow: ['…예측 밖이다.', '오류가 아니군.'],
      oops: ['계산 착오.', '변수 하나를 놓쳤다.'],
      threat: ['너의 패배 확률은 이미 계산했다.', '다음 수까지 보인다.'],
      bigPlay: ['연산 자원 전부를 투입한다.', '처리 완료. 출력.'],
      duelWin: ['예측대로다.', '확률은 거짓말을 하지 않는다.'],
      unitLost: ['손실 허용 범위다.', '재시도한다.'],
      lowLife: ['임계치에 가깝다.', '자원 재배분이 필요하다.'],
      win: ['연산 종료. 결과는 예측대로.', '증명 끝.'],
      lose: ['…모델을 다시 짜야겠군.', '예측 실패.'],
    },
  },
  plastic: {
    deck: 'plastic',
    art: 'hero_plastic',
    name: '몰리',
    title: '주형사',
    lines: {
      start: ['자, 한 판 찍어 볼까.', '틀은 준비됐어.'],
      turn: ['생산 라인 가동.', '다음 물량 간다.'],
      think: ['어디 보자…', '틀을 고르는 중.'],
      greet: ['안녕, 오래 버텨 봐.', '어서 와.'],
      thanks: ['고마워, 잘 써먹을게.', '고마워.'],
      wellplayed: ['오, 꽤 하는데?', '잘 만든 수야.'],
      wow: ['와, 그건 몰랐네.', '이게 되네?'],
      oops: ['불량품이네.', '틀이 어긋났어.'],
      threat: ['쓰레기 산에 묻어 줄게.', '너도 곧 재활용이야.'],
      bigPlay: ['대량생산의 힘을 보여 주지.', '제일 큰 틀로 찍었어.'],
      duelWin: ['찍어 누르면 그만이지.', '하나 더 찍으면 돼.'],
      unitLost: ['괜찮아, 또 찍으면 돼.', '잔해는 남았어.'],
      debris: ['잔해도 다 쓸모가 있어.', '버릴 건 하나도 없지.'],
      lowLife: ['아직 안 녹았어!', '좀 찌그러졌을 뿐이야.'],
      win: ['완판!', '내 틀이 이겼네.'],
      lose: ['…다음엔 더 많이 찍어 오지.', '녹아내렸네.'],
    },
  },
  // 숨은 덱 암흑물질의 지휘관 (2026-12-05 이름 확정). 말수가 적고 멀리서 보는 듯한 말투. 초상은 보이지 않는 형체를 별과 격자가 휘는 것으로만 그린다
  dark: {
    deck: 'dark',
    art: 'hero_dark',
    name: '사일로',
    title: '관측자',
    lines: {
      start: ['보이지 않는 것부터 세어 보지.', '빛이 닿지 않는 곳에서 시작한다.'],
      turn: ['때가 찼다.', '별이 하나 더 자란다.'],
      think: ['…', '궤도를 그려 보는 중이다.'],
      greet: ['어둠 속에서 인사하지.', '보이지 않아도 여기 있다.'],
      thanks: ['고맙다. 기억해 두지.', '그 빛, 받아 두겠다.'],
      wellplayed: ['좋은 궤도였다.', '잘 휘었군.'],
      wow: ['…예측하지 못한 질량이다.', '흥미롭군.'],
      oops: ['계산이 어긋났다.', '궤도를 벗어났군.'],
      threat: ['네 빛도 결국 삼켜진다.', '이미 지평선을 넘었다.'],
      bigPlay: ['보이지 않던 것이 빛난다.', '별이 다 자랐다.'],
      duelWin: ['중력은 거스를 수 없다.', '끌려오는 쪽은 너다.'],
      unitLost: ['별은 져도 무언가를 남긴다.', '다시 뭉치면 된다.'],
      star: ['별이 진다. 그리고 남는다.', '마지막 빛을 보아라.', '모든 것은 중심으로 떨어진다.'],
      lowLife: ['…아직 무너지지 않았다.', '질량이 줄고 있군.'],
      win: ['보이지 않는 쪽이 이겼다.', '모든 것은 결국 중심으로 떨어진다.'],
      lose: ['…흩어질 때가 됐군.', '다음 우주에서 보지.'],
    },
  },
};

export const heroOf = (deckId: string): Hero => HEROES[deckId] ?? HEROES.glass;
