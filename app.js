const PROXY_URL = 'https://script.google.com/macros/s/AKfycbz6jzilXFj7mYy2qDc8yv_Jw2aT4swMfyIMmesThHD8p53inoqQ9t9ZkJXbmv-ULlNP/exec';
const STORAGE_KEY = 'tourapi_bookmarks_v1';

const els = {
  areaSelect: document.getElementById('areaSelect'),
  typeSelect: document.getElementById('typeSelect'),
  keywordInput: document.getElementById('keywordInput'),
  searchBtn: document.getElementById('searchBtn'),
  toggleBookmarkViewBtn: document.getElementById('toggleBookmarkViewBtn'),
  bookmarkCount: document.getElementById('bookmarkCount'),
  statusText: document.getElementById('statusText'),
  cardGrid: document.getElementById('cardGrid'),
  detailModal: document.getElementById('detailModal'),
  modalContent: document.getElementById('modalContent')
};

let currentItems = [];
let showingBookmarks = false;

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

function loadBookmarks() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveBookmarks(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  updateBookmarkCount();
}

function updateBookmarkCount() {
  els.bookmarkCount.textContent = String(loadBookmarks().length);
}

function isBookmarked(contentId) {
  return loadBookmarks().some((item) => item.contentid === contentId);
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

function openModal(item) {
  const title = item.title || '제목 없음';
  const addr = item.addr1 || '주소 정보 없음';
  const tel = item.tel || '연락처 정보 없음';
  const imgUrl = normalizeImageUrl(item.firstimage, '520x220');
  const query = encodeURIComponent(`${title} ${addr}`);

  els.modalContent.innerHTML = `
    <img id="modalImg" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(title)}" />
    <h2>${escapeHtml(title)}</h2>
    <p><strong>주소:</strong> ${escapeHtml(addr)}</p>
    <p><strong>연락처:</strong> ${escapeHtml(tel)}</p>
    <div class="modal-links">
      <a href="https://map.kakao.com/?q=${query}" target="_blank" rel="noopener">카카오맵 검색</a>
      <a href="https://map.naver.com/v5/search/${query}" target="_blank" rel="noopener">네이버지도 검색</a>
    </div>
    <button type="button" id="closeModalBtn">닫기</button>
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

function renderCards(items) {
  els.cardGrid.innerHTML = '';
  if (!items.length) {
    els.cardGrid.innerHTML = '<p>표시할 여행지가 없습니다.</p>';
    return;
  }

  const fragment = document.createDocumentFragment();
  items.forEach((item) => {
    const card = document.createElement('article');
    card.className = 'card';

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

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = item.title || '제목 없음';

    const addr = document.createElement('p');
    addr.className = 'card-addr';
    addr.textContent = item.addr1 || '주소 정보 없음';

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const bookmarkBtn = document.createElement('button');
    bookmarkBtn.type = 'button';
    bookmarkBtn.textContent = isBookmarked(item.contentid) ? '찜 해제' : '찜하기';
    bookmarkBtn.addEventListener('click', () => toggleBookmark(item));

    const detailBtn = document.createElement('button');
    detailBtn.type = 'button';
    detailBtn.textContent = '상세/지도';
    detailBtn.addEventListener('click', () => openModal(item));

    actions.append(bookmarkBtn, detailBtn);
    body.append(title, addr, actions);
    card.append(img, body);
    fragment.append(card);
  });

  els.cardGrid.append(fragment);
}

async function fetchTours() {
  showingBookmarks = false;
  const areaCode = els.areaSelect.value;
  const contentTypeId = els.typeSelect.value;
  const keyword = els.keywordInput.value.trim();

  els.statusText.textContent = 'TourAPI 데이터를 불러오는 중...';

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
  }
}

els.searchBtn.addEventListener('click', fetchTours);
els.keywordInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') fetchTours();
});
els.toggleBookmarkViewBtn.addEventListener('click', () => {
  showingBookmarks = !showingBookmarks;
  if (showingBookmarks) {
    const bookmarks = loadBookmarks();
    els.statusText.textContent = `저장한 북마크 ${bookmarks.length}건`;
    renderCards(bookmarks);
  } else {
    els.statusText.textContent = `총 ${currentItems.length}건 조회됨`;
    renderCards(currentItems);
  }
});

updateBookmarkCount();
fetchTours();
