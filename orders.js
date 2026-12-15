const list = document.querySelector('#orders-list');
const statusMessage = document.querySelector('#orders-status');
const feedback = document.querySelector('#orders-feedback');
const refreshButton = document.querySelector('#refresh-orders');
const emailLabel = document.querySelector('#orders-email');
const loginLink = document.querySelector('#orders-login');
const logoutButton = document.querySelector('#orders-logout');
const money = new Intl.NumberFormat('ko-KR');
const dates = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' });
let client;
let userId = null;
let accountVersion = 0;
let requestNumber = 0;
let authEvents = 0;
let loggingOut = false;

function applySession(session) {
  const nextId = loggingOut ? null : session?.user?.id || null;
  emailLabel.textContent = nextId ? session.user.email : '';
  emailLabel.hidden = !nextId;
  loginLink.hidden = Boolean(nextId);
  logoutButton.hidden = !nextId;
  if (userId === nextId) return;
  userId = nextId;
  ++accountVersion;
  ++requestNumber;
  list.replaceChildren();
  list.hidden = true;
  list.setAttribute('aria-busy', 'false');
  statusMessage.hidden = false;
  statusMessage.textContent = nextId ? '내 주문을 불러오는 중입니다.' : '로그인 후 내 주문을 확인할 수 있습니다.';
  feedback.textContent = '';
  refreshButton.hidden = !nextId;
  refreshButton.disabled = false;
  if (nextId) {
    const version = accountVersion;
    setTimeout(() => { if (version === accountVersion) loadOrders(); }, 0);
  }
}

function formatDate(value) {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? dates.format(date) : '일시 정보 없음';
}

function createOrder(order) {
  const card = document.createElement('article');
  card.className = 'order-card';
  card.innerHTML = `<span class="order-state"></span><h2></h2><dl><div><dt>수량</dt><dd class="quantity"></dd></div><div><dt>주문 당시 단가</dt><dd class="unit"></dd></div><div><dt>합계</dt><dd class="total"></dd></div><div><dt>주문 일시 (한국 시간)</dt><dd class="date"></dd></div></dl>`;
  card.querySelector('h2').textContent = String(order.book_title || '도서명 정보 없음');
  card.querySelector('.order-state').textContent = '모의 구매 완료';
  card.querySelector('.quantity').textContent = `${order.quantity}권`;
  card.querySelector('.unit').textContent = `${money.format(order.unit_price)}원`;
  card.querySelector('.total').textContent = `${money.format(order.quantity * order.unit_price)}원`;
  card.querySelector('.date').textContent = formatDate(order.created_at);
  return card;
}

async function loadOrders() {
  if (!client || !userId || loggingOut) return;
  const member = userId;
  const version = accountVersion;
  const request = ++requestNumber;
  const isCurrent = () => member === userId && version === accountVersion && request === requestNumber;
  list.replaceChildren(); list.hidden = true;
  statusMessage.hidden = false;
  statusMessage.textContent = '내 주문을 불러오는 중입니다.';
  list.setAttribute('aria-busy', 'true'); refreshButton.disabled = true;
  try {
    // user_id 필터와 별도로 서버의 orders_read_own RLS가 접근을 제한합니다.
    const { data, error } = await client.from('orders').select('id,user_id,book_title,quantity,unit_price,created_at').eq('user_id', member)
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .abortSignal(AbortSignal.timeout(15000));
    if (!isCurrent()) return;
    if (error) throw error;
    if (!Array.isArray(data) || data.some(order => order.user_id !== member)) throw new Error('Invalid orders');
    list.replaceChildren(...data.map(createOrder));
    list.hidden = !data.length;
    statusMessage.hidden = Boolean(data.length);
    statusMessage.textContent = '주문 내역이 없습니다';
  } catch (error) {
    if (!isCurrent()) return;
    statusMessage.textContent = error.code === '42501' ? '주문 조회 권한을 확인해 주세요. 다시 로그인하거나 RLS 설정을 확인해 주세요.' : '내 주문을 불러오지 못했습니다. 서버 연결을 확인하고 새로고침해 주세요.';
  } finally {
    if (isCurrent()) { list.setAttribute('aria-busy', 'false'); refreshButton.disabled = false; }
  }
}

refreshButton.addEventListener('click', loadOrders);
logoutButton.addEventListener('click', async () => {
  if (loggingOut || !client) return;
  loggingOut = true; applySession(null);
  try {
    const { error } = await client.auth.signOut();
    if (error) throw error;
    feedback.textContent = '로그아웃되었습니다.';
  } catch {
    feedback.textContent = '로그아웃을 완료하지 못했습니다. 페이지를 새로고침해 로그인 상태를 확인해 주세요.';
  } finally { loggingOut = false; }
});

async function initializeOrders() {
  try {
    const config = window.MADANG_CONFIG;
    if (!window.supabase?.createClient || !config?.SUPABASE_URL || !config?.SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_')) throw new Error('설정 필요');
    client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY);
    client.auth.onAuthStateChange((_event, session) => { ++authEvents; applySession(session); });
    const event = authEvents;
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (event === authEvents) applySession(data.session);
    if (!userId) statusMessage.textContent = '로그인 후 내 주문을 확인할 수 있습니다.';
  } catch { statusMessage.textContent = '회원 정보를 확인하지 못했습니다. 설정과 네트워크를 확인한 뒤 새로고침해 주세요.'; }
}
initializeOrders();
