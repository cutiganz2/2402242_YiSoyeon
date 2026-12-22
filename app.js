const PROXY_URL = 'https://script.google.com/macros/s/AKfycbwWd5EjXGqY9FkLWq1ef8zxmL2P93_Q5_DTrEFiQEsYdODvYDKWDGHeKRMl3LUmXGHK/exec';
const BOOKMARK_KEY = 'tourapi_bookmarks_v1';
const VISITED_KEY = 'tourapi_visited_v1';

const els = {
  areaSelect: document.getElementById('areaSelect'),
  typeSelect: document.getElementById('typeSelect'),
  keywordInput: document.getElementById('keywordInput'),
  searchBtn: document.getElementById('searchBtn'),
  randomPickBtn: document.getElementById('randomPickBtn'),
  resetBtn: document.getElementById('resetBtn'),
  emptyResetBtn: document.getElementById('emptyResetBtn'),
  toggleBookmarkViewBtn: document.getElementById('toggleBookmarkViewBtn'),
  copyBookmarkBtn: document.getElementById('copyBookmarkBtn'),
  bookmarkCount: document.getElementById('bookmarkCount'),
  travelLevel: document.getElementById('travelLevel'),
  stampSummary: document.getElementById('stampSummary'),
  stampProgressBar: document.getElementById('stampProgressBar'),
  statusText: document.getElementById('statusText'),
  cardGrid: document.getElementById('cardGrid'),
  detailModal: document.getElementById('detailModal'),
  modalContent: document.getElementById('modalContent')
};

let currentItems = [];
let showingBookmarks = false;
let highlightedId = null;

function normalizeImageUrl(url, size = '400x240') {
  if (!url || !String(url).trim()) {
    return `https://via.placeholder.com/${size}?text=TourAPI`;
  }
  return String(url).trim().replace(/^http:\/\//i, 'https://');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatLicense(code) {
  if (code === 'Type1') return '공공누리 제1유형 (출처표시)';
  if (code === 'Type3') return '공공누리 제3유형 (출처표시+상업적 이용금지)';
  return '공공누리 정보 미표기';
}

function loadJsonArray(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]');
  } catch {
    return [];
  }
}

function loadBookmarks() {
  return loadJsonArray(BOOKMARK_KEY);
}

function loadVisitedIds() {
  return loadJsonArray(VISITED_KEY);
}

function saveBookmarks(list) {
  localStorage.setItem(BOOKMARK_KEY, JSON.stringify(list));
  updateStats();
}

function saveVisitedIds(ids) {
  localStorage.setItem(VISITED_KEY, JSON.stringify(ids));
  updateStats();
}

function getTravelLevel(count) {
  if (count >= 10) return 'Lv.5 마스터 여행자';
  if (count >= 7) return 'Lv.4 탐험가';
  if (count >= 4) return 'Lv.3 단골 여행자';
  if (count >= 2) return 'Lv.2 발걸음 여행자';
  return 'Lv.1 새싹 여행자';
}

function updateStats() {
  const bookmarkLen = loadBookmarks().length;
  const visitedLen = loadVisitedIds().length;
  const percent = Math.min(100, (visitedLen / 10) * 100);

  els.bookmarkCount.textContent = String(bookmarkLen);
  els.travelLevel.textContent = getTravelLevel(visitedLen);
  els.stampSummary.textContent = `방문 완료 ${visitedLen}곳 / 찜 ${bookmarkLen}곳`;
  els.stampProgressBar.style.width = `${percent}%`;
}

function isBookmarked(contentId) {
  return loadBookmarks().some((item) => item.contentid === contentId);
}

function isVisited(contentId) {
  return loadVisitedIds().includes(contentId);
}

function toggleBookmark(item) {
  const bookmarks = loadBookmarks();
  const exists = bookmarks.some((b) => b.contentid === item.contentid);
  const next = exists
    ? bookmarks.filter((b) => b.contentid !== item.contentid)
    : [item, ...bookmarks];
  saveBookmarks(next);
  renderCards(showingBookmarks ? next : currentItems);
}

function toggleVisited(contentId) {
  const visited = loadVisitedIds();
  const next = visited.includes(contentId)
    ? visited.filter((id) => id !== contentId)
    : [...visited, contentId];
  saveVisitedIds(next);
  renderCards(showingBookmarks ? loadBookmarks() : currentItems);
}

async function copyBookmarksText() {
  const bookmarks = loadBookmarks();
  if (!bookmarks.length) {
    els.statusText.textContent = '복사할 북마크가 없습니다. 먼저 찜하기를 눌러주세요.';
    return;
  }

  const visitedSet = new Set(loadVisitedIds());
  const lines = bookmarks.map((item, idx) => {
    const stamp = visitedSet.has(item.contentid) ? '[방문완료] ' : '';
    return `${idx + 1}. ${stamp}${item.title || '제목 없음'} (${item.addr1 || '주소 정보 없음'})`;
  });
  const text = `[나의 여행지 북마크 & 스탬프]\n${lines.join('\n')}`;

  try {
    await navigator.clipboard.writeText(text);
    els.statusText.textContent = `북마크 ${bookmarks.length}건을 클립보드에 복사했습니다.`;
  } catch {
    els.statusText.textContent = '클립보드 복사에 실패했습니다. 브라우저 권한을 확인하세요.';
  }
}

function pickRandomTour() {
  const pool = showingBookmarks ? loadBookmarks() : currentItems;
  if (!pool.length) {
    els.statusText.textContent = '뽑을 여행지가 없습니다. 먼저 목록을 조회해주세요.';
    return;
  }
  const picked = pool[Math.floor(Math.random() * pool.length)];
  highlightedId = picked.contentid;
  els.statusText.textContent = `오늘의 추천 여행지: ${picked.title || '제목 없음'}`;
  renderCards(pool);
  openModal(picked, true);
}

function openModal(item, isRandom = false) {
  const title = item.title || '제목 없음';
  const addr = item.addr1 || '주소 정보 없음';
  const tel = (item.tel || '').trim();
  const license = formatLicense(item.cpyrhtDivCd);
  const imgUrl = normalizeImageUrl(item.firstimage, '520x220');
  const query = encodeURIComponent(`${title} ${addr}`);

  els.modalContent.innerHTML = `
    ${isRandom ? '<p class="modal-meta"><strong>오늘의 랜덤 추천</strong></p>' : ''}
    <img id="modalImg" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(title)}" />
    <h2>${escapeHtml(title)}</h2>
    <p><strong>주소:</strong> ${escapeHtml(addr)}</p>
    ${tel ? `<p><strong>연락처:</strong> ${escapeHtml(tel)}</p>` : '<p class="modal-meta">연락처 정보 없음</p>'}
    <p class="modal-meta"><strong>저작권:</strong> ${escapeHtml(license)}</p>
    <div class="modal-links">
      <a href="https://map.kakao.com/?q=${query}" target="_blank" rel="noopener">카카오맵 검색</a>
      <a href="https://map.naver.com/v5/search/${query}" target="_blank" rel="noopener">네이버지도 검색</a>
    </div>
    <button type="button" id="closeModalBtn" class="btn-brown">닫기</button>
  `;

  const modalImg = document.getElementById('modalImg');
  if (modalImg) {
    modalImg.addEventListener(
      'error',
      () => {
        modalImg.src = 'https://via.placeholder.com/520x220?text=No+Image';
      },
      { once: true }
    );
  }

  els.detailModal.showModal();
  document.getElementById('closeModalBtn').addEventListener('click', () => els.detailModal.close());
}

function setEmptyResetVisible(show) {
  els.emptyResetBtn.classList.toggle('hidden', !show);
}

function renderCards(items) {
  els.cardGrid.innerHTML = '';
  if (!items.length) {
    els.cardGrid.innerHTML = '<p>표시할 여행지가 없습니다.</p>';
    setEmptyResetVisible(!showingBookmarks);
    return;
  }

  setEmptyResetVisible(false);
  const fragment = document.createDocumentFragment();

  items.forEach((item) => {
    const visited = isVisited(item.contentid);
    const card = document.createElement('article');
    card.className = 'card';
    if (visited) card.classList.add('visited');
    if (highlightedId === item.contentid) card.classList.add('highlight');

    const img = document.createElement('img');
    img.src = normalizeImageUrl(item.firstimage, '400x240');
    img.alt = item.title || '관광지 이미지';
    img.loading = 'lazy';
    img.addEventListener(
      'error',
      () => {
        img.src = 'https://via.placeholder.com/400x240?text=TourAPI';
      },
      { once: true }
    );

    const body = document.createElement('div');
    body.className = 'card-body';

    const top = document.createElement('div');
    top.className = 'card-top';

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = item.title || '제목 없음';
    top.append(title);

    if (visited) {
      const badge = document.createElement('span');
      badge.className = 'badge-visited';
      badge.textContent = '스탬프 완료';
      top.append(badge);
    }

    const addr = document.createElement('p');
    addr.className = 'card-addr';
    addr.textContent = item.addr1 || '주소 정보 없음';

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const bookmarkBtn = document.createElement('button');
    bookmarkBtn.type = 'button';
    bookmarkBtn.textContent = isBookmarked(item.contentid) ? '찜 해제' : '찜하기';
    bookmarkBtn.addEventListener('click', () => toggleBookmark(item));

    const stampBtn = document.createElement('button');
    stampBtn.type = 'button';
    stampBtn.className = visited ? 'stamp-btn done' : 'stamp-btn';
    stampBtn.textContent = visited ? '방문 취소' : '방문 스탬프';
    stampBtn.addEventListener('click', () => toggleVisited(item.contentid));

    const detailBtn = document.createElement('button');
    detailBtn.type = 'button';
    detailBtn.textContent = '상세/지도';
    detailBtn.addEventListener('click', () => openModal(item));

    actions.append(bookmarkBtn, stampBtn, detailBtn);
    body.append(top, addr, actions);
    card.append(img, body);
    fragment.append(card);
  });

  els.cardGrid.append(fragment);
}

async function fetchTours() {
  showingBookmarks = false;
  highlightedId = null;
  const areaCode = els.areaSelect.value;
  const contentTypeId = els.typeSelect.value;
  const keyword = els.keywordInput.value.trim();

  els.statusText.textContent = 'TourAPI 데이터를 불러오는 중...';
  setEmptyResetVisible(false);

  const params = new URLSearchParams({
    mode: keyword ? 'search' : 'area',
    areaCode,
    contentTypeId,
    keyword
  });

  try {
    const res = await fetch(`${PROXY_URL}?${params.toString()}`);
    const data = await res.json();
    const rawItems = data?.response?.body?.items?.item;
    currentItems = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];
    els.statusText.textContent = `총 ${currentItems.length}건 조회됨`;
    renderCards(currentItems);
  } catch (err) {
    console.error(err);
    els.statusText.textContent = '데이터 조회에 실패했습니다. Apps Script 배포 및 TourAPI 키를 확인하세요.';
    setEmptyResetVisible(true);
  }
}

function resetFilters() {
  els.areaSelect.value = '1';
  els.typeSelect.value = '12';
  els.keywordInput.value = '';
  fetchTours();
}

els.searchBtn.addEventListener('click', fetchTours);
els.randomPickBtn.addEventListener('click', pickRandomTour);
els.resetBtn.addEventListener('click', resetFilters);
els.emptyResetBtn.addEventListener('click', resetFilters);
els.keywordInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') fetchTours();
});
els.copyBookmarkBtn.addEventListener('click', copyBookmarksText);
els.toggleBookmarkViewBtn.addEventListener('click', () => {
  showingBookmarks = !showingBookmarks;
  highlightedId = null;
  setEmptyResetVisible(false);
  if (showingBookmarks) {
    const bookmarks = loadBookmarks();
    els.statusText.textContent = `저장한 북마크 ${bookmarks.length}건`;
    renderCards(bookmarks);
  } else {
    els.statusText.textContent = `총 ${currentItems.length}건 조회됨`;
    renderCards(currentItems);
  }
});

updateStats();
fetchTours();
