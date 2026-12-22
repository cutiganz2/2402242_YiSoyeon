const PROXY_URL = 'https://script.google.com/macros/s/AKfycbwWd5EjXGqY9FkLWq1ef8zxmL2P93_Q5_DTrEFiQEsYdODvYDKWDGHeKRMl3LUmXGHK/exec';
const BOOKMARK_KEY = 'tourapi_bookmarks_v1';
const VISITED_KEY = 'tourapi_visited_v1';
const VISITED_META_KEY = 'tourapi_visited_meta_v1';
const MEMO_KEY = 'tourapi_memos_v1';
const COURSE_KEY = 'tourapi_course_v1';
const ALL_AREA_CODES = ['1', '6', '32', '39', '31'];

const FALLBACK_SVG =
  'data:image/svg+xml;charset=UTF-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" viewBox="0 0 400 240">' +
      '<rect width="400" height="240" fill="#ddfdf7"/>' +
      '<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#897a6b" font-family="sans-serif" font-size="22">TourAPI</text>' +
    '</svg>'
  );

const els = {
  areaSelect: document.getElementById('areaSelect'),
  typeSelect: document.getElementById('typeSelect'),
  sortSelect: document.getElementById('sortSelect'),
  keywordInput: document.getElementById('keywordInput'),
  searchBtn: document.getElementById('searchBtn'),
  nearbyBtn: document.getElementById('nearbyBtn'),
  randomPickBtn: document.getElementById('randomPickBtn'),
  resetBtn: document.getElementById('resetBtn'),
  emptyResetBtn: document.getElementById('emptyResetBtn'),
  toggleBookmarkViewBtn: document.getElementById('toggleBookmarkViewBtn'),
  toggleVisitedViewBtn: document.getElementById('toggleVisitedViewBtn'),
  bookmarkCount: document.getElementById('bookmarkCount'),
  visitedCount: document.getElementById('visitedCount'),
  courseCount: document.getElementById('courseCount'),
  courseList: document.getElementById('courseList'),
  copyCourseBtn: document.getElementById('copyCourseBtn'),
  clearCourseBtn: document.getElementById('clearCourseBtn'),
  travelLevel: document.getElementById('travelLevel'),
  stampSummary: document.getElementById('stampSummary'),
  stampProgressBar: document.getElementById('stampProgressBar'),
  statusText: document.getElementById('statusText'),
  cardGrid: document.getElementById('cardGrid'),
  loadMoreBtn: document.getElementById('loadMoreBtn'),
  detailModal: document.getElementById('detailModal'),
  modalContent: document.getElementById('modalContent')
};

let currentItems = [];
let viewMode = 'api';
let highlightedId = null;
let currentPage = 1;
let totalCount = 0;
let lastCoords = null;
let modalRequestSeq = 0;
let preserveStatusOnce = false;

function normalizeImageUrl(url) {
  if (!url || !String(url).trim()) return FALLBACK_SVG;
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

function stripHtml(html) {
  return String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatLicense(code) {
  if (code === 'Type1') return '공공누리 제1유형 (출처표시)';
  if (code === 'Type3') return '공공누리 제3유형 (출처표시+상업적 이용금지)';
  return '공공누리 정보 미표기';
}

function loadJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

const loadBookmarks = () => loadJson(BOOKMARK_KEY, []);
const loadVisitedIds = () => loadJson(VISITED_KEY, []);
const loadVisitedMeta = () => loadJson(VISITED_META_KEY, {});
const loadMemos = () => loadJson(MEMO_KEY, {});
const loadCourse = () => loadJson(COURSE_KEY, []);

function saveBookmarks(list) {
  localStorage.setItem(BOOKMARK_KEY, JSON.stringify(list));
  updateStats();
}

function saveVisited(ids, meta) {
  localStorage.setItem(VISITED_KEY, JSON.stringify(ids));
  localStorage.setItem(VISITED_META_KEY, JSON.stringify(meta));
  updateStats();
}

function saveCourse(list) {
  localStorage.setItem(COURSE_KEY, JSON.stringify(list));
  renderCourse();
}

function saveMemo(contentId, text) {
  const memos = loadMemos();
  const trimmed = text.trim();
  if (trimmed) memos[contentId] = trimmed;
  else delete memos[contentId];
  localStorage.setItem(MEMO_KEY, JSON.stringify(memos));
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
  els.bookmarkCount.textContent = String(bookmarkLen);
  els.visitedCount.textContent = String(visitedLen);
  els.travelLevel.textContent = getTravelLevel(visitedLen);
  els.stampSummary.textContent = `방문 완료 ${visitedLen}곳 / 찜 ${bookmarkLen}곳`;
  els.stampProgressBar.style.width = `${Math.min(100, (visitedLen / 10) * 100)}%`;
}

function renderCourse() {
  const course = loadCourse();
  els.courseCount.textContent = String(course.length);
  els.courseList.innerHTML = '';

  if (!course.length) {
    els.courseList.innerHTML = '<li class="modal-meta">카드에서 "코스 담기"를 눌러 당일치기 일정을 구성해 보세요.</li>';
    return;
  }

  course.forEach((item, idx) => {
    const li = document.createElement('li');
    li.className = 'course-item';

    const label = document.createElement('span');
    label.textContent = `${idx + 1}. ${item.title || '제목 없음'} (${item.addr1 || '주소 없음'})`;

    const btns = document.createElement('div');
    btns.className = 'course-item-btns';

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.textContent = '↑';
    upBtn.disabled = idx === 0;
    upBtn.addEventListener('click', () => moveCourseItem(idx, -1));

    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.textContent = '↓';
    downBtn.disabled = idx === course.length - 1;
    downBtn.addEventListener('click', () => moveCourseItem(idx, 1));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.textContent = '삭제';
    delBtn.addEventListener('click', () => removeCourseItem(idx));

    btns.append(upBtn, downBtn, delBtn);
    li.append(label, btns);
    els.courseList.append(li);
  });
}

function addCourseItem(item) {
  const course = loadCourse();
  if (course.some((c) => c.contentid === item.contentid)) {
    els.statusText.textContent = `"${item.title}"은(는) 이미 코스에 담겨 있습니다.`;
    return;
  }
  saveCourse([...course, {
    contentid: item.contentid,
    title: item.title,
    addr1: item.addr1
  }]);
  els.statusText.textContent = `코스에 "${item.title}"을(를) 추가했습니다.`;
}

function moveCourseItem(idx, delta) {
  const course = loadCourse();
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= course.length) return;
  [course[idx], course[nextIdx]] = [course[nextIdx], course[idx]];
  saveCourse(course);
}

function removeCourseItem(idx) {
  const course = loadCourse();
  course.splice(idx, 1);
  saveCourse(course);
}

async function copyCourseText() {
  const course = loadCourse();
  if (!course.length) {
    els.statusText.textContent = '복사할 코스가 비어 있습니다.';
    return;
  }
  const lines = course.map((item, i) => `${i + 1}코스. ${item.title} (${item.addr1 || '주소 없음'})`);
  try {
    await navigator.clipboard.writeText(`[나의 당일치기 여행 코스]\n${lines.join('\n')}`);
    els.statusText.textContent = `당일치기 코스 ${course.length}곳을 복사했습니다.`;
  } catch {
    els.statusText.textContent = '클립보드 복사에 실패했습니다.';
  }
}

function syncTabButtons() {
  els.toggleBookmarkViewBtn.classList.toggle('active', viewMode === 'bookmarks');
  els.toggleVisitedViewBtn.classList.toggle('active', viewMode === 'visited');
  els.nearbyBtn.classList.toggle('active', viewMode === 'location');
}

const isBookmarked = (id) => loadBookmarks().some((b) => b.contentid === id);
const isVisited = (id) => loadVisitedIds().includes(id);

function getSortedItems(items) {
  const mode = els.sortSelect.value;
  const copy = [...items];
  if (mode === 'name') copy.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ko'));
  if (mode === 'image') copy.sort((a, b) => (b.firstimage ? 1 : 0) - (a.firstimage ? 1 : 0));
  return copy;
}

function getActiveSourceItems() {
  if (viewMode === 'bookmarks') return loadBookmarks();
  if (viewMode === 'visited') {
    const meta = loadVisitedMeta();
    return loadVisitedIds().map((id) => meta[id]).filter(Boolean);
  }
  return currentItems;
}

function updateLoadMoreVisibility() {
  const canPaginate = (viewMode === 'api' || viewMode === 'location') && currentItems.length < totalCount;
  els.loadMoreBtn.classList.toggle('hidden', !canPaginate);
}

function refreshView() {
  syncTabButtons();
  const source = getActiveSourceItems();
  if (!preserveStatusOnce) {
    if (viewMode === 'bookmarks') els.statusText.textContent = `저장한 북마크 ${source.length}건`;
    if (viewMode === 'visited') els.statusText.textContent = `스탬프 완료 여행지 ${source.length}건`;
  }
  preserveStatusOnce = false;
  renderCards(getSortedItems(source));
  updateLoadMoreVisibility();
}

function toggleBookmark(item) {
  const bookmarks = loadBookmarks();
  const exists = bookmarks.some((b) => b.contentid === item.contentid);
  saveBookmarks(exists ? bookmarks.filter((b) => b.contentid !== item.contentid) : [item, ...bookmarks]);
  refreshView();
}

function toggleVisited(item) {
  const id = item.contentid;
  const visited = loadVisitedIds();
  const meta = loadVisitedMeta();
  const exists = visited.includes(id);

  if (exists) {
    delete meta[id];
    saveVisited(visited.filter((v) => v !== id), meta);
    els.statusText.textContent = `"${item.title || '여행지'}" 스탬프를 취소했습니다.`;
  } else {
    meta[id] = item;
    saveVisited([...visited, id], meta);
    viewMode = 'visited';
    highlightedId = id;
    els.statusText.textContent = `"${item.title || '여행지'}" 스탬프가 저장되어 스탬프 목록을 표시합니다.`;
  }
  preserveStatusOnce = true;
  refreshView();
}

function pickRandomTour() {
  const pool = getSortedItems(getActiveSourceItems());
  if (!pool.length) {
    els.statusText.textContent = '뽑을 여행지가 없습니다.';
    return;
  }
  const picked = pool[Math.floor(Math.random() * pool.length)];
  highlightedId = picked.contentid;
  els.statusText.textContent = `오늘의 추천 여행지: ${picked.title || '제목 없음'}`;
  renderCards(pool);
  openModal(picked, true);
}

async function fetchOverview(contentId) {
  try {
    const params = new URLSearchParams({ mode: 'detail', contentId });
    const res = await fetch(`${PROXY_URL}?${params.toString()}`);
    const data = await res.json();
    const detail = data?.response?.body?.items?.item;
    const target = Array.isArray(detail) ? detail[0] : detail;
    return stripHtml(target?.overview) || '상세 설명 정보가 제공되지 않는 관광지입니다.';
  } catch {
    return '상세 설명을 불러오지 못했습니다.';
  }
}

async function openModal(item, isRandom = false) {
  const reqId = ++modalRequestSeq;
  const title = item.title || '제목 없음';
  const addr = item.addr1 || '주소 정보 없음';
  const tel = (item.tel || '').trim();
  const license = formatLicense(item.cpyrhtDivCd);
  const imgUrl = normalizeImageUrl(item.firstimage);
  const query = encodeURIComponent(`${title} ${addr}`);
  const kakaoRouteUrl = (item.mapx && item.mapy)
    ? `https://map.kakao.com/link/to/${encodeURIComponent(title)},${encodeURIComponent(item.mapy)},${encodeURIComponent(item.mapx)}`
    : `https://map.kakao.com/?q=${query}`;
  const naverRouteUrl = `https://map.naver.com/p/search/${query}`;
  const savedMemo = loadMemos()[item.contentid] || '';

  els.modalContent.innerHTML = `
    ${isRandom ? '<p class="modal-meta"><strong>오늘의 랜덤 추천</strong></p>' : ''}
    <img id="modalImg" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(title)}" />
    <h2>${escapeHtml(title)}</h2>
    <p id="modalOverview" class="modal-overview">상세 설명 불러오는 중...</p>
    <p><strong>주소:</strong> ${escapeHtml(addr)}</p>
    ${tel ? `<p><strong>연락처:</strong> ${escapeHtml(tel)}</p>` : '<p class="modal-meta">연락처 정보 없음</p>'}
    <p class="modal-meta"><strong>저작권:</strong> ${escapeHtml(license)}</p>
    <div class="memo-box">
      <label for="modalMemoInput">한줄 메모 (localStorage 저장)</label>
      <textarea id="modalMemoInput" placeholder="다녀온 후기나 함께 갈 사람을 적어보세요">${escapeHtml(savedMemo)}</textarea>
    </div>
    <div class="modal-actions">
      <button type="button" id="saveMemoBtn" class="btn-pink">메모 저장</button>
      <button type="button" id="closeModalBtn" class="btn-brown">닫기</button>
    </div>
    <div class="modal-links">
      <a href="${kakaoRouteUrl}" target="_blank" rel="noopener">카카오맵 길찾기</a>
      <a href="${naverRouteUrl}" target="_blank" rel="noopener">네이버지도 길찾기</a>
    </div>
  `;

  const modalImg = document.getElementById('modalImg');
  modalImg?.addEventListener('error', () => {
    modalImg.src = FALLBACK_SVG;
  }, { once: true });

  document.getElementById('saveMemoBtn').addEventListener('click', () => {
    saveMemo(item.contentid, document.getElementById('modalMemoInput').value);
    refreshView();
    els.statusText.textContent = `"${title}" 한줄 메모를 저장했습니다.`;
  });
  document.getElementById('closeModalBtn').addEventListener('click', () => els.detailModal.close());
  if (!els.detailModal.open) els.detailModal.showModal();

  const overviewText = await fetchOverview(item.contentid);
  if (reqId !== modalRequestSeq || !els.detailModal.open) return;
  const overviewEl = document.getElementById('modalOverview');
  if (overviewEl) overviewEl.textContent = overviewText;
}

function setEmptyResetVisible(show) {
  els.emptyResetBtn.classList.toggle('hidden', !show);
}

function renderCards(items) {
  els.cardGrid.innerHTML = '';
  if (!items.length) {
    els.cardGrid.innerHTML = '<p>표시할 여행지가 없습니다.</p>';
    setEmptyResetVisible(viewMode === 'api' || viewMode === 'location');
    return;
  }

  setEmptyResetVisible(false);
  const memos = loadMemos();
  const fragment = document.createDocumentFragment();

  items.forEach((item) => {
    const visited = isVisited(item.contentid);
    const memo = memos[item.contentid];
    const card = document.createElement('article');
    card.className = 'card';
    if (visited) card.classList.add('visited');
    if (highlightedId === item.contentid) card.classList.add('highlight');

    const img = document.createElement('img');
    img.src = normalizeImageUrl(item.firstimage);
    img.alt = item.title || '관광지 이미지';
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      img.src = FALLBACK_SVG;
    }, { once: true });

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
    body.append(top, addr);

    if (memo) {
      const memoEl = document.createElement('p');
      memoEl.className = 'card-memo';
      memoEl.textContent = `메모: ${memo}`;
      body.append(memoEl);
    }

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
    stampBtn.addEventListener('click', () => toggleVisited(item));

    const courseBtn = document.createElement('button');
    courseBtn.type = 'button';
    courseBtn.textContent = '코스 담기';
    courseBtn.addEventListener('click', () => addCourseItem(item));

    const detailBtn = document.createElement('button');
    detailBtn.type = 'button';
    detailBtn.textContent = '상세/길찾기';
    detailBtn.addEventListener('click', () => openModal(item));

    actions.append(bookmarkBtn, stampBtn, courseBtn, detailBtn);
    body.append(actions);
    card.append(img, body);
    fragment.append(card);
  });

  els.cardGrid.append(fragment);
}

async function fetchAreaBatch(areaCode, contentTypeId, keyword, pageNo) {
  const params = new URLSearchParams({
    mode: keyword ? 'search' : 'area',
    areaCode,
    contentTypeId,
    keyword,
    pageNo: String(pageNo)
  });
  const res = await fetch(`${PROXY_URL}?${params.toString()}`);
  const data = await res.json();
  const body = data?.response?.body;
  const rawItems = body?.items?.item;
  const items = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];
  return { items, totalCount: Number(body?.totalCount ?? items.length) };
}

async function fetchTours(append = false) {
  viewMode = 'api';
  syncTabButtons();
  highlightedId = null;

  const targetPage = append ? currentPage + 1 : 1;
  const areaCode = els.areaSelect.value;
  const contentTypeId = els.typeSelect.value;
  const keyword = els.keywordInput.value.trim();

  els.statusText.textContent = append ? '추가 여행지를 불러오는 중...' : 'TourAPI 데이터를 불러오는 중...';
  setEmptyResetVisible(false);

  try {
    let pageItems = [];
    let fetchedTotal = 0;

    if (!areaCode && !keyword) {
      const batches = await Promise.all(
        ALL_AREA_CODES.map((code) => fetchAreaBatch(code, contentTypeId, '', targetPage))
      );
      const seen = new Set();
      batches.forEach(({ items, totalCount: batchTotal }) => {
        fetchedTotal += batchTotal;
        items.forEach((item) => {
          if (!seen.has(item.contentid)) {
            seen.add(item.contentid);
            pageItems.push(item);
          }
        });
      });
    } else {
      const batch = await fetchAreaBatch(areaCode, contentTypeId, keyword, targetPage);
      pageItems = batch.items;
      fetchedTotal = batch.totalCount;
    }

    totalCount = fetchedTotal;
    currentPage = targetPage;
    currentItems = append ? [...currentItems, ...pageItems] : pageItems;

    els.statusText.textContent = `총 ${totalCount}건 중 ${currentItems.length}건 표시됨`;
    renderCards(getSortedItems(currentItems));
    updateLoadMoreVisibility();
  } catch (err) {
    console.error(err);
    els.statusText.textContent = '데이터 조회에 실패했습니다.';
    setEmptyResetVisible(true);
    els.loadMoreBtn.classList.add('hidden');
  }
}

async function fetchNearby(append = false) {
  if (!navigator.geolocation) {
    els.statusText.textContent = '이 브라우저는 위치 정보를 지원하지 않습니다.';
    return;
  }

  if (!append || !lastCoords) {
    els.statusText.textContent = '현재 위치를 확인하는 중...';
    try {
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 8000 })
      );
      lastCoords = { mapX: pos.coords.longitude, mapY: pos.coords.latitude };
    } catch {
      els.statusText.textContent = '위치 권한이 거부되었거나 가져올 수 없습니다.';
      return;
    }
  }

  viewMode = 'location';
  syncTabButtons();
  highlightedId = null;

  const targetPage = append ? currentPage + 1 : 1;
  const params = new URLSearchParams({
    mode: 'location',
    mapX: String(lastCoords.mapX),
    mapY: String(lastCoords.mapY),
    radius: '5000',
    contentTypeId: els.typeSelect.value,
    pageNo: String(targetPage)
  });

  try {
    const res = await fetch(`${PROXY_URL}?${params.toString()}`);
    const data = await res.json();
    const body = data?.response?.body;
    const rawItems = body?.items?.item;
    const pageItems = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

    totalCount = Number(body?.totalCount ?? pageItems.length);
    currentPage = targetPage;
    currentItems = append ? [...currentItems, ...pageItems] : pageItems;

    els.statusText.textContent = `내 주변 5km 내 총 ${totalCount}건 중 ${currentItems.length}건 표시됨`;
    renderCards(getSortedItems(currentItems));
    updateLoadMoreVisibility();
  } catch (err) {
    console.error(err);
    els.statusText.textContent = '주변 관광지 조회에 실패했습니다.';
  }
}

function resetFilters() {
  els.areaSelect.value = '';
  els.typeSelect.value = '';
  els.sortSelect.value = 'default';
  els.keywordInput.value = '';
  fetchTours(false);
}

els.searchBtn.addEventListener('click', () => fetchTours(false));
els.nearbyBtn.addEventListener('click', () => fetchNearby(false));
els.loadMoreBtn.addEventListener('click', () => (viewMode === 'location' ? fetchNearby(true) : fetchTours(true)));
els.randomPickBtn.addEventListener('click', pickRandomTour);
els.resetBtn.addEventListener('click', resetFilters);
els.emptyResetBtn.addEventListener('click', resetFilters);
els.sortSelect.addEventListener('change', refreshView);
els.keywordInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') fetchTours(false);
});
els.copyCourseBtn.addEventListener('click', copyCourseText);
els.clearCourseBtn.addEventListener('click', () => {
  saveCourse([]);
  els.statusText.textContent = '당일치기 코스를 초기화했습니다.';
});

els.toggleBookmarkViewBtn.addEventListener('click', () => {
  viewMode = viewMode === 'bookmarks' ? 'api' : 'bookmarks';
  highlightedId = null;
  if (viewMode === 'api') els.statusText.textContent = `총 ${totalCount || currentItems.length}건 중 ${currentItems.length}건 표시됨`;
  refreshView();
});

els.toggleVisitedViewBtn.addEventListener('click', () => {
  viewMode = viewMode === 'visited' ? 'api' : 'visited';
  highlightedId = null;
  if (viewMode === 'api') els.statusText.textContent = `총 ${totalCount || currentItems.length}건 중 ${currentItems.length}건 표시됨`;
  refreshView();
});

updateStats();
renderCourse();
fetchTours(false);
