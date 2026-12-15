const searchForm = document.querySelector('#search-form');
const searchInput = document.querySelector('#search-input');
const searchButton = document.querySelector('#search-button');
const bookList = document.querySelector('#book-list');
const listStatus = document.querySelector('#list-status');
const emptyState = document.querySelector('#empty-state');
const errorPanel = document.querySelector('#error-panel');
const errorMessage = document.querySelector('#error-message');
const retryButton = document.querySelector('#retry-button');
const priceFormatter = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
let database;
let loading = false;

function createDatabaseClient() {
  const config = window.MADANG_CONFIG;
  if (!config?.SUPABASE_URL || !config?.SUPABASE_PUBLISHABLE_KEY ||
      config.SUPABASE_URL.includes('여기에_') || config.SUPABASE_PUBLISHABLE_KEY.includes('여기에_')) {
    throw new Error('config.js에 Supabase Project URL과 Publishable key를 입력하고 새로고침해 주세요.');
  }
  if (!config.SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_')) {
    throw new Error('config.js에는 sb_publishable_로 시작하는 Publishable key를 입력해 주세요. Secret key나 service_role 키는 사용할 수 없습니다.');
  }
  if (!window.supabase?.createClient) {
    throw new Error('Supabase SDK를 불러오지 못했습니다. 인터넷 연결과 CDN 접근 여부를 확인한 뒤 새로고침해 주세요.');
  }
  const url = new URL(config.SUPABASE_URL);
  if (url.protocol !== 'https:') throw new Error('Project URL은 https://로 시작하는 프로젝트 주소를 입력해 주세요.');
  return window.supabase.createClient(url.href, config.SUPABASE_PUBLISHABLE_KEY);
}

// 수업용 가상 도서를 위해 작성한 소개입니다. 도서 목록은 계속 Supabase에서 조회합니다.
// 제목에 맞는 소개가 없는 새 도서는 기본 안내를 표시합니다.
const bookDescriptions = {
  '처음 만나는 웹 이야기': '주소창에 주소를 입력하면 웹페이지는 어떻게 나타날까요? HTML로 뼈대를 만들고, CSS로 모양을 꾸미고, JavaScript로 움직임을 더하는 과정을 따라가 봅니다. 웹을 처음 만나는 독자가 작은 페이지를 상상하며 읽을 수 있는 입문 이야기입니다.',
  '작은 정원의 기록': '씨앗 하나를 심은 날부터 새잎이 돋는 아침까지, 작은 정원에서 발견한 변화를 차곡차곡 담았습니다. 흙을 만지고 계절을 기다리는 시간을 통해 느리게 자라는 것들의 소중함을 돌아보는 따뜻한 기록입니다.',
  '달빛 도서관': '모두가 잠든 밤, 달빛이 닿아야 문을 여는 도서관이 있습니다. 우연히 그곳에 들어선 주인공은 책 속에 남겨진 편지를 따라 잊힌 이야기를 찾아갑니다. 책과 사람의 마음이 이어지는 순간을 그린 상상 속 도서관 이야기입니다.',
  '하루 한 장의 발견': '익숙한 길의 풍경, 짧은 대화, 무심코 지나친 문장에도 새로운 발견이 숨어 있습니다. 하루 한 장씩 읽고 잠시 생각하며 평범한 일상을 다른 시선으로 바라보도록 이끄는 짧은 글 모음입니다.',
  '바람을 따라 걷다': '정해진 목적지 대신 마음이 이끄는 길을 걷는 여행자의 이야기를 담았습니다. 골목과 숲길에서 만난 풍경, 낯선 이의 인사, 잠깐의 쉼을 따라가며 나에게 맞는 속도로 걷는 즐거움을 발견합니다.',
  '내일을 만드는 연습': '거창한 계획보다 오늘 할 수 있는 작은 행동에서 변화를 시작합니다. 하루를 돌아보는 메모, 부담 없는 목표, 다시 시작하는 마음을 통해 자신만의 습관을 만들어 가는 과정을 이야기합니다.',
};
let bookCardNumber = 0;

function createBookCard(book) {
  const card = document.createElement('article');
  card.className = 'book-card';
  card.innerHTML = `<button class="book-trigger" type="button"><span class="book-turner"><span class="book-cover"><small>마당서점</small><strong></strong><small>BOOKS</small></span><span class="book-back" aria-hidden="true"><strong></strong><span class="back-description"></span><small>클릭하면 수량 선택 · 모의 구매</small></span></span></button><button class="book-flip-toggle" type="button" aria-expanded="false">책 소개 보기 ↻</button><div class="book-details"><h3></h3><p class="author"></p><p class="price"></p></div>`;
  const title = String(book.title ?? '제목 정보 없음');
  const shortTitle = title.replace(/^\[가상 도서\]\s*/, '');
  const front = card.querySelector('.book-cover');
  const back = card.querySelector('.book-back');
  const button = card.querySelector('.book-trigger');
  const toggle = card.querySelector('.book-flip-toggle');
  back.id = `book-back-${++bookCardNumber}`;
  toggle.setAttribute('aria-controls', back.id);
  front.querySelector('strong').textContent = shortTitle;
  back.querySelector('strong').textContent = shortTitle;
  back.querySelector('.back-description').textContent = bookDescriptions[shortTitle] || '상세 소개를 준비 중입니다.';
  card.querySelector('h3').textContent = title;
  card.querySelector('.author').textContent = String(book.author ?? '저자 정보 없음');
  card.querySelector('.price').textContent = formatWon(book.price);
  button.setAttribute('aria-label', `${title} 상세 보기 및 모의 구매`);
  button.disabled = purchaseBusy;
  button.addEventListener('click', () => openBook(book));
  function flip(open) {
    button.classList.toggle('is-flipped', open);
    front.setAttribute('aria-hidden', String(open));
    back.setAttribute('aria-hidden', String(!open));
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '책 표지 보기 ↶' : '책 소개 보기 ↻';
    toggle.setAttribute('aria-label', `${title}: ${open ? '책 표지 보기' : '책 소개 보기'}`);
  }
  button.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') flip(true); });
  button.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') flip(false); });
  button.addEventListener('focus', () => flip(true));
  button.addEventListener('blur', () => flip(false));
  toggle.addEventListener('click', () => flip(!button.classList.contains('is-flipped')));
  card.addEventListener('keydown', event => { if (event.key === 'Escape') flip(false); });
  flip(false);
  return card;
}

// 배너 역시 현재 Supabase에서 받은 도서만 사용합니다.
function renderFeaturedBooks(books) {
  const shelf = document.querySelector('#featured-books');
  shelf.replaceChildren();
  books.slice(0, 5).forEach((book, index) => {
    const item = document.createElement('button');
    item.className = 'featured-book';
    item.type = 'button';
    item.addEventListener('click', () => openBook(book));
    item.innerHTML = `<div class="featured-cover" aria-hidden="true"><small>MADANG LIBRARY</small><strong></strong><span class="cover-motif"></span><span class="cover-author"></span></div><span class="featured-caption"></span>`;
    const title = String(book.title ?? '제목 정보 없음').replace(/^\[가상 도서\]\s*/, '');
    item.querySelector('.featured-cover strong').textContent = title;
    item.querySelector('.cover-author').textContent = String(book.author ?? '');
    item.querySelector('.featured-caption').textContent = title;
    item.setAttribute('aria-label', `${title} · 상세 보기 및 모의 구매`);
    shelf.append(item);
  });
  if (!books.length) shelf.textContent = '등록된 도서가 없습니다.';
}

function setLoading(value) {
  loading = value;
  searchInput.disabled = value;
  searchButton.disabled = value;
  retryButton.disabled = value;
  bookList.setAttribute('aria-busy', String(value));
}

// %, _, 역슬래시도 검색어 자체로 취급하도록 LIKE의 특수문자를 처리합니다.
function escapeSearchKeyword(keyword) {
  return keyword.replace(/[\\%_]/g, character => `\\${character}`);
}

function explainError(error) {
  if (error.code === '42501') return '도서 조회 권한이 없습니다. database.sql의 books 조회 권한과 RLS 정책이 적용되었는지 확인해 주세요.';
  if (error.code === 'PGRST205' || error.code === '42P01') return 'books 테이블을 찾을 수 없습니다. Project URL과 database.sql 실행 여부를 확인해 주세요.';
  if (/invalid api key|jwt|unauthorized/i.test(error.message || '')) return 'Supabase 키가 올바른지 확인해 주세요. config.js에 같은 프로젝트의 Publishable key를 입력해야 합니다.';
  if (/fetch|network|abort|timeout/i.test(error.message || '') || error.name === 'AbortError') return '서버 연결이 실패했거나 시간이 초과되었습니다. 인터넷 연결, Project URL, 프로젝트 실행 상태를 확인해 주세요.';
  return error.message || '알 수 없는 오류가 발생했습니다. 설정과 서버 상태를 확인해 주세요.';
}

async function loadBooks() {
  if (loading) return;
  const keyword = searchInput.value.trim();
  setLoading(true);
  bookList.replaceChildren();
  errorPanel.hidden = true;
  emptyState.hidden = true;
  listStatus.textContent = keyword ? '도서를 검색하는 중입니다.' : '도서를 불러오는 중입니다.';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    if (!database) database = createDatabaseClient();
    let query = database.from('books').select('id,title,author,price').order('id', { ascending: true });
    if (keyword) query = query.ilike('title', `%${escapeSearchKeyword(keyword)}%`);
    const { data, error } = await query.abortSignal(controller.signal);
    // Supabase는 실패를 응답의 error로 반환하므로 매번 확인합니다.
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('도서 응답 형식이 올바르지 않습니다. 서버 설정을 확인해 주세요.');
    bookList.replaceChildren(...data.map(createBookCard));
    if (!keyword) renderFeaturedBooks(data);
    listStatus.textContent = keyword ? `검색 결과 ${data.length}권` : `도서 목록 ${data.length}권`;
    emptyState.textContent = keyword ? '검색 결과가 없습니다' : '등록된 도서가 없습니다';
    emptyState.hidden = data.length > 0;
  } catch (error) {
    listStatus.textContent = '도서 목록을 불러오지 못했습니다.';
    errorMessage.textContent = explainError(error);
    errorPanel.hidden = false;
    const featured = document.querySelector('#featured-books');
    if (!featured.querySelector('.featured-book')) featured.textContent = '도서 미리보기를 불러오지 못했습니다. 아래 목록 안내를 확인해 주세요.';
    // 키나 요청 헤더가 포함될 수 있는 오류 객체 전체를 출력하지 않습니다.
    console.error('마당서점 도서 조회 실패', { code: error.code || error.name || 'UNKNOWN' });
  } finally {
    clearTimeout(timeout);
    setLoading(false);
  }
}

// form의 submit 이벤트는 검색 버튼과 Enter 키 모두에 대응합니다.
searchForm.addEventListener('submit', event => {
  event.preventDefault();
  loadBooks();
});
retryButton.addEventListener('click', loadBooks);

const authDialog = document.querySelector('#auth-dialog');
const loginForm = document.querySelector('#login-form');
const signupForm = document.querySelector('#signup-form');
const authMessage = document.querySelector('#auth-message');
const authFeedback = document.querySelector('#auth-feedback');
const currentEmail = document.querySelector('#current-email');
const openLogin = document.querySelector('#open-login');
const openSignup = document.querySelector('#open-signup');
const logoutButton = document.querySelector('#logout-button');
const switchAuth = document.querySelector('#switch-auth');
let authMode = 'login';
let authBusy = true;
let currentSession = null;
let authChangeNumber = 0;

function renderAuth() {
  const loggedIn = Boolean(currentSession?.user);
  currentEmail.textContent = loggedIn ? `${currentSession.user.email} 님` : '';
  currentEmail.hidden = !loggedIn;
  openLogin.hidden = loggedIn;
  openSignup.hidden = loggedIn;
  logoutButton.hidden = !loggedIn;
  [openLogin, openSignup, logoutButton, switchAuth].forEach(button => {
    button.disabled = authBusy || !database;
  });
  loginForm.querySelector('fieldset').disabled = authBusy || loggedIn || !database;
  signupForm.querySelector('fieldset').disabled = authBusy || loggedIn || !database;
  loginForm.querySelector('button').textContent = authBusy && authMode === 'login' ? '로그인 중…' : '로그인';
  signupForm.querySelector('button').textContent = authBusy && authMode === 'signup' ? '가입 중…' : '회원가입';
  logoutButton.textContent = authBusy && loggedIn ? '처리 중…' : '로그아웃';
  syncOrderAccount();
}

function clearPasswordFields() {
  document.querySelector('#login-password').value = '';
  document.querySelector('#signup-password').value = '';
}

function openAuth(mode) {
  if (authBusy || currentSession?.user || !database) return;
  authMode = mode;
  clearPasswordFields();
  loginForm.hidden = mode !== 'login';
  signupForm.hidden = mode !== 'signup';
  document.querySelector('#auth-title').textContent = mode === 'signup' ? '회원가입' : '로그인';
  document.querySelector('#auth-help').textContent = mode === 'signup'
    ? '사용할 이메일과 6자 이상의 비밀번호를 입력해 주세요.'
    : '가입한 이메일과 비밀번호로 로그인해 주세요.';
  switchAuth.textContent = mode === 'signup' ? '이미 회원이신가요? 로그인' : '처음 오셨나요? 회원가입';
  authMessage.textContent = '';
  renderAuth();
  if (!authDialog.open) authDialog.showModal();
  document.querySelector(mode === 'signup' ? '#signup-email' : '#login-email').focus();
}

function explainAuthError(error) {
  const code = error.code;
  if (code === 'invalid_credentials') return '이메일 또는 비밀번호가 올바르지 않습니다.';
  if (code === 'email_not_confirmed') return '이메일 확인이 필요합니다. 받은 메일의 확인 링크를 눌러 주세요.';
  if (code === 'user_already_exists' || code === 'email_exists') return '이미 가입된 이메일입니다. 로그인하거나 다른 이메일로 가입해 주세요.';
  if (code === 'weak_password' || code === 'validation_failed') return '이메일 형식과 비밀번호 조건을 확인해 주세요. 비밀번호는 6자 이상이어야 하며 서버에서 추가 조건을 요구할 수 있습니다.';
  if (code === 'signup_disabled') return '현재 회원가입이 허용되지 않습니다. Supabase의 가입 허용 설정을 확인해 주세요.';
  if (error.status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return '요청이 많습니다. 잠시 기다린 후 다시 시도해 주세요.';
  if (error.name === 'AuthRetryableFetchError' || /fetch|network|timeout/i.test(error.message || '')) return '서버에 연결하지 못했습니다. 인터넷 연결과 Supabase 설정을 확인해 주세요.';
  return '요청을 완료하지 못했습니다. 입력 정보와 Supabase Auth 설정을 확인하고 다시 시도해 주세요.';
}

async function submitAuth(event, mode) {
  event.preventDefault();
  const form = mode === 'signup' ? signupForm : loginForm;
  if (authBusy || !database || currentSession?.user || !form.reportValidity()) return;
  const email = document.querySelector(`#${mode}-email`).value.trim();
  const passwordInput = document.querySelector(`#${mode}-password`);
  authMode = mode;
  authBusy = true;
  renderAuth();
  authMessage.textContent = mode === 'signup' ? '회원가입을 처리하는 중입니다.' : '로그인하는 중입니다.';
  try {
    // 비밀번호는 Auth 요청에만 전달합니다. 자체 DB나 저장소에 저장하지 않습니다.
    const { data, error } = mode === 'signup'
      ? await database.auth.signUp({ email, password: passwordInput.value })
      : await database.auth.signInWithPassword({ email, password: passwordInput.value });
    if (error) throw error;
    if (data.session?.user) {
      currentSession = data.session;
      const message = mode === 'signup' ? '회원가입이 완료되었으며 로그인되었습니다.' : '로그인되었습니다.';
      authMessage.textContent = message;
      authFeedback.textContent = message;
      form.reset();
      authDialog.close();
    } else if (mode === 'signup') {
      authMessage.textContent = '가입 요청이 완료되었습니다. 이메일 확인이 필요합니다. 받은 메일의 확인 링크를 누른 후 로그인해 주세요.';
      document.querySelector('#login-email').value = email;
    } else {
      authMessage.textContent = '로그인 세션을 확인하지 못했습니다. 다시 로그인해 주세요.';
    }
  } catch (error) {
    authMessage.textContent = explainAuthError(error);
    if (!authDialog.open) authFeedback.textContent = authMessage.textContent;
    // 인증 오류 객체와 비밀번호, 토큰은 콘솔에 출력하지 않습니다.
  } finally {
    passwordInput.value = '';
    authBusy = false;
    renderAuth();
  }
}

openLogin.addEventListener('click', () => openAuth('login'));
openSignup.addEventListener('click', () => openAuth('signup'));
switchAuth.addEventListener('click', () => openAuth(authMode === 'login' ? 'signup' : 'login'));
document.querySelector('#close-auth').addEventListener('click', () => authDialog.close());
authDialog.addEventListener('close', clearPasswordFields);
loginForm.addEventListener('submit', event => submitAuth(event, 'login'));
signupForm.addEventListener('submit', event => submitAuth(event, 'signup'));
logoutButton.addEventListener('click', async () => {
  if (authBusy || !database) return;
  authBusy = true;
  renderAuth();
  logoutPending = true;
  syncOrderAccount();
  authFeedback.textContent = '로그아웃하는 중입니다.';
  try {
    const { error } = await database.auth.signOut();
    if (error) throw error;
    currentSession = null;
    clearPasswordFields();
    authFeedback.textContent = '로그아웃되었습니다.';
  } catch (error) {
    authFeedback.textContent = `로그아웃하지 못했습니다. ${explainAuthError(error)}`;
  } finally {
    logoutPending = false;
    authBusy = false;
    renderAuth();
  }
});

async function initializeAuth() {
  try {
    if (!database) database = createDatabaseClient();
    // 콜백 안에서는 화면만 갱신합니다. 비동기 Auth 요청을 호출하지 않습니다.
    database.auth.onAuthStateChange((_event, session) => {
      ++authChangeNumber;
      currentSession = session;
      renderAuth();
    });
    const requestNumber = authChangeNumber;
    const { data, error } = await database.auth.getSession();
    if (error) throw error;
    if (requestNumber === authChangeNumber) currentSession = data.session;
    authFeedback.textContent = currentSession?.user ? '로그인 상태가 유지되었습니다.' : '로그인하지 않은 상태입니다.';
  } catch (error) {
    authFeedback.textContent = `회원 기능을 시작하지 못했습니다. ${database ? explainAuthError(error) : error.message}`;
  } finally {
    authBusy = false;
    renderAuth();
    handleLoginLink();
  }
}

// 회원 전환 시 열려 있던 구매창과 이전 요청 결과를 무효화합니다.
const purchaseDialog = document.querySelector('#purchase-dialog');
const purchaseMessage = document.querySelector('#purchase-message');
const purchaseFeedback = document.querySelector('#purchase-feedback');
const confirmPurchase = document.querySelector('#confirm-purchase');
const cancelPurchase = document.querySelector('#cancel-purchase');
const quantityInput = document.querySelector('#purchase-quantity');
let ordersUserId = null;
let accountVersion = 0;
let logoutPending = false;
let pendingPurchase = null;
let purchaseBusy = false;

function formatWon(value) {
  return Number.isFinite(value) && value >= 0 ? `${priceFormatter.format(value)}원` : '금액 정보 없음';
}

function syncOrderAccount() {
  const userId = logoutPending ? null : currentSession?.user?.id || null;
  if (ordersUserId === userId) return;
  ordersUserId = userId;
  ++accountVersion;
  purchaseFeedback.textContent = '';
  if (purchaseDialog.open) purchaseDialog.close();
  if (!purchaseBusy) pendingPurchase = null;
}

function updatePurchaseSummary() {
  if (!pendingPurchase) return;
  const quantity = Number(quantityInput.value);
  const valid = quantityInput.value.trim() && Number.isInteger(quantity) && quantity >= 1 && quantity <= 10;
  document.querySelector('#confirm-quantity').textContent = valid ? `${quantity}권` : '1~10 사이 정수를 입력하세요';
  document.querySelector('#confirm-total').textContent = valid ? formatWon(pendingPurchase.price * quantity) : '—';
}
quantityInput.addEventListener('input', updatePurchaseSummary);

function openBook(book) {
  if (purchaseBusy) return;
  pendingPurchase = { bookId: book.id, title: String(book.title), price: book.price,
    userId: currentSession?.user?.id || null, version: accountVersion };
  quantityInput.value = '1';
  document.querySelector('#confirm-book-title').textContent = String(book.title);
  document.querySelector('#selected-description').textContent = bookDescriptions[String(book.title).replace(/^\[가상 도서\]\s*/, '')] || '상세 소개를 준비 중입니다.';
  purchaseMessage.textContent = currentSession?.user ? '' : '모의 구매하려면 창을 닫고 우측 상단에서 로그인해 주세요.';
  purchaseFeedback.textContent = '';
  updatePurchaseSummary();
  purchaseDialog.showModal();
}

function setPurchaseBusy(value) {
  purchaseBusy = value;
  confirmPurchase.disabled = value;
  cancelPurchase.disabled = value;
  quantityInput.disabled = value;
  confirmPurchase.textContent = value ? '구매 처리 중…' : '확인 후 모의 구매';
  document.querySelectorAll('.book-trigger, .featured-book').forEach(button => { button.disabled = value; });
}

function purchaseErrorText(error) {
  if (error.code === '42501' || error.code === 'PGRST301') return '로그인이 만료되었거나 구매 권한이 없습니다. 다시 로그인해 주세요.';
  if (error.code === '22023') return '도서가 없거나 수량이 올바르지 않습니다. 도서 목록과 수량을 확인해 주세요.';
  if (error.code === 'PGRST202' || error.code === '42883') return '구매 함수를 찾을 수 없습니다. purchase_book 함수가 생성되어 있는지 확인해 주세요.';
  if (/fetch|network|abort|timeout/i.test(error.message || '') || error.name === 'AbortError') return '구매 결과를 확인하지 못했습니다. 주문이 저장되었을 수 있으니 내 주문을 새로고침해 확인한 후 다시 시도해 주세요.';
  return '모의 구매를 완료하지 못했습니다. 서버 연결과 구매 함수 설정을 확인해 주세요.';
}

confirmPurchase.addEventListener('click', async () => {
  const purchase = pendingPurchase;
  if (purchaseBusy || !purchase) return;
  if (!currentSession?.user?.id) {
    purchaseMessage.textContent = '로그인 후 모의 구매할 수 있습니다. 창을 닫고 로그인해 주세요.';
    return;
  }
  const quantity = Number(quantityInput.value);
  if (!quantityInput.value.trim() || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    purchaseMessage.textContent = '수량은 1~10 사이의 정수로 입력해 주세요.';
    quantityInput.focus();
    return;
  }
  purchase.quantity = quantity;
  if (!window.confirm(`${purchase.title}\n수량: ${quantity}권\n예상 금액: ${formatWon(purchase.price * quantity)}\n모의 구매하시겠습니까? 실제 결제는 없습니다.`)) return;
  const isCurrent = () => purchase.version === accountVersion && currentSession?.user?.id === purchase.userId && !logoutPending;
  if (!isCurrent() || authBusy) {
    purchaseMessage.textContent = '로그인 상태가 변경되었습니다. 창을 닫고 다시 확인해 주세요.';
    return;
  }
  setPurchaseBusy(true);
  purchaseMessage.textContent = '모의 구매를 처리하는 중입니다.';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    // 사용자 ID·제목·가격은 전달하지 않습니다. 서버 함수가 인증과 books에서 결정합니다.
    const { data, error } = await database.rpc('purchase_book', {
      p_book_id: purchase.bookId, p_quantity: purchase.quantity,
    }).abortSignal(controller.signal);
    if (!isCurrent()) return;
    if (error) throw error;
    const order = Array.isArray(data) && data.length === 1 ? data[0] : data;
    if (!order?.id || order.user_id !== purchase.userId) {
      purchaseMessage.textContent = '구매 응답을 확인하지 못했습니다. 내 주문을 새로고침하여 저장 여부를 확인해 주세요.';
      return;
    }
    purchaseFeedback.textContent = '모의 구매가 완료되었습니다. 상단 내 주문에서 확인해 주세요.';
    purchaseDialog.close();
    pendingPurchase = null;

  } catch (error) {
    if (isCurrent()) purchaseMessage.textContent = purchaseErrorText(error);
  } finally {
    clearTimeout(timeout);
    setPurchaseBusy(false);
    if (!isCurrent()) pendingPurchase = null;
  }
});
cancelPurchase.addEventListener('click', () => {
  if (purchaseBusy) return;
  pendingPurchase = null;
  purchaseDialog.close();
});
purchaseDialog.addEventListener('cancel', event => {
  if (purchaseBusy) event.preventDefault();
  else pendingPurchase = null;
});

// 도서 목록은 회원 상태 확인이 끝나기를 기다리지 않고 독립적으로 불러옵니다.
initializeAuth();
loadBooks();

// 내 주문 페이지에서 돌아온 로그인 링크를 처리합니다.
function handleLoginLink() { if (window.location.hash === '#login' && !authBusy && !currentSession?.user) openAuth('login'); }
window.addEventListener('hashchange', handleLoginLink);
