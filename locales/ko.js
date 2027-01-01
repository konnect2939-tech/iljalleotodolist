// 화면 문구. 다른 언어는 같은 이름의 파일을 더하면 됨
const T = {
  today: '오늘', forms: '양식', next: '다음 할 일', did: '했어요', menu: '메뉴 열기', search: '할 일 검색', exportAll: '마크다운으로 내보내기',
  empty: '할 일이 없어요. [할 일 적기]나 양식을 눌러 시작해 보세요.', undo: '되돌리기', undone: '되돌렸어요', checked: '했어요', finished: '끝냈어요',
  finishRow: '다 했어요. 끝내기', finish: '끝내기', finishedIn: '다 했어요. 한 일이 글로 남았어요', toAI: 'AI에게 보내기', back: '목록으로', look: '아이콘과 색 바꾸기', more: '더 보기',
  boxName: '박스 이름', nameFree: '이름 (안 적어도 돼요)', add: '할 일 추가', addGo: '추가', ifOnly: '이럴 때만 하면 돼요', order: '카드 순서',
  saveFail: '저장하지 못했어요. 브라우저의 저장 공간을 확인해 주세요', openFail: '이 브라우저에 저장할 수 없어요. 시크릿 창이면 보통 창에서 열어 주세요.',
  doneOf: (did, all) => `${all}개 중 ${did}개 했어요`, fullWord: '다 했어요', startWord: '하나씩 체크하면 돼요',
  // 양식과 새 박스
  pick: '어떤 박스를 만들까요?', manage: '관리', manageEnd: '다 했어요', close: '닫기', newForm: '새 양식', editForm: n => `${n} 고치기`, dropForm: n => `${n} 지우기`, noForms: '양식이 없어요. [새 양식]으로 만들어 보세요.',
  blankWord: '적는 만큼 할 일이 생겨요', perLine: '한 줄에 하나씩', blankHint: '우유 사기', writeTodos: '할 일 적기', start: '이대로 시작하기',
  formName: '양식 이름', formTitle: '양식 만들기', formText: '양식 내용', formHint: '아래 버튼을 누르면 카드와 할 일이 하나씩 생겨요. AI가 써 준 목록을 붙여 넣어도 돼요.', formCount: n => `카드 ${n.cards}장 · 할 일 ${n.todos}개`,
  save1: '저장', formSaved: '양식을 저장했어요', formEmpty: '할 일을 하나 적으면 저장돼요', formGone: '양식을 지웠어요', notSaved: '저장하지 않고 나왔어요', goOn: '이어서 쓰기',
  adders: [['카드', '## ', '카드 이름'], ['할 일', '- [ ] ', '할 일'], ['만약', '- [ ] ', '이런 일이 생기면 → 할 일']],
  lookTitle: '아이콘과 색', lookDone: '다 골랐어요', colors: { yellow: '노랑', orange: '주황', pink: '분홍', violet: '보라', cobalt: '파랑', sky: '하늘', mint: '민트', lime: '연두' },
  icons: { lines: '줄', grid: '칸', steps: '계단', duo: '둘', sun: '해', hash: '샵', heart: '하트', bolt: '번개', drop: '물방울', flag: '깃발', house: '집', book: '책', bag: '가방', clock: '시간', moon: '달', leaf: '잎', nut: '너트', peak: '산', cup: '컵', clover: '클로버' },
  // 메뉴 · 끝낸 일 · 휴지통 · 찾기
  menuName: '메뉴', done: '끝낸 일', noDone: '끝낸 일이 여기에 모여요.', trash: '휴지통', login: '로그인', settings: '설정', install: '이 기기에 앱으로 추가하기', version: v => `버전 ${v}`, seeMore: '자세히',
  safariHint: '이 브라우저는 오래 안 쓰면 할 일을 지울 수 있어요',
  installIos: '이 브라우저는 7일 동안 안 쓰면 저장한 할 일을 지울 수 있어요. 로그인하면 할 일이 계정에도 저장돼요. 로그인한 뒤 공유 버튼에서 [홈 화면에 추가]를 누르면 앱처럼 쓸 수 있어요. 홈 화면의 앱에서도 한 번 더 로그인해 주세요.',
  installMac: '이 브라우저는 7일 동안 안 쓰면 저장한 할 일을 지울 수 있어요. 로그인하면 할 일이 계정에도 저장돼요.',
  day: (d, year) => d.toLocaleDateString('ko-KR', { year: year ? 'numeric' : undefined, month: 'long', day: 'numeric' }),
  findHint: '할 일 찾기', findEnd: '검색 지우기', found: '찾은 박스', notFound: '찾는 할 일이 없어요.',
  dropBox: '박스 삭제', boxGone: '휴지통으로 옮겼어요', trashInfo: n => `지운 박스는 ${n}일 동안 여기 있다가 저절로 사라져요.`, trashEmpty: '휴지통이 비어 있어요.', daysLeft: n => `${n}일 뒤 자동 삭제`, revive: '되살리기', reviveOf: n => `${n} 되살리기`, revived: '되살렸어요',
  clear: '비우기', eraseOf: n => `${n} 완전히 지우기`, eraseAsk: n => `‘${n}’ 박스를 완전히 지울까요?`, clearAsk: n => `박스 ${n}개를 완전히 지울까요?`, eraseSub: '다시 되살릴 수 없어요.', erase: '지우기', erased: '완전히 지웠어요', keep: '그냥 두기',
  // 할 일 글과 메모, 되돌아가기
  itemText: '할 일', note: '메모', noteHint: '메모를 적어 보세요', noteDone: '다 적었어요', noteCard: n => `${n} 카드`, dropItem: '할 일 지우기', itemGone: '할 일을 지웠어요',
  backAsk: n => `‘${n}’부터 다시 할까요?`, backSub: ['지금까지 한 일과 메모는 그대로 남아요.', '그 카드부터 새로 체크하면 돼요.'], back2: '돌아가기', upForm: n => `${n} 위로`, downForm: n => `${n} 아래로`,
  // 로그인 (문구는 메모와 같게)
  auth: {
    signin: '로그인', signup: '회원가입', reset: '비밀번호 찾기', google: 'Google로 계속', kakao: '카카오 로그인', or: '또는 이메일로', email: '이메일', password: '비밀번호 (6자 이상)', join: '가입하기', sendReset: '재설정 메일 보내기',
    local: '로그인하지 않아도 이 브라우저에 저장돼요. 로그인하면 다른 기기에서도 이어서 할 수 있어요. 일잘러메모를 쓰고 있다면 같은 계정으로 로그인하세요.',
    agreePre: '(필수) 만 14세 이상이며, ', agreeLink: '개인정보처리방침', agreePost: '을 확인했습니다.', welcome: '처음 오셨네요!', confirm: '한 번만 확인해 주세요', agree: '동의하고 시작하기', refuse: '가입 안 하기', cancel: '취소',
    linkTitle: '이 계정으로 로그인할까요?', linkInfo: email => `${email} 계정의 로그인 링크를 열었어요. 로그인하면 이 브라우저의 할 일이 이 계정에 저장돼요. 내 계정이 아니면 취소를 눌러 주세요.`, linkGo: '내 계정이에요, 로그인',
    newpw: '새 비밀번호', newpwHint: '새 비밀번호 (6자 이상)', savePassword: '비밀번호 저장', passwordChanged: '비밀번호를 바꿨어요.', checkEmail: '메일함에서 인증 링크를 눌러 주세요.', resetSent: '비밀번호 재설정 메일을 보냈어요. 메일함을 확인해 주세요.',
    account: '계정', signedInAs: email => `${email} 계정으로 로그인했어요.`, leaveInfo: '로그아웃하면 이 기기의 할 일은 지워지고, 다시 로그인하면 돌아와요.', signOut: '로그아웃',
    otherTitle: '다른 계정의 할 일이 있어요', otherInfo: '이 기기에는 전에 로그인한 계정의 할 일이 남아 있어요. 섞이지 않게 먼저 골라 주세요. 지우면 아직 올리지 못한 내용은 되살릴 수 없어요.', otherNo: '그대로 두고 로그아웃', otherGo: '지우고 이 계정으로 쓰기',
    delete: '계정 삭제', deleteInfo: '일잘러메모와 같은 계정이라 할 일과 메모가 모두 지워지고 되살릴 수 없어요. 먼저 파일로 내보내 두면 할 일을 보관할 수 있어요.', export: '할 일을 파일로 내보내기', deleteGo: '두 앱의 내용과 계정 삭제',
    errors: { invalid_credentials: '이메일 또는 비밀번호가 맞지 않아요.', email_not_confirmed: '아직 이메일 인증 전이에요. 메일함에서 인증 링크를 눌러 주세요.', weak_password: '비밀번호가 너무 쉬워요. 더 길게 만들어 주세요.', same_password: '지금 비밀번호와 다른 비밀번호를 입력해 주세요.', user_already_exists: '이미 가입된 이메일이에요. 로그인해 주세요.', email_exists: '이미 가입된 이메일이에요. 로그인해 주세요.', email_address_invalid: '이메일 주소를 다시 확인해 주세요.', over_email_send_rate_limit: '요청이 많아요. 잠시 후 다시 시도해 주세요.', over_request_rate_limit: '요청이 많아요. 잠시 후 다시 시도해 주세요.', pending: '아직 서버에 못 올린 할 일이 있어요. 인터넷에 연결된 뒤 다시 로그아웃해 주세요.', network: '인터넷 연결을 확인해 주세요.', link: '링크가 만료됐거나 로그인이 취소됐어요. 다시 시도해 주세요.', other: '문제가 생겼어요. 잠시 후 다시 시도해 주세요.' },
  },
  // PC 화면
  grip: '목록 너비 바꾸기', gripForms: '양식 칸 너비 바꾸기', nextCard: '다음 카드', editForms: '양식 편집', allForms: '양식 모두', fold: '접기', pasteTip: 'AI가 써 준 목록을 붙여 넣어도 돼요', endNext: '끝내기만 누르면 돼요',
  card: '카드', cardName: '카드 이름', cardNo: n => `카드 ${n}`, dropCard: n => `${n} 지우기`, mdHead: 'AI가 먼저 읽는 정보', aiSub: '복사해서 쓰는 AI에게 붙여 넣으세요.', aiSubPhone: '한 일과 메모가 저절로 정리됐어요. 복사해서 AI에게 붙여 넣으세요.',
  exportMany: '여러 개 내보내기', exportSub: '고른 박스가 마크다운 파일에 순서대로 담겨요.', exportSubPhone: '한 일, 메모, 남은 일이 .md 파일에 순서대로 담겨요. AI에게 그대로 건네면 바로 알아들어요.', exportGo: n => n ? `${n}개 내보내기` : '박스를 골라 주세요', cardAt: (k, n) => `카드 ${k}/${n}`, savedMany: n => `박스 ${n}개를 zip 파일로 저장했어요`, copyFailMany: '복사하지 못했어요. 파일로 내보내 주세요', noExport: '아직 내보낼 할 일이 없어요', copy: '글로 복사', save: '.md로 내보내기', copied: '복사했어요. AI에게 붙여 넣어 보세요', copyFail: '복사하지 못했어요. 글을 직접 골라 복사해 주세요', saved: '.md 파일로 저장했어요',
};
