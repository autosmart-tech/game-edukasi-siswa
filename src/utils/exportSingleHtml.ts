import { QUIZ_BANK, QuizBank } from '../data/quizBank';
import { AppSettings, DEFAULT_APP_SETTINGS } from '../services/apiService';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildStandaloneHtml(
  activeBank: QuizBank = QUIZ_BANK,
  settings: AppSettings = DEFAULT_APP_SETTINGS
): string {
  const bankJson = JSON.stringify(activeBank);
  const titleText = settings.gameByline.trim()
    ? `${settings.gameTitle} | ${settings.gameByline}`
    : settings.gameTitle;
  const escapedTitle = escapeHtml(titleText);
  const escapedFooter = escapeHtml(settings.footerText);

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>${escapedTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html, body {
      margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden;
      font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      background: #bae6fd; color: #0f172a; user-select: none;
    }
    h1, h2, h3, .display { font-family: 'Outfit', system-ui, sans-serif; }
    #game-canvas { position: fixed; inset: 0; width: 100%; height: 100%; display: block; }
    .overlay {
      position: fixed; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center;
      background: rgba(15, 23, 42, 0.45); padding: 16px; overflow-y: auto;
    }
    .hidden { display: none !important; }
    .card {
      width: 100%; max-width: 660px; background: rgba(255,255,255,0.96);
      border: 1px solid #e2e8f0; border-radius: 18px; padding: 26px;
      box-shadow: 0 24px 48px rgba(15, 23, 42, 0.25);
    }
    .kicker { font-size: 12px; font-weight: 700; color: #0369a1; margin: 0 0 4px; }
    .title { font-size: 28px; font-weight: 800; margin: 0 0 6px; color: #0f172a; }
    .subtitle { font-size: 14px; color: #475569; margin: 0 0 18px; line-height: 1.5; }
    .section-label { font-size: 14px; font-weight: 700; margin: 0 0 10px; color: #1e293b; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 18px; }
    .grid-6 { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 22px; }
    @media (max-width: 640px) {
      .grid-3 { grid-template-columns: 1fr; }
      .grid-6 { grid-template-columns: repeat(3, 1fr); }
    }
    .opt-btn {
      min-height: 48px; padding: 12px; border-radius: 12px; border: 2px solid #e2e8f0;
      background: #fff; font-weight: 700; font-size: 13px; color: #334155; cursor: pointer;
      text-align: left; transition: 0.15s border-color, 0.15s background;
    }
    .opt-btn:hover { border-color: #94a3b8; background: #f8fafc; }
    .opt-btn.active { border-color: #0284c7; background: #e0f2fe; color: #0c4a6e; }
    .grade-btn { text-align: center; }
    .grade-btn.active { border-color: #f59e0b; background: #fbbf24; color: #0f172a; }
    .start-btn {
      width: 100%; min-height: 52px; border: none; border-radius: 12px;
      background: #10b981; color: #fff; font-family: 'Outfit', sans-serif;
      font-size: 16px; font-weight: 800; cursor: pointer; letter-spacing: 0.4px;
    }
    .start-btn:disabled { background: #cbd5e1; color: #64748b; cursor: not-allowed; }
    .start-btn:not(:disabled):hover { background: #059669; }
    #hud {
      position: fixed; top: 12px; left: 12px; right: 12px; z-index: 15;
      display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;
      pointer-events: none;
    }
    .hud-box {
      pointer-events: auto; background: rgba(255,255,255,0.94); border: 1px solid #e2e8f0;
      border-radius: 12px; padding: 10px 14px; box-shadow: 0 8px 20px rgba(15,23,42,0.12);
      display: flex; flex-wrap: wrap; align-items: center; gap: 14px; font-size: 13px; font-weight: 700;
    }
    .hud-btn {
      pointer-events: auto; min-height: 42px; padding: 8px 14px; border-radius: 12px;
      border: 1px solid #cbd5e1; background: rgba(255,255,255,0.95); font-weight: 700;
      font-size: 13px; color: #0f172a; cursor: pointer; box-shadow: 0 8px 20px rgba(15,23,42,0.12);
    }
    .hud-btn:hover { background: #f1f5f9; }
    .hearts { color: #ef4444; letter-spacing: 2px; font-size: 16px; }
    .tabular { font-variant-numeric: tabular-nums; }
    .quiz-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 14px; }
    @media (max-width: 560px) { .quiz-grid { grid-template-columns: 1fr; } }
    .ans-btn {
      min-height: 50px; padding: 12px; border-radius: 12px; border: 2px solid #e2e8f0;
      background: #f8fafc; font-weight: 600; font-size: 14px; color: #0f172a;
      cursor: pointer; display: flex; align-items: center; gap: 10px; text-align: left;
    }
    .ans-btn:hover:not(:disabled) { border-color: #38bdf8; background: #e0f2fe; }
    .ans-btn.correct { border-color: #10b981; background: #d1fae5; color: #064e3b; }
    .ans-btn.wrong { border-color: #ef4444; background: #fee2e2; color: #7f1d1d; }
    .ans-key {
      width: 28px; height: 28px; border-radius: 8px; background: #fff;
      display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: 12px;
      flex-shrink: 0;
    }
    .feedback { margin-top: 12px; padding: 12px; border-radius: 10px; font-size: 13px; line-height: 1.45; }
    .feedback.ok { background: #d1fae5; color: #065f46; }
    .feedback.no { background: #fee2e2; color: #991b1b; }
    #touch-controls {
      position: fixed; left: 0; right: 0; bottom: 18px; z-index: 16;
      display: flex; align-items: flex-end; justify-content: space-between; padding: 0 20px;
      pointer-events: none;
    }
    #joy-pad {
      pointer-events: auto; touch-action: none; position: relative;
      width: 122px; height: 122px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.8);
      background: rgba(15, 23, 42, 0.42); display: flex; align-items: center; justify-content: center;
    }
    #joy-knob {
      width: 52px; height: 52px; border-radius: 50%; background: #fbbf24;
      border: 2px solid #fff; position: absolute;
    }
    #jump-btn {
      pointer-events: auto; touch-action: none; width: 78px; height: 78px; border-radius: 50%;
      border: 2px solid #fff; background: #10b981; color: #fff;
      font-family: 'Outfit', sans-serif; font-weight: 800; font-size: 13px; cursor: pointer;
    }
    #toast {
      position: fixed; top: 76px; left: 50%; transform: translateX(-50%); z-index: 18;
      background: #0f172a; color: #fff; padding: 8px 16px; border-radius: 10px;
      font-size: 13px; font-weight: 600; pointer-events: none;
    }
    #hint-bar {
      position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); z-index: 14;
      background: rgba(15,23,42,0.72); color: #f8fafc; padding: 6px 14px; border-radius: 10px;
      font-size: 12px; font-weight: 600; pointer-events: none; white-space: nowrap;
    }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
        "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <div id="game-root"></div>

  <!-- Start Screen -->
  <div id="start-screen" class="overlay">
    <div class="card">
      <p class="kicker">Petualangan Obby 3D · Kurikulum SD/MI Indonesia</p>
      <h1 class="title display" style="font-size:22px;">${escapedTitle}</h1>
      <p class="subtitle">Lompati pulau blok, kumpulkan koin emas, dan jawab kuis di setiap gerbang untuk meraih Piala Juara.</p>

      <p class="section-label display">1. Pilih Mata Pelajaran</p>
      <div class="grid-3" id="subject-list">
        <button class="opt-btn" data-sub="PAI">Pendidikan Agama Islam (PAI)</button>
        <button class="opt-btn" data-sub="Matematika">Matematika</button>
        <button class="opt-btn" data-sub="IPA">Ilmu Pengetahuan Alam (IPA)</button>
      </div>

      <p class="section-label display">2. Pilih Tingkatan Kelas (SD/MI)</p>
      <div class="grid-6" id="grade-list">
        <button class="opt-btn grade-btn" data-grade="1">Kelas 1</button>
        <button class="opt-btn grade-btn" data-grade="2">Kelas 2</button>
        <button class="opt-btn grade-btn" data-grade="3">Kelas 3</button>
        <button class="opt-btn grade-btn" data-grade="4">Kelas 4</button>
        <button class="opt-btn grade-btn" data-grade="5">Kelas 5</button>
        <button class="opt-btn grade-btn" data-grade="6">Kelas 6</button>
      </div>

      <button id="start-btn" class="start-btn" disabled>MULAI PETUALANGAN</button>
      <p style="margin:14px 0 0;padding-top:12px;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#64748b;font-weight:600;">${escapedFooter}</p>
    </div>
  </div>

  <!-- In-Game HUD -->
  <div id="hud" class="hidden">
    <div class="hud-box">
      <span id="hud-meta">PAI · Kelas 1</span>
      <span id="hud-stage" class="tabular">Gerbang 1/5</span>
      <span id="hud-score" class="tabular">Skor: 0</span>
      <span id="hud-hearts" class="hearts" aria-label="Nyawa">♥♥♥</span>
    </div>
    <button id="menu-btn" class="hud-btn">Menu Utama</button>
  </div>

  <div id="toast" class="hidden"></div>
  <div id="hint-bar" class="hidden">WASD / Panah: Gerak · Spasi: Lompat · Seret Layar: Kamera</div>

  <!-- Mobile Virtual Touch Controls -->
  <div id="touch-controls" class="hidden">
    <div id="joy-pad"><div id="joy-knob"></div></div>
    <button id="jump-btn" type="button">LOMPAT</button>
  </div>

  <!-- Quiz Modal -->
  <div id="quiz-modal" class="overlay hidden">
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;margin-bottom:14px;">
        <strong id="quiz-header" class="display">Batu Kuis · Gerbang 1/5</strong>
        <span id="quiz-meta" style="font-size:12px;color:#64748b;font-weight:600;"></span>
      </div>
      <h2 id="quiz-question" class="display" style="margin:0;font-size:20px;line-height:1.35;"></h2>
      <div id="quiz-options" class="quiz-grid"></div>
      <div id="quiz-feedback" class="feedback hidden"></div>
    </div>
  </div>

  <!-- End Screen (Victory / Game Over) -->
  <div id="end-screen" class="overlay hidden">
    <div class="card" style="text-align:center;">
      <h2 id="end-title" class="title display">Selamat, Juara!</h2>
      <p id="end-desc" class="subtitle"></p>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
        <button id="retry-btn" class="start-btn" style="max-width:220px;">Main Lagi</button>
        <button id="end-menu-btn" class="hud-btn" style="min-height:52px;padding:0 20px;">Menu Utama</button>
      </div>
    </div>
  </div>

  <script type="module">
    import * as THREE from 'three';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

    const QUIZ_BANK = ${bankJson};
    const SUBJECT_COLORS = { PAI: 0x10b981, Matematika: 0x3b82f6, IPA: 0xf59e0b };

    // Web Audio Procedural SFX
    let audioCtx = null;
    function beep(freq, dur, type = 'triangle', vol = 0.13, delay = 0, endFreq = null) {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const t = audioCtx.currentTime + delay;
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(g); g.connect(audioCtx.destination);
        osc.start(t); osc.stop(t + dur + 0.02);
      } catch {}
    }

    // State
    let selectedSubject = null;
    let selectedGrade = null;
    let score = 0;
    let lives = 3;
    let active = false;
    let paused = false;
    let finishTriggered = false;
    let gateQuestions = [];

    // DOM refs
    const startScreen = document.getElementById('start-screen');
    const startBtn = document.getElementById('start-btn');
    const hud = document.getElementById('hud');
    const hudMeta = document.getElementById('hud-meta');
    const hudStage = document.getElementById('hud-stage');
    const hudScore = document.getElementById('hud-score');
    const hudHearts = document.getElementById('hud-hearts');
    const quizModal = document.getElementById('quiz-modal');
    const quizHeader = document.getElementById('quiz-header');
    const quizMeta = document.getElementById('quiz-meta');
    const quizQuestion = document.getElementById('quiz-question');
    const quizOptions = document.getElementById('quiz-options');
    const quizFeedback = document.getElementById('quiz-feedback');
    const endScreen = document.getElementById('end-screen');
    const endTitle = document.getElementById('end-title');
    const endDesc = document.getElementById('end-desc');
    const touchControls = document.getElementById('touch-controls');
    const hintBar = document.getElementById('hint-bar');
    const toast = document.getElementById('toast');

    function showToast(msg) {
      toast.textContent = msg;
      toast.classList.remove('hidden');
      clearTimeout(toast._t);
      toast._t = setTimeout(() => toast.classList.add('hidden'), 1800);
    }

    function updateHud() {
      hudMeta.textContent = selectedSubject + ' · Kelas ' + selectedGrade;
      hudScore.textContent = 'Skor: ' + score;
      hudHearts.textContent = '♥'.repeat(Math.max(0, lives)) + '♡'.repeat(Math.max(0, 3 - lives));
    }

    document.querySelectorAll('#subject-list .opt-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#subject-list .opt-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedSubject = btn.dataset.sub;
        startBtn.disabled = !(selectedSubject && selectedGrade);
      });
    });
    document.querySelectorAll('#grade-list .opt-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#grade-list .opt-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedGrade = Number(btn.dataset.grade);
        startBtn.disabled = !(selectedSubject && selectedGrade);
      });
    });

    // Three.js Setup
    const container = document.getElementById('game-root');
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xbae6fd);
    scene.fog = new THREE.Fog(0xdbeafe, 42, 135);
    const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 220);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x86efac, 0.72));
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.5);
    sun.position.set(16, 28, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -24; sun.shadow.camera.right = 24;
    sun.shadow.camera.top = 24; sun.shadow.camera.bottom = -24;
    scene.add(sun); scene.add(sun.target);

    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(460, 460),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.1 })
    );
    ocean.rotation.x = -Math.PI / 2; ocean.position.set(0, -12, -55);
    scene.add(ocean);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    let platforms = [], coins = [], gates = [], particles = [];
    let avatar = null, trophyPos = new THREE.Vector3(0, 4.0, -114.5);
    let playerPos = new THREE.Vector3(0, 0.1, 4.5);
    let playerVel = new THREE.Vector3();
    let lastCheckpoint = new THREE.Vector3(0, 0.1, 4.5);
    let playerYaw = 0, onGround = true, coyote = 0, jumpBuf = 0, knockback = 0, walkPhase = 0;
    let camPos = new THREE.Vector3(0, 5.5, 13.5), camLook = new THREE.Vector3(0, 1.5, 2);
    let camYawOffset = 0;

    function makeAvatar(accent) {
      const root = new THREE.Group();
      const skin = new THREE.MeshStandardMaterial({ color: 0xfcd34d, roughness: 0.65 });
      const shirt = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.55 });
      const vest = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });
      const pants = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7 });
      const cap = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
      const eye = new THREE.MeshStandardMaterial({ color: 0x0f172a });

      const leg = (x) => {
        const g = new THREE.Group(); g.position.set(x, 0.75, 0);
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.74, 0.38), pants);
        m.position.y = -0.37; m.castShadow = true; g.add(m); return g;
      };
      const leftLeg = leg(-0.21), rightLeg = leg(0.21);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.9, 0.46), shirt);
      torso.position.y = 1.2; torso.castShadow = true;
      const vMesh = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.55, 0.48), vest);
      vMesh.position.y = 1.26;
      const arm = (x) => {
        const g = new THREE.Group(); g.position.set(x, 1.56, 0);
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.3), skin);
        m.position.y = -0.36; m.castShadow = true; g.add(m); return g;
      };
      const leftArm = arm(-0.6), rightArm = arm(0.6);
      const head = new THREE.Group(); head.position.set(0, 1.98, 0);
      const skull = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.72), skin);
      skull.castShadow = true;
      const capMesh = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 0.78), cap);
      capMesh.position.y = 0.34;
      const eL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.05), eye); eL.position.set(-0.16, 0.04, -0.36);
      const eR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.05), eye); eR.position.set(0.16, 0.04, -0.36);
      head.add(skull, capMesh, eL, eR);
      root.add(leftLeg, rightLeg, torso, vMesh, leftArm, rightArm, head);
      return { root, leftLeg, rightLeg, leftArm, rightArm };
    }

    function addIsland(x, y, z, w, h, d) {
      const g = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.72 }));
      top.position.y = -0.21; top.receiveShadow = true;
      const dirt = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, h - 0.42, d - 0.3), new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.9 }));
      dirt.position.y = -0.42 - (h - 0.42) / 2;
      g.add(top, dirt); g.position.set(x, y, z);
      worldGroup.add(g);
      platforms.push({ mesh: g, x, y, z, w, h, d, checkpoint: true });
    }

    function addPad(x, y, z, w, h, d, color, moving = null) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
      m.position.set(x, y - h / 2, z); m.castShadow = true; m.receiveShadow = true;
      worldGroup.add(m);
      platforms.push({ mesh: m, x, y, z, w, h, d, moving });
    }

    function addTree(x, y, z) {
      const g = new THREE.Group();
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.0, 0.55), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 }));
      t.position.y = 1.0; t.castShadow = true;
      const l1 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.1, 2.3), new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 }));
      l1.position.y = 2.4; l1.castShadow = true;
      const l2 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 1.5), new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65 }));
      l2.position.y = 3.2; l2.castShadow = true;
      g.add(t, l1, l2); g.position.set(x, y, z); worldGroup.add(g);
    }

    function addCoin(x, y, z, phase) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 0.4, 0.14, 14),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.25, metalness: 0.8, roughness: 0.25 })
      );
      m.rotation.x = Math.PI / 2; m.position.set(x, y, z);
      worldGroup.add(m);
      coins.push({ mesh: m, x, y, z, baseY: y, phase, collected: false });
    }

    function addGate(idx, topY, gateZ, kioskX, kioskZ, color) {
      const g = new THREE.Group();
      const pMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
      const tMat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.45 });
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.4, 0.9), pMat); pL.position.set(-3.1, 2.2, 0);
      const pR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.4, 0.9), pMat); pR.position.set(3.1, 2.2, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.8, 1.0), tMat); beam.position.set(0, 4.6, 0);
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 3.8, 0.25),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5, transparent: true, opacity: 0.55 })
      );
      wall.position.set(0, 1.9, 0);
      g.add(pL, pR, beam, wall);
      g.position.set(0, topY, gateZ);
      worldGroup.add(g);

      const kiosk = new THREE.Group();
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.4, 1.3), pMat); ped.position.y = 0.7;
      const crys = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.5, metalness: 0.7, roughness: 0.2 })
      );
      crys.position.y = 2.1;
      kiosk.add(ped, crys); kiosk.position.set(kioskX, topY, kioskZ);
      worldGroup.add(kiosk);

      gates.push({ index: idx, gateZ, gateY: topY, kioskPos: new THREE.Vector3(kioskX, topY, kioskZ), wall, crys, unlocked: false, cooldown: 0 });
    }

    function spawnParticles(origin, color, count) {
      const geo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color }));
        m.position.copy(origin); worldGroup.add(m);
        particles.push({
          mesh: m,
          vel: new THREE.Vector3((Math.random() - 0.5) * 8, 3 + Math.random() * 6, (Math.random() - 0.5) * 8),
          life: 0, maxLife: 0.9
        });
      }
    }

    function buildWorld(accent) {
      while (worldGroup.children.length) worldGroup.remove(worldGroup.children[0]);
      platforms = []; coins = []; gates = []; particles = [];

      addIsland(0, 0, 0, 14, 1.8, 14);
      addTree(-5, 0, 4); addTree(5, 0, 3.5);
      addCoin(0, 1, 0, 0); addCoin(0, 1, -2.2, 0.6);
      addGate(0, 0, -5.6, -2.2, -3.5, accent);

      addPad(0, 0.1, -12, 3.8, 0.45, 10.2, 0xd97706);
      addCoin(0, 1.15, -10, 1.1); addCoin(0, 1.15, -14, 1.7);
      addPad(0, 0.35, -18, 4.2, 0.45, 2.4, 0xf59e0b);

      addIsland(0, 0.5, -25.5, 14, 1.8, 13);
      addTree(-5.2, 0.5, -22);
      addGate(1, 0.5, -30.5, 2.2, -28.2, accent);

      addPad(0, 0.8, -35, 4.4, 0.5, 3.6, 0x0ea5e9, { origin: 0, amp: 2.3, speed: 1.45, phase: 0, prev: 0, delta: 0 });
      addPad(0, 1.05, -40, 4.8, 0.5, 3.6, 0x10b981);
      addCoin(0, 2.1, -40, 2.5);
      addPad(0, 1.3, -45, 4.4, 0.5, 3.6, 0x0ea5e9, { origin: 0, amp: 2.3, speed: 1.55, phase: Math.PI, prev: 0, delta: 0 });

      addIsland(0, 1.5, -54, 15, 1.9, 14);
      addTree(5.4, 1.5, -51);
      addGate(2, 1.5, -59.5, -2.2, -57.2, accent);

      addPad(-1.2, 1.8, -63.5, 4.2, 0.45, 3.0, 0xf43f5e);
      addPad(1.2, 2.1, -67.5, 4.2, 0.45, 3.0, 0xfbbf24);
      addPad(0, 2.35, -71.5, 4.4, 0.45, 3.0, 0x22c55e);

      addIsland(0, 2.5, -80, 15, 1.9, 14);
      addTree(-5.4, 2.5, -77);
      addGate(3, 2.5, -85.5, 2.2, -83.2, accent);

      addPad(0, 2.65, -91.5, 3.8, 0.45, 8.2, 0xd97706);
      addPad(0, 3.1, -97.2, 4.5, 0.45, 3.2, 0x6366f1);
      addPad(0, 3.55, -101.4, 4.5, 0.45, 3.2, 0x8b5cf6);

      addIsland(0, 4.0, -111.5, 17, 2.2, 17);
      addGate(4, 4.0, -109.2, 0, -106.5, accent);

      const trophy = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 2.2, 1.5),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.3, metalness: 0.85, roughness: 0.2 })
      );
      trophy.position.set(0, 5.1, -114.5);
      worldGroup.add(trophy);

      avatar = makeAvatar(accent);
      worldGroup.add(avatar.root);
    }

    function openQuiz(idx) {
      paused = true;
      beep(440, 0.12); beep(554, 0.14, 'triangle', 0.12, 0.08);
      const q = gateQuestions[idx];
      quizHeader.textContent = (idx % 2 === 1 ? 'Penjaga Ilmu' : 'Batu Kuis') + ' · Gerbang ' + (idx + 1) + '/5';
      quizMeta.textContent = selectedSubject + ' · Kelas ' + selectedGrade;
      quizQuestion.textContent = q.soal;
      quizFeedback.classList.add('hidden');
      quizOptions.innerHTML = '';
      ['A', 'B', 'C', 'D'].forEach((letter, i) => {
        const b = document.createElement('button');
        b.className = 'ans-btn';
        b.innerHTML = '<span class="ans-key">' + letter + '</span><span>' + q.pilihan[i] + '</span>';
        b.onclick = () => handleAnswer(idx, q, i, b);
        quizOptions.appendChild(b);
      });
      quizModal.classList.remove('hidden');
    }

    function handleAnswer(gateIdx, q, picked, btnEl) {
      const all = quizOptions.querySelectorAll('button');
      all.forEach(b => b.disabled = true);
      const ok = picked === q.jawaban;
      all[q.jawaban].classList.add('correct');
      if (!ok) btnEl.classList.add('wrong');

      quizFeedback.className = 'feedback ' + (ok ? 'ok' : 'no');
      quizFeedback.textContent = (ok ? 'Benar! Gerbang terbuka +100 Skor — ' : 'Kurang tepat! Karakter terpental mundur — ') + q.pembahasan;
      quizFeedback.classList.remove('hidden');

      setTimeout(() => {
        quizModal.classList.add('hidden');
        paused = false;
        const gate = gates[gateIdx];
        if (ok) {
          gate.unlocked = true;
          gate.wall.visible = false;
          gate.crys.material.color.setHex(0x22c55e);
          score += 100;
          hudStage.textContent = 'Gerbang ' + Math.min(5, gateIdx + 2) + '/5';
          lastCheckpoint.set(0, gate.gateY + 0.15, gate.gateZ - 0.8);
          updateHud();
          beep(523, 0.15); beep(659, 0.15, 'triangle', 0.14, 0.08); beep(784, 0.2, 'triangle', 0.14, 0.16);
          spawnParticles(new THREE.Vector3(0, gate.gateY + 2, gate.gateZ), 0x22c55e, 22);
        } else {
          lives -= 1;
          updateHud();
          beep(260, 0.2, 'sawtooth', 0.11, 0, 140);
          knockback = 0.55;
          playerVel.set(0, 5.5, 7.0);
          onGround = false;
          gate.cooldown = performance.now() + 900;
          spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1, 0)), 0xef4444, 14);
          if (lives <= 0) {
            active = false;
            endTitle.textContent = 'Kesempatan Habis!';
            endDesc.textContent = 'Jangan menyerah! Skor kamu saat ini ' + score + '. Ayo coba lagi!';
            endScreen.classList.remove('hidden');
          } else {
            showToast('Ups, salah! Nyawa tersisa ' + lives);
          }
        }
      }, 1200);
    }

    function startGame() {
      const pool = [...QUIZ_BANK[selectedSubject][selectedGrade]].sort(() => Math.random() - 0.5);
      gateQuestions = pool.slice(0, 5);
      score = 0; lives = 3; finishTriggered = false; knockback = 0;
      playerPos.set(0, 0.1, 4.5); playerVel.set(0, 0, 0); lastCheckpoint.set(0, 0.1, 4.5);
      buildWorld(SUBJECT_COLORS[selectedSubject]);
      updateHud();
      hudStage.textContent = 'Gerbang 1/5';
      startScreen.classList.add('hidden');
      endScreen.classList.add('hidden');
      hud.classList.remove('hidden');
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 800;
      touchControls.classList.toggle('hidden', !isTouch);
      hintBar.classList.toggle('hidden', isTouch);
      active = true; paused = false;
    }

    startBtn.onclick = startGame;
    document.getElementById('retry-btn').onclick = startGame;
    function goMenu() {
      active = false; paused = false;
      hud.classList.add('hidden'); touchControls.classList.add('hidden');
      hintBar.classList.add('hidden'); endScreen.classList.add('hidden');
      startScreen.classList.remove('hidden');
    }
    document.getElementById('menu-btn').onclick = goMenu;
    document.getElementById('end-menu-btn').onclick = goMenu;

    // Inputs
    const keys = {};
    const joy = { x: 0, y: 0 };
    window.addEventListener('keydown', e => {
      keys[e.code] = true;
      if (e.code === 'Space' && active && !paused) { e.preventDefault(); jumpBuf = 0.14; }
    });
    window.addEventListener('keyup', e => { keys[e.code] = false; });

    let dragging = false, lastX = 0;
    renderer.domElement.addEventListener('pointerdown', e => { if (active && !paused) { dragging = true; lastX = e.clientX; } });
    window.addEventListener('pointermove', e => {
      if (!dragging) return;
      camYawOffset = THREE.MathUtils.clamp(camYawOffset - (e.clientX - lastX) * 0.005, -0.85, 0.85);
      lastX = e.clientX;
    });
    window.addEventListener('pointerup', () => { dragging = false; });

    const joyPad = document.getElementById('joy-pad');
    const joyKnob = document.getElementById('joy-knob');
    let joyPtr = null;
    function updateJoy(cx, cy) {
      const r = joyPad.getBoundingClientRect();
      let dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy), maxR = 38;
      if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
      joyKnob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      joy.x = dx / maxR; joy.y = dy / maxR;
    }
    joyPad.addEventListener('pointerdown', e => { e.stopPropagation(); joyPad.setPointerCapture(e.pointerId); joyPtr = e.pointerId; updateJoy(e.clientX, e.clientY); });
    joyPad.addEventListener('pointermove', e => { if (joyPtr === e.pointerId) { e.stopPropagation(); updateJoy(e.clientX, e.clientY); } });
    joyPad.addEventListener('pointerup', e => { if (joyPtr === e.pointerId) { joyPtr = null; joyKnob.style.transform = ''; joy.x = 0; joy.y = 0; } });
    document.getElementById('jump-btn').addEventListener('pointerdown', e => { e.stopPropagation(); if (active && !paused) jumpBuf = 0.14; });

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    buildWorld(0x3b82f6);
    const clock = new THREE.Clock();

    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      platforms.forEach(p => {
        if (p.moving) {
          const np = p.moving.origin + Math.sin(elapsed * p.moving.speed + p.moving.phase) * p.moving.amp;
          p.moving.delta = np - p.moving.prev;
          p.moving.prev = np;
          p.x = np; p.mesh.position.x = np;
        }
      });

      coins.forEach(c => {
        if (!c.collected) {
          c.mesh.rotation.y = elapsed * 2.5 + c.phase;
          c.mesh.position.y = c.baseY + Math.sin(elapsed * 3 + c.phase) * 0.15;
        }
      });

      gates.forEach(g => { g.crys.rotation.y = elapsed * 2 + g.index; });

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]; p.life += dt;
        if (p.life >= p.maxLife) { worldGroup.remove(p.mesh); particles.splice(i, 1); continue; }
        p.vel.y -= 14 * dt; p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.setScalar(1 - p.life / p.maxLife);
      }

      if (!active) {
        camera.position.set(Math.sin(elapsed * 0.22) * 14, 7, 2.5 + Math.cos(elapsed * 0.22) * 12);
        camera.lookAt(0, 1.5, -14);
        renderer.render(scene, camera);
        return;
      }

      if (!paused) {
        let ix = joy.x, iy = joy.y;
        if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
        if (keys['KeyW'] || keys['ArrowUp']) iy -= 1;
        if (keys['KeyS'] || keys['ArrowDown']) iy += 1;
        const dir = new THREE.Vector3(ix, 0, iy);
        if (dir.lengthSq() > 1) dir.normalize();

        if (knockback > 0) {
          knockback = Math.max(0, knockback - dt);
        } else {
          playerVel.x = THREE.MathUtils.damp(playerVel.x, dir.x * 8.4, 14, dt);
          playerVel.z = THREE.MathUtils.damp(playerVel.z, dir.z * 8.4, 14, dt);
          if (dir.lengthSq() > 0.02) playerYaw = Math.atan2(-dir.x, -dir.z);
        }

        coyote = onGround ? 0.12 : Math.max(0, coyote - dt);
        jumpBuf = Math.max(0, jumpBuf - dt);
        if (jumpBuf > 0 && coyote > 0 && knockback <= 0) {
          playerVel.y = 11.6; onGround = false; coyote = 0; jumpBuf = 0;
          beep(260, 0.16, 'triangle', 0.13, 0, 520);
        }

        playerVel.y -= 28 * dt;
        const prevY = playerPos.y;
        playerPos.addScaledVector(playerVel, dt);

        gates.forEach(g => {
          if (!g.unlocked && Math.abs(playerPos.x) < 3.6 && playerPos.z < g.gateZ + 0.65 && playerPos.z > g.gateZ - 1.0) {
            playerPos.z = g.gateZ + 0.65;
            if (performance.now() > g.cooldown && knockback <= 0) openQuiz(g.index);
          }
        });

        let landed = null, bestY = -999;
        platforms.forEach(p => {
          if (Math.abs(playerPos.x - p.x) <= p.w / 2 + 0.3 && Math.abs(playerPos.z - p.z) <= p.d / 2 + 0.3) {
            if (prevY >= p.y - 0.25 && playerPos.y <= p.y + 0.08 && playerVel.y <= 0 && p.y > bestY) {
              bestY = p.y; landed = p;
            }
          }
        });
        if (landed) {
          playerPos.y = landed.y; playerVel.y = 0; onGround = true;
          if (landed.moving) playerPos.x += landed.moving.delta;
          if (landed.checkpoint) lastCheckpoint.set(landed.x, landed.y + 0.1, Math.min(landed.z + 3, lastCheckpoint.z));
        } else {
          onGround = false;
        }

        if (playerPos.y < -8.5) {
          playerPos.copy(lastCheckpoint); playerVel.set(0, 0, 0);
          showToast('Kembali ke pulau terakhir!');
        }

        coins.forEach(c => {
          if (!c.collected && playerPos.distanceTo(new THREE.Vector3(c.x, c.y - 0.8, c.z)) < 1.45) {
            c.collected = true; c.mesh.visible = false;
            score += 10; updateHud();
            beep(880, 0.08); beep(1318, 0.14, 'sine', 0.12, 0.07);
          }
        });

        gates.forEach(g => {
          if (!g.unlocked && performance.now() > g.cooldown && knockback <= 0 && playerPos.distanceTo(g.kioskPos) < 1.9) {
            openQuiz(g.index);
          }
        });

        if (!finishTriggered && gates[4]?.unlocked && playerPos.distanceTo(trophyPos) < 2.4) {
          finishTriggered = true; active = false;
          beep(523, 0.15); beep(659, 0.15, 'triangle', 0.15, 0.12); beep(1046, 0.4, 'triangle', 0.16, 0.24);
          endTitle.textContent = 'Selamat! Kamu Juara!';
          endDesc.textContent = 'Semua 5 gerbang ' + selectedSubject + ' Kelas ' + selectedGrade + ' berhasil ditaklukkan dengan Skor akhir ' + score + '!';
          endScreen.classList.remove('hidden');
        }
      }

      avatar.root.position.copy(playerPos);
      avatar.root.rotation.y = playerYaw;
      const spd = Math.hypot(playerVel.x, playerVel.z);
      if (onGround && spd > 0.4) {
        walkPhase += dt * spd * 1.4;
        const s = Math.sin(walkPhase) * 0.7;
        avatar.leftLeg.rotation.x = s; avatar.rightLeg.rotation.x = -s;
        avatar.leftArm.rotation.x = -s * 0.8; avatar.rightArm.rotation.x = s * 0.8;
      } else {
        avatar.leftLeg.rotation.x = 0; avatar.rightLeg.rotation.x = 0;
      }

      const sinY = Math.sin(camYawOffset), cosY = Math.cos(camYawOffset);
      camPos.lerp(new THREE.Vector3(playerPos.x + sinY * 8.4, playerPos.y + 4.6, playerPos.z + cosY * 8.4), Math.min(1, dt * 7));
      camLook.lerp(new THREE.Vector3(playerPos.x, playerPos.y + 1.45, playerPos.z - 1.5), Math.min(1, dt * 9));
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      sun.position.set(playerPos.x + 16, playerPos.y + 28, playerPos.z + 14);
      sun.target.position.copy(playerPos);

      renderer.render(scene, camera);
    }
    animate();
  </script>
</body>
</html>`;
}
