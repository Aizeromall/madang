-- 마당서점: 새 Supabase 프로젝트의 SQL Editor에서 한 번 실행합니다.
-- 실행은 사용자가 직접 합니다. 기존 테이블을 삭제하거나 초기화하지 않습니다.
-- 동일한 이름의 테이블이 이미 있다면 오류로 중단되고 전체 변경이 취소됩니다.
-- 회원 및 비밀번호 관리는 Supabase Auth(auth.users)를 사용합니다.

begin;

-- 1. 도서
create table public.books (
  id integer generated always as identity primary key,
  title text not null,
  author text not null,
  price integer not null constraint books_price_nonnegative check (price >= 0)
);

-- 2. 주문: 도서 제목과 단가를 주문 당시 값으로 보관합니다.
-- 참조 중인 회원/도서를 삭제해 주문이 함께 사라지는 동작은 추가하지 않습니다.
create table public.orders (
  id integer generated always as identity primary key,
  user_id uuid not null references auth.users (id),
  book_id integer not null references public.books (id),
  book_title text not null,
  quantity integer not null constraint orders_quantity_range check (quantity between 1 and 10),
  unit_price integer not null constraint orders_unit_price_nonnegative check (unit_price >= 0),
  created_at timestamptz not null default now()
);

create index orders_user_id_idx on public.orders (user_id);

-- 3. RLS: 조회 시 데이터베이스에서 접근 가능한 행을 제한합니다.
alter table public.books enable row level security;
alter table public.orders enable row level security;

-- 프로젝트 기본 권한에 쓰기 권한이 포함되어 있어도 명시적으로 제거합니다.
-- PUBLIC은 모든 DB 역할에 공통으로 적용되는 PostgreSQL 역할입니다.
revoke all privileges on table public.books, public.orders
  from public, anon, authenticated;
revoke all privileges on sequence public.books_id_seq, public.orders_id_seq
  from public, anon, authenticated;

-- 비로그인/로그인 사용자 모두 도서 목록과 검색을 이용할 수 있습니다.
grant usage on schema public to anon, authenticated;
grant select on table public.books to anon, authenticated;

create policy books_read_all
  on public.books for select
  to anon, authenticated
  using (true);

-- 로그인한 회원은 본인 주문만 조회할 수 있습니다.
-- 프론트엔드의 user_id 필터 여부와 관계없이 서버에서 적용됩니다.
grant select on table public.orders to authenticated;

create policy orders_read_own
  on public.orders for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- 웹 사용자에게 INSERT/UPDATE/DELETE 권한 및 쓰기 정책을 부여하지 않습니다.
-- 주문 생성은 아래 구매 함수(RPC)를 통해서만 허용합니다.

-- 4. 구매 함수: 도서 ID와 수량만 받습니다.
-- 함수 소유자 권한으로 주문을 저장하되, 로그인과 입력값은 함수에서 검사합니다.
-- 빈 search_path와 완전한 스키마 이름으로 다른 객체가 끼어들지 못하게 합니다.
create function public.purchase_book(p_book_id integer, p_quantity integer)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  selected_book public.books%rowtype;
  new_order public.orders%rowtype;
begin
  if current_user_id is null then
    raise exception '로그인 후 모의 구매할 수 있습니다.' using errcode = '42501';
  end if;

  if p_quantity is null or p_quantity < 1 or p_quantity > 10 then
    raise exception '수량은 1~10 사이의 정수여야 합니다.' using errcode = '22023';
  end if;

  select b.* into selected_book
    from public.books as b
    where b.id = p_book_id;

  if not found then
    raise exception '존재하지 않는 도서입니다.' using errcode = '22023';
  end if;

  -- 사용자 ID는 인증에서, 주문 당시 제목과 단가는 DB에서 가져옵니다.
  insert into public.orders (user_id, book_id, book_title, quantity, unit_price)
    values (current_user_id, selected_book.id, selected_book.title,
            p_quantity, selected_book.price)
    returning * into new_order;

  return new_order;
end;
$$;

-- 함수의 기본 공개 실행 권한을 제거하고 로그인한 회원에게만 허용합니다.
revoke all privileges on function public.purchase_book(integer, integer)
  from public, anon, authenticated;
grant execute on function public.purchase_book(integer, integer) to authenticated;

-- 5. 수업용으로 만든 가상 도서 6권입니다. 제목·저자·가격은 실제 판매 정보가 아닙니다.
insert into public.books (title, author, price) values
  ('[가상 도서] 처음 만나는 웹 이야기', '가상 저자 가', 12000),
  ('[가상 도서] 작은 정원의 기록', '가상 저자 나', 14000),
  ('[가상 도서] 별빛 도서관', '가상 저자 다', 16000),
  ('[가상 도서] 하루 한 장의 발견', '가상 저자 라', 18000),
  ('[가상 도서] 바람을 따라 걷다', '가상 저자 마', 15000),
  ('[가상 도서] 내일을 만드는 연습', '가상 저자 바', 20000);

-- 테이블·인덱스·정책·함수·샘플 추가를 모두 성공했을 때만 반영합니다.
commit;
