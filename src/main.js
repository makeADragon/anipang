import * as THREE from 'three';
import './style.css';

const ROWS = 7;
const COLS = 7;
const CELL_SIZE = 1.05;
const GEM_Y = 0.52;
const BOARD_CENTER = (COLS - 1) / 2;
const GAME_DURATION_SECONDS = 60;
const HIGH_SCORE_KEY = 'lumen-seven-high-score';

const GEM_TYPES = [
  { name: 'Solar', color: 0xffc857, emissive: 0x6c3500 },
  { name: 'Orbit', color: 0x6be8ff, emissive: 0x064861 },
  { name: 'Bloom', color: 0xff79bc, emissive: 0x6d1649 },
  { name: 'Prism', color: 0xa58bff, emissive: 0x29166c },
  { name: 'Nova', color: 0x7be495, emissive: 0x0f5228 },
  { name: 'Comet', color: 0xff8b67, emissive: 0x6d1d0d },
  { name: 'Moon', color: 0xb8c7ff, emissive: 0x273a7c },
];

const canvasHost = document.querySelector('#gameCanvas');
const scoreValue = document.querySelector('#scoreValue');
const movesValue = document.querySelector('#movesValue');
const timeValue = document.querySelector('#timeValue');
const highScoreValue = document.querySelector('#highScoreValue');
const comboBadge = document.querySelector('#comboBadge b');
const statusText = document.querySelector('#statusText');
const helperText = document.querySelector('#helperText');
const newGameButton = document.querySelector('#newGameButton');
const gameOverOverlay = document.querySelector('#gameOverOverlay');
const finalScoreValue = document.querySelector('#finalScoreValue');
const finalHighScoreValue = document.querySelector('#finalHighScoreValue');
const recordNote = document.querySelector('#recordNote');
const restartButton = document.querySelector('#restartButton');

const state = {
  board: createEmptyBoard(),
  selected: null,
  busy: false,
  score: 0,
  moves: 0,
  combo: 0,
  bestCombo: 0,
  timeLeft: GAME_DURATION_SECONDS,
  highScore: loadHighScore(),
  running: false,
  gameOver: false,
  shuffling: false,
  newRecord: false,
  displayedTime: GAME_DURATION_SECONDS,
};

const tweens = [];
const cellMeshes = [];
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const pointerState = {
  startX: 0,
  startY: 0,
  cell: null,
};

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x090b1b, 13, 26);
const clock = new THREE.Clock();

const camera = new THREE.PerspectiveCamera(39, 1, 0.1, 100);
camera.position.set(0, 14.4, 2.2);
camera.lookAt(0, 0.15, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.setAttribute('aria-label', '7 곱하기 7 3D 보석 퍼즐 보드');
renderer.domElement.setAttribute('role', 'application');
canvasHost.appendChild(renderer.domElement);

const boardRoot = new THREE.Group();
scene.add(boardRoot);

const selectionMarker = createSelectionMarker();
boardRoot.add(selectionMarker);

setupLighting();
createSceneDecorations();
createBoardSurface();
startNewGame();
bindEvents();
resizeRenderer();
animate();

function createEmptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function setupLighting() {
  const hemisphere = new THREE.HemisphereLight(0x98a7ff, 0x0a0b1c, 2.3);
  scene.add(hemisphere);

  const keyLight = new THREE.DirectionalLight(0xfff1d6, 3.8);
  keyLight.position.set(-5, 11, 7);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -7;
  keyLight.shadow.camera.right = 7;
  keyLight.shadow.camera.top = 7;
  keyLight.shadow.camera.bottom = -7;
  keyLight.shadow.bias = -0.001;
  scene.add(keyLight);

  const cyanLight = new THREE.PointLight(0x42dfff, 16, 11, 2);
  cyanLight.position.set(-5.2, 3.5, 3.5);
  scene.add(cyanLight);

  const pinkLight = new THREE.PointLight(0xff4eae, 13, 10, 2);
  pinkLight.position.set(5, 2.8, -3.8);
  scene.add(pinkLight);
}

function createSceneDecorations() {
  const orbitMaterial = new THREE.MeshBasicMaterial({
    color: 0x5e6bc9,
    transparent: true,
    opacity: 0.18,
  });
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(5.35, 0.018, 8, 96), orbitMaterial);
  orbit.rotation.x = Math.PI / 2;
  orbit.position.y = -0.08;
  scene.add(orbit);

  const orbitTilt = new THREE.Mesh(
    new THREE.TorusGeometry(5.1, 0.012, 8, 96),
    new THREE.MeshBasicMaterial({ color: 0xff75c8, transparent: true, opacity: 0.1 }),
  );
  orbitTilt.rotation.set(0.9, 0.2, 0.28);
  orbitTilt.position.y = 0.2;
  scene.add(orbitTilt);

  const particlePositions = [];
  for (let index = 0; index < 72; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 5.8 + Math.random() * 4.6;
    particlePositions.push(
      Math.cos(angle) * radius,
      0.2 + Math.random() * 5.8,
      Math.sin(angle) * radius,
    );
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.Float32BufferAttribute(particlePositions, 3));
  const particles = new THREE.Points(
    particleGeometry,
    new THREE.PointsMaterial({ color: 0x889aff, size: 0.035, transparent: true, opacity: 0.62 }),
  );
  scene.add(particles);
}

function createBoardSurface() {
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(COLS * CELL_SIZE + 0.55, 0.34, ROWS * CELL_SIZE + 0.55),
    new THREE.MeshStandardMaterial({
      color: 0x101532,
      metalness: 0.4,
      roughness: 0.48,
      emissive: 0x050719,
      emissiveIntensity: 0.5,
    }),
  );
  base.position.y = -0.28;
  base.castShadow = true;
  base.receiveShadow = true;
  boardRoot.add(base);

  const underside = new THREE.Mesh(
    new THREE.BoxGeometry(COLS * CELL_SIZE + 0.86, 0.12, ROWS * CELL_SIZE + 0.86),
    new THREE.MeshBasicMaterial({ color: 0x1b2350, transparent: true, opacity: 0.8 }),
  );
  underside.position.y = -0.49;
  boardRoot.add(underside);

  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const cell = new THREE.Mesh(
        new THREE.BoxGeometry(CELL_SIZE * 0.91, 0.12, CELL_SIZE * 0.91),
        new THREE.MeshStandardMaterial({
          color: (row + col) % 2 === 0 ? 0x182047 : 0x151b3d,
          metalness: 0.16,
          roughness: 0.58,
          emissive: 0x080c24,
          emissiveIntensity: 0.55,
        }),
      );
      const position = cellPosition(col, row, 0);
      cell.position.copy(position);
      cell.receiveShadow = true;
      cell.userData = { row, col };
      cellMeshes.push(cell);
      boardRoot.add(cell);
    }
  }
}

function createSelectionMarker() {
  const frame = new THREE.EdgesGeometry(new THREE.BoxGeometry(CELL_SIZE * 0.84, 0.04, CELL_SIZE * 0.84));
  const material = new THREE.LineBasicMaterial({
    color: 0x80edff,
    transparent: true,
    opacity: 0.95,
    depthTest: false,
  });
  const marker = new THREE.LineSegments(frame, material);
  marker.position.y = 0.84;
  marker.visible = false;
  marker.renderOrder = 10;
  return marker;
}

function createTile(type, row, col, spawnOffset = 0) {
  const group = createGem(type);
  const tile = { type, row, col, group };
  group.userData.tile = tile;
  group.userData.idlePhase = Math.random() * Math.PI * 2;
  group.position.copy(cellPosition(col, row, GEM_Y + spawnOffset));
  group.rotation.y = Math.random() * Math.PI * 2;
  boardRoot.add(group);
  return tile;
}

function createGem(type) {
  const definition = GEM_TYPES[type];
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: definition.color,
    metalness: 0.25,
    roughness: 0.24,
    emissive: definition.emissive,
    emissiveIntensity: 0.46,
  });

  if (type === 0) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), material);
    mesh.scale.set(1, 1.08, 1);
    mesh.castShadow = true;
    group.add(mesh);
  } else if (type === 1) {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.11, 12, 24), material);
    mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    group.add(mesh);
  } else if (type === 2) {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.39, 0), material);
    mesh.scale.set(0.82, 1.12, 0.82);
    mesh.rotation.y = Math.PI / 4;
    mesh.castShadow = true;
    group.add(mesh);
  } else if (type === 3) {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.37, 0), material);
    mesh.scale.set(1, 1.08, 1);
    mesh.castShadow = true;
    group.add(mesh);
  } else if (type === 4) {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.28, 5, 12), material);
    mesh.rotation.z = Math.PI / 4;
    mesh.rotation.x = Math.PI / 7;
    mesh.castShadow = true;
    group.add(mesh);
    addGemAccent(group, definition.color, 0.31, 0.025);
  } else if (type === 5) {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.68, 6), material);
    mesh.rotation.z = -Math.PI / 10;
    mesh.rotation.x = Math.PI / 10;
    mesh.castShadow = true;
    group.add(mesh);
    addGemAccent(group, 0xffd6a1, 0.09, 0.028, 0.06);
  } else {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), material);
    mesh.castShadow = true;
    group.add(mesh);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.41, 0.028, 8, 28),
      new THREE.MeshStandardMaterial({
        color: 0xe8edff,
        emissive: 0x6879d6,
        emissiveIntensity: 0.6,
        metalness: 0.7,
        roughness: 0.18,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.rotation.z = Math.PI / 8;
    ring.castShadow = true;
    group.add(ring);
  }

  return group;
}

function addGemAccent(group, color, radius, tube, y = 0.12) {
  const accent = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 6, 18),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75 }),
  );
  accent.rotation.x = Math.PI / 2;
  accent.position.y = y;
  group.add(accent);
}

function startNewGame() {
  clearBoard();
  state.board = createEmptyBoard();
  state.selected = null;
  state.busy = false;
  state.score = 0;
  state.moves = 0;
  state.combo = 0;
  state.bestCombo = 0;
  state.timeLeft = GAME_DURATION_SECONDS;
  state.displayedTime = GAME_DURATION_SECONDS;
  state.running = true;
  state.gameOver = false;
  state.shuffling = false;
  state.newRecord = false;
  selectionMarker.visible = false;
  selectionMarker.scale.setScalar(1);
  gameOverOverlay.hidden = true;
  recordNote.hidden = true;

  fillFreshBoard();
  updateHud();
  announce('보석을 선택한 뒤, 옆 보석과 자리를 바꿔보세요.');
}

function fillFreshBoard(spawnOffset = 0) {
  let attempts = 0;
  do {
    clearBoard();
    state.board = createEmptyBoard();
    fillWithoutInstantMatches(spawnOffset);
    attempts += 1;
  } while (!hasPossibleMove() && attempts < 100);
}

function fillWithoutInstantMatches(spawnOffset = 0) {
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      let type = randomType();
      while (wouldCreateMatch(type, row, col)) {
        type = randomType();
      }
      const tile = createTile(type, row, col, spawnOffset);
      state.board[row][col] = tile;
    }
  }
}

function wouldCreateMatch(type, row, col) {
  const horizontal =
    col >= 2 &&
    state.board[row][col - 1]?.type === type &&
    state.board[row][col - 2]?.type === type;
  const vertical =
    row >= 2 &&
    state.board[row - 1][col]?.type === type &&
    state.board[row - 2][col]?.type === type;
  return horizontal || vertical;
}

function clearBoard() {
  for (const row of state.board) {
    for (const tile of row) {
      if (!tile) continue;
      boardRoot.remove(tile.group);
      disposeObject(tile.group);
    }
  }
}

function randomType() {
  return Math.floor(Math.random() * GEM_TYPES.length);
}

function cellPosition(col, row, y = 0) {
  return new THREE.Vector3((col - BOARD_CENTER) * CELL_SIZE, y, (row - BOARD_CENTER) * CELL_SIZE);
}

function findMatches() {
  const matched = new Set();

  for (let row = 0; row < ROWS; row += 1) {
    let start = 0;
    while (start < COLS) {
      const tile = state.board[row][start];
      if (!tile) {
        start += 1;
        continue;
      }
      let end = start + 1;
      while (end < COLS && state.board[row][end]?.type === tile.type) end += 1;
      if (end - start >= 3) {
        for (let col = start; col < end; col += 1) matched.add(state.board[row][col]);
      }
      start = end;
    }
  }

  for (let col = 0; col < COLS; col += 1) {
    let start = 0;
    while (start < ROWS) {
      const tile = state.board[start][col];
      if (!tile) {
        start += 1;
        continue;
      }
      let end = start + 1;
      while (end < ROWS && state.board[end][col]?.type === tile.type) end += 1;
      if (end - start >= 3) {
        for (let row = start; row < end; row += 1) matched.add(state.board[row][col]);
      }
      start = end;
    }
  }

  return matched;
}

function hasPossibleMove() {
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const candidates = [
        [row, col + 1],
        [row + 1, col],
      ];
      for (const [nextRow, nextCol] of candidates) {
        if (nextRow >= ROWS || nextCol >= COLS) continue;
        swapBoardReferences({ row, col }, { row: nextRow, col: nextCol });
        const createsMatch = findMatches().size > 0;
        swapBoardReferences({ row, col }, { row: nextRow, col: nextCol });
        if (createsMatch) return true;
      }
    }
  }
  return false;
}

function swapBoardReferences(first, second) {
  const firstTile = state.board[first.row][first.col];
  const secondTile = state.board[second.row][second.col];
  state.board[first.row][first.col] = secondTile;
  state.board[second.row][second.col] = firstTile;
  if (firstTile) {
    firstTile.row = second.row;
    firstTile.col = second.col;
  }
  if (secondTile) {
    secondTile.row = first.row;
    secondTile.col = first.col;
  }
}

function bindEvents() {
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointercancel', clearPointerState);
  renderer.domElement.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') clearPointerState();
  });
  newGameButton.addEventListener('click', () => {
    if (!state.busy) startNewGame();
  });
  restartButton.addEventListener('click', () => {
    if (!state.busy) startNewGame();
  });
}

function onPointerDown(event) {
  if (state.busy || state.gameOver) return;
  const cell = pickCell(event);
  if (!cell) return;
  pointerState.startX = event.clientX;
  pointerState.startY = event.clientY;
  pointerState.cell = cell;
  renderer.domElement.setPointerCapture?.(event.pointerId);
}

function onPointerUp(event) {
  if (!pointerState.cell || state.busy) {
    clearPointerState();
    return;
  }

  const start = pointerState.cell;
  const deltaX = event.clientX - pointerState.startX;
  const deltaY = event.clientY - pointerState.startY;
  const distance = Math.hypot(deltaX, deltaY);
  clearPointerState();

  if (distance > 18) {
    const horizontal = Math.abs(deltaX) >= Math.abs(deltaY);
    const target = {
      row: start.row + (horizontal ? 0 : deltaY > 0 ? 1 : -1),
      col: start.col + (horizontal ? (deltaX > 0 ? 1 : -1) : 0),
    };
    if (isInsideBoard(target)) attemptSwap(start, target);
    return;
  }

  handleCellClick(start);
}

function clearPointerState() {
  pointerState.cell = null;
}

function pickCell(event) {
  const bounds = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
  pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const intersections = raycaster.intersectObjects(cellMeshes, false);
  return intersections[0]?.object.userData ?? null;
}

function handleCellClick(cell) {
  if (!state.selected) {
    selectCell(cell);
    return;
  }
  if (sameCell(state.selected, cell)) {
    selectCell(null);
    return;
  }
  if (areAdjacent(state.selected, cell)) {
    attemptSwap(state.selected, cell);
  } else {
    selectCell(cell);
  }
}

function selectCell(cell) {
  if (state.selected) {
    const previousTile = state.board[state.selected.row][state.selected.col];
    if (previousTile) previousTile.group.scale.setScalar(1);
  }
  state.selected = cell;
  selectionMarker.visible = Boolean(cell);
  if (!cell) {
    announce('보석을 선택한 뒤, 옆 보석과 자리를 바꿔보세요.');
    updateHud();
    return;
  }
  const tile = state.board[cell.row][cell.col];
  if (tile) tile.group.scale.setScalar(1.11);
  selectionMarker.position.copy(cellPosition(cell.col, cell.row, 0.84));
  announce('선택됨 · 옆 보석과 교환하세요.');
  updateHud();
}

async function attemptSwap(first, second) {
  if (state.busy || state.gameOver || !areAdjacent(first, second)) return;
  const firstTile = state.board[first.row][first.col];
  const secondTile = state.board[second.row][second.col];
  if (!firstTile || !secondTile) return;

  state.busy = true;
  state.moves += 1;
  selectCell(null);
  updateHud();

  await Promise.all([
    tweenPosition(firstTile.group, cellPosition(second.col, second.row, GEM_Y), 230),
    tweenPosition(secondTile.group, cellPosition(first.col, first.row, GEM_Y), 230),
  ]);
  if (state.gameOver) {
    state.busy = false;
    updateHud();
    return;
  }
  swapBoardReferences(first, second);

  const matches = findMatches();
  if (matches.size === 0) {
    announce('아직 연결되지 않았어요. 다른 흐름을 찾아보세요.');
    await Promise.all([
      tweenPosition(firstTile.group, cellPosition(first.col, first.row, GEM_Y), 210),
      tweenPosition(secondTile.group, cellPosition(second.col, second.row, GEM_Y), 210),
    ]);
    swapBoardReferences(first, second);
  } else {
    announce('좋아요 · 빛의 연쇄가 시작됩니다.');
    await resolveMatches(matches);
  }

  if (!state.gameOver && !hasPossibleMove()) {
    await reshuffleBoard();
  }

  state.busy = false;
  state.combo = 0;
  updateHud();
  if (!state.gameOver) announce('보석을 선택한 뒤, 옆 보석과 자리를 바꿔보세요.');
}

async function resolveMatches(initialMatches) {
  let matches = initialMatches;
  let combo = 0;

  while (matches.size > 0 && !state.gameOver) {
    combo += 1;
    state.combo = combo;
    state.bestCombo = Math.max(state.bestCombo, combo);
    state.score += matches.size * 100 * combo;
    updateHud();

    const tiles = [...matches];
    await Promise.all(tiles.map((tile) => vanishTile(tile)));
    if (state.gameOver) return;
    for (const tile of tiles) {
      if (state.board[tile.row][tile.col] === tile) state.board[tile.row][tile.col] = null;
      boardRoot.remove(tile.group);
      disposeObject(tile.group);
    }

    await collapseAndRefill();
    if (state.gameOver) return;
    matches = findMatches();
  }
}

async function collapseAndRefill() {
  const fallAnimations = [];

  for (let col = 0; col < COLS; col += 1) {
    let writeRow = ROWS - 1;
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      const tile = state.board[row][col];
      if (!tile) continue;
      if (row !== writeRow) {
        state.board[writeRow][col] = tile;
        state.board[row][col] = null;
        tile.row = writeRow;
        tile.col = col;
        fallAnimations.push(tweenPosition(tile.group, cellPosition(col, writeRow, GEM_Y), 300 + (writeRow - row) * 45));
      }
      writeRow -= 1;
    }

    for (let row = writeRow; row >= 0; row -= 1) {
      const spawnOffset = 2.1 + (writeRow - row) * 0.56;
      const tile = createTile(randomType(), row, col, spawnOffset);
      state.board[row][col] = tile;
      fallAnimations.push(tweenPosition(tile.group, cellPosition(col, row, GEM_Y), 390 + (writeRow - row) * 45));
    }
  }

  await Promise.all(fallAnimations);
}

async function reshuffleBoard() {
  if (state.shuffling || state.gameOver) return;

  state.shuffling = true;
  announce('움직일 수 있는 조합이 없어 판을 섞습니다.');
  updateHud();

  const oldTiles = state.board.flat().filter(Boolean);
  await Promise.all(oldTiles.map((tile) => vanishTile(tile)));
  if (state.gameOver) {
    state.shuffling = false;
    updateHud();
    return;
  }

  for (const tile of oldTiles) {
    boardRoot.remove(tile.group);
    disposeObject(tile.group);
  }

  state.board = createEmptyBoard();
  fillFreshBoard(1.35);
  const newTiles = state.board.flat().filter(Boolean);
  await Promise.all(
    newTiles.map((tile) => tweenPosition(tile.group, cellPosition(tile.col, tile.row, GEM_Y), 420)),
  );

  state.shuffling = false;
  updateHud();
  announce('새로운 조합을 찾았습니다. 계속 이어가세요.');
}

function animate() {
  requestAnimationFrame(animate);
  const deltaSeconds = Math.min(clock.getDelta(), 0.05);
  updateGameTimer(deltaSeconds);
  updateTweens(deltaSeconds * 1000);

  const elapsed = performance.now() * 0.001;
  for (const child of boardRoot.children) {
    if (!child.userData?.tile) continue;
    child.rotation.y += deltaSeconds * 0.16;
  }
  if (selectionMarker.visible) {
    const pulse = 1 + Math.sin(elapsed * 4.3) * 0.045;
    selectionMarker.scale.setScalar(pulse);
    selectionMarker.material.opacity = 0.73 + Math.sin(elapsed * 4.3) * 0.2;
  }
  renderer.render(scene, camera);
}

function updateGameTimer(deltaSeconds) {
  if (!state.running || state.gameOver) return;

  state.timeLeft = Math.max(0, state.timeLeft - deltaSeconds);
  const nextDisplayedTime = Math.ceil(state.timeLeft);
  if (nextDisplayedTime !== state.displayedTime) {
    state.displayedTime = nextDisplayedTime;
    updateHud();
  }
  if (state.timeLeft <= 0) finishGame();
}

function finishGame() {
  if (state.gameOver) return;

  state.timeLeft = 0;
  state.displayedTime = 0;
  state.running = false;
  state.gameOver = true;
  if (state.selected) {
    const selectedTile = state.board[state.selected.row][state.selected.col];
    if (selectedTile) selectedTile.group.scale.setScalar(1);
  }
  state.selected = null;
  selectionMarker.visible = false;

  state.newRecord = state.score > state.highScore;
  if (state.newRecord) {
    state.highScore = state.score;
    saveHighScore(state.highScore);
  }

  finalScoreValue.textContent = formatScore(state.score);
  finalHighScoreValue.textContent = formatScore(state.highScore);
  recordNote.hidden = !state.newRecord;
  gameOverOverlay.hidden = false;
  updateHud();
  announce('시간이 끝났습니다. 다시 60초 도전해보세요.');
}

function updateTweens(delta) {
  for (let index = tweens.length - 1; index >= 0; index -= 1) {
    const tween = tweens[index];
    tween.elapsed += delta;
    const progress = Math.min(tween.elapsed / tween.duration, 1);
    tween.update(easeOutCubic(progress));
    if (progress >= 1) {
      tweens.splice(index, 1);
      tween.resolve();
    }
  }
}

function tweenPosition(object, target, duration) {
  const from = object.position.clone();
  return createTween(duration, (progress) => {
    object.position.lerpVectors(from, target, progress);
  });
}

function vanishTile(tile) {
  const group = tile.group;
  const fromScale = group.scale.x;
  const fromY = group.position.y;
  const fromRotation = group.rotation.y;
  return createTween(220, (progress) => {
    const shrink = 1 - progress * 0.88;
    group.scale.setScalar(fromScale * shrink);
    group.position.y = fromY + Math.sin(progress * Math.PI) * 0.24;
    group.rotation.y = fromRotation + progress * Math.PI * 1.8;
  });
}

function createTween(duration, update) {
  return new Promise((resolve) => {
    tweens.push({ duration, update, resolve, elapsed: 0 });
  });
}

function easeOutCubic(value) {
  return 1 - (1 - value) ** 3;
}

function updateHud() {
  scoreValue.textContent = formatScore(state.score);
  movesValue.textContent = String(state.moves).padStart(2, '0');
  timeValue.textContent = `${String(state.displayedTime).padStart(2, '0')}s`;
  timeValue.classList.toggle('urgent', state.timeLeft <= 10 && !state.gameOver);
  highScoreValue.textContent = formatScore(state.highScore);
  comboBadge.textContent = `x${state.combo}`;
  statusText.textContent = state.gameOver
    ? 'TIME IS UP'
    : state.shuffling
      ? 'BOARD SHUFFLING'
      : state.busy
        ? 'CHAIN REACTION IN PROGRESS'
    : state.selected
      ? 'SELECT AN ADJACENT GEM'
      : 'READY / SWAP TO MATCH';
  newGameButton.disabled = state.busy;
  restartButton.disabled = state.busy;
}

function announce(message) {
  helperText.textContent = message;
}

function formatScore(value) {
  return String(value).padStart(5, '0');
}

function loadHighScore() {
  try {
    const savedScore = Number.parseInt(localStorage.getItem(HIGH_SCORE_KEY) ?? '0', 10);
    return Number.isFinite(savedScore) ? Math.max(0, savedScore) : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(value) {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(value));
  } catch {
    // Storage can be unavailable in private or restricted browser contexts.
  }
}

function resizeRenderer() {
  const width = canvasHost.clientWidth;
  const height = canvasHost.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.fov = width < 600 ? 42 : 39;
  camera.position.y = width < 600 ? 15.2 : 14.4;
  camera.position.z = width < 600 ? 2 : 2.2;
  camera.lookAt(0, 0.15, 0);
  camera.updateProjectionMatrix();
}

function isInsideBoard(cell) {
  return cell.row >= 0 && cell.row < ROWS && cell.col >= 0 && cell.col < COLS;
}

function sameCell(first, second) {
  return first.row === second.row && first.col === second.col;
}

function areAdjacent(first, second) {
  return Math.abs(first.row - second.row) + Math.abs(first.col - second.col) === 1;
}

function disposeObject(object) {
  object.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose());
      else child.material.dispose();
    }
  });
}

if ('ResizeObserver' in window) {
  new ResizeObserver(resizeRenderer).observe(canvasHost);
} else {
  window.addEventListener('resize', resizeRenderer);
}
